import { ViewTabs } from "./view-tabs";

const TABS = [
  { key: "details", label: "Your details", href: "/admin/business-profile" },
  { key: "content", label: "Website texts", href: "/admin/business-profile/content" },
  { key: "themes", label: "Themes", href: "/admin/business-profile/themes" },
] as const;

/** Business Profile has three parts: the business itself, the website's words, and the theme collections. */
export function BusinessTabs({ current }: { current: (typeof TABS)[number]["key"] }) {
  return <ViewTabs label="Business profile" current={current} tabs={[...TABS]} />;
}
