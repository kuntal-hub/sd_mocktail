import { describe, expect, it } from "vitest";
import { assertDemoAllowed, DemoDataRefusedError } from "./demo-guard";

describe("demo data guard (HON-06, D-024)", () => {
  it("refuses demo data in production", () => {
    expect(() => assertDemoAllowed("production")).toThrow(DemoDataRefusedError);
  });

  it("allows it in development and test", () => {
    expect(() => assertDemoAllowed("development")).not.toThrow();
    expect(() => assertDemoAllowed("test")).not.toThrow();
  });
});
