import type { Metadata } from "next";
import { Figures } from "@/components/admin/figures";
import type { Period, ProfitView } from "@/core/finance";
import { ownerPage } from "@/lib/auth/page-guards";
import type { BusinessContext } from "@/lib/db/scoped";
import { ReportView } from "@/modules/reports/components/admin/report-view";
import { centralFigures } from "@/modules/reports/reports";

export const metadata: Metadata = { title: "Profit & Loss" };
export const instant = false;

export default async function ProfitLossPage({ searchParams }: PageProps<"/admin/profit-loss">) {
  const owner = await ownerPage();
  return (
    <ReportView owner={owner} reportKey="profit-loss" query={await searchParams}>
      {(period, view) => <CentralFigures owner={owner} period={period} view={view} />}
    </ReportView>
  );
}

/** FIN-01: the eight figures the client asked for, for the same days as the statement under them. */
async function CentralFigures({ owner, period, view }: { owner: BusinessContext; period: Period; view: ProfitView }) {
  const f = await centralFigures(owner, period, view);
  return (
    <Figures
      className="mb-8 xl:grid-cols-4"
      items={[
        { figure: "revenue", amountPaise: f.revenuePaise },
        { figure: "vendorCost", amountPaise: f.vendorCostPaise },
        { figure: "grossMargin", amountPaise: f.grossMarginPaise },
        { figure: "expensesTotal", amountPaise: f.expensesPaise },
        { figure: "netProfit", amountPaise: f.netProfitPaise },
        { figure: "vendorPayments", amountPaise: f.vendorPaymentsPaise },
        { figure: "customerDue", amountPaise: f.customerDuePaise },
        { figure: "vendorDue", amountPaise: f.vendorDuePaise },
      ]}
    />
  );
}
