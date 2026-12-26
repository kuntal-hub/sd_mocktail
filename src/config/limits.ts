/**
 * Free-service limits and app limits in one place (requirements §3.3, LIM-06).
 * Limits change: check the provider's page if behaviour differs, then change the number here.
 * Checked on 2026-12-22.
 */
export const limits = {
  atlas: {
    /** MongoDB Atlas Free: storage including indexes. */
    storageBytes: 512 * 1024 * 1024,
    /** Warn the owner when the database passes this share of storage (DATA-MODEL §13). */
    storageWarnRatio: 0.8,
    operationsPerSecond: 100,
    inMemorySortBytes: 32 * 1024 * 1024,
  },
  vercel: {
    /** Safe request body size for a function; larger uploads go directly to Cloudinary. */
    functionBodyBytes: 4.5 * 1024 * 1024,
    /** Hobby cron: once a day at an imprecise time. */
    cronRunsPerDay: 1,
  },
  email: {
    /** A personal Gmail account sends about this many messages a day; Workspace allows more. */
    gmailDailySends: 500,
  },
  uploads: {
    imageBytes: 10 * 1024 * 1024,
    documentBytes: 10 * 1024 * 1024,
    videoBytes: 100 * 1024 * 1024,
    imageTypes: ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "image/heif"],
    documentTypes: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
    videoTypes: ["video/mp4", "video/webm"],
  },
  pagination: {
    defaultPageSize: 20,
    maxPageSize: 100,
  },
  polling: {
    /** §17.4: notifications every 30 s, event-day tracker every 15 s, paused while the tab is hidden. */
    notificationsMs: 30_000,
    trackerMs: 15_000,
  },
  otp: {
    /** SEC-04: OTP codes expire in 10 minutes, allow 5 attempts, stored hashed. */
    expiresInSeconds: 10 * 60,
    maxAttempts: 5,
  },
  rateLimits: {
    /** SEC-04: attempts per window. Keys are per IP, user or email depending on the action. */
    signIn: { max: 5, windowSeconds: 15 * 60 },
    /** Per address there is room for a family or office that shares one connection. */
    signInIp: { max: 30, windowSeconds: 15 * 60 },
    otpSend: { max: 3, windowSeconds: 10 * 60 },
    otpSendIp: { max: 20, windowSeconds: 10 * 60 },
    /** Tries at entering a code; each code also allows only 5 (SEC-04). */
    otpVerify: { max: 15, windowSeconds: 15 * 60 },
    otpVerifyIp: { max: 40, windowSeconds: 15 * 60 },
    register: { max: 5, windowSeconds: 60 * 60 },
    contact: { max: 5, windowSeconds: 60 * 60 },
    enquiry: { max: 10, windowSeconds: 60 * 60 },
    rsvp: { max: 20, windowSeconds: 60 * 60 },
    upload: { max: 60, windowSeconds: 60 * 60 },
    /** Making private links, per person. */
    shareCreate: { max: 30, windowSeconds: 60 * 60 },
    /** Looking at private links, per address: a whole family may share one connection. */
    shareView: { max: 120, windowSeconds: 10 * 60 },
    /** "I have paid" from a customer; each one is checked by the owner. */
    /** Entering a friend's code, so that nobody can try out codes. */
    referralCode: { max: 10, windowSeconds: 60 * 60 },
    paymentSubmit: { max: 20, windowSeconds: 60 * 60 },
    shareOpened: { max: 60, windowSeconds: 10 * 60 },
    ai: { max: 10, windowSeconds: 60 * 60 },
    /** Builders save by themselves after changes, so an hour of work needs room. */
    draftSave: { max: 900, windowSeconds: 60 * 60 },
  },
  ai: {
    /** Defaults for settings.ai (§14.1); the owner can change them. */
    perCustomerPerDay: 5,
    globalPerDay: 100,
  },
  text: {
    shortMax: 200,
    longMax: 2000,
    noteMax: 5000,
  },
  drafts: {
    /** Saved menus, and saved plans, that one customer can keep. */
    perCustomer: 50,
  },
  idempotency: {
    /** Keys expire after 48 hours (DATA-MODEL `idempotencyKeys`). */
    ttlSeconds: 48 * 60 * 60,
  },
} as const;

export type Limits = typeof limits;
