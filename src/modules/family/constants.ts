export const MEMBER_STATUSES = ["invited", "active", "removed"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const COMMENT_KINDS = ["comment", "menu_suggestion"] as const;
export type CommentKind = (typeof COMMENT_KINDS)[number];
export const SUGGESTION_STATUSES = ["pending", "accepted", "declined"] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

/** Each one is a sentence in messages/<locale>/family.json under `activity`. */
export const ACTIVITY_KINDS = [
  "joined",
  "left",
  "removed",
  "permission_changed",
  "details_changed",
  "budget_shared",
  "budget_hidden",
  "menu_shared",
  "menu_unshared",
  "suggested",
  "suggestion_accepted",
  "suggestion_declined",
  "commented",
  "guests_added",
  "guest_removed",
  "guest_count_changed",
  "task_added",
  "task_done",
  "task_reopened",
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** An invitation nobody accepted ends after this long; the host can send a new one. */
export const INVITE_DAYS = 14;
export const MAX_COMMENTS = 500;
