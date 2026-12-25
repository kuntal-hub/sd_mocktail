import type { LocalDate } from "../dates";
import { type Paise, sum } from "../money";
import type { CommissionMoney, CustomerMoney, VendorMoney } from "./booking";
import type { ExpenseMoney } from "./expenses";
import type { PartnerEntry } from "./partners";
import { inPeriod, type Period } from "./periods";

/**
 * Cash flow (§16.2): money that really moved in or out of the business, on the day it moved. It is
 * separate from profit. Partner money has its own lines and subtotal (PTR-05).
 */
export interface CashSources {
  payments: readonly CustomerMoney[];
  vendorPayments: readonly VendorMoney[];
  expenses: readonly ExpenseMoney[];
  commissions: readonly CommissionMoney[];
  partners: readonly PartnerEntry[];
}

export interface CashFlow {
  customersInPaise: Paise;
  refundsOutPaise: Paise;
  /** Payments to vendors less what vendors gave back. */
  vendorsOutPaise: Paise;
  expensesOutPaise: Paise;
  commissionsInPaise: Paise;
  commissionsOutPaise: Paise;
  /** Money from running the business. */
  businessNetPaise: Paise;
  partnersInPaise: Paise;
  partnersOutPaise: Paise;
  netPaise: Paise;
}

export function cashFlow(sources: CashSources, period: Period): CashFlow {
  const total = <Row extends { amountPaise: Paise }>(rows: readonly Row[], dateOf: (row: Row) => LocalDate | null) =>
    sum(
      rows.flatMap((row) => {
        const date = dateOf(row);
        return date !== null && inPeriod(date, period) ? [row.amountPaise] : [];
      }),
    );
  const onDate = (row: { date: LocalDate }) => row.date;

  const verified = sources.payments.filter((p) => p.status === "verified");
  const toVendors = sources.vendorPayments.filter((p) => p.status === "recorded");
  const paidCommissions = sources.commissions.filter((c) => c.status === "paid");
  // A bill a partner paid from their own pocket moved no business money; paying the partner back does.
  const bills = sources.expenses
    .filter((e) => e.status === "active")
    .flatMap((e) => e.payments.filter((p) => !p.byPartner));
  const partnerCash = sources.partners.filter(
    (e) => e.status === "active" && (e.type === "contribution" || e.type === "withdrawal" || e.type === "settlement"),
  );

  const customersInPaise = total(verified.filter((p) => p.type === "payment"), onDate);
  const refundsOutPaise = total(verified.filter((p) => p.type === "refund"), onDate);
  const vendorsOutPaise = sum([
    total(toVendors.filter((p) => p.type === "payment"), onDate),
    -total(toVendors.filter((p) => p.type === "return"), onDate),
  ]);
  const expensesOutPaise = total(bills, onDate);
  const commissionsInPaise = total(paidCommissions.filter((c) => c.direction === "receivable"), (c) => c.paidOn);
  const commissionsOutPaise = total(paidCommissions.filter((c) => c.direction === "payable"), (c) => c.paidOn);
  const partnersInPaise = total(partnerCash.filter((e) => e.direction === "in"), onDate);
  const partnersOutPaise = total(partnerCash.filter((e) => e.direction === "out"), onDate);
  const businessNetPaise = sum([
    customersInPaise,
    -refundsOutPaise,
    -vendorsOutPaise,
    -expensesOutPaise,
    commissionsInPaise,
    -commissionsOutPaise,
  ]);
  return {
    customersInPaise,
    refundsOutPaise,
    vendorsOutPaise,
    expensesOutPaise,
    commissionsInPaise,
    commissionsOutPaise,
    businessNetPaise,
    partnersInPaise,
    partnersOutPaise,
    netPaise: sum([businessNetPaise, partnersInPaise, -partnersOutPaise]),
  };
}
