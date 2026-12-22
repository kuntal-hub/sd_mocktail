import { cn } from "@/lib/utils";

/**
 * Splits text into words for word-by-word animation (TYPE-04). Uses Intl.Segmenter with word
 * granularity, so Bengali conjuncts and vowel signs always stay inside their word. Never split
 * text into characters: that breaks Bengali shaping. Joining the pieces gives back the input.
 */
export interface WordPiece {
  text: string;
  /** false for spaces and punctuation between words */
  word: boolean;
}

export function splitWords(text: string, locale: "en" | "bn"): WordPiece[] {
  const segmenter = new Intl.Segmenter(locale === "bn" ? "bn-IN" : "en-IN", { granularity: "word" });
  const out: WordPiece[] = [];
  for (const s of segmenter.segment(text)) {
    const word = Boolean(s.isWordLike);
    const last = out[out.length - 1];
    // Keep punctuation such as "।" or "," attached to the word before it, so lines never start with it.
    if (!word && last?.word && /^[^\s]+$/u.test(s.segment)) {
      last.text += s.segment;
      continue;
    }
    out.push({ text: s.segment, word });
  }
  return out;
}

/**
 * Renders text as word spans (`data-word`) for an animation to target. Screen readers get the
 * whole sentence once; the word spans are hidden from them so words are not read one by one.
 */
export function SplitWords({ text, locale, className, wordClassName }: { text: string; locale: "en" | "bn"; className?: string; wordClassName?: string }) {
  const pieces = splitWords(text, locale);
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {pieces.map((p, i) =>
          p.word ? (
            <span key={i} data-word="" className={cn("inline-block", wordClassName)}>
              {p.text}
            </span>
          ) : (
            <span key={i}>{p.text}</span>
          ),
        )}
      </span>
    </span>
  );
}
