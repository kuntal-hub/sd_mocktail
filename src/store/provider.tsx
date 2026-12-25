"use client";

import * as React from "react";
import { Provider } from "react-redux";
import { createStore } from "./index";

/** The builders' store. One for each visit, never shared between people on the server. */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [store] = React.useState(createStore);
  return <Provider store={store}>{children}</Provider>;
}
