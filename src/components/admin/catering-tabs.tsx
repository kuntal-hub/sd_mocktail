import { ViewTabs } from "./view-tabs";

const TABS = [
  { key: "types", label: "What each type covers", href: "/admin/catering" },
  { key: "dishes", label: "Dishes", href: "/admin/catering/dishes" },
  { key: "categories", label: "Dish categories", href: "/admin/catering/dish-categories" },
];

/** The three pages of Catering Management. */
export const CateringTabs = ({ current }: { current: "types" | "dishes" | "categories" }) => (
  <ViewTabs label="Catering Management" current={current} tabs={TABS} />
);
