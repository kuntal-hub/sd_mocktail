import { getEnv } from "@/lib/env";
import { CATERING_TYPES } from "@/core/pricing";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { ServicePricingRule } from "@/modules/catalog/model";
import { CateringConfigVersion } from "@/modules/catering/model";
import { countDraftPolicies } from "@/modules/content/queries";
import { listPublicGallery } from "@/modules/gallery/queries";
import { MenuItem } from "@/modules/food/model";
import { Package } from "@/modules/packages/model";
import { getBookingSettings, getBusinessProfile } from "./queries";

/** One line of the setup guide (ADM-06). `done` is always read from the real data, never ticked by hand. */
export interface SetupStep {
  key: string;
  title: string;
  description: string;
  /** a screen to do it on; without one it is done outside the panel */
  href?: string;
  done: boolean;
}

export async function getSetupSteps(ctx: BusinessContext): Promise<SetupStep[]> {
  const [profile, settings, draftPolicies, gallery, rates, servicePrice, dish, offered] = await Promise.all([
    getBusinessProfile(ctx),
    getBookingSettings(ctx),
    countDraftPolicies(ctx),
    listPublicGallery(ctx),
    scoped(CateringConfigVersion, ctx).findOne().sort({ versionNo: -1 }),
    scoped(ServicePricingRule, ctx).findOne({
      active: true,
      $or: [{ sellingPaise: { $ne: null } }, { "tiers.sellingPaise": { $ne: null } }],
    }),
    // The dishes of the sample menu do not count: a dish is the owner's own once it is added or saved.
    scoped(MenuItem, ctx).findOne({ $or: [{ version: { $gt: 0 } }, { createdBy: { $ne: null } }] }),
    scoped(Package, ctx).findOne({ status: "active" }),
  ]);
  const env = getEnv();
  return [
    {
      key: "profile",
      title: "Business profile",
      description: "Phone, email and address, so customers can reach you.",
      href: "/admin/business-profile",
      done: Boolean(profile.phone && profile.email && profile.addressEn),
    },
    {
      key: "upi",
      title: "UPI ID",
      description: "Where customers send their payments.",
      href: "/admin/business-profile#payments",
      done: Boolean(profile.upiId),
    },
    {
      key: "settings",
      title: "Booking settings",
      description: "Starting values are filled in. Check them and save once.",
      href: "/admin/settings",
      done: settings.version > 0,
    },
    {
      key: "policies",
      title: "Policies",
      description: "Terms, privacy and cancellation start as drafts, and the website says so. Read each one, change it and confirm it.",
      href: "/admin/business-profile/content",
      done: draftPolicies === 0,
    },
    {
      key: "photos",
      title: "Photos",
      description: "Add photos of your own events and publish the best ones.",
      href: "/admin/gallery",
      done: gallery.some((item) => !item.sample),
    },
    {
      key: "rates",
      title: "Plate rates",
      description: "What one plate costs, by menu size and guests. Without a rate customers see “Price on Request”.",
      href: "/admin/catering/pricing",
      done: Boolean(rates && CATERING_TYPES.some((type) => rates.types[type].cells.some((c) => c.sellingPaise !== null))),
    },
    {
      key: "service-prices",
      title: "Service prices",
      description: "Prices for stalls, decoration, photography and everything else you offer.",
      href: "/admin/pricing",
      done: Boolean(servicePrice),
    },
    {
      key: "dishes",
      title: "Dishes",
      description: "Check the starting dishes and add your own.",
      href: "/admin/catering/dishes",
      done: Boolean(dish),
    },
    {
      key: "packages",
      title: "Packages",
      description: "Give the Catering Base Package a price and put it on the website, or build your own.",
      href: "/admin/packages",
      done: Boolean(offered),
    },
    {
      key: "email",
      title: "Email account",
      description: "Until it is added to the .env file, sign-in codes and messages are not sent. See docs/SETUP.md.",
      done: env.email.provider !== "console",
    },
    {
      key: "storage",
      title: "File storage",
      description: "A live website needs Cloudinary keys in the .env file for photos and documents. See docs/SETUP.md.",
      done: env.storage.provider !== "local",
    },
  ];
}

