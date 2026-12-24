import "server-only";
import { headers } from "next/headers";
import { notFound as notFoundPage, redirect } from "next/navigation";
import { isAppError } from "@/core/errors";
import {
  type CustomerActor,
  type OwnerActor,
  requireCustomer,
  requireOwner,
  requireVendor,
  type VendorActor,
} from "./guards";
import { PATH_HEADER, signInPathFor } from "./paths";

/**
 * Guards for pages: without a session, go to the right sign-in page and come back afterwards; with
 * the wrong role, the ordinary "not found" page (SEC-02). Every panel page calls one of these itself,
 * because a layout does not run again when someone moves between its pages (SEC-01).
 * The page shell has already been sent by then, so the refusal is a normal response with the "not
 * found" content and noindex, not a 404 status. Actions and API routes do answer with real statuses (D-094).
 */
async function guardPage<T>(guard: Promise<T>, home: string): Promise<T> {
  try {
    return await guard;
  } catch (error) {
    if (!isAppError(error)) throw error;
    if (error.code !== "UNAUTHENTICATED") notFoundPage();
    const path = (await headers()).get(PATH_HEADER) ?? home;
    redirect(signInPathFor(path) ?? home);
  }
}

export const customerPage = (): Promise<CustomerActor> => guardPage(requireCustomer(), "/en/login");

export const vendorPage = (options: { anyStatus?: boolean } = {}): Promise<VendorActor> =>
  guardPage(requireVendor(options), "/en/vendor-login");

export const ownerPage = (): Promise<OwnerActor> => guardPage(requireOwner(), "/admin/sign-in");
