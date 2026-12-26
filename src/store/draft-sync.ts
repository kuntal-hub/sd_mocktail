import type { PricingConfig, PriceResult } from "@/core/pricing";
import type { Result } from "@/core/result";
import type { DraftKind, DraftSaved, DraftSaveInput } from "@/modules/menus/draft";
import { type DraftState, hasUnsaved } from "./draft-slice";
import { draftOf, draftSlices, type AppStore } from "./index";
import { dropMirror, writeMirror } from "./mirror";

/** Quiet time after a change before a draft that has a record is saved by itself. */
export const AUTOSAVE_MS = 1200;

export interface DraftSyncOptions {
  store: AppStore;
  kind: DraftKind;
  save: (input: DraftSaveInput) => Promise<Result<DraftSaved>>;
  /** The price on the screen, sent along so the server can say when it is another one (PRC-02). */
  shown: () => Pick<PriceResult, "status" | "totalPaise"> | null;
  onSaved: (saved: DraftSaved, first: boolean) => void;
  onPriceChanged: (config: PricingConfig) => void;
}

/**
 * Keeps a builder's draft safe: every unsaved change is in the browser's storage, the first save is
 * asked for by the person, later changes follow by themselves, one request at a time. Nothing is ever
 * called saved before the server has confirmed that very change.
 */
export function createDraftSync({ store, kind, save, shown, onSaved, onPriceChanged }: DraftSyncOptions) {
  const { actions } = draftSlices[kind];
  const current = (): DraftState => draftOf(kind)(store.getState());
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let again = false;

  async function saveNow(): Promise<void> {
    clearTimeout(timer);
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    store.dispatch(actions.saving());
    const before = current();
    const scope = before.scope!;
    let result: Result<DraftSaved> | null = null;
    try {
      result = await save({
        id: before.recordId,
        draftKey: before.draftKey,
        clientRev: before.rev,
        version: before.version,
        editorId: before.editorId,
        draft: before.draft,
        shown: shown(),
      });
    } catch {
      // No answer: the draft stays in the browser and the person can go on.
    }
    busy = false;
    if (current().draftKey !== before.draftKey || current().scope !== scope) return; // another draft was opened meanwhile
    if (!result) {
      store.dispatch(actions.notSaved({ status: navigator.onLine ? "failed" : "offline", problem: { messageKey: "errors.offline" } }));
    } else if (result.ok) {
      store.dispatch(actions.saved(result.data));
      dropMirror(kind, scope); // from now on the copy goes by the record's id
      if (result.data.priceChanged && result.data.config) onPriceChanged(result.data.config);
      onSaved(result.data, before.recordId === "");
      if (hasUnsaved(current())) schedule();
    } else {
      const { code, messageKey, values } = result.error;
      const status = code === "UNAUTHENTICATED" ? "signedOut" : code === "CONFLICT" ? "conflict" : code === "NOT_FOUND" ? "gone" : "failed";
      store.dispatch(actions.notSaved({ status, problem: { messageKey, values } }));
      if (status === "signedOut") writeMirror(kind, scope, current(), true);
    }
    keepCopy();
    if (again) {
      again = false;
      if (hasUnsaved(current()) && current().status === "idle") void saveNow();
    }
  }

  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void saveNow(), AUTOSAVE_MS);
  }

  /** The browser's copy exists exactly while something is unsaved. */
  function keepCopy(): void {
    const state = current();
    if (state.scope === null) return;
    if (hasUnsaved(state)) writeMirror(kind, state.scope, state, state.status === "signedOut");
    else dropMirror(kind, state.scope);
  }

  let seen = current().rev;
  const stopListening = store.subscribe(() => {
    const state = current();
    if (state.rev === seen) return;
    seen = state.rev;
    keepCopy();
    const waits = state.status === "signedOut" || state.status === "conflict" || state.status === "gone";
    if (state.recordId && hasUnsaved(state) && !waits) schedule();
  });
  const retry = () => {
    const { recordId, status } = current();
    if (recordId && hasUnsaved(current()) && (status === "offline" || status === "failed")) void saveNow();
  };
  window.addEventListener("online", retry);

  return {
    saveNow,
    /** A guest goes to sign in: the draft is saved by itself when they come back (D-049). */
    keepForSignIn(): boolean {
      const state = current();
      store.dispatch(actions.notSaved({ status: "signedOut" }));
      return writeMirror(kind, state.scope!, { ...state, rev: Math.max(state.rev, 1) }, true);
    },
    stop(): void {
      clearTimeout(timer);
      stopListening();
      window.removeEventListener("online", retry);
    },
  };
}
export type DraftSync = ReturnType<typeof createDraftSync>;