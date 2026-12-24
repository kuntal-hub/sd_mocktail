import { getEnv } from "@/lib/env";
import type { BusinessContext } from "@/lib/db/scoped";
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
  const [profile, settings] = await Promise.all([getBusinessProfile(ctx), getBookingSettings(ctx)]);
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

/** Steps whose screens are not built yet; listed so the owner knows what is coming. */
export const LATER_STEPS = ["Rates", "Dishes", "Packages", "Photos", "Policies"] as const;
