import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithIntl } from "../../../../tests/setup/intl";
import { NumberCounter, tweenValue } from "../../motion/number-counter";
import { PriceBreakdown } from "./price-breakdown";
import { PriceDisplay } from "./price-display";

describe("PriceDisplay", () => {
  it("shows a priced total in Indian grouping", async () => {
    const { container } = await renderWithIntl(<PriceDisplay price={{ status: "PRICED", total: 11_400_000 }} />);
    expect(container.textContent).toBe("₹1,14,000");
  });

  it("shows PARTIAL as the known total plus items on request, with the items named", async () => {
    const { container } = await renderWithIntl(<PriceDisplay price={{ status: "PARTIAL", total: 11_400_000, onRequest: ["Transport", "Decoration"] }} />);
    expect(container.textContent).toContain("₹1,14,000 + items on request");
    expect(screen.getByText("On request: Transport and Decoration")).toBeTruthy();
  });

  it("shows Price on Request and never a zero amount", async () => {
    const { container } = await renderWithIntl(<PriceDisplay price={{ status: "ON_REQUEST" }} estimate />);
    expect(container.textContent).toBe("Price on Request");
    expect(container.textContent).not.toMatch(/₹\s*0/);
  });

  it("speaks Bengali with Western digits", async () => {
    const { container } = await renderWithIntl(
      <PriceDisplay price={{ status: "PARTIAL", total: 11_400_000, onRequest: ["যাতায়াত", "সাজসজ্জা"] }} estimate />,
      "bn",
    );
    expect(container.textContent).toContain("₹1,14,000 + কিছু আইটেমের দাম অনুরোধে");
    expect(container.textContent).toContain("অনুরোধে দাম: যাতায়াত এবং সাজসজ্জা");
    expect(container.textContent).toContain("আনুমানিক দাম।");
    expect(container.textContent).not.toMatch(/[০-৯]/);
  });

  it("frames starting and per-plate prices", async () => {
    const a = await renderWithIntl(<PriceDisplay price={{ status: "PRICED", total: 45_000 }} framing="perPlate" />);
    expect(a.container.textContent).toBe("₹450 per plate");
    a.unmount();
    const b = await renderWithIntl(<PriceDisplay price={{ status: "PRICED", total: 2_500_000 }} framing="from" />, "bn");
    expect(b.container.textContent).toBe("₹25,000 থেকে শুরু");
  });

  it("adds the estimate label when asked", async () => {
    await renderWithIntl(<PriceDisplay price={{ status: "PRICED", total: 100 }} estimate />);
    expect(screen.getByText("Estimate. Final price is confirmed in your quotation.")).toBeTruthy();
  });
});

describe("PriceBreakdown", () => {
  it("lists lines, says On request for missing ones and shows the estimate label", async () => {
    await renderWithIntl(
      <PriceBreakdown
        lines={[
          { id: "food", label: "Food (150 plates)", amount: 9_000_000 },
          { id: "transport", label: "Transport", amount: null },
          { id: "discount", label: "Discount", amount: -500_000 },
        ]}
        total={{ status: "PARTIAL", total: 8_500_000, onRequest: ["Transport"] }}
      />,
    );
    expect(screen.getByText("On request")).toBeTruthy();
    expect(screen.getByText("-₹5,000")).toBeTruthy();
    expect(screen.getByText("Estimate. Final price is confirmed in your quotation.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/₹0(?!\d)/);
  });
});

describe("NumberCounter", () => {
  it("tween starts at the old value, ends exactly on the new one and snaps to the step", () => {
    expect(tweenValue(10_000, 50_000, 0, 100)).toBe(10_000);
    expect(tweenValue(10_000, 50_037, 1, 100)).toBe(50_037);
    const mid = tweenValue(10_000, 50_000, 0.5, 100);
    expect(mid % 100).toBe(0);
    expect(mid).toBeGreaterThan(10_000);
    expect(mid).toBeLessThan(50_000);
    let last = 10_000;
    for (let t = 0; t <= 1; t += 0.05) {
      const v = tweenValue(10_000, 50_000, t, 100);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  it("gives screen readers only the final value and reaches it on screen", async () => {
    const format = (n: number) => `₹${n}`;
    const { container, rerender } = await renderWithIntl(<NumberCounter value={100} format={format} announce />);
    rerender(<NumberCounter value={900} format={format} announce />);
    const live = container.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe("₹900");
    await waitFor(() => expect(container.querySelector('[aria-hidden="true"]')?.textContent).toBe("₹900"));
  });
});
