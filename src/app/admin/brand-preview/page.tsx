import type { Metadata } from "next";
import Image from "next/image";
import { LogoLockup } from "@/components/brand/logo/logo-lockup";
import { LogoMark } from "@/components/brand/logo/logo-mark";
import { LOGO_OPTIONS, type LogoOption, MARKS } from "@/components/brand/logo/marks";
import { DEFAULT_LOGO_OPTION } from "@/config/brand";

export const metadata: Metadata = { title: "Brand preview" };

const NAME = "SD Mocktail & Event Management";
const SMALL_SIZES = [64, 48, 32, 24, 16];

/**
 * Logo options for the owner to choose from (LOGO-05). Development only until Phase 2 adds owner
 * sign-in: the proxy answers 404 here when APP_ENV=production (D-045, D-084).
 */
export default function BrandPreviewPage() {
  return (
    <main id="main" className="mx-auto flex max-w-panel flex-col gap-16 px-4 py-12 md:px-6">
      <header className="flex max-w-measure flex-col gap-3">
        <h1 className="font-display text-display text-forest">Brand preview</h1>
        <p className="text-lead">
          Three original logo options. Option {DEFAULT_LOGO_OPTION} is used across the site. Changing it is
          part of Business Profile, added in Phase 2.
        </p>
      </header>
      {LOGO_OPTIONS.map((option) => (
        <OptionSection key={option} option={option} />
      ))}
    </main>
  );
}

function OptionSection({ option }: { option: LogoOption }) {
  const mark = MARKS[option];
  return (
    <section aria-labelledby={`option-${option}`} className="flex flex-col gap-6">
      <div className="flex max-w-measure flex-col gap-1">
        <h2 id={`option-${option}`} className="font-display text-h2 text-forest">
          Option {option}: {mark.name}
          {option === DEFAULT_LOGO_OPTION ? <span className="ml-3 align-middle font-sans text-small text-gold-ink">(in use)</span> : null}
        </h2>
        <p className="text-charcoal-muted">{mark.concept}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <figure className="flex flex-col gap-3 rounded-panel border border-line bg-ivory p-6 sm:p-8">
          <LogoLockup option={option} surface="light" label={NAME} className="w-full max-w-xl" />
          <figcaption className="text-small text-charcoal-muted">Full lockup on ivory</figcaption>
        </figure>
        <figure className="surface-forest flex flex-col gap-3 rounded-panel p-6 sm:p-8">
          <LogoLockup option={option} surface="dark" label={NAME} className="w-full max-w-xl" />
          <figcaption className="text-small text-ivory/80">Full lockup on forest</figcaption>
        </figure>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <figure className="flex flex-col gap-3 rounded-panel border border-line bg-white p-6">
          <div className="flex flex-wrap items-end gap-5">
            {SMALL_SIZES.map((size) => (
              <LogoMark key={size} option={option} surface="light" label={`${size} px`} className="shrink-0" size={size} />
            ))}
          </div>
          <figcaption className="text-small text-charcoal-muted">Mark at 64, 48, 32, 24 and 16 px</figcaption>
        </figure>
        <figure className="surface-forest flex flex-col gap-3 rounded-panel p-6">
          <div className="flex flex-wrap items-end gap-5">
            {SMALL_SIZES.map((size) => (
              <LogoMark key={size} option={option} surface="dark" label={`${size} px`} className="shrink-0" size={size} />
            ))}
          </div>
          <figcaption className="text-small text-ivory/80">Mark on forest</figcaption>
        </figure>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <figure className="flex flex-col gap-3 rounded-panel border border-line bg-ivory p-6 text-forest">
          <LogoLockup option={option} mono label={NAME} className="w-full" />
          <figcaption className="text-small text-charcoal-muted">One colour, forest</figcaption>
        </figure>
        <figure className="surface-forest flex flex-col gap-3 rounded-panel p-6 text-ivory">
          <LogoLockup option={option} mono surface="dark" label={NAME} className="w-full" />
          <figcaption className="text-small text-ivory/80">One colour, ivory</figcaption>
        </figure>
        <figure className="flex flex-col gap-3 rounded-panel border border-line bg-white p-6">
          <div className="flex items-end gap-4">
            <Image src={`/brand/option-${option}/icon-192.png`} alt="App icon" width={96} height={96} className="rounded-panel" />
            <Image src={`/brand/option-${option}/icon-maskable-512.png`} alt="Maskable app icon" width={64} height={64} className="rounded-full" />
            <Image src={`/brand/option-${option}/icon.svg`} alt="Browser tab icon" width={32} height={32} unoptimized />
          </div>
          <figcaption className="text-small text-charcoal-muted">App icon, maskable icon, tab icon</figcaption>
        </figure>
        <figure className="flex flex-col gap-3 rounded-panel border border-line bg-white p-6">
          <Image
            src={`/brand/option-${option}/share-image.png`}
            alt="Image shown when a link is shared"
            width={1200}
            height={630}
            className="h-auto w-full rounded-crisp"
          />
          <figcaption className="text-small text-charcoal-muted">Link share image (1200 × 630)</figcaption>
        </figure>
      </div>
    </section>
  );
}
