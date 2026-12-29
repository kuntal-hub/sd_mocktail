"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { PriceDisplay } from "@/components/ui/price/price-display";
import { Link } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import type { PricingConfig } from "@/core/pricing";
import { formatINR } from "@/core/money";
import type { PlateDish } from "@/modules/enquiries/plate";
import type { pricePlate } from "@/modules/menus/plate-price";
import { totalView } from "@/modules/pricing/view";
import { ThaliView } from "./thali-view";

/** Rounded: browsers and the server differ in the last digits, and React would report a mismatch. */
const cos = (a: number) => Math.round(Math.cos(a) * 1000) / 1000;
const sin = (a: number) => Math.round(Math.sin(a) * 1000) / 1000;

/** On the thali from the start, so it is clear what a tap does. The visitor can take everything off. */
const FIRST: PlateDish[] = ["rice", "kosha", "chana", "rosogolla"];
const GROUPS = ["start", "main", "sweet"] as const;
const GUESTS = [50, 100, 200, 300, 500, 800] as const;

export interface PlateItem {
  key: PlateDish;
  group: (typeof GROUPS)[number];
  /** the dish in the catalogue */
  id: string;
  slug: string;
  name: string;
}

/**
 * Build your plate (LP-04): tapping a dish sets it on the thali and the pricing engine says what that
 * menu costs. The engine is fetched when a visitor first turns to the thali. The choice goes on to the
 * Menu Builder, or into the quote form.
 */
export function Plate({ dishes, config, typeName }: { dishes: PlateItem[]; config: PricingConfig; typeName: string }) {
  const t = useTranslations("site.home.plate");
  const [chosen, setChosen] = React.useState<PlateDish[]>(() => FIRST.filter((key) => dishes.some((d) => d.key === key)));
  const [guests, setGuests] = React.useState<number>(100);
  const [engine, setEngine] = React.useState<{ pricePlate: typeof pricePlate } | null>(null);
  const asked = React.useRef(false);
  const wake = () => {
    if (asked.current) return;
    asked.current = true;
    import("@/modules/menus/plate-price").then(setEngine, () => {
      asked.current = false; // no connection: the next tap tries again
    });
  };
  const toggle = (key: PlateDish) => {
    wake();
    setChosen((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key]));
  };
  const names = React.useMemo(() => dishes.map((d) => d.key), [dishes]);
  const onPlate = chosen.flatMap((key) => dishes.find((d) => d.key === key) ?? []);
  const result = engine && onPlate.length > 0 ? engine.pricePlate(config, onPlate.map((d) => d.id), guests) : null;
  return (
    <div className="mt-8 grid items-center gap-8 lg:mt-12 lg:grid-cols-[6fr_6fr] lg:gap-16" onPointerEnter={wake} onFocus={wake}>
      {/* On a narrow screen the plate stays in sight while the dishes under it are chosen. */}
      <ThaliView chosen={chosen} dishes={names}>
        <Thali chosen={chosen} />
      </ThaliView>
      <div>
        {GROUPS.filter((group) => dishes.some((d) => d.group === group)).map((group) => (
          <div key={group} role="group" aria-labelledby={`plate-${group}`} className="mb-6">
            <h3 id={`plate-${group}`} className="font-medium text-charcoal-muted">
              {t(`groups.${group}`)}
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {dishes.filter((d) => d.group === group).map((d) => (
                <button
                  key={d.key}
                  type="button"
                  aria-pressed={chosen.includes(d.key)}
                  onClick={() => toggle(d.key)}
                  className="inline-flex min-h-11 items-center rounded-pill border border-line-strong bg-white px-4 transition-colors duration-(--dur-fast) hover:border-forest aria-pressed:border-forest aria-pressed:bg-forest aria-pressed:text-ivory"
                >
                  {d.name}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="border-t border-line pt-5">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <p aria-live="polite" className="font-display text-h4 text-forest">
              {onPlate.length === 0 ? t("empty") : t("count", { count: onPlate.length })}
            </p>
            <div className="flex items-center gap-3">
              <label htmlFor="plate-guests" className="font-medium">
                {t("guests")}
              </label>
              <select
                id="plate-guests"
                value={guests}
                onChange={(e) => {
                  wake();
                  setGuests(Number(e.target.value));
                }}
                className="h-11 rounded-crisp border border-line-strong bg-white px-3 font-normal tabular-nums"
              >
                {GUESTS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {onPlate.length > 0 ? (
            <>
              {/* Room is kept for the price, so nothing jumps when it arrives. */}
              <div className="mt-3 min-h-18" data-testid="plate-price">
                {result ? (
                  <>
                    <PriceDisplay price={totalView(result)} size="lg" animate announce />
                    <p className="mt-1 flex flex-wrap gap-x-5 text-small text-charcoal-muted">
                      <span>{typeName}</span>
                      {result.size ? <span>{t("size", { range: result.size })}</span> : null}
                      {result.perPlatePaise !== null ? <span>{t("perPlate", { amount: formatINR(result.perPlatePaise) })}</span> : null}
                    </p>
                  </>
                ) : (
                  <p className="text-charcoal-muted">{t("hint")}</p>
                )}
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button asChild>
                  <Link href={{ pathname: "/build/menu", query: { dishes: onPlate.map((d) => d.slug).join(","), guests } }}>{t("builder")}</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href={{ pathname: "/quote", query: { dishes: onPlate.map((d) => d.key).join(",") } }}>{t("quote")}</Link>
                </Button>
                <Button variant="quiet" onClick={() => setChosen([])}>
                  {t("clear")}
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Where each dish sits on the thali, seen from above (400 × 400). */
const BOWLS: Partial<Record<PlateDish, { at: number; food: string; bits: string }>> = {
  chana: { at: 0, food: "#B5651D", bits: "#DDA15E" },
  katla: { at: 1, food: "#E9C46A", bits: "#FFF3D6" },
  kosha: { at: 2, food: "#6B2E16", bits: "#9C4A26" },
  paneer: { at: 3, food: "#D9622B", bits: "#FFF6E5" },
  chutney: { at: 4, food: "#7A2E1D", bits: "#C46A3A" },
  doi: { at: 5, food: "#F2D9B8", bits: "#E3BE92" },
  rosogolla: { at: 6, food: "#E8C48C", bits: "#FFFBF0" },
};

function Thali({ chosen }: { chosen: PlateDish[] }) {
  const on = (key: PlateDish) => chosen.includes(key);
  return (
    <svg viewBox="0 0 400 400" className="mx-auto w-full max-w-md max-lg:h-full" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="brass" cx="38%" cy="30%" r="80%">
          <stop offset="0" stopColor="#F3DDA6" />
          <stop offset="0.55" stopColor="#D6B36A" />
          <stop offset="1" stopColor="#A47E36" />
        </radialGradient>
      </defs>
      <ellipse cx="204" cy="212" rx="188" ry="184" fill="#123D32" opacity="0.12" />
      <circle cx="200" cy="200" r="190" fill="url(#brass)" />
      <circle cx="200" cy="200" r="174" fill="#E7CB8B" stroke="#A47E36" strokeOpacity="0.5" />
      <circle cx="200" cy="200" r="182" fill="none" stroke="#7A5C1E" strokeWidth="3" strokeLinecap="round" strokeDasharray="0 11.9" />
      <circle cx="200" cy="200" r="98" fill="none" stroke="#7A5C1E" strokeOpacity="0.35" />
      {Object.entries(BOWLS).map(([key, bowl]) => {
        const angle = -Math.PI * 1.02 + (bowl.at / 6) * Math.PI * 1.04;
        const x = 200 + cos(angle) * 134;
        const y = 200 + sin(angle) * 134;
        return (
          <g key={key}>
            <circle cx={x} cy={y} r="35" fill="none" stroke="#7A5C1E" strokeOpacity="0.4" strokeDasharray="3 5" />
            <Landed on={on(key as PlateDish)} x={x} y={y}>
              <circle r="35" fill="url(#brass)" stroke="#A47E36" />
              <circle r="28" fill={bowl.food} />
              {[0, 1, 2, 3, 4].map((i) => (
                <circle key={i} cx={cos(i * 1.26) * 14} cy={sin(i * 1.26) * 14} r={key === "rosogolla" ? 9 : key === "doi" ? 3 : 6} fill={bowl.bits} />
              ))}
            </Landed>
          </g>
        );
      })}
      <Landed on={on("rice")} x={172} y={206}>
        <Mound fill="#FFFEF8" grain="#E6DFCB" />
      </Landed>
      <Landed on={on("pulao")} x={234} y={196}>
        <Mound fill="#F2C230" grain="#C98A12" />
      </Landed>
      <Landed on={on("radhaballabhi")} x={196} y={262}>
        <circle cx="-16" r="32" fill="#DDA550" stroke="#B57C2B" />
        <circle cx="16" cy="5" r="32" fill="#E8B765" stroke="#B57C2B" />
        <path d="M2 -8q14 -10 28 0M4 14q12 8 24 -2" fill="none" stroke="#B57C2B" strokeWidth="2" strokeLinecap="round" />
      </Landed>
      <Landed on={on("papad")} x={276} y={262}>
        <circle r="30" fill="#F3DDA0" stroke="#CDA756" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <circle key={i} cx={cos(i * 2.2) * (8 + i * 3)} cy={sin(i * 2.2) * (8 + i * 3)} r="1.8" fill="#8A5A1E" />
        ))}
      </Landed>
      <Landed on={on("fuchka")} x={118} y={272}>
        {[
          [-15, 6],
          [15, 6],
          [0, -15],
        ].map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y} r="16" fill="#D99A45" stroke="#A66C22" />
            <circle cx={x} cy={y! - 2} r="7" fill="#5E7D3A" />
          </g>
        ))}
      </Landed>
      <Landed on={on("reshmi")} x={168} y={326}>
        <path d="M-48 0H48M-44 18H52" stroke="#7A5C1E" strokeWidth="2.5" strokeLinecap="round" />
        {[-32, -10, 12, 34].map((x) => (
          <g key={x}>
            <rect x={x - 9} y="-8" width="18" height="16" rx="6" fill="#F0D9B0" stroke="#B98A4A" />
            <rect x={x - 5} y="10" width="18" height="16" rx="6" fill="#F0D9B0" stroke="#B98A4A" />
          </g>
        ))}
      </Landed>
      <Landed on={on("babycorn")} x={256} y={322}>
        {[-18, -4, 10, 24].map((x, i) => (
          <rect key={x} x={x - 6} y={i % 2 ? -14 : -8} width="11" height="30" rx="5.5" fill="#E07A2F" stroke="#A8481A" transform={`rotate(${i * 17 - 25} ${x} 4)`} />
        ))}
      </Landed>
    </svg>
  );
}

const Mound = ({ fill, grain }: { fill: string; grain: string }) => (
  <>
    <circle r="40" fill={fill} stroke={grain} />
    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
      <path key={i} d="M-4 0h8" stroke={grain} strokeWidth="2.5" strokeLinecap="round" transform={`translate(${cos(i * 2.4) * (6 + i * 3)} ${sin(i * 2.4) * (6 + i * 3)}) rotate(${i * 47})`} />
    ))}
  </>
);

/** A dish comes down onto the plate; only transform and opacity move. */
function Landed({ on, x, y, children }: { on: boolean; x: number; y: number; children: React.ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={cn("transition-[transform,opacity] duration-300 ease-pour motion-reduce:transition-none", on ? "scale-100 opacity-100" : "-translate-y-4 scale-125 opacity-0")}>
        {children}
      </g>
    </g>
  );
}
