"use client";

import { useLocale } from "next-intl";
import * as React from "react";
import { useSelector, useStore } from "react-redux";
import type { LocalDate } from "@/core/dates";
import type { CateringSummary, PriceResult, PricingConfig } from "@/core/pricing";
import type { Result } from "@/core/result";
import type { GoneDish, PublicDish, PublicDishes } from "@/modules/food/dto";
import { type AppStore, draftOf, draftSlices } from "@/store";
import { type DraftState, isSaved, type UndoLabel } from "@/store/draft-slice";
import { createDraftSync, type DraftSync } from "@/store/draft-sync";
import { dropMirror, readMirror } from "@/store/mirror";
import {
  draftCounts,
  type DraftKind,
  type DraftRecord,
  type DraftSaved,
  type DraftSaveInput,
  type PackageToPrice,
  type PlanDraft,
  priceDraft,
} from "../../draft";
import type { PlanChoices } from "../../builder-setup";
import type { DishPlaces } from "../../edit";

/** guest: no session. other: signed in, but not as a customer, so nothing can be saved. */
export type Viewer = "guest" | "customer" | "other";

/** What a package does not let the customer change (PKG-04). Menus and bookings lock nothing. */
export interface DraftLocks {
  menu: boolean;
  premium: boolean;
  cateringType: boolean;
  guests: boolean;
  services: boolean;
  minGuests: number | null;
  maxGuests: number | null;
}
const NO_LOCKS: DraftLocks = { menu: false, premium: false, cateringType: false, guests: false, services: false, minGuests: null, maxGuests: null };

/** Everything a builder page hands over from the server. */
export interface BuilderSetup {
  kind: DraftKind;
  /** "new", the record's id, or a package's slug */
  scope: string;
  viewer: Viewer;
  today: LocalDate;
  config: PricingConfig;
  dishes: PublicDishes;
  /** Dishes of the record that nobody can order any more */
  gone: GoneDish[];
  /** Occasions, areas and services, for the builders that ask for them */
  choices?: PlanChoices;
  record: DraftRecord | null;
  /** What the address asked for: a template, or dishes carried over from the home page */
  start: PlanDraft | null;
  /** An empty draft with a sensible catering type */
  fallback: PlanDraft;
  /** Where a saved draft lives, without the language: "/build/menu" */
  recordPath: string;
}

export interface DishInfo {
  id: string;
  name: { en: string; bn: string };
  dish: PublicDish | null;
  alternativeIds: string[];
  categoryId: string;
}

interface Builder {
  setup: BuilderSetup;
  state: DraftState;
  draft: PlanDraft;
  saved: boolean;
  locks: DraftLocks;
  pkg: PackageToPrice | null;
  config: PricingConfig;
  result: PriceResult;
  counts: CateringSummary | null;
  /** The last save found another price than the one on the screen (PRC-02). */
  priceUpdated: boolean;
  places: DishPlaces;
  dishInfo: (id: string) => DishInfo;
  /** `change` gets the newest draft; return null to change nothing. */
  edit: (change: (draft: PlanDraft) => Partial<PlanDraft> | null, undo?: UndoLabel) => void;
  undo: () => void;
  save: () => void;
  saveAsNew: (name?: string) => void;
  /** Keeps the draft here, to be saved by itself after signing in. */
  keepForSignIn: () => void;
  openServerVersion: () => void;
  /** Saves what is left and waits for it. Null: the notices say why it did not work. */
  flush: () => Promise<{ id: string; version: number } | null>;
  /** The plan has been sent: nothing is saved any more, and this browser keeps no copy. */
  close: () => void;
}

const BuilderContext = React.createContext<Builder | null>(null);

export function useBuilder(): Builder {
  const value = React.useContext(BuilderContext);
  if (!value) throw new Error("useBuilder needs a BuilderProvider");
  return value;
}

export function BuilderProvider({
  setup,
  save,
  pkg = null,
  locks = NO_LOCKS,
  loading,
  children,
}: {
  setup: BuilderSetup;
  save: (input: DraftSaveInput) => Promise<Result<DraftSaved>>;
  pkg?: PackageToPrice | null;
  locks?: DraftLocks;
  loading: React.ReactNode;
  children: React.ReactNode;
}) {
  const { kind, scope, today, dishes, gone } = setup;
  const locale = useLocale();
  const store = useStore() as AppStore;
  const { actions } = draftSlices[kind];
  const state = useSelector(draftOf(kind));
  const [config, setConfig] = React.useState(setup.config);
  const [priceUpdated, setPriceUpdated] = React.useState(false);
  const sync = React.useRef<DraftSync | null>(null);
  const priced = React.useRef({ config, pkg });
  React.useEffect(() => {
    priced.current = { config, pkg };
  }, [config, pkg]);

  // Opens the draft once: unsaved work in this browser wins, then the saved record, then a new one.
  const opening = React.useRef(setup);
  React.useEffect(() => {
    const { record, start, fallback, viewer, recordPath } = opening.current;
    const mirror = readMirror(kind, scope);
    const origin = !mirror ? null : start && !record ? "waiting" : "restored";
    store.dispatch(actions.opened({ scope, record, draft: start ?? fallback, unsaved: mirror ?? undefined, origin }));
    // A signed-in customer's event is saved from the first change on (BME-07).
    const auto = viewer === "customer" && (kind === "event" || kind === "service");
    const current = createDraftSync({
      store,
      kind,
      save,
      auto,
      shown: () => {
        const { status, totalPaise } = priceDraft(priced.current.config, draftOf(kind)(store.getState()).draft, today, priced.current.pkg);
        return { status, totalPaise };
      },
      onSaved: ({ id, priceChanged }, first) => {
        if (!priceChanged) setPriceUpdated(false);
        // The address now names the record, so reloading or sharing the tab opens it again.
        // Of the old address only the step of the event builder still means something.
        if (first) {
          const step = new URLSearchParams(window.location.search).get("step");
          window.history.replaceState(null, "", `/${locale}${recordPath}/${id}${step ? `?step=${encodeURIComponent(step)}` : ""}`);
        }
      },
      onPriceChanged: (next) => {
        setConfig(next);
        setPriceUpdated(true);
      },
    });
    sync.current = current;
    if (mirror && viewer === "customer" && (mirror.claim || mirror.recordId || auto)) void current.saveNow();
    return () => current.stop();
  }, [store, actions, kind, scope, save, today, locale]);

  const info = React.useMemo(() => {
    const map = new Map<string, DishInfo>();
    for (const d of gone) map.set(d.id, { ...d, dish: null });
    for (const d of dishes.dishes) map.set(d.id, { id: d.id, name: d.name, dish: d, alternativeIds: d.alternativeIds, categoryId: d.categoryId });
    return map;
  }, [dishes, gone]);

  const { draft } = state;
  const value = React.useMemo((): Builder => {
    const dishInfo = (id: string): DishInfo =>
      info.get(id) ?? { id, name: { en: "…", bn: "…" }, dish: null, alternativeIds: [], categoryId: "" };
    const current = () => draftOf(kind)(store.getState()).draft;
    return {
      setup,
      state,
      draft,
      saved: isSaved(state),
      locks,
      pkg,
      config,
      result: priceDraft(config, draft, today, pkg),
      counts: draftCounts(config, draft, today),
      priceUpdated,
      places: { categories: dishes.categories, categoryOf: (id) => info.get(id)?.categoryId },
      dishInfo,
      edit: (change, undo) => {
        const part = change(current());
        if (part) store.dispatch(actions.changed({ part, undo }));
      },
      undo: () => store.dispatch(actions.undone()),
      save: () => void sync.current?.saveNow(),
      saveAsNew: (name) => {
        store.dispatch(actions.detached(name));
        void sync.current?.saveNow();
      },
      keepForSignIn: () => void sync.current?.keepForSignIn(),
      flush: async () => (await sync.current?.flush()) ?? null,
      close: () => {
        sync.current?.stop();
        dropMirror(kind, draftOf(kind)(store.getState()).scope ?? scope);
      },
      openServerVersion: () => {
        const { scope: now, recordId } = draftOf(kind)(store.getState());
        sync.current?.stop();
        dropMirror(kind, now ?? scope);
        window.location.assign(recordId ? `/${locale}${setup.recordPath}/${recordId}` : window.location.href);
      },
    };
  }, [setup, state, draft, locks, pkg, config, today, priceUpdated, dishes, info, kind, store, actions, scope, locale]);

  return <BuilderContext.Provider value={value}>{state.scope === null ? loading : children}</BuilderContext.Provider>;
}
