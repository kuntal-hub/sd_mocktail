import { Suspense } from "react";
import { SiteBrand, SiteBrandFallback } from "@/modules/business/components/site-brand";
import { DEFAULT_BUSINESS } from "@/modules/business/constants";

const BRAND = { surface: "light", size: 56, fallbackName: DEFAULT_BUSINESS.name.en, nameClassName: "sr-only" } as const;

/** The owner's own door: nothing on the public site links here (ACC-05). */
export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-forest px-4 py-10">
      <main id="main" className="surface-ivory w-full max-w-md rounded-panel p-6 sm:p-10">
        <div className="mb-6">
          <Suspense fallback={<SiteBrandFallback {...BRAND} />}>
            <SiteBrand {...BRAND} />
          </Suspense>
        </div>
        {children}
      </main>
    </div>
  );
}
