import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("keeps a custom text size and a text colour together", () => {
    expect(cn("text-h2 text-forest")).toBe("text-h2 text-forest");
    expect(cn("text-body", "text-small")).toBe("text-small");
    expect(cn("text-forest", "text-gold-ink")).toBe("text-gold-ink");
  });

  it("merges radius and shadow tokens", () => {
    expect(cn("rounded-panel", "rounded-crisp")).toBe("rounded-crisp");
    expect(cn("shadow-float", "shadow-none")).toBe("shadow-none");
  });
});
