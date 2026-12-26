import { assertPaise, type Paise } from "./money";

export interface UpiRequest {
  /** the owner's UPI ID, e.g. name@okbank */
  id: string;
  name: string;
  amountPaise: Paise;
  /** the booking number, so the owner finds the payment in the bank statement */
  note: string;
}

/**
 * The standard `upi://pay` address (D-072): any UPI app opens it from a button or a QR code, with the
 * amount filled in. It asks for money and proves nothing: only the owner can say that it arrived.
 */
export function upiPayLink({ id, name, amountPaise, note }: UpiRequest): string {
  assertPaise(amountPaise);
  if (amountPaise <= 0) throw new RangeError("a payment needs an amount above zero");
  const amount = `${Math.floor(amountPaise / 100)}.${String(amountPaise % 100).padStart(2, "0")}`;
  // Some apps do not understand an escaped @ in the UPI ID.
  const pa = encodeURIComponent(id).replace("%40", "@");
  return `upi://pay?pa=${pa}&pn=${encodeURIComponent(name)}&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`;
}
