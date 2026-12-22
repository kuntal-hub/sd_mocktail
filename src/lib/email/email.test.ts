import { describe, expect, it } from "vitest";
import { createConsoleProvider } from "./console";
import { createEmailProvider } from "./index";

describe("email providers", () => {
  it("prints console email, including codes, instead of sending it", async () => {
    const lines: string[] = [];
    const p = createConsoleProvider("SD <no-reply@localhost>", (l) => lines.push(l));
    const result = await p.send({ to: "a@example.com", subject: "Your code", text: "Code: 482913" });
    expect(result.providerId).toMatch(/^console-/);
    expect(lines.join("\n")).toContain("Code: 482913");
    expect(lines.join("\n")).toContain("not sent");
  });

  it("picks the provider from the settings", () => {
    expect(createEmailProvider({ provider: "console", from: "x" }).name).toBe("console");
    expect(
      createEmailProvider({ provider: "smtp", from: "x", host: "h", port: 587, user: "u", pass: "p" })
        .name,
    ).toBe("smtp");
    expect(createEmailProvider({ provider: "resend", from: "x", apiKey: "k" }).name).toBe("resend");
  });
});
