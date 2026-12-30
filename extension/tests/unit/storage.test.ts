import { beforeEach, describe, expect, it, vi } from "vitest";

type StorageBag = Record<string, unknown>;

function makeBrowser() {
  const session: StorageBag = {};
  const sync: StorageBag = {};
  const setAccessLevel = vi.fn(async () => {});
  (globalThis as unknown as { browser: unknown }).browser = {
    storage: {
      session: {
        async get(key: string) {
          return key in session ? { [key]: session[key] } : {};
        },
        async set(obj: StorageBag) {
          Object.assign(session, obj);
        },
        async remove(key: string) {
          delete session[key];
        },
        setAccessLevel,
      },
      sync: {
        async get(key: string) {
          return key in sync ? { [key]: sync[key] } : {};
        },
        async set(obj: StorageBag) {
          Object.assign(sync, obj);
        },
      },
    },
  };
  return { session, sync, setAccessLevel };
}

beforeEach(() => {
  makeBrowser();
});

describe("capture payload round trip", () => {
  it("stores, reads, and removes a payload by uuid", async () => {
    const { storeCapturePayload, getCapturePayload, deleteCapturePayload } =
      await import("../../src/lib/storage");

    const uuid = "abc-123";
    const payload = {
      content: "hello",
      sourceUrl: "https://ex.com",
      sourceTitle: "Ex",
      mode: "text" as const,
      timestamp: 1234,
    };

    await storeCapturePayload(uuid, payload);
    expect(await getCapturePayload(uuid)).toEqual(payload);

    await deleteCapturePayload(uuid);
    expect(await getCapturePayload(uuid)).toBeNull();
  });

  it("returns null for unknown uuid", async () => {
    const { getCapturePayload } = await import("../../src/lib/storage");
    expect(await getCapturePayload("nonexistent")).toBeNull();
  });

  it("keys are prefixed so they don't collide with unrelated session entries", async () => {
    const { storeCapturePayload } = await import("../../src/lib/storage");
    const browser = (globalThis as unknown as { browser: { storage: { session: { get(k: string): Promise<Record<string, unknown>> } } } }).browser;
    await storeCapturePayload("foo", {
      content: "c",
      sourceUrl: "u",
      sourceTitle: "t",
      mode: "text",
      timestamp: 0,
    });
    const direct = await browser.storage.session.get("memogenesis-capture:foo");
    expect(direct["memogenesis-capture:foo"]).toBeDefined();
  });
});

describe("settings", () => {
  it("returns defaults when nothing is stored", async () => {
    const { getSettings } = await import("../../src/lib/storage");
    expect(await getSettings()).toEqual({ floatingButtonEnabled: true });
  });

  it("round-trips a saved setting", async () => {
    const { getSettings, saveSettings } = await import("../../src/lib/storage");
    await saveSettings({ defaultDomain: "stem-cs" });
    expect(await getSettings()).toEqual({
      floatingButtonEnabled: true,
      defaultDomain: "stem-cs",
    });
  });

  it("partial updates merge with existing settings", async () => {
    const { getSettings, saveSettings } = await import("../../src/lib/storage");
    await saveSettings({ defaultDomain: "med", floatingButtonEnabled: false });
    await saveSettings({ defaultDomain: "law" });
    expect(await getSettings()).toEqual({
      floatingButtonEnabled: false,
      defaultDomain: "law",
    });
  });
});

describe("initSessionStorageAccess", () => {
  it("invokes setAccessLevel with TRUSTED_AND_UNTRUSTED_CONTEXTS", async () => {
    const { initSessionStorageAccess } = await import("../../src/lib/storage");
    await initSessionStorageAccess();
    const calls = (
      (globalThis as unknown as { browser: { storage: { session: { setAccessLevel: ReturnType<typeof vi.fn> } } } })
        .browser.storage.session.setAccessLevel
    ).mock.calls;
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toEqual({
      accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS",
    });
  });

  it("swallows the error when setAccessLevel is missing (Firefox)", async () => {
    const browser = (globalThis as unknown as {
      browser: { storage: { session: { setAccessLevel?: unknown } } };
    }).browser;
    delete browser.storage.session.setAccessLevel;
    const { initSessionStorageAccess } = await import("../../src/lib/storage");
    await expect(initSessionStorageAccess()).resolves.toBeUndefined();
  });
});
