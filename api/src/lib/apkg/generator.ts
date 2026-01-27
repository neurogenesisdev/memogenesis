/**
 * APKG file generator using sql.js (in-memory SQLite) + JSZip.
 *
 * Generates valid .apkg files that can be imported into Anki desktop/mobile.
 * Designed to run in Cloudflare Workers (no filesystem access).
 *
 * Uses the asm.js build of sql.js (sql-asm.js) instead of the WASM build
 * because Cloudflare Workers cannot use fs.readFileSync to load .wasm files
 * at runtime. The asm.js build is pure JavaScript — slightly slower but
 * fully compatible with Workers and vitest-pool-workers.
 */

// @ts-ignore — sql-asm.js has no dedicated type declarations
import initSqlJs from 'sql.js/dist/sql-asm.js';
import JSZip from 'jszip';
import {
  APKG_SCHEMA,
  buildColRow,
  generateGuid,
  fieldChecksum,
  generateId,
} from './schema';

export interface ApkgCard {
  front: string;
  back: string;
  tags?: string[];
}

export interface ApkgOptions {
  deckName: string;
  cards: ApkgCard[];
}

export interface ApkgResult {
  data: ArrayBuffer;
  cardCount: number;
  deckName: string;
}

/** Generate an .apkg file from a deck name and array of cards. */
export async function generateApkg(options: ApkgOptions): Promise<ApkgResult> {
  const { deckName, cards } = options;

  if (cards.length === 0) {
    throw new Error('At least one card is required');
  }

  // Initialize sql.js — in Workers, WASM is pre-compiled and available
  // via import. For testing/node, it auto-locates the .wasm file.
  const SQL = await initSqlJs();

  const db = new SQL.Database();

  try {
    // Create schema
    db.run(APKG_SCHEMA);

    const deckId = generateId();
    const modelId = generateId();

    // Insert col row
    const col = buildColRow({ deckName, deckId, modelId });
    db.run(
      `INSERT INTO col VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        col.id,
        col.crt,
        col.mod,
        col.scm,
        col.ver,
        col.dty,
        col.usn,
        col.ls,
        col.conf,
        col.models,
        col.decks,
        col.dconf,
        col.tags,
      ]
    );

    // Insert notes and cards
    const now = Math.floor(Date.now() / 1000);
    let duePosition = 0;

    for (const card of cards) {
      const noteId = generateId();
      const cardId = generateId();
      const guid = generateGuid();
      const flds = `${card.front}\x1f${card.back}`;
      const tags = card.tags ? ` ${card.tags.join(' ')} ` : '';
      const csum = fieldChecksum(card.front);

      db.run(
        `INSERT INTO notes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          noteId,    // id
          guid,      // guid
          modelId,   // mid
          now,       // mod
          -1,        // usn
          tags,      // tags
          flds,      // flds (fields separated by \x1f)
          card.front, // sfld (sort field)
          csum,      // csum
          0,         // flags
          '',        // data
        ]
      );

      db.run(
        `INSERT INTO cards VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cardId,      // id
          noteId,      // nid
          deckId,      // did
          0,           // ord (card template ordinal)
          now,         // mod
          -1,          // usn
          0,           // type (0=new)
          0,           // queue (0=new)
          duePosition, // due (position in new card queue)
          0,           // ivl
          0,           // factor
          0,           // reps
          0,           // lapses
          0,           // left
          0,           // odue
          0,           // odid
          0,           // flags
          '',          // data
        ]
      );

      duePosition++;
    }

    // Export database to binary
    const dbBinary = db.export();

    // Package into ZIP
    const zip = new JSZip();
    zip.file('collection.anki2', dbBinary);
    zip.file('media', '{}');

    const zipData = await zip.generateAsync({
      type: 'arraybuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    return {
      data: zipData,
      cardCount: cards.length,
      deckName,
    };
  } finally {
    db.close();
  }
}
