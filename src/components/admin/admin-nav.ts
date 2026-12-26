/**
 * The owner panel's 8 groups and 30 items (§15.1). An item without `href` is not built yet: it is
 * shown as "Soon" and is not a link (HON-05). Each phase fills in its own hrefs.
 */
export interface AdminItem {
  label: string;
  href?: string;
}
export interface AdminGroup {
  label: string;
  items: AdminItem[];
}

export const ADMIN_GROUPS: AdminGroup[] = [
  { label: "Overview", items: [{ label: "Dashboard", href: "/admin" }] },
  {
    label: "Sales",
    items: [
      { label: "Enquiries", href: "/admin/enquiries" },
      { label: "Quotations", href: "/admin/quotations" },
      { label: "Bookings", href: "/admin/bookings" },
      { label: "Vendor Assignments", href: "/admin/assignments" },
      { label: "Customers", href: "/admin/customers" },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { label: "Services", href: "/admin/services" },
      { label: "Service Categories", href: "/admin/service-categories" },
      { label: "Packages", href: "/admin/packages" },
      { label: "Package Builder", href: "/admin/packages/new" },
      { label: "Menu Builder", href: "/admin/menus" },
    ],
  },
  {
    label: "Pricing",
    items: [
      { label: "Pricing Management", href: "/admin/pricing" },
      { label: "Catering Management", href: "/admin/catering" },
      { label: "Catering Pricing Manager", href: "/admin/catering/pricing" },
    ],
  },
  {
    label: "Vendors",
    items: [{ label: "Vendors", href: "/admin/vendors" }, { label: "Featured Vendors", href: "/admin/vendors/featured" }, { label: "Commissions & Vendor Costs", href: "/admin/commissions" }],
  },
  {
    label: "Money",
    items: [
      { label: "Payments", href: "/admin/payments" },
      { label: "Expenses", href: "/admin/expenses" },
      { label: "Partnership Financial Reports", href: "/admin/partners" },
      { label: "Profit & Loss", href: "/admin/profit-loss" },
      { label: "Reports", href: "/admin/reports" },
    ],
  },
  {
    label: "Marketing",
    items: [
      { label: "Gallery", href: "/admin/gallery" },
      { label: "Reviews", href: "/admin/reviews" },
      { label: "Referrals", href: "/admin/referrals" },
      { label: "Notifications", href: "/admin/notifications" },
    ],
  },
  {
    label: "System",
    items: [
      { label: "Settings", href: "/admin/settings" },
      { label: "Business Profile", href: "/admin/business-profile" },
      { label: "Security & Permissions", href: "/admin/security" },
      { label: "Backup & Export", href: "/admin/backup" },
    ],
  },
];
