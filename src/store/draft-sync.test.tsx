import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Result } from "@/core/result";
import { type DraftSaved, type DraftSaveInput, emptyDraft } from "@/modules/menus/draft";
import { isSaved } from "./draft-slice";
import { AUTOSAVE_MS, createDraftSync, type DraftSync } from "./draft-sync";
import { createStore, draftOf, draftSlices } from "./index";
import { readMirror, waitingDrafts, writeMirror } from "./mirror";

/** MB-06, D-049, §19.4: "Saved" only after the server confirms; nothing typed is ever lost. */
const ID = "a".repeat(24);
const { actions } = draftSlices.menu;
let sync: DraftSync | undefined;

function setup(scope = "new") {
  const store = createStore();
  store.dispatch(actions.opened({ scope, draft: emptyDraft() }));
  const calls: { input: DraftSaveInput; answer: (r: Result<DraftSaved>) => void; fail: () => void }[] = [];
  const onSaved = vi.fn();
  const onPriceChanged = vi.fn();
  sync = createDraftSync({
    store,
    kind: "menu",
    shown: () => null,
    onSaved,
    onPriceChanged,
    save: (input) => new Promise((resolve, reject) => calls.push({ input, answer: resolve, fail: () => reject(new Error("network")) })),
  });
  const state = () => draftOf("menu")(store.getState());
  const type = (name: string) => store.dispatch(actions.changed({ part: { name } }));
  const ok = (i: number, version: number, over: Partial<DraftSaved> = {}) =>
    answer(i, { ok: true, data: { id: ID, version, clientRev: calls[i]!.input.clientRev, price: null, priceChanged: false, config: null, ...over } });
  const answer = async (i: number, result: Result<DraftSaved>) => {
    calls[i]!.answer(result);
    await vi.advanceTimersByTimeAsync(0);
  };
  const refuse = (i: number, code: "UNAUTHENTICATED" | "CONFLICT" | "NOT_FOUND" | "VALIDATION") =>
    answer(i, { ok: false, error: { code, messageKey: "errors.validation" } });
  return { store, state, type, calls, ok, refuse, onSaved, onPriceChanged };
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  sync?.stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("saving a draft", () => {
  it("keeps an unsaved draft in the browser and does not save before it is asked to", async () => {
    const { type, calls, state } = setup();
    type("Wedding");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS * 3);
    expect(calls).toHaveLength(0);
    expect(readMirror("menu", "new")?.draft.name).toBe("Wedding");
    expect(isSaved(state())).toBe(false);
  });

  it("is saved only when the server has confirmed, then forgets the browser copy", async () => {
    const { type, calls, state, ok } = setup();
    type("Wedding");
    void sync!.saveNow();
    expect(state().status).toBe("saving");
    expect(isSaved(state())).toBe(false);
    expect(readMirror("menu", "new")).not.toBeNull();
    await ok(0, 0);
    expect(calls[0]!.input).toMatchObject({ id: "", clientRev: 1 });
    expect(isSaved(state())).toBe(true);
    expect(localStorage.length).toBe(0);
  });

  it("saves an untouched menu too", async () => {
    const { calls, state, ok } = setup();
    void sync!.saveNow();
    await ok(0, 0);
    expect(calls[0]!.input.clientRev).toBe(1);
    expect(isSaved(state())).toBe(true);
  });

  it("follows later changes by itself, one request at a time, with the newest version", async () => {
    const { type, calls, state, ok } = setup();
    void sync!.saveNow();
    type("A"); // changed while the first save is on its way
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    expect(calls).toHaveLength(1);
    await ok(0, 0);
    expect(isSaved(state())).toBe(false);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.input).toMatchObject({ id: ID, version: 0, draft: { name: "A" } });
    await ok(1, 1);
    expect(isSaved(state())).toBe(true);
  });

  it("keeps the draft when the connection is lost and tries again when it is back", async () => {
    const { type, calls, state, ok } = setup();
    void sync!.saveNow();
    await ok(0, 0);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    type("Offline work");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    calls[1]!.fail();
    await vi.advanceTimersByTimeAsync(0);
    expect(state().status).toBe("offline");
    expect(readMirror("menu", ID)?.draft.name).toBe("Offline work");
    window.dispatchEvent(new Event("online"));
    expect(calls).toHaveLength(3);
    await ok(2, 1);
    expect(isSaved(state())).toBe(true);
  });

  it("marks the draft to be saved after signing in when the session has ended", async () => {
    const { type, calls, state, refuse } = setup();
    type("Mine");
    void sync!.saveNow();
    await refuse(0, "UNAUTHENTICATED");
    expect(state().status).toBe("signedOut");
    expect(readMirror("menu", "new")).toMatchObject({ claim: true, draft: { name: "Mine" } });
    type("Mine, longer"); // still editable, still marked
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    expect(calls).toHaveLength(1);
    expect(waitingDrafts()).toEqual([{ kind: "menu", scope: "new", name: "Mine, longer" }]);
  });

  it("stops at a conflict, and a copy is a new record", async () => {
    const { type, calls, state, ok, refuse, store } = setup();
    void sync!.saveNow();
    await ok(0, 0);
    type("Mine");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    await refuse(1, "CONFLICT");
    type("Still mine");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    expect(calls).toHaveLength(2);
    expect(state().status).toBe("conflict");
    const key = state().draftKey;
    store.dispatch(actions.detached("Mine (2)"));
    void sync!.saveNow();
    expect(calls[2]!.input).toMatchObject({ id: "", version: 0, draft: { name: "Mine (2)" } });
    expect(calls[2]!.input.draftKey).not.toBe(key);
  });

  it("hands over the server's prices when they are not the ones on the screen", async () => {
    const { ok, onPriceChanged } = setup();
    void sync!.saveNow();
    const config = { version: "C2.P9" } as never;
    await ok(0, 0, { priceChanged: true, config });
    expect(onPriceChanged).toHaveBeenCalledWith(config);
  });
});

describe("undo and the browser copy", () => {
  it("brings back what the last change removed, once", () => {
    const { store, state, type } = setup();
    type("Before");
    store.dispatch(actions.changed({ part: { name: "After" }, undo: { kind: "replaced" } }));
    store.dispatch(actions.undone());
    expect(state().draft.name).toBe("Before");
    store.dispatch(actions.undone());
    expect(state().draft.name).toBe("Before");
  });

  it("forgets the undo after another change, so nothing newer is lost", () => {
    const { store, state, type } = setup();
    store.dispatch(actions.changed({ part: { name: "After" }, undo: { kind: "replaced" } }));
    type("Newer");
    expect(state().undo).toBeNull();
  });

  it("ignores a copy it cannot read, and says when the browser refuses to keep one", () => {
    const { state } = setup();
    localStorage.setItem("sd:draft:menu:v1:new", '{"draft":{"name":5}}');
    expect(readMirror("menu", "new")).toBeNull();
    expect(localStorage.length).toBe(0);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(writeMirror("menu", "new", { ...state(), rev: 1 })).toBe(false);
  });
});
