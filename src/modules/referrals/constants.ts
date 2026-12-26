export const REWARD_KINDS = ["discount", "payout"] as const;
export type RewardKind = (typeof REWARD_KINDS)[number];
export const REWARD_KIND_LABELS: Readonly<Record<RewardKind, string>> = {
  discount: "Less to pay on their next booking",
  payout: "Money you pay them",
};

/** No letters or digits that look alike, because people read codes out on the phone. */
export const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
export const REFERRAL_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
