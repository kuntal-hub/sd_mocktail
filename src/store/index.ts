import { configureStore } from "@reduxjs/toolkit";
import type { DraftKind } from "@/modules/menus/draft";
import { createDraftSlice } from "./draft-slice";

/** One slice for each builder; Phase 6 adds the event wizard in the same way. */
export const draftSlices = {
  menu: createDraftSlice("menuBuilder"),
  catering: createDraftSlice("cateringDraft"),
  package: createDraftSlice("packageCustomiser"),
} satisfies Record<DraftKind, unknown>;

export const createStore = () =>
  configureStore({
    reducer: {
      menuBuilder: draftSlices.menu.reducer,
      cateringDraft: draftSlices.catering.reducer,
      packageCustomiser: draftSlices.package.reducer,
    },
  });

export type AppStore = ReturnType<typeof createStore>;
export type RootState = ReturnType<AppStore["getState"]>;

const PLACE = { menu: "menuBuilder", catering: "cateringDraft", package: "packageCustomiser" } as const satisfies Record<DraftKind, keyof RootState>;
export const draftOf = (kind: DraftKind) => (state: RootState) => state[PLACE[kind]];