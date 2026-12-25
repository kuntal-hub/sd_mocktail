import { describe, expect, it } from "vitest";
import { isLocalDatabase, type RestoreRequest, restoreRefusal } from "./guard";

const LOCAL = "mongodb://127.0.0.1:27017/?replicaSet=rs0";
const REMOTE = "mongodb+srv://user:pass@cluster0.example.mongodb.net/?retryWrites=true";
const ask = (over: Partial<RestoreRequest> = {}) =>
  restoreRefusal({ appEnv: "development", uri: LOCAL, dbName: "sd", existing: 0, replace: false, confirm: null, ...over });

describe("which database is on this computer", () => {
  it.each([LOCAL, "mongodb://localhost", "mongodb://u:p@localhost:1,127.0.0.1:2/db", "mongodb://[::1]:27017/x"])("%s", (uri) => {
    expect(isLocalDatabase(uri)).toBe(true);
  });
  it.each([
    REMOTE,
    "mongodb+srv://localhost/x",
    "mongodb://localhost,db.example.com/x",
    "mongodb://localhost.example.com/x",
    "mongodb://localhost@db.example.com/x",
    "mongodb://127.0.0.1:27017@db.example.com/x",
    "nonsense",
  ])("not %s", (uri) => {
    expect(isLocalDatabase(uri)).toBe(false);
  });
});

describe("when a restore may run", () => {
  it("runs into an empty database on this computer", () => {
    expect(ask()).toBeNull();
  });

  it("refuses a database with records unless told to replace them", () => {
    expect(ask({ existing: 3 })).toContain("--replace");
    expect(ask({ existing: 3, replace: true })).toBeNull();
  });

  it.each([{ appEnv: "production" as const }, { uri: REMOTE }])("never runs by accident on a live database: %o", (live) => {
    expect(ask(live)).toContain("--confirm=sd");
    expect(ask({ ...live, replace: true })).toContain("--confirm=sd"); // --replace alone is not enough
    expect(ask({ ...live, existing: 3, confirm: "sd" })).toContain("--replace"); // nor is the name
    expect(ask({ ...live, existing: 3, replace: true, confirm: "other" })).toContain('"other"');
    expect(ask({ ...live, existing: 3, replace: true, confirm: "sd" })).toBeNull();
  });
});
