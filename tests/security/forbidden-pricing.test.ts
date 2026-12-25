import { beforeAll, describe, expect, it } from "vitest";
import { costOf } from "@/core/pricing/cost";
import { getPublicService, listPublicCategories, listPublicServices, listServiceReplacements } from "@/modules/catalog/queries";
import { getServiceRecord } from "@/modules/catalog/admin-queries";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { getCateringRatesForm, getCateringTypesForm, listPublicCateringTypes } from "@/modules/catering/queries";
import { cateringRatesInput, cateringTypesInput } from "@/modules/catering/schema";
import { saveCateringRates, saveCateringTypes } from "@/modules/catering/service";
import { getDishRecord } from "@/modules/food/admin-queries";
import { dishInput } from "@/modules/food/schema";
import { saveDish } from "@/modules/food/service";
import { getCostConfig, getPricingConfig, getPublicPricingConfig, listPublicZones } from "@/modules/pricing/queries";
import { zoneInput } from "@/modules/pricing/schema";
import { saveZone } from "@/modules/pricing/service";
import { forbiddenIn } from "../setup/forbidden";
import { dishId, fillCells, rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

/**
 * SEC-03, PRC-03: what browsers receive about prices never contains a cost. Every cost field that
 * exists is filled with its own planted amount first, so a renamed field would be found too.
 */
const COSTS = {
  cell: "7001.01",
  component: "7002.02",
  componentTier: "7003.03",
  counter: "7004.04",
  dish: "7005.05",
  service: "7006.06",
  vendor: "7007.07",
  serviceTier: "7008.08",
  zone: "7009.09",
};
const planted = Object.values(COSTS).map((c) => c.replace(".", ""));

let owner: TestOwner;
let mandap: string;
beforeAll(async () => {
  owner = await setupCatalogue();
  mandap = await serviceId("mandap");
  await saveCateringRates(owner, cateringRatesInput.parse(fillCells(await getCateringRatesForm(owner), "FOOD_ONLY", "500", COSTS.cell)));
  const types = await getCateringTypesForm(owner);
  types.types.FOOD_ONLY.components.serving_staff = {
    mode: "optional",
    rule: rule({ type: "PER_N_GUESTS", perNGuests: "10", price: "600", cost: COSTS.component }),
  };
  types.types.FOOD_ONLY.components.cleanup = {
    mode: "optional",
    rule: rule({ type: "GUEST_TIERS", tiers: [{ min: "1", max: "", price: "900", cost: COSTS.componentTier }] }),
  };
  await saveCateringTypes(owner, cateringTypesInput.parse(types));

  const fuchka = (await getDishRecord(owner, await dishId("fuchka")))!.form;
  await saveDish(owner, dishInput.parse({ ...fuchka, counterRule: rule({ type: "FIXED", price: "4000", cost: COSTS.counter }) }));
  const mutton = (await getDishRecord(owner, await dishId("mutton-kosha")))!.form;
  await saveDish(owner, dishInput.parse({ ...mutton, tier: "premium", surcharge: "60", cost: COSTS.dish }));

  await saveServicePrice(
    owner,
    servicePriceInput.parse(
      servicePrice(mandap, { rule: rule({ type: "FIXED", price: "20000", cost: COSTS.service }), vendorRate: COSTS.vendor, additional: "500" }),
    ),
  );
  await saveServicePrice(
    owner,
    servicePriceInput.parse(
      servicePrice(mandap, {
        kind: "other",
        nameEn: "By size",
        rule: rule({ type: "QUANTITY_TIERS", tiers: [{ min: "1", max: "", price: "100", cost: COSTS.serviceTier }] }),
      }),
    ),
  );
  await saveZone(
    owner,
    zoneInput.parse({
      id: "",
      version: 0,
      nameEn: "Kolkata",
      nameBn: "কলকাতা",
      localities: [],
      pinCodes: "700001",
      transport: rule({ type: "FIXED", price: "1500", cost: COSTS.zone }),
      showPublicly: true,
      active: true,
    }),
  );
});

describe("costs stay with the owner", () => {
  it("were really planted, each of them", async () => {
    const ownerSees = JSON.stringify([
      await getCostConfig(owner),
      await getServiceRecord(owner, mandap),
    ]).replaceAll(/[.,](?=\d)/g, "");
    // The cost configuration adds a service's own cost and its vendor's rate, so those two are in the record.
    for (const value of planted) expect(ownerSees, value).toContain(value);
  });

  it("are not in the configuration for browsers, by name or by value", async () => {
    for (const config of [await getPublicPricingConfig(owner), await getPricingConfig(owner)]) {
      expect(Object.keys(config.dishes).length).toBeGreaterThan(20);
      expect(config.services[mandap]!.rules).toHaveLength(2);
      expect(forbiddenIn(config, { planted })).toEqual([]);
      // The numbers as a browser receives them, also added together.
      expect(planted.filter((p) => JSON.stringify(config).includes(p))).toEqual([]);
      expect(JSON.stringify(config)).not.toContain("1401313");
    }
  });

  it("are not in anything else the public pages read", async () => {
    const received = [
      await listPublicCategories(owner),
      await listPublicServices(owner),
      await getPublicService(owner, "decoration", "mandap"),
      await listServiceReplacements(owner, [mandap]),
      await listPublicCateringTypes(owner),
      await listPublicZones(owner),
    ];
    expect(JSON.stringify(received)).toContain("2050000"); // the price itself did arrive
    expect(forbiddenIn(received, { planted })).toEqual([]);
    expect(JSON.stringify(received), "transport prices are not public").not.toContain("150000");
  });

  it("reach the server's own cost calculation", async () => {
    const result = costOf(await getCostConfig(owner), {
      guests: 100,
      today: "2026-06-01",
      services: [{ serviceId: mandap }],
    });
    expect(result).toMatchObject({ complete: true, knownPaise: 1_401_313 });
  });
});
