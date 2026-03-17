import { describe, test, expect, vi, beforeEach } from "vitest";

// ---------------------------------------------------------------------------
// Module-level mocks for sql.js and jszip
// ---------------------------------------------------------------------------

const mockExec = vi.fn();
const mockClose = vi.fn();

function MockDatabase() {
  return { exec: mockExec, close: mockClose };
}

vi.mock("sql.js", () => ({
  default: vi.fn(() => Promise.resolve({ Database: MockDatabase })),
}));

const mockLoadAsync = vi.fn();
vi.mock("jszip", () => ({
  default: { loadAsync: mockLoadAsync },
}));

// Lazy import so mocks are in place
const importReader = () => import("@/lib/apkg/reader");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a mock JSZip instance that returns a given "database" buffer. */
function mockZipWith(dbFileName: string) {
  const dbBuffer = new ArrayBuffer(8);
  const fileObj = { async: () => Promise.resolve(dbBuffer) };
  const zipInstance = {
    file: (name: string) => (name === dbFileName ? fileObj : null),
  };
  mockLoadAsync.mockResolvedValue(zipInstance);
  return zipInstance;
}

/** Set up mock col + notes + cards SQL results for common test cases. */
function mockBasicDb(options?: {
  modelType?: number;
  deckName?: string;
  tags?: string;
  front?: string;
  back?: string;
  extraNotes?: unknown[][];
}) {
  const mid = 100;
  const did = 200;
  const modelType = options?.modelType ?? 0;
  const deckName = options?.deckName ?? "My Deck";
  const tags = options?.tags ?? "";
  const front = options?.front ?? "Hello";
  const back = options?.back ?? "World";

  const models = JSON.stringify({ [mid]: { type: modelType } });
  const decks = JSON.stringify({ [did]: { name: deckName } });

  const noteRows: unknown[][] = [[1, `${front}\x1f${back}`, tags, mid]];
  if (options?.extraNotes) {
    noteRows.push(...options.extraNotes);
  }

  mockExec.mockImplementation((query: string) => {
    if (query.includes("SELECT models")) {
      return [{ values: [[models, decks]] }];
    }
    if (query.includes("SELECT nid")) {
      return [{ values: [[1, did], ...(options?.extraNotes?.map((_, i) => [i + 2, did]) ?? [])] }];
    }
    if (query.includes("SELECT id")) {
      return [{ values: noteRows }];
    }
    return [];
  });
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  mockExec.mockReset();
  mockClose.mockReset();
  mockLoadAsync.mockReset();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("readApkg", () => {
  test("parses basic notes into front/back cards", async () => {
    mockZipWith("collection.anki2");
    mockBasicDb({ front: "Capital?", back: "Paris" });

    const { readApkg } = await importReader();
    const result = await readApkg(new ArrayBuffer(8));

    expect(result.totalCards).toBe(1);
    expect(result.decks).toHaveLength(1);
    expect(result.decks[0]!.name).toBe("My Deck");
    expect(result.decks[0]!.cards[0]!.front).toBe("Capital?");
    expect(result.decks[0]!.cards[0]!.back).toBe("Paris");
    expect(result.decks[0]!.cards[0]!.cardType).toBe("basic");
  });

  test("parses tags from space-separated string", async () => {
    mockZipWith("collection.anki2");
    mockBasicDb({ tags: " math algebra " });

    const { readApkg } = await importReader();
    const result = await readApkg(new ArrayBuffer(8));

    expect(result.decks[0]!.cards[0]!.tags).toEqual(["math", "algebra"]);
  });

  test("strips [sound:...] media references", async () => {
    mockZipWith("collection.anki2");
    mockBasicDb({ front: "Listen [sound:audio.mp3] here", back: "Answer" });

    const { readApkg } = await importReader();
    const result = await readApkg(new ArrayBuffer(8));

    expect(result.decks[0]!.cards[0]!.front).toBe("Listen  here");
  });

  test("strips <img> tags", async () => {
    mockZipWith("collection.anki2");
    mockBasicDb({ front: 'What is <img src="pic.jpg"> this?', back: "Answer" });

    const { readApkg } = await importReader();
    const result = await readApkg(new ArrayBuffer(8));

    expect(result.decks[0]!.cards[0]!.front).toBe("What is  this?");
  });

  test("strips <audio> tags", async () => {
    mockZipWith("collection.anki2");
    mockBasicDb({ front: "Test <audio src='a.mp3'></audio> end", back: "A" });

    const { readApkg } = await importReader();
    const result = await readApkg(new ArrayBuffer(8));

    expect(result.decks[0]!.cards[0]!.front).toBe("Test  end");
  });

  test("skips cards empty after media strip with warning", async () => {
    mockZipWith("collection.anki2");
    mockBasicDb({
      front: "[sound:only_audio.mp3]",
      back: "Some answer",
    });

    const { readApkg } = await importReader();
    const result = await readApkg(new ArrayBuffer(8));

    expect(result.totalCards).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatch(/skipped/i);
  });

  test("detects cloze card type from model type 1", async () => {
    mockZipWith("collection.anki2");
    mockBasicDb({ modelType: 1, front: "{{c1::Paris}} is capital", back: "Paris is capital" });

    const { readApkg } = await importReader();
    const result = await readApkg(new ArrayBuffer(8));

    expect(result.decks[0]!.cards[0]!.cardType).toBe("cloze");
  });

  test("detects cloze card type from {{c1::}} pattern", async () => {
    mockZipWith("collection.anki2");
    mockBasicDb({ front: "{{c1::Berlin}} is the capital of Germany", back: "Berlin" });

    const { readApkg } = await importReader();
    const result = await readApkg(new ArrayBuffer(8));

    expect(result.decks[0]!.cards[0]!.cardType).toBe("cloze");
  });

  test("groups cards by deck correctly", async () => {
    const mid = 100;
    const did1 = 200;
    const did2 = 300;

    const models = JSON.stringify({ [mid]: { type: 0 } });
    const decks = JSON.stringify({
      [did1]: { name: "Deck A" },
      [did2]: { name: "Deck B" },
    });

    mockZipWith("collection.anki2");
    mockExec.mockImplementation((query: string) => {
      if (query.includes("SELECT models")) {
        return [{ values: [[models, decks]] }];
      }
      if (query.includes("SELECT nid")) {
        return [{ values: [[1, did1], [2, did2], [3, did1]] }];
      }
      if (query.includes("SELECT id")) {
        return [{
          values: [
            [1, `Q1\x1fA1`, "", mid],
            [2, `Q2\x1fA2`, "", mid],
            [3, `Q3\x1fA3`, "", mid],
          ],
        }];
      }
      return [];
    });

    const { readApkg } = await importReader();
    const result = await readApkg(new ArrayBuffer(8));

    expect(result.totalCards).toBe(3);
    expect(result.decks).toHaveLength(2);

    const deckA = result.decks.find((d) => d.name === "Deck A");
    const deckB = result.decks.find((d) => d.name === "Deck B");
    expect(deckA!.cards).toHaveLength(2);
    expect(deckB!.cards).toHaveLength(1);
  });

  test("throws descriptive error for invalid file (not a ZIP)", async () => {
    mockLoadAsync.mockRejectedValue(new Error("Not a zip"));

    const { readApkg } = await importReader();
    await expect(readApkg(new ArrayBuffer(8))).rejects.toThrow(/not a valid .apkg/i);
  });

  test("throws descriptive error for missing collection database", async () => {
    mockLoadAsync.mockResolvedValue({
      file: () => null,
    });

    const { readApkg } = await importReader();
    await expect(readApkg(new ArrayBuffer(8))).rejects.toThrow(/no collection database/i);
  });

  test("throws error for anki21b protobuf format", async () => {
    const fileObj = { async: () => Promise.resolve(new ArrayBuffer(8)) };
    mockLoadAsync.mockResolvedValue({
      file: (name: string) => (name === "collection.anki21b" ? fileObj : null),
    });

    const { readApkg } = await importReader();
    await expect(readApkg(new ArrayBuffer(8))).rejects.toThrow(/protobuf/i);
  });

  test("invokes progress callback", async () => {
    // Create enough notes to trigger the 200-note progress batch
    const mid = 100;
    const did = 200;
    const noteCount = 250;

    const models = JSON.stringify({ [mid]: { type: 0 } });
    const decks = JSON.stringify({ [did]: { name: "Big Deck" } });

    const noteRows = Array.from({ length: noteCount }, (_, i) => [
      i + 1,
      `Q${i}\x1fA${i}`,
      "",
      mid,
    ]);
    const cardRows = Array.from({ length: noteCount }, (_, i) => [i + 1, did]);

    mockZipWith("collection.anki2");
    mockExec.mockImplementation((query: string) => {
      if (query.includes("SELECT models")) return [{ values: [[models, decks]] }];
      if (query.includes("SELECT nid")) return [{ values: cardRows }];
      if (query.includes("SELECT id")) return [{ values: noteRows }];
      return [];
    });

    const onProgress = vi.fn();
    const { readApkg } = await importReader();
    await readApkg(new ArrayBuffer(8), { onProgress });

    expect(onProgress).toHaveBeenCalled();
    // Last call should be progress(1)
    const lastCall = onProgress.mock.calls[onProgress.mock.calls.length - 1];
    expect(lastCall![0]).toBe(1);
  });

  test("reads collection.anki21 when anki2 is absent", async () => {
    mockZipWith("collection.anki21");
    mockBasicDb({ front: "Q21", back: "A21" });

    const { readApkg } = await importReader();
    const result = await readApkg(new ArrayBuffer(8));

    expect(result.totalCards).toBe(1);
    expect(result.decks[0]!.cards[0]!.front).toBe("Q21");
  });

  test("closes database in finally block", async () => {
    mockZipWith("collection.anki2");
    mockExec.mockImplementation(() => {
      throw new Error("DB error");
    });

    const { readApkg } = await importReader();
    await expect(readApkg(new ArrayBuffer(8))).rejects.toThrow();
    expect(mockClose).toHaveBeenCalled();
  });
});
