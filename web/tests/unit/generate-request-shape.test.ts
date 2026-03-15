import { describe, it, expect, vi, beforeEach } from "vitest";
import { useCardStore } from "@/stores/cards";

const mockGenerateCards = vi.fn();

vi.mock("@/lib/api", () => ({
  generateCards: (...args: unknown[]) => mockGenerateCards(...args),
  enhanceCards: vi.fn(),
  getCards: vi.fn(),
  deleteCard: vi.fn(),
  deleteCards: vi.fn(),
  updateCard: vi.fn(),
  USAGE_CHANGED_EVENT: "memogenesis:usage-changed",
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      public status: number,
      public code: string | undefined,
      public requestId: string | undefined = undefined,
      public retryAfter: number | undefined = undefined,
      public details: Record<string, unknown> | undefined = undefined,
    ) {
      super(message);
      this.name = "ApiError";
    }
  },
}));

vi.stubGlobal("crypto", {
  randomUUID: () => "mock-uuid-" + Math.random().toString(36).slice(2, 8),
});

const mockSuccessResponse = {
  request_id: "req-1",
  cards: [],
  usage: { cards_generated: 0, cards_rejected: 0, cards_remaining: 50, tokens_used: 0 },
  warnings: [],
};

const baseParams = {
  content: "Some content",
  domain: "lang" as const,
  cardStyle: "mixed" as const,
  difficulty: "intermediate" as const,
  maxCards: 10,
};

describe("generateCards request shape", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useCardStore.setState({
      pendingCards: [],
      rejectedCards: [],
      unsuitableContent: [],
      isGenerating: false,
      generateError: null,
      lastGenerateResponse: null,
      lastMaxCards: null,
      selectedCardIds: new Set(),
      libraryCards: [],
      libraryPagination: { page: 1, limit: 20, total: 0, total_pages: 0 },
      isLoadingLibrary: false,
      libraryError: null,
      librarySelectedIds: new Set(),
      isEnhancing: false,
      enhanceError: null,
      exportCards: [],
    });
  });

  it("includes target_language and hook_key when targetLanguage is 'fr' and hookKey is 'default'", async () => {
    mockGenerateCards.mockResolvedValue(mockSuccessResponse);

    await useCardStore.getState().generateCards({
      ...baseParams,
      targetLanguage: "fr",
      hookKey: "default",
    });

    expect(mockGenerateCards).toHaveBeenCalledWith(
      expect.objectContaining({
        target_language: "fr",
        hook_key: "default",
      }),
    );
  });

  it("includes target_language and hook_key when targetLanguage is 'ja' and hookKey is 'ja'", async () => {
    mockGenerateCards.mockResolvedValue(mockSuccessResponse);

    await useCardStore.getState().generateCards({
      ...baseParams,
      targetLanguage: "ja",
      hookKey: "ja",
    });

    expect(mockGenerateCards).toHaveBeenCalledWith(
      expect.objectContaining({
        target_language: "ja",
        hook_key: "ja",
      }),
    );
  });

  it("omits target_language from request body when targetLanguage is not provided", async () => {
    mockGenerateCards.mockResolvedValue(mockSuccessResponse);

    await useCardStore.getState().generateCards(baseParams);

    const calledWith = mockGenerateCards.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(calledWith).not.toHaveProperty("target_language");
  });
});
