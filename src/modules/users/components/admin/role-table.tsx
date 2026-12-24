import { CheckIcon } from "lucide-react";
import { hasPermission, type Permission, PERMISSIONS, ROLES, type Role } from "@/core/permissions";

/** Every permission needs a plain description here, or the type check fails. */
const WORDS: Record<Permission, string> = {
  "event.own.manage": "Plan their own events",
  "booking.own.read": "See their own bookings",
  "booking.own.request_change": "Ask for a change to their own booking",
  "quotation.own.respond": "Accept or decline their own quotations",
  "payment.own.submit": "Send details of their own payment",
  "review.own.write": "Write a review of their own event",
  "family.own.invite": "Invite family to their own event",
  "vendor.profile.own.manage": "Change their own vendor profile and documents",
  "assignment.own.respond": "Accept or decline work given to them",
  "assignment.own.track": "Report progress on work given to them",
  "vendor_payment.own.read": "See what they were paid",
  "admin.access": "Open the owner panel",
  "catalog.manage": "Services, menus and packages",
  "pricing.manage": "Prices and rates",
  "booking.manage": "All bookings",
  "quotation.manage": "All quotations",
  "payment.verify": "Confirm payments",
  "payment.void": "Cancel a payment entry",
  "refund.manage": "Refunds",
  "expense.manage": "Expenses",
  "vendor.manage": "All vendors",
  "customer.manage": "All customers",
  "finance.read": "Costs, profit and reports",
  "partner.manage": "Partner shares",
  "content.manage": "Website text and photos",
  "settings.manage": "Business profile and settings",
  "export.run": "Download data",
  "audit.read": "Sign-in history and change log",
};
const ROLE_NAMES: Record<Role, string> = { customer: "Customer", vendor: "Vendor", owner: "Owner" };

/** Read only: roles are fixed in core/permissions.ts, which is also what the server checks. */
export function RoleTable() {
  return (
    <table className="w-full border-separate border-spacing-0 rounded-panel border border-line bg-white">
      <caption className="sr-only">What each role can do</caption>
      <thead>
        <tr>
          <th scope="col" className="border-b border-line p-3 text-start font-medium">
            Can do
          </th>
          {ROLES.map((role) => (
            <th key={role} scope="col" className="border-b border-line px-1 py-3 text-center text-small font-medium sm:px-3">
              {ROLE_NAMES[role]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {PERMISSIONS.map((permission) => (
          <tr key={permission} className="[&:last-child>*]:border-b-0">
            <th scope="row" className="border-b border-line p-3 text-start font-normal">
              {WORDS[permission]}
            </th>
            {ROLES.map((role) => (
              <td key={role} className="border-b border-line px-1 py-3 text-center sm:px-3">
                {hasPermission(role, permission) ? (
                  <>
                    <CheckIcon aria-hidden className="mx-auto size-5 text-forest" />
                    <span className="sr-only">Yes</span>
                  </>
                ) : (
                  <span className="sr-only">No</span>
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
