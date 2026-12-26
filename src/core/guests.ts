import { normaliseIndianMobile } from "./phone";

/**
 * The guest list of an event (§14.6): what a reply says, what the numbers add up to, and how a pasted
 * list or a table is read. No database here; `parseCsv` of lib/csv.ts splits a file into cells.
 */
export const FOOD_WISHES = ["any", "veg", "nonveg"] as const;
export type FoodWish = (typeof FOOD_WISHES)[number];

/** Never "delivered": nobody can know that (§14.6). */
export const GUEST_STATUSES = ["not_shared", "link_shared", "opened", "responded"] as const;
export type GuestStatus = (typeof GUEST_STATUSES)[number];

/** Guests or families on one list. */
export const MAX_GUEST_ROWS = 1500;
/** People one reply can stand for when the host has not said how many are invited. */
export const MAX_PARTY = 20;
/** People the host can write behind one name, such as "Office colleagues". */
export const MAX_INVITED = 500;

export interface GuestReply {
  attending: boolean;
  /** people who come; 0 when nobody does */
  count: number;
}
interface GuestFacts {
  sharedAt: unknown;
  openedAt: unknown;
  reply: GuestReply | null;
}

export function guestStatus(guest: GuestFacts): GuestStatus {
  if (guest.reply) return "responded";
  if (guest.openedAt) return "opened";
  return guest.sharedAt ? "link_shared" : "not_shared";
}

export interface GuestTotals {
  /** names on the list */
  rows: number;
  /** people invited, counting a name without a number as one */
  invited: number;
  /** people who said they come: the confirmed guest count */
  confirmed: number;
  /** names that said no */
  declined: number;
  /** names without an answer */
  waiting: number;
  /** people behind the names without an answer */
  waitingPeople: number;
  checkedIn: number;
  food: Record<FoodWish, number>;
}

export function guestTotals(
  guests: readonly { invited: number | null; reply: (GuestReply & { food: FoodWish }) | null; checkedInCount: number | null }[],
): GuestTotals {
  const totals: GuestTotals = {
    rows: guests.length,
    invited: 0,
    confirmed: 0,
    declined: 0,
    waiting: 0,
    waitingPeople: 0,
    checkedIn: 0,
    food: { any: 0, veg: 0, nonveg: 0 },
  };
  for (const { invited, reply, checkedInCount } of guests) {
    totals.invited += invited ?? 1;
    totals.checkedIn += checkedInCount ?? 0;
    if (!reply) {
      totals.waiting += 1;
      totals.waitingPeople += invited ?? 1;
    } else if (reply.attending) {
      totals.confirmed += reply.count;
      totals.food[reply.food] += reply.count;
    } else totals.declined += 1;
  }
  return totals;
}

export interface NewGuest {
  name: string;
  phone: string;
  group: string;
  invited: number | null;
}
export interface GuestImport {
  guests: NewGuest[];
  /** lines that could not be read, counted from 1 */
  problems: { line: number; problem: "name" | "phone" | "people" }[];
}

/** Bengali digits are typed on many phones. */
const latinDigits = (text: string) => text.replace(/[\u09E6-\u09EF]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
const asPeople = (text: string): number | null => {
  const digits = latinDigits(text.trim());
  return /^\d{1,3}$/.test(digits) && Number(digits) >= 1 && Number(digits) <= MAX_INVITED ? Number(digits) : null;
};
/** Only digits, and not a number of people: a phone number, or a mistake in one. Never the name of a group. */
const looksLikePhone = (text: string) => /^[+\d][\d\s()-]*$/.test(latinDigits(text.trim()));

/**
 * One guest or family on each line: "Mitra family, 98300 12345, Neighbours, 4". Only the name is
 * needed. What follows may stand in any order, because a phone, a number and a word look different.
 */
export function readGuestList(text: string): GuestImport {
  const out: GuestImport = { guests: [], problems: [] };
  text.split(/\r\n?|\n/).forEach((raw, i) => {
    const line = raw.replace(/^\s*(?:[-*\u2022]|[\d\u09E6-\u09EF]{1,4}[.)])\s+/, "").trim();
    if (!line) return;
    const [name = "", ...rest] = line.split(/[,;\t|]/).map((part) => part.trim());
    if (!name) return void out.problems.push({ line: i + 1, problem: "name" });
    const guest: NewGuest = { name, phone: "", group: "", invited: null };
    for (const part of rest.filter(Boolean)) {
      const people = asPeople(part);
      if (people !== null) guest.invited = people;
      else if (looksLikePhone(part)) {
        const phone = normaliseIndianMobile(latinDigits(part));
        if (!phone) return void out.problems.push({ line: i + 1, problem: "phone" });
        guest.phone = phone;
      } else guest.group = part;
    }
    out.guests.push(guest);
  });
  return out;
}

/** Names a column may have, in both languages; the first one is written into the example file. */
export const GUEST_COLUMNS = {
  name: ["name", "guest", "guest name", "family", "নাম", "অতিথি"],
  phone: ["phone", "mobile", "phone number", "ফোন", "মোবাইল"],
  group: ["group", "দল", "গ্রুপ"],
  people: ["people", "guests", "number", "count", "invited", "কতজন", "সংখ্যা"],
} as const;

/** Reads the cells of a CSV file. Null when its first line has no column for the name. */
export function readGuestTable(rows: readonly { line: number; cells: readonly string[] }[]): GuestImport | null {
  const [head, ...body] = rows;
  if (!head) return null;
  const titles = head.cells.map((c) => c.trim().toLowerCase().normalize("NFC"));
  const at = (key: keyof typeof GUEST_COLUMNS) => titles.findIndex((t) => GUEST_COLUMNS[key].some((name) => name.normalize("NFC") === t));
  const columns = { name: at("name"), phone: at("phone"), group: at("group"), people: at("people") };
  if (columns.name < 0) return null;
  const out: GuestImport = { guests: [], problems: [] };
  for (const { line, cells } of body) {
    const cell = (i: number) => (i < 0 ? "" : (cells[i] ?? "").trim());
    const [name, phoneText, peopleText] = [cell(columns.name), cell(columns.phone).replace(/^'/, ""), cell(columns.people)];
    if (!name && !phoneText && !peopleText) continue;
    const phone = phoneText ? normaliseIndianMobile(latinDigits(phoneText)) : "";
    const invited = peopleText ? asPeople(peopleText) : null;
    if (!name) out.problems.push({ line, problem: "name" });
    else if (phone === null) out.problems.push({ line, problem: "phone" });
    else if (peopleText && invited === null) out.problems.push({ line, problem: "people" });
    else out.guests.push({ name, phone, group: cell(columns.group), invited });
  }
  return out;
}

/** What to do with the confirmed number (§14.6). A price that was agreed never changes from here. */
export type CountStep = "same" | "update_draft" | "tell_owner" | "ask_change" | "too_late";
export type EventStage = "draft" | "asked" | "agreed" | "running" | "over" | "cancelled";

export function countStep(stage: EventStage, confirmed: number, booked: number): CountStep {
  if (confirmed === 0 || confirmed === booked) return "same";
  if (stage === "draft") return "update_draft";
  if (stage === "asked") return "tell_owner";
  return stage === "agreed" ? "ask_change" : "too_late";
}