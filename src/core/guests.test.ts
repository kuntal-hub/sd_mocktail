import { describe, expect, it } from "vitest";
import { countStep, guestStatus, guestTotals, readGuestList, readGuestTable } from "./guests";

describe("a pasted list", () => {
  it("reads one guest from each line, in any order after the name", () => {
    const { guests, problems } = readGuestList("1. Mitra family, 98300 12345, Neighbours, 4\n\nশ্রীমতী অনিন্দিতা সেন\t৯৮৩০০১২৩৪৬\t২\n- Office; 12; Work");
    expect(problems).toEqual([]);
    expect(guests).toEqual([
      { name: "Mitra family", phone: "+919830012345", group: "Neighbours", invited: 4 },
      { name: "শ্রীমতী অনিন্দিতা সেন", phone: "+919830012346", group: "", invited: 2 },
      { name: "Office", phone: "", group: "Work", invited: 12 },
    ]);
  });
  it("names the lines it cannot read instead of guessing", () => {
    expect(readGuestList("A, 12345678\n, 98300 12345\nB, 98300").problems).toEqual([
      { line: 1, problem: "phone" },
      { line: 2, problem: "name" },
      { line: 3, problem: "phone" },
    ]);
  });
});

describe("a table", () => {
  const rows = (...lines: string[]) => lines.map((l, i) => ({ line: i + 1, cells: l.split(",") }));
  it("finds the columns by name in both languages", () => {
    expect(readGuestTable(rows("Phone,Name,People", "9830012345,Roy,3"))!.guests).toEqual([{ name: "Roy", phone: "+919830012345", group: "", invited: 3 }]);
    expect(readGuestTable(rows("নাম,দল", "সেন পরিবার,পাড়া"))!.guests).toEqual([{ name: "সেন পরিবার", phone: "", group: "পাড়া", invited: null }]);
  });
  it("needs a name column, and reports wrong cells", () => {
    expect(readGuestTable(rows("Who,Phone", "A,1"))).toBeNull();
    expect(readGuestTable(rows("Name,People", "Roy,many"))!.problems).toEqual([{ line: 2, problem: "people" }]);
  });
});

it("adds up who comes", () => {
  const yes = (count: number, food: "veg" | "any") => ({ attending: true, count, food });
  const totals = guestTotals([
    { invited: 4, reply: yes(3, "veg"), checkedInCount: 2 },
    { invited: null, reply: yes(2, "any"), checkedInCount: null },
    { invited: 5, reply: { attending: false, count: 0, food: "any" }, checkedInCount: null },
    { invited: 6, reply: null, checkedInCount: null },
  ]);
  expect(totals).toEqual({ rows: 4, invited: 16, confirmed: 5, declined: 1, waiting: 1, waitingPeople: 6, checkedIn: 2, food: { any: 2, veg: 3, nonveg: 0 } });
});

it("moves a status forward only by what really happened", () => {
  expect(guestStatus({ sharedAt: null, openedAt: null, reply: null })).toBe("not_shared");
  expect(guestStatus({ sharedAt: 1, openedAt: null, reply: null })).toBe("link_shared");
  expect(guestStatus({ sharedAt: 1, openedAt: 1, reply: null })).toBe("opened");
  expect(guestStatus({ sharedAt: null, openedAt: null, reply: { attending: false, count: 0 } })).toBe("responded");
});

it("never touches an agreed price by itself", () => {
  expect(countStep("draft", 90, 100)).toBe("update_draft");
  expect(countStep("asked", 90, 100)).toBe("tell_owner");
  expect(countStep("agreed", 90, 100)).toBe("ask_change");
  expect(countStep("over", 90, 100)).toBe("too_late");
  expect(countStep("draft", 0, 100)).toBe("same");
  expect(countStep("agreed", 100, 100)).toBe("same");
});