import { describe, expect, it } from "vitest";
import { DECOR_AREAS } from "@/modules/themes/constants";
import { readReply } from "./reply";

/** AI-04: nothing from outside is trusted. Unknown services are left out; a price refuses the whole answer. */
const services = [
  { id: "a".repeat(24), slug: "mandap" },
  { id: "b".repeat(24), slug: "lights" },
];
const good = {
  name: "Evening of lamps",
  story: "Warm light and deep green.",
  palette: [{ name: "Green", hex: "#123d32" }],
  areas: DECOR_AREAS.map((area) => ({ area, text: `Something for the ${area}.` })),
  menuMood: "Slow and generous.",
  services: ["mandap"],
};
const read = (over: object, locale: "en" | "bn" = "en") => readReply(JSON.stringify({ ...good, ...over }), services, locale);

describe("an answer from outside", () => {
  it("becomes a look when it is what we asked for", () => {
    expect(read({})).toMatchObject({ name: "Evening of lamps", palette: [{ name: "Green", hex: "#123D32" }], serviceIds: ["a".repeat(24)] });
  });

  it("loses services that are not in our catalogue", () => {
    expect(read({ services: ["mandap", "elephant-ride", "mandap", "lights"] })?.serviceIds).toEqual(["a".repeat(24), "b".repeat(24)]);
    expect(read({ services: ["elephant-ride"] })?.serviceIds).toEqual([]);
  });

  it.each([
    ["a price field", { price: 50000 }],
    ["a price beside a service", { services: [{ name: "mandap", price: 100 }] }],
    ["a price in the story", { story: "All this for only ₹50,000." }],
    ["a price in an area", { areas: [{ area: "stage", text: "Flowers, about 20,000 rupees." }] }],
    ["an area we do not have", { areas: [{ area: "helipad", text: "Lights." }] }],
    ["an area twice", { areas: [{ area: "stage", text: "Lights." }, { area: "stage", text: "Flowers." }] }],
    ["a colour that is none", { palette: [{ name: "Green", hex: "green" }] }],
    ["no name", { name: "  " }],
    ["a far too long text", { story: "word ".repeat(400) }],
  ])("is refused with %s", (_, over) => {
    expect(read(over)).toBeNull();
  });

  it("is refused when it is no JSON or in the other language", () => {
    expect(readReply("Here is your idea!", services, "en")).toBeNull();
    expect(read({}, "bn")).toBeNull();
    expect(read({ story: "প্রদীপের আলো আর গাঢ় সবুজ।" }, "en")).toBeNull();
    expect(read({ story: "প্রদীপের আলো আর গাঢ় সবুজ।" }, "bn")).not.toBeNull();
  });

  it("carries no markup into the page", () => {
    expect(read({ name: "<b>Lamps</b>" })?.name).not.toContain("<");
  });
});
