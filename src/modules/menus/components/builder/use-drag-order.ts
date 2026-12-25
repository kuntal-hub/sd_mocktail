"use client";

import * as React from "react";

/** Where a dragged row would land: before position `index` of `section`. */
export interface DropTarget {
  section: string;
  index: number;
}
export interface DragState {
  key: string;
  dy: number;
  target: DropTarget | null;
}

/** A finger or mouse has to travel this far before a press on the handle becomes a drag. */
const START_PX = 6;
/** Near the top or bottom of the window the page scrolls along, but never against the way the row is taken. */
const EDGE_PX = 90;

/**
 * Drag and drop with pointer events, so mouse, pen and finger work alike and no library is needed.
 * Rows carry `data-slot-key`, sections `data-section-key`. The page keeps its order until the drop;
 * the buttons do the same without dragging.
 */
export function useDragOrder(root: React.RefObject<HTMLElement | null>, onDrop: (key: string, target: DropTarget) => void) {
  const [drag, setDrag] = React.useState<DragState | null>(null);
  const stop = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => stop.current?.(), []);

  const begin = (key: string, event: React.PointerEvent<HTMLElement>, onTap: () => void) => {
    if (event.button !== 0) return;
    const handle = event.currentTarget;
    const { pointerId, clientX: x0, clientY: y0 } = event;
    const scroll0 = window.scrollY;
    let y = y0;
    let moving = false;
    let target: DropTarget | null = null;
    let frame = 0;

    const update = () => {
      target = targetAt(root.current, key, y);
      setDrag({ key, dy: y - y0 + window.scrollY - scroll0, target });
    };
    const scrollAlong = () => {
      const [above, below] = [y - EDGE_PX, y - window.innerHeight + EDGE_PX];
      const speed = above < 0 && y < y0 ? above : below > 0 && y > y0 ? below : 0;
      if (speed !== 0) {
        window.scrollBy({ top: speed / 6, behavior: "instant" });
        update();
      }
      frame = requestAnimationFrame(scrollAlong);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      y = e.clientY;
      if (!moving && Math.hypot(e.clientX - x0, y - y0) < START_PX) return;
      if (!moving) {
        moving = true;
        frame = requestAnimationFrame(scrollAlong);
      }
      update();
    };
    const end = (drop: boolean) => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", escape);
      stop.current = null;
      setDrag(null);
      if (drop && moving && target) onDrop(key, target);
      if (drop && !moving) onTap();
    };
    const up = (e: PointerEvent) => e.pointerId === pointerId && end(true);
    const cancel = (e: PointerEvent) => e.pointerId === pointerId && end(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && end(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", escape);
    stop.current = () => end(false);
    handle.setPointerCapture?.(pointerId);
  };

  return { drag, begin };
}

function targetAt(root: HTMLElement | null, dragged: string, y: number): DropTarget | null {
  const sections = [...(root?.querySelectorAll<HTMLElement>("[data-section-key]") ?? [])];
  const section = sections.find((s) => y < s.getBoundingClientRect().bottom) ?? sections.at(-1);
  if (!section) return null;
  const rows = [...section.querySelectorAll<HTMLElement>("[data-slot-key]")];
  // The dragged row itself has moved with the pointer, so it says nothing about where it would go.
  const after = rows.findIndex((row) => {
    if (row.dataset.slotKey === dragged) return false;
    const box = row.getBoundingClientRect();
    return y < box.top + box.height / 2;
  });
  return { section: section.dataset.sectionKey!, index: after < 0 ? rows.length : after };
}
