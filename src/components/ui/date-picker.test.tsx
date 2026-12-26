import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import errors from "../../../messages/en/errors.json";
import ui from "../../../messages/en/ui.json";
import { DatePicker } from "./date-picker";

const state = vi.hoisted(() => ({ offline: true }));
vi.mock("./calendar", async (original) => {
  if (state.offline) throw new Error("no connection");
  return original();
});

function show() {
  render(
    <NextIntlClientProvider locale="en" messages={{ ui, errors }} timeZone="Asia/Kolkata">
      <DatePicker value="2027-01-15" onValueChange={() => undefined} />
    </NextIntlClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /15 January 2027/ }));
}

/** The month is fetched only when the field is used (D-243). */
describe("date picker", () => {
  it("says so when the month cannot be fetched, and the page stays", async () => {
    show();
    expect((await screen.findByRole("alert")).textContent).toBe(errors.offline);
  });

  // Loading the real month takes seconds on a busy computer.
  it("shows the month and gives it the focus", { timeout: 30_000 }, async () => {
    state.offline = false;
    vi.resetModules();
    show();
    const grid = await screen.findByRole("grid", {}, { timeout: 20_000 });
    const popover = grid.closest("[data-slot=popover-content]");
    expect(popover).not.toBeNull();
    await vi.waitFor(() => expect(document.activeElement?.tagName === "BUTTON" && popover!.contains(document.activeElement)).toBe(true));
  });
});
