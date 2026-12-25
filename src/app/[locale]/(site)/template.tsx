import { PageTransition } from "@/components/motion/page-transition";

/** Remounts on every navigation, which starts the short page transition (MOT-01). */
export default function SiteTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
