import { z } from "zod";
import { requestKey } from "@/core/money-form";
import { recordId } from "@/core/validation";
import { DRAFT_KINDS, type DraftKind, planDraft } from "@/modules/menus/draft";
import type { DraftState } from "./draft-slice";

/**
 * The browser's own copy of work the server has not confirmed yet (D-049, MB-06). It exists only while
 * something is unsaved. The key names a version: a later shape of drafts gets a new number, and old
 * copies are then ignored instead of misread.
 */
const mirror = z.object({
  recordId,
  draftKey: requestKey,
  editorId: requestKey,
  version: z.number().int().nonnegative(),
  rev: z.number().int().positive(),
  draft: planDraft,
  /** Save it by itself as soon as the person is signed in. */
  claim: z.boolean(),
});
export type Mirror = z.output<typeof mirror>;

const PREFIX = "sd:draft";
const keyOf = (kind: DraftKind, scope: string) => `${PREFIX}:${kind}:v1:${scope}`;

/** Storage can be switched off or full; then the draft simply lives as long as the page. */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readMirror(kind: DraftKind, scope: string): Mirror | null {
  const text = storage()?.getItem(keyOf(kind, scope));
  if (!text) return null;
  try {
    return mirror.parse(JSON.parse(text));
  } catch {
    dropMirror(kind, scope);
    return null;
  }
}

/** False when the browser refused, so the screen can say that only this page holds the work. */
export function writeMirror(kind: DraftKind, scope: string, state: DraftState, claim = false): boolean {
  const { recordId: id, draftKey, editorId, version, rev, draft } = state;
  try {
    storage()!.setItem(keyOf(kind, scope), JSON.stringify({ recordId: id, draftKey, editorId, version, rev, draft, claim } satisfies Mirror));
    return true;
  } catch {
    return false;
  }
}

export const dropMirror = (kind: DraftKind, scope: string): void => storage()?.removeItem(keyOf(kind, scope));

const KEY = new RegExp(`^${PREFIX}:(${DRAFT_KINDS.join("|")}):v1:(.+)$`);

/** Drafts that wait for their person to sign in, for the notice on the account's start page. */
export function waitingDrafts(): { kind: DraftKind; scope: string; name: string }[] {
  const store = storage();
  if (!store) return [];
  return Array.from({ length: store.length }, (_, i) => store.key(i) ?? "")
    .map((key) => KEY.exec(key))
    .flatMap((m) => {
      if (!m) return [];
      const kind = m[1] as DraftKind;
      const found = readMirror(kind, m[2]!);
      return found?.claim ? [{ kind, scope: m[2]!, name: found.draft.name }] : [];
    });
}