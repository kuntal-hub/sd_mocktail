import type { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fromRupees as rs } from "@/core/money";
import { Booking } from "@/modules/bookings/model";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { Package } from "@/modules/packages/model";
import { listPackageChoices, listPackageNames } from "@/modules/quotations/packages";
import { getMyQuotation, getQuotation, sellingByService } from "@/modules/quotations/queries";
import { quoteInput, type QuoteInput } from "@/modules/quotations/schema";
import { copyToBooking, saveDraft, sendDraft, startDraft } from "@/modules/quotations/service";
import { createOwner } from "@/modules/users/service";
import { clearAccounts } from "../setup/auth";
import { clearBookings, newCustomer, ownerCase, type TestCustomer } from "../setup/bookings";
import { forbiddenIn } from "../setup/forbidden";
import { formSections, offerPackage, plainDishes, setTestRates } from "../setup/packages";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

/*
 * "From a package" (QT-01, §9.6). The test rates make 10 dishes with everything ₹530 a plate for 300
 * guests and ₹550 for 80; the package costs ₹1,35,000 for 300 guests, with the mandap (₹20,000) in it.
 */
let owner: TestOwner;
let mandap: string;
let packageId: string;
let me: TestCustomer;

beforeAll(async () => {
  owner = await setupCatalogue();
  mandap = await serviceId("mandap");
  await setTestRates(owner);
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "20000" }), vendorRate: "12000" })));
  packageId = await offerPackage(owner, {
    nameEn: "Silver wedding",
    nameBn: "রুপোলি বিয়ে",
    guests: "300",
    minGuests: "100",
    basePrice: "135000",
    sections: formSections(await plainDishes(owner, 10)),
    services: [{ serviceId: mandap, ruleId: "", qty: "", required: true }],
  });
});
beforeEach(async () => {
  await clearAccounts();
  await clearBookings();
  owner = { ...owner, userId: await createOwner(owner, { name: "Owner", email: "owner@example.com", password: "owner password 1" }) };
  await Package.collection.updateOne({ slug: "silver-wedding" }, { $set: { basePricePaise: rs(135_000), status: "active", archivedAt: null } });
  me = await newCustomer(owner);
});

const start = (bookingId: string, id = packageId) => startDraft(owner, { bookingId, changeRequestId: "", packageId: id });
const open = async (id: string) => (await getQuotation(owner, id))!;
async function change(id: string, part: Partial<QuoteInput>) {
  const row = await open(id);
  await saveDraft(owner, { revisionId: id, version: row.version, input: { ...row.input, ...part } });
  return open(id);
}
const amounts = (row: Awaited<ReturnType<typeof open>>) => row.preview!.lines.map((l) => [l.label, l.amountPaise]);

describe("a quotation from a package", () => {
  it("starts with everything in the package, for the guests of this event", async () => {
    const id = await start(await ownerCase(owner, me));
    const row = await open(id);
    expect(row.input).toMatchObject({ packageId, guests: 80, cateringType: "COMPLETE", services: [{ serviceId: mandap }] });
    expect(row.input.menu).toHaveLength(10);
    expect(amounts(row)).toEqual([
      ["Silver wedding", rs(135_000)],
      ["Change in number of guests", rs(-115_000)],
    ]);
    expect(row.preview).toMatchObject({ ready: true, totals: { totalPaise: rs(20_000) } });
    expect(row.preview!.lines[1], "no cost of zero that looks like pure profit").toMatchObject({ costInPackage: true, costPaise: null, marginPaise: null });
  });

  it("costs its base price unchanged, and follows every change, also past a customer's limits", async () => {
    const id = await start(await ownerCase(owner, me));
    const whole = await change(id, { guests: 300 });
    expect(amounts(whole)).toEqual([["Silver wedding", rs(135_000)]]);
    // The mandap costs ₹12,000; what the food costs is not known, so the margin is only "at most".
    expect(whole.preview!.lines[0]).toMatchObject({ costPaise: null });
    expect(whole.preview!.costsComplete).toBe(false);
    // A customer cannot take a required service out. The owner can, and the price goes down with it.
    const without = await change(id, { services: [] });
    expect(amounts(without)).toEqual([
      ["Silver wedding", rs(135_000)],
      ["Removed service: Mandap", rs(-20_000)],
    ]);
    expect(without.preview).toMatchObject({ ready: true, issues: [] });
  });

  it("tells the customer the package, what is in it and what was changed, and nothing private", async () => {
    const booking = await ownerCase(owner, me);
    const id = await start(booking);
    const row = await change(id, { guests: 300 });
    await sendDraft(owner, { revisionId: id, version: row.version, expectedTotalPaise: rs(135_000) });
    const seen = (await getMyQuotation(me, booking))!;
    const { document } = seen.quotation;
    expect(document.lines).toEqual([
      { id: "package_base", group: "package", label: { en: "Silver wedding", bn: "রুপোলি বিয়ে" }, qty: null, unitPaise: null, amountPaise: rs(135_000) },
    ]);
    expect(document.packageServices).toEqual([expect.objectContaining({ en: "Mandap" })]);
    expect(document.catering).toMatchObject({ itemCount: 10, perPlatePaise: null });
    expect(forbiddenIn(seen)).toEqual([]);
    expect(await sellingByService(owner, booking)).toEqual({ paise: {}, inPackage: ["catering", "decoration"] });

    // What was sent stays when the package changes; the next draft is priced with the package of today.
    await Package.collection.updateOne({ slug: "silver-wedding" }, { $set: { basePricePaise: rs(150_000) } });
    expect((await getMyQuotation(me, booking))!.quotation.document.totals.totalPaise).toBe(rs(135_000));
    const next = await startDraft(owner, { bookingId: booking, changeRequestId: "" });
    expect((await open(next)).preview!.totals!.totalPaise).toBe(rs(150_000));
  });

  it("cannot be sent while the package has no price, until the owner gives one", async () => {
    await Package.collection.updateOne({ slug: "silver-wedding" }, { $set: { basePricePaise: null } });
    const id = await start(await ownerCase(owner, me));
    const row = await change(id, { guests: 300 });
    expect(row.preview).toMatchObject({ ready: false, missing: ["package_base"] });
    await expect(sendDraft(owner, { revisionId: id, version: row.version, expectedTotalPaise: 0 })).rejects.toMatchObject({ code: "PRICE_MISSING" });
    const own = await change(id, { overrides: [{ lineId: "package_base", amountPaise: rs(120_000), note: "Agreed by phone" }] });
    expect(own.preview).toMatchObject({ ready: true, totals: { totalPaise: rs(120_000) } });
  });

  it("never replaces a draft by another start, and still works when the package has left the website", async () => {
    const booking = await ownerCase(owner, me);
    const plain = await startDraft(owner, { bookingId: booking, changeRequestId: "" });
    await expect(start(booking)).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    const [set] = await listPackageChoices(owner);
    await change(plain, { packageId, ...set!.set });
    expect(await start(booking), "the same package again").toBe(plain);

    await Package.collection.updateOne({ slug: "silver-wedding" }, { $set: { status: "archived", archivedAt: new Date() } });
    expect(await listPackageNames(owner)).toEqual([]);
    expect(await listPackageChoices(owner, packageId)).toHaveLength(1);
    const other = await ownerCase(owner, await newCustomer(owner));
    const copy = await open(await copyToBooking(owner, { revisionId: plain, bookingId: other }));
    expect(copy).toMatchObject({ input: { packageId }, preview: { ready: true } });
  });

  it("refuses a package that does not exist, and a package without catering", async () => {
    const booking = await ownerCase(owner, me);
    await expect(start(booking, "0123456789abcdef01234567")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await Booking.findById(booking).lean<{ _id: Types.ObjectId; status: string }>())!.status).toBe("UNDER_REVIEW");
    const { input } = await open(await start(booking));
    expect(quoteInput.safeParse({ ...input, cateringType: "", menu: [] }).error?.issues[0]?.path).toEqual(["cateringType"]);
    expect(quoteInput.parse({ ...input, packageId: undefined }).packageId, "a draft from before packages").toBe("");
  });
});
