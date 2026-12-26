import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Result } from "@/core/result";
import { type DraftSaved, type DraftSaveInput, emptyDraft } from "@/modules/menus/draft";
import { AUTOSAVE_MS, createDraftSync, type DraftSync } from "./draft-sync";
import { createStore, draftOf, draftSlices } from "./index";
import { readMirror, waitingDrafts, writeMirror } from "./mirror";

/** BME-07, §19.4: an event saves itself, and is sent only when its very last change is on the server. */
const ID = "b".repeat(24);
const { actions } = draftSlices.event;
let sync: DraftSync;
let answers: ((input: DraftSaveInput) => Promise<Result<DraftSaved>>)[];
const inputs: DraftSaveInput[] = [];

const ok = async (input: DraftSaveInput): Promise<Result<DraftSaved>> => ({
  ok: true,
  data: { id: ID, version: inputs.length, clientRev: input.clientRev, price: null, priceChanged: false, config: null },
});
const refuse = (code: "UNAUTHENTICATED" | "CONFLICT") => async (): Promise<Result<DraftSaved>> => ({ ok: false, error: { code, messageKey: "errors.validation" } });

function open() {
  const store = createStore();
  store.dispatch(actions.opened({ scope: "new", draft: emptyDraft({ catering: "none" }) }));
  sync = createDraftSync({
    store,
    kind: "event",
    auto: true,
    shown: () => null,
    onSaved: () => undefined,
    onPriceChanged: () => undefined,
    save: (input) => {
      inputs.push(input);
      return (answers.shift() ?? ok)(input);
    },
  });
  return { state: () => draftOf("event")(store.getState()), change: (guests: number) => store.dispatch(actions.changed({ part: { guests } })) };
}

beforeEach(() => {
  localStorage.clear();
  inputs.length = 0;
  answers = [];
  vi.useFakeTimers();
});
afterEach(() => {
  sync.stop();
  vi.useRealTimers();
});

describe("saving from the first change on", () => {
  it("needs no press of a button", async () => {
    const { change, state } = open();
    change(100);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    expect(inputs).toHaveLength(1);
    expect(state()).toMatchObject({ recordId: ID, status: "idle" });
    expect(readMirror("event", "new")).toBeNull();
  });

  it("keeps the work in the browser when the session has ended, and offers it after signing in", async () => {
    answers = [refuse("UNAUTHENTICATED")];
    const { change, state } = open();
    change(100);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    expect(state().status).toBe("signedOut");
    change(120);
    expect(readMirror("event", "new")).toMatchObject({ claim: true, draft: { guests: 120 } });
    expect(waitingDrafts()).toEqual([{ kind: "event", scope: "new", name: "" }]);
  });
});

describe("everything on the server before it is sent", () => {
  it("saves the last change and answers with its version", async () => {
    const { change } = open();
    change(100);
    await expect(sync.flush()).resolves.toEqual({ id: ID, version: 1 });
    expect(inputs.at(-1)!.draft.guests).toBe(100);
    await expect(sync.flush()).resolves.toEqual({ id: ID, version: 1 }); // nothing left to save
    expect(inputs).toHaveLength(1);
  });

  it("waits for a save that is on its way, then for what changed meanwhile", async () => {
    const { change } = open();
    change(100);
    void sync.saveNow();
    change(130);
    await expect(sync.flush()).resolves.toMatchObject({ version: 2 });
    expect(inputs.at(-1)!.draft.guests).toBe(130);
  });

  it("answers with nothing when the server refused or did not answer", async () => {
    answers = [refuse("CONFLICT")];
    const { change } = open();
    change(100);
    await expect(sync.flush()).resolves.toBeNull();
    answers = [() => Promise.reject(new Error("network"))];
    await expect(sync.flush()).resolves.toBeNull();
    expect(readMirror("event", "new")).not.toBeNull();
  });
});

it("opens a browser copy from before the event builder", () => {
  const { state } = open();
  const { catering: _c, step: _s, budget: _b, allocations: _a, categoryIds: _i, optionalIds: _o, ...old } = emptyDraft({ guests: 80 });
  writeMirror("catering", "new", { ...state(), rev: 1, draft: old as never });
  expect(readMirror("catering", "new")!.draft).toMatchObject({ guests: 80, catering: "required", step: 1, allocations: [] });
});
