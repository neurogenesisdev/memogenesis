/**
 * APKG file reader — inverse of builder.ts.
 *
 * Parses .apkg files (ZIP + SQLite) client-side using sql.js + JSZip.
 * Extracts cards, groups by deck, strips media references.
 */

import initSqlJs from "sql.js";
import JSZip from "jszip";

export interface ApkgImportCard {
  front: string;
  back: string;
  tags: string[];
  cardType: "basic" | "cloze";
}

export interface ApkgImportDeck {
  name: string;
  cards: ApkgImportCard[];
}

export interface ApkgImportResult {
  decks: ApkgImportDeck[];
  totalCards: number;
  warnings: string[];
}

/** Media reference patterns to strip from card content. */
const MEDIA_PATTERNS = [
  /\[sound:[^\]]*\]/g,
  /<img[^>]*>/gi,
  /<audio[^>]*>[\s\S]*?<\/audio>/gi,
  /<audio[^>]*\/>/gi,
];

function stripMedia(text: string): string {
  let result = text;
  for (const pattern of MEDIA_PATTERNS) {
    result = result.replace(pattern, "");
  }
  return result.trim();
}

function detectCloze(front: string, modelType: number): boolean {
  if (modelType === 1) return true;
  return /\{\{c\d+::/.test(front);
}

function parseTags(tagString: string): string[] {
  return tagString
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

/**
 * Read and parse an .apkg file.
 *
 * @param file - ArrayBuffer of the .apkg file
 * @param options - Optional progress callback and abort signal
 */
export async function readApkg(
  file: ArrayBuffer,
  options?: { onProgress?: (fraction: number) => void; signal?: AbortSignal },
): Promise<ApkgImportResult> {
  // 1. Extract ZIP
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error(
      "Invalid file: not a valid .apkg archive. Please select a file exported from Anki.",
    );
  }

  // 2. Find the SQLite database file
  const anki2 = zip.file("collection.anki2");
  const anki21 = zip.file("collection.anki21");
  const anki21b = zip.file("collection.anki21b");

  const dbFile = anki2 ?? anki21;

  if (!dbFile) {
    if (anki21b) {
      throw new Error(
        "This .apkg uses the Anki 23.10+ protobuf format which is not yet supported. " +
          "Please re-export from Anki with 'Anki Deck Package (.apkg)' format (not 'Anki 23.10+').",
      );
    }
    throw new Error(
      "Invalid .apkg file: no collection database found. The file may be corrupted.",
    );
  }

  const dbBuffer = await dbFile.async("arraybuffer");

  // 3. Initialize sql.js
  let SQL: Awaited<ReturnType<typeof initSqlJs>>;
  try {
    SQL = await initSqlJs({
      locateFile: (f: string) => `${import.meta.env.BASE_URL}${f}`,
    });
  } catch (err) {
    throw new Error(
      "Failed to load the import engine. Please reload the page and try again.",
      { cause: err },
    );
  }

  const db = new SQL.Database(new Uint8Array(dbBuffer));

  try {
    // 4. Parse col table for models and decks
    const colResult = db.exec("SELECT models, decks FROM col LIMIT 1");
    if (colResult.length === 0 || colResult[0]!.values.length === 0) {
      throw new Error("Invalid .apkg: empty collection table.");
    }

    const modelsJson = JSON.parse(colResult[0]!.values[0]![0] as string) as Record<
      string,
      { type?: number }
    >;
    const decksJson = JSON.parse(colResult[0]!.values[0]![1] as string) as Record<
      string,
      { name?: string }
    >;

    // Model type map: mid -> type (0=basic, 1=cloze)
    const modelTypes = new Map<number, number>();
    for (const [mid, model] of Object.entries(modelsJson)) {
      modelTypes.set(Number(mid), model.type ?? 0);
    }

    // Deck name map: did -> name
    const deckNames = new Map<number, string>();
    for (const [did, deck] of Object.entries(decksJson)) {
      deckNames.set(Number(did), deck.name ?? "Default");
    }

    // 5. Query card-to-deck mapping
    const cardDeckResult = db.exec("SELECT nid, did FROM cards");
    const noteDeckMap = new Map<number, number>();
    if (cardDeckResult.length > 0) {
      for (const row of cardDeckResult[0]!.values) {
        const nid = row[0] as number;
        const did = row[1] as number;
        // First card's deck wins (multi-card notes are rare)
        if (!noteDeckMap.has(nid)) {
          noteDeckMap.set(nid, did);
        }
      }
    }

    // 6. Query notes
    const notesResult = db.exec("SELECT id, flds, tags, mid FROM notes");
    if (notesResult.length === 0 || notesResult[0]!.values.length === 0) {
      return { decks: [], totalCards: 0, warnings: ["No notes found in the .apkg file."] };
    }

    const noteRows = notesResult[0]!.values;
    const warnings: string[] = [];
    const deckCardMap = new Map<number, ApkgImportCard[]>();
    let skippedEmpty = 0;

    const PROGRESS_BATCH = 200;

    for (let i = 0; i < noteRows.length; i++) {
      if (options?.signal?.aborted) {
        throw new Error("Import was cancelled");
      }

      const row = noteRows[i]!;
      const noteId = row[0] as number;
      const flds = row[1] as string;
      const tagStr = row[2] as string;
      const mid = row[3] as number;

      // Split fields
      const fields = flds.split("\x1f");
      const rawFront = fields[0] ?? "";
      const rawBack = fields[1] ?? "";

      // Strip media
      const front = stripMedia(rawFront);
      const back = stripMedia(rawBack);

      // Skip empty cards
      if (!front || !back) {
        skippedEmpty++;
        continue;
      }

      const tags = parseTags(tagStr);
      const modelType = modelTypes.get(mid) ?? 0;
      const cardType = detectCloze(front, modelType) ? "cloze" : "basic";

      const card: ApkgImportCard = { front, back, tags, cardType };

      const did = noteDeckMap.get(noteId) ?? 1;
      const existing = deckCardMap.get(did);
      if (existing) {
        existing.push(card);
      } else {
        deckCardMap.set(did, [card]);
      }

      // Progress callback
      if ((i + 1) % PROGRESS_BATCH === 0) {
        options?.onProgress?.((i + 1) / noteRows.length);
        // Yield to UI thread
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }

    options?.onProgress?.(1);

    if (skippedEmpty > 0) {
      warnings.push(
        `${skippedEmpty} card${skippedEmpty > 1 ? "s" : ""} skipped (empty after removing media references).`,
      );
    }

    // 7. Build deck array
    const decks: ApkgImportDeck[] = [];
    let totalCards = 0;

    for (const [did, cards] of deckCardMap) {
      const name = deckNames.get(did) ?? "Default";
      decks.push({ name, cards });
      totalCards += cards.length;
    }

    // Sort decks by name for consistent ordering
    decks.sort((a, b) => a.name.localeCompare(b.name));

    return { decks, totalCards, warnings };
  } finally {
    db.close();
  }
}
