import { act, fireEvent, screen, within } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { ANY_ITEMS, CATERING_TYPES, type CateringType, COMPONENT_KEYS, type PricingConfig } from "@/core/pricing";
import type { Result } from "@/core/result";
import type { CateringRatesForm } from "@/modules/catering/schema";
import { renderWithIntl } from "../../../../tests/setup/intl";
import { RupeeInput } from "../fields";
import { type SlabRow, SlabEditor } from "./slab-editor";

const saved = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock("@/modules/catering/actions", () => ({
  saveCateringRatesAction: async (values: unknown): Promise<Result<null>> => {
    saved.calls.push(values);
    return { ok: true, data: null };
  },
}));
const { RatesForm } = await import("@/modules/catering/components/admin/rates-form");

const byType = <T,>(make: () => T) => Object.fromEntries(CATERING_TYPES.map((t) => [t, make()])) as Record<CateringType, T>;
const values = (): CateringRatesForm => ({
  version: 1,
  note: "",
  itemSlabs: [
    { key: "i1", min: "1", max: "6" },
    { key: "i2", min: "7", max: "" },
  ],
  guestSlabs: [
    { key: "g1", min: "1", max: "99" },
    { key: "g2", min: "100", max: "" },
  ],
  cells: byType(() => []),
});
const config: PricingConfig = {
  version: "C1.P0",
  dishes: {},
  services: {},
  zones: {},
  discounts: [],
  tax: { enabled: false, rateBp: 0, pricesIncludeTax: false, label: { en: "GST", bn: "GST" } },
  catering: {
    itemSlabs: [],
    guestSlabs: [],
    types: byType(() => ({
      enabled: true,
      servingMode: "included" as const,
      cells: [],
      components: Object.fromEntries(
        COMPONENT_KEYS.map((k) => [k, { mode: "not_offered", rule: { type: "ON_REQUEST", sellingPaise: null } }]),
      ) as unknown as PricingConfig["catering"]["types"]["COMPLETE"]["components"],
    })),
  },
};
const box = (items: string, guests: string, kind = "Rate") =>
  screen.getByRole<HTMLInputElement>("textbox", { name: `${kind} for ${items}, ${guests}` });
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const show = () => renderWithIntl(<RatesForm values={values()} config={config} />);

describe("RupeeInput", () => {
  it("keeps an empty price empty, and only tidies what is typed", () => {
    function Harness() {
      const [value, set] = React.useState("");
      return <RupeeInput aria-label="Price" value={value} onValueChange={set} />;
    }
    return renderWithIntl(<Harness />).then(() => {
      const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Price" });
      fireEvent.blur(input);
      expect(input.value, "never 0 by itself").toBe("");
      type(input, "125000");
      fireEvent.blur(input);
      expect(input.value).toBe("1,25,000");
      type(input, "abc");
      fireEvent.blur(input);
      expect(input.value, "a mistake stays to be corrected").toBe("abc");
    });
  });
});

describe("SlabEditor (§9.2)", () => {
  function Harness({ onRows }: { onRows: (rows: SlabRow[]) => void }) {
    const [rows, set] = React.useState<SlabRow[]>(values().itemSlabs);
    onRows(rows);
    return <SlabEditor legend="Items" unit="items" value={rows} onValueChange={set} errorAt={() => undefined} />;
  }
  it("starts every range right after the one above, so gaps and overlaps cannot be typed", async () => {
    let rows: SlabRow[] = [];
    await renderWithIntl(<Harness onRows={(r) => (rows = r)} />);
    type(screen.getByRole("textbox", { name: "Range 1: from 1 up to how many items?" }), "8");
    expect(rows.map((r) => [r.min, r.max])).toEqual([["1", "8"], ["9", ""]]);
    await press("Add a range");
    type(screen.getByRole("textbox", { name: "Range 2: from 9 up to how many items?" }), "12");
    expect(rows.map((r) => [r.min, r.max])).toEqual([["1", "8"], ["9", "12"], ["13", ""]]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(3);
    await press("Remove range 3");
    expect(rows.map((r) => [r.min, r.max]), "the last range is always open").toEqual([["1", "8"], ["9", ""]]);
  });
});

describe("the rate table (§9.2)", () => {
  it("moves with Enter and the arrow keys and does not save by accident", async () => {
    await show();
    box("1–6 items", "1–99 guests").focus();
    fireEvent.keyDown(document.activeElement!, { key: "Enter" });
    expect(document.activeElement).toBe(box("7+ items", "1–99 guests"));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(box("7+ items", "100+ guests"));
    fireEvent.keyDown(document.activeElement!, { key: "Enter", shiftKey: true });
    expect(document.activeElement).toBe(box("1–6 items", "100+ guests"));
    expect(saved.calls).toEqual([]);
  });

  it("takes a block copied from a spreadsheet and leaves out what does not fit", async () => {
    await show();
    fireEvent.paste(box("1–6 items", "100+ guests"), { clipboardData: { getData: () => "300\t999\r\n280\t999\r\n" } });
    expect(box("1–6 items", "100+ guests").value).toBe("300");
    expect(box("7+ items", "100+ guests").value).toBe("280");
    expect(box("7+ items", "1–99 guests").value).toBe("");
  });

  it("changes all by a percentage, copies from another type, and keeps costs apart", async () => {
    await show();
    type(box("1–6 items", "1–99 guests"), "300");
    type(screen.getByRole("textbox", { name: "Change all rates here by %" }), "10");
    await press("Change");
    expect(box("1–6 items", "1–99 guests").value).toBe("330");
    expect(box("7+ items", "1–99 guests").value, "an empty rate stays empty").toBe("");
    fireEvent.click(screen.getByRole("radio", { name: "My costs" }));
    expect(box("1–6 items", "1–99 guests", "Your cost").value).toBe("");
  });

  it("shows on-request until there is a rate, then the engine's price, and saves everything together", async () => {
    await show();
    const trial = () => within(screen.getByRole("region", { name: "3. Try it" }));
    expect(trial().getAllByText(/Price on Request/).length).toBeGreaterThan(0);
    type(box("7+ items", "100+ guests"), "250");
    expect(trial().getAllByText(/25,000/).length, "10 items, 100 guests × ₹250").toBeGreaterThan(0);
    await press("Save as a new version");
    expect(saved.calls).toHaveLength(1);
    expect(saved.calls[0]).toMatchObject({
      version: 1,
      cells: { FOOD_ONLY: [{ itemSlabKey: "i2", guestSlabKey: "g2", price: "250", cost: "" }], COMPLETE: [] },
    });
  });

  it("drops the rates of a range that is taken away", async () => {
    saved.calls.length = 0;
    await show();
    type(box("7+ items", "100+ guests"), "250");
    type(box("any number of items", "100+ guests"), "200");
    fireEvent.click(within(screen.getByRole("group", { name: "Items on the menu" })).getByRole("button", { name: "Remove range 2" }));
    await press("Save as a new version");
    expect(saved.calls[0]).toMatchObject({ cells: { FOOD_ONLY: [{ itemSlabKey: ANY_ITEMS, price: "200" }] } });
  });

  it("does not save a rate that cannot be read, and says where it is", async () => {
    saved.calls.length = 0;
    await show();
    type(box("7+ items", "100+ guests"), "two hundred");
    await press("Save as a new version");
    expect(saved.calls).toEqual([]);
    expect(box("7+ items", "100+ guests").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/Look at the rates of: Food only/)).toBeTruthy();
  });
});
