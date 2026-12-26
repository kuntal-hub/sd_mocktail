"use server";

import { Types } from "mongoose";
import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { requireCustomer, requireOwner } from "@/lib/auth/guards";
import { changed } from "@/lib/site-cache";
import {
  deleteCustomerAccount,
  requestAccountDeletion,
  saveCustomerByOwner,
  setCustomerBlockedByOwner,
  updateOwnCustomerDetails,
} from "@/modules/users/service";
import { addressForm, blockForm, customerDetails, customerRecord, emailChoices } from "./schema";
import { removeCustomerAddress, saveCustomerAddress, setCustomerEmailChoices } from "./service";

/** The customer's own account page (CUS-03). Every action works on the signed-in customer only. */
async function own<T>(work: (self: Awaited<ReturnType<typeof requireCustomer>>) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireCustomer()));
  if (result.ok) refresh();
  return result;
}

export async function updateDetailsAction(input: unknown): Promise<Result<"en" | "bn">> {
  return own(async (self) => {
    const data = customerDetails.parse(input);
    await updateOwnCustomerDetails(self, data);
    return data.locale;
  });
}

export async function saveAddressAction(input: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await saveCustomerAddress(self, self.customerId, addressForm.parse(input));
    return null;
  });
}

export async function removeAddressAction(id: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await removeCustomerAddress(self, self.customerId, objectIdString.parse(id));
    return null;
  });
}

export async function saveEmailChoicesAction(input: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await setCustomerEmailChoices(self, self.customerId, emailChoices.parse(input));
    return null;
  });
}

export async function requestDeletionAction(requested: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await requestAccountDeletion(self, requested === true);
    return null;
  });
}

// ---------------------------------------------------------------------------------------------
// The owner (ADM-02.a)
// ---------------------------------------------------------------------------------------------

async function asOwner<T>(work: (owner: Awaited<ReturnType<typeof requireOwner>>) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireOwner()));
  if (result.ok) refresh();
  return result;
}
const idOf = (value: unknown) => new Types.ObjectId(objectIdString.parse(value));

/** Returns the id, so a new customer's page can be opened. */
export async function saveCustomerAction(input: unknown): Promise<Result<string>> {
  return asOwner((owner) => saveCustomerByOwner(owner, customerRecord.parse(input)));
}

export async function blockCustomerAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    const { id, reason } = blockForm.parse(input);
    await setCustomerBlockedByOwner(owner, new Types.ObjectId(id), reason);
    return null;
  });
}

export async function unblockCustomerAction(id: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await setCustomerBlockedByOwner(owner, idOf(id), null);
    return null;
  });
}

export async function removePersonalDetailsAction(id: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await deleteCustomerAccount(owner, idOf(id));
    changed("reviews");
    return null;
  });
}
