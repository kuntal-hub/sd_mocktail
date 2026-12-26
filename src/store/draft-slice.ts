import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { newRequestKey } from "@/core/money-form";
import { type DraftRecord, emptyDraft, type PlanDraft } from "@/modules/menus/draft";

/**
 * The state of one builder (D-049). `rev` counts changes in this browser, `savedRev` is the last one
 * the server confirmed: only when both are equal and there is a record may the screen say "Saved".
 */
export type SaveStatus =
  /** nothing on its way */
  | "idle"
  | "saving"
  /** the server refused or could not be understood; `problem` says why */
  | "failed"
  | "offline"
  /** the session ended, or a guest pressed Save: the draft waits in the browser */
  | "signedOut"
  /** the record was changed on another device */
  | "conflict"
  /** the record was deleted meanwhile */
  | "gone";

/** What the "undo" line offers to bring back. */
export type UndoLabel = { kind: "removed"; dishId: string } | { kind: "replaced" } | { kind: "service"; serviceId: string } | { kind: "saving" };

/** Where the open draft came from, when the person should be told about it. */
export type DraftOrigin =
  /** unsaved work of an earlier visit was brought back */
  | "restored"
  /** the same, although another menu was asked for by the address */
  | "waiting"
  | null;

export interface DraftState {
  origin: DraftOrigin;
  /** The address part it was opened with ("new", a record's id or a package's slug); null before that. */
  scope: string | null;
  recordId: string;
  draftKey: string;
  editorId: string;
  version: number;
  draft: PlanDraft;
  rev: number;
  savedRev: number;
  status: SaveStatus;
  problem: { messageKey: string; values?: Record<string, string | number> } | null;
  undo: { label: UndoLabel; before: PlanDraft } | null;
}

/** What a builder starts with: something new, a saved record, or unsaved work found in this browser. */
export interface OpenDraft {
  scope: string;
  record?: DraftRecord | null;
  draft?: PlanDraft;
  /** Unsaved work: counts as changed, so it is saved (or offered for saving) again. */
  unsaved?: { recordId: string; draftKey: string; editorId: string; version: number; rev: number; draft: PlanDraft };
  origin?: DraftOrigin;
}

const closed = (): DraftState => ({
  origin: null,
  scope: null,
  recordId: "",
  draftKey: "",
  editorId: "",
  version: 0,
  draft: emptyDraft(),
  rev: 0,
  savedRev: 0,
  status: "idle",
  problem: null,
  undo: null,
});

export function createDraftSlice<Name extends string>(name: Name) {
  return createSlice({
    name,
    initialState: closed,
    reducers: {
      opened: {
        prepare: (open: OpenDraft) => ({ payload: { ...open, keys: [newRequestKey(), newRequestKey()] as const } }),
        reducer(_state, { payload }: PayloadAction<OpenDraft & { keys: readonly [string, string] }>): DraftState {
          const { scope, record, unsaved, draft, keys, origin = null } = payload;
          const fresh = { ...closed(), scope, origin, draftKey: keys[0], editorId: keys[1] };
          if (unsaved) {
            const { recordId, draftKey, editorId, version, rev, draft: kept } = unsaved;
            // A record always has its first number, so nothing confirmed can be mistaken for the unsaved work.
            return { ...fresh, recordId, draftKey, editorId, version, draft: kept, rev, savedRev: rev - 1 };
          }
          if (record) {
            return { ...fresh, recordId: record.id, version: record.version, draft: record.draft, rev: record.clientRev, savedRev: record.clientRev };
          }
          return { ...fresh, draft: draft ?? emptyDraft() };
        },
      },
      changed(state, { payload }: PayloadAction<{ part: Partial<PlanDraft>; undo?: UndoLabel }>) {
        const before = state.draft;
        state.undo = payload.undo ? { label: payload.undo, before } : null;
        state.draft = { ...before, ...payload.part };
        state.rev += 1;
      },
      undone(state) {
        if (!state.undo) return;
        state.draft = state.undo.before;
        state.undo = null;
        state.rev += 1;
      },
      undoClosed(state) {
        state.undo = null;
      },
      saving(state) {
        // A menu taken over unchanged has no change to count yet, but saving it needs a number.
        state.rev = Math.max(state.rev, 1);
        state.status = "saving";
        state.problem = null;
      },
      saved(state, { payload }: PayloadAction<{ id: string; version: number; clientRev: number }>) {
        state.recordId = payload.id;
        state.scope = payload.id;
        state.version = payload.version;
        state.savedRev = payload.clientRev;
        state.status = "idle";
        state.problem = null;
      },
      notSaved(state, { payload }: PayloadAction<{ status: Exclude<SaveStatus, "idle" | "saving">; problem?: DraftState["problem"] }>) {
        state.status = payload.status;
        state.problem = payload.problem ?? null;
      },
      /** Goes on as a new record: after a conflict ("keep mine as a copy") or when the old one is gone. */
      detached: {
        prepare: (name?: string) => ({ payload: { draftKey: newRequestKey(), name } }),
        reducer(state, { payload }: PayloadAction<{ draftKey: string; name?: string }>) {
          state.recordId = "";
          state.version = 0;
          state.draftKey = payload.draftKey;
          state.status = "idle";
          state.problem = null;
          if (payload.name !== undefined) state.draft.name = payload.name;
          state.rev += 1;
        },
      },
    },
  });
}
export type DraftSlice = ReturnType<typeof createDraftSlice>;

/** Everything the person did is on the server. */
export const isSaved = (s: Pick<DraftState, "recordId" | "rev" | "savedRev" | "status">) =>
  s.recordId !== "" && s.rev === s.savedRev && s.status === "idle";

/** There is work that only this browser has. */
export const hasUnsaved = (s: Pick<DraftState, "recordId" | "rev" | "savedRev">) => s.rev !== s.savedRev;