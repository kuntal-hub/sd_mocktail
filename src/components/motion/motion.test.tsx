import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "../../../tests/setup/intl";
import { observeOnce } from "./in-view";
import { NumberCounter } from "./number-counter";
import { PageTransition, resetPageTransitionForTests } from "./page-transition";
import { Reveal, StaggerGroup } from "./reveal";
import { SplitWords, splitWords } from "./split-words";

const BENGALI_TEST = "ক্ষ জ্ঞ ষ্ণ ন্দ্র র্ক স্ত্রী শ্রীশ্রী প্রজাপতয়ে নমঃ অন্নপ্রাশন";

function setReducedMotion(reduce: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

function graphemeBoundaries(text: string): Set<number> {
  const out = new Set<number>([0]);
  let i = 0;
  for (const g of new Intl.Segmenter("bn", { granularity: "grapheme" }).segment(text)) {
    i += g.segment.length;
    out.add(i);
  }
  return out;
}

describe("splitWords", () => {
  it("splits English into words and keeps punctuation on the word before it", () => {
    const pieces = splitWords("Fresh mocktails, made live.", "en");
    expect(pieces.filter((p) => p.word).map((p) => p.text)).toEqual(["Fresh", "mocktails,", "made", "live."]);
    expect(pieces.map((p) => p.text).join("")).toBe("Fresh mocktails, made live.");
  });

  it("keeps every Bengali conjunct inside its word (§18.3 test string)", () => {
    const pieces = splitWords(BENGALI_TEST, "bn");
    expect(pieces.map((p) => p.text).join("")).toBe(BENGALI_TEST);
    expect(pieces.filter((p) => p.word).map((p) => p.text)).toEqual(BENGALI_TEST.split(" "));
  });

  it("never cuts inside a grapheme cluster, even with the danda", () => {
    const text = "শুভ অন্নপ্রাশন। সবাইকে আমন্ত্রণ।";
    const allowed = graphemeBoundaries(text);
    let at = 0;
    for (const p of splitWords(text, "bn")) {
      at += p.text.length;
      expect(allowed.has(at)).toBe(true);
    }
    expect(splitWords(text, "bn").filter((p) => p.word).map((p) => p.text)).toEqual(["শুভ", "অন্নপ্রাশন।", "সবাইকে", "আমন্ত্রণ।"]);
  });

  it("renders the sentence once for screen readers and word spans for animation", () => {
    const { container } = render(<SplitWords text="নমস্কার, স্বাগতম" locale="bn" />);
    expect(container.querySelector(".sr-only")?.textContent).toBe("নমস্কার, স্বাগতম");
    const words = Array.from(container.querySelectorAll("[data-word]")).map((w) => w.textContent);
    expect(words).toEqual(["নমস্কার,", "স্বাগতম"]);
    expect(container.querySelector("[data-word]")?.closest('[aria-hidden="true"]')).toBeTruthy();
  });
});

describe("observeOnce", () => {
  it("fires once on first intersection and stops watching", () => {
    const disconnect = vi.fn();
    let fire: (entries: { isIntersecting: boolean }[]) => void = () => {};
    const Original = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = class {
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
        fire = cb;
      }
      observe() {}
      disconnect = disconnect;
    } as unknown as typeof IntersectionObserver;
    const onEnter = vi.fn();
    observeOnce(document.body, onEnter);
    fire([{ isIntersecting: false }]);
    expect(onEnter).not.toHaveBeenCalled();
    fire([{ isIntersecting: true }]);
    expect(onEnter).toHaveBeenCalledOnce();
    expect(disconnect).toHaveBeenCalled();
    globalThis.IntersectionObserver = Original;
  });
});

describe("Reveal and StaggerGroup", () => {
  afterEach(() => setReducedMotion(false));

  it("leave content untouched when reduced motion is on", () => {
    setReducedMotion(true);
    render(
      <Reveal>
        <p>{"Live counters"}</p>
      </Reveal>,
    );
    const el = screen.getByText("Live counters").parentElement!;
    expect(el.getAttribute("style")).toBeNull();
  });

  it("animate below-the-fold content in and clear their styles afterwards", async () => {
    setReducedMotion(false);
    render(
      <StaggerGroup>
        <p>{"One"}</p>
        <p>{"Two"}</p>
      </StaggerGroup>,
    );
    // jsdom has no layout (every box is 0 high) and no IntersectionObserver, so the entrance runs at once.
    expect(screen.getByText("One")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Two").getAttribute("style") ?? "").not.toContain("opacity"), { timeout: 3000 });
  });
});

describe("PageTransition", () => {
  beforeEach(() => {
    resetPageTransitionForTests();
    setReducedMotion(false);
  });

  it("does not animate the first page of a visit, then fades in later pages", () => {
    const first = render(<PageTransition>{"first"}</PageTransition>);
    expect(first.container.querySelector("[data-page-transition]")?.getAttribute("style")).toBeNull();
    first.unmount();
    const second = render(<PageTransition>{"second"}</PageTransition>);
    expect(second.container.querySelector("[data-page-transition]")?.getAttribute("style") ?? "").toContain("opacity");
  });
});

describe("NumberCounter with reduced motion", () => {
  afterEach(() => setReducedMotion(false));

  it("jumps straight to the new value", async () => {
    setReducedMotion(true);
    const format = (n: number) => String(n);
    const { container, rerender } = await renderWithIntl(<NumberCounter value={1} format={format} />);
    rerender(<NumberCounter value={5000} format={format} />);
    expect(container.querySelector('[aria-hidden="true"]')?.textContent).toBe("5000");
  });
});
