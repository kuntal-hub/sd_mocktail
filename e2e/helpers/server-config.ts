/** Shared by scripts/e2e-server.ts and the tests. The database is thrown away after each run. */
export const OUTBOX_PORT = Number(process.env.E2E_OUTBOX_PORT ?? 3101);

export const E2E_OWNER = {
  name: "Test Owner",
  email: "owner@example.com",
  password: "owner password for tests",
};
