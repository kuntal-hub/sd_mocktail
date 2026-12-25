"use client";

import { DecisionButton } from "@/components/admin/decision-button";
import { voidExpenseAction } from "../../actions";

export function VoidExpense({ id, number, partners }: { id: string; number: string; partners: string[] }) {
  const names = new Intl.ListFormat("en-IN", { type: "conjunction" }).format(partners);
  return (
    <DecisionButton
      label="Void expense"
      title={`Void ${number}?`}
      description={`It no longer counts in any total, and it cannot be brought back. It stays on record with your reason.${names ? ` What was added to the balance of ${names} is taken back too.` : ""}`}
      reasonLabel="Why is it void?"
      done={`${number} is void.`}
      destructive
      action={(reason) => voidExpenseAction({ id, reason })}
    />
  );
}
