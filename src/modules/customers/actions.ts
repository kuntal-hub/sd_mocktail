"use server";

import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { requireCustomer } from "@/lib/auth/guards";
import { requestAccountDeletion, updateOwnCustomerDetails } from "@/modules/users/service";
import { addressForm, customerDetails, emailChoices } from "./schema";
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
