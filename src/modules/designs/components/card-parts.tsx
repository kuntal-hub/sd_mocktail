import type { CSSProperties, ReactNode } from "react";
import {
  type CardColors,
  type CardLanguage,
  type InvitationContent,
  isCouple,
  languagesOf,
  type MenuCardContent,
  type Words,
  wordsFor,
} from "@/core/designs";
import { formatDate, formatTime, isLocalDate, isLocalTime } from "@/core/dates";
import type { QrPicture } from "@/lib/qr";

/**
 * What all cards share. A card is drawn at one fixed size and shown smaller where needed, so the
 * screen, the picture and the paper are always the same drawing. Everything is an inline style or an
 * SVG shape: the picture is made from this markup alone, without the website's stylesheet.
 */
export const CARD_WIDTH = 1080;
/** A4 and A5 have the shape 1 : √2. */
export const CARD_HEIGHT = 1527;

/** Words printed on the card itself, in its own language and not in the reader's. */
export interface CardWords {
  menu: string;
  and: string;
  hosts: string;
  reply: string;
}
export type CardDictionary = Record<"en" | "bn", CardWords>;

/** The guest's reply link with its code. Filled in once events have guest lists (Phase 6 and 9). */
export interface CardReply {
  url: string;
  qr: QrPicture;
}

interface CardBase {
  language: CardLanguage;
  colors: CardColors;
  dictionary: CardDictionary;
}
export type MenuCardProps = CardBase & { content: MenuCardContent };
export type InvitationProps = CardBase & {
  content: InvitationContent;
  photoUrl?: string | null;
  reply?: CardReply | null;
};

export const DISPLAY = "var(--font-tiro), 'Tiro Bangla', 'Noto Serif Bengali', Georgia, serif";
export const SANS = "var(--font-anek), 'Anek Bangla', 'Noto Sans Bengali', system-ui, sans-serif";

/** A size that grows or shrinks with the amount of text on the card (see fit.ts). */
export const fit = (px: number) => `calc(${px}px * var(--fit, 1))`;

/** `amount` of `b` in `a`, so a template can shade its colours without a new colour in the list. */
export function mix(a: string, b: string, amount: number): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const part = (i: number) =>
    Math.round(at(a, i) + (at(b, i) - at(a, i)) * amount)
      .toString(16)
      .padStart(2, "0");
  return `#${part(0)}${part(1)}${part(2)}`;
}

export function CardRoot({ colors, children, style }: { colors: CardColors; children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      data-card=""
      style={{
        position: "relative",
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        background: colors.paper,
        color: colors.ink,
        fontFamily: SANS,
        fontSize: 30,
        fontWeight: 400,
        lineHeight: 1.4,
        letterSpacing: "normal",
        textAlign: "left",
        textTransform: "none",
        printColorAdjust: "exact",
        WebkitPrintColorAdjust: "exact",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** A part of a card whose text must fit (fit.ts). Parts with the same `group` get the same size. */
export function FitBox({ children, style, group = "all", largest = 1.3 }: { children: ReactNode; style?: CSSProperties; group?: string; largest?: number }) {
  return (
    <div data-fit={group} data-fit-max={largest} style={{ position: "relative", minHeight: 0, minWidth: 0, flex: "1 1 0", overflow: "hidden", ...style }}>
      {children}
    </div>
  );
}

/** Pure decoration behind the text. */
export function Art({
  children,
  viewBox = `0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`,
  style,
}: {
  children: ReactNode;
  viewBox?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      aria-hidden="true"
      focusable="false"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", ...style }}
    >
      {children}
    </svg>
  );
}

/** One text in the card's language, or in both with the Bengali first and the English quieter. */
export function Text({
  words,
  language,
  size,
  secondSize = size * 0.6,
  font = SANS,
  lineHeight = 1.4,
  style,
  secondStyle,
}: {
  words: Words;
  language: CardLanguage;
  size: number;
  secondSize?: number;
  font?: string;
  lineHeight?: number;
  style?: CSSProperties;
  secondStyle?: CSSProperties;
}) {
  const lines =
    language === "both"
      ? (["bn", "en"] as const).filter((lang) => words[lang])
      : wordsFor(words, language)
        ? [words[language] ? language : language === "en" ? ("bn" as const) : ("en" as const)]
        : [];
  return lines.map((lang, i) => (
    <div
      key={lang}
      lang={lang}
      style={{
        fontFamily: font,
        fontSize: fit(i === 0 ? size : secondSize),
        lineHeight: i === 0 ? lineHeight : Math.min(lineHeight, 1.35),
        whiteSpace: "pre-line",
        textWrap: "balance",
        ...style,
        ...(i === 0 ? {} : { marginTop: fit(4), ...secondStyle }),
      }}
    >
      {words[lang]}
    </div>
  ));
}

export function cardTitle(props: MenuCardProps): Words {
  const { title } = props.content;
  return title.en || title.bn ? title : { en: props.dictionary.en.menu, bn: props.dictionary.bn.menu };
}

export function dateWords(date: string): Words {
  return isLocalDate(date) ? { en: formatDate(date, "en", "long"), bn: formatDate(date, "bn", "long") } : { en: "", bn: "" };
}

/** Names, date and message below the title of a menu card. */
export function MenuIntro({ props, align, color }: { props: MenuCardProps; align: "left" | "center"; color: string }) {
  const { content, language } = props;
  const style = { textAlign: align, color } as const;
  return (
    <>
      <Text words={content.names} language={language} size={38} font={DISPLAY} lineHeight={1.4} style={{ ...style, marginTop: fit(10) }} />
      <Text words={dateWords(content.date)} language={language} size={26} secondSize={22} style={{ ...style, marginTop: fit(6) }} />
      <Text words={content.message} language={language} size={25} secondSize={22} lineHeight={1.5} style={{ ...style, marginTop: fit(12) }} />
    </>
  );
}

/** One dish. Its second language stands below it, or on the same line where many dishes must fit. */
export function Dish({ dish, language, size, align = "left", dense = false }: { dish: Words; language: CardLanguage; size: number; align?: "left" | "center"; dense?: boolean }) {
  if (dense && language === "both" && dish.bn && dish.en) {
    return (
      <div style={{ textAlign: align, breakInside: "avoid", padding: `${fit(4)} 0`, fontSize: fit(size), lineHeight: 1.36 }}>
        <span lang="bn">{dish.bn}</span>{" "}
        <span lang="en" style={{ fontSize: "0.76em", opacity: 0.86 }}>
          {dish.en}
        </span>
      </div>
    );
  }
  return (
    <div style={{ textAlign: align, breakInside: "avoid", padding: `${fit(3)} 0` }}>
      <Text words={dish} language={language} size={size} secondSize={size * 0.74} lineHeight={1.38} secondStyle={{ marginTop: 0, opacity: 0.86 }} />
    </div>
  );
}

/** The people the invitation is about: large, a couple with "and" between them, then once more in English. */
export function Names({
  props,
  size,
  align = "center",
  color,
  secondColor = color,
  stacked = true,
}: {
  props: InvitationProps;
  size: number;
  align?: "left" | "center";
  color: string;
  secondColor?: string;
  stacked?: boolean;
}) {
  const { content, language, dictionary } = props;
  const couple = isCouple(content.eventType);
  return languagesOf(language).map((lang, i) => {
    const first = wordsFor(content.names, lang);
    const second = couple ? wordsFor(content.secondNames, lang) : "";
    const joined = [first, second].filter(Boolean);
    if (joined.length === 0) return null;
    const base = { fontFamily: DISPLAY, textAlign: align, textWrap: "balance" } as const;
    if (i > 0 || !stacked || joined.length === 1) {
      return (
        <div key={lang} lang={lang} style={{ ...base, color: i ? secondColor : color, fontSize: fit(i ? size * 0.44 : size), lineHeight: lang === "bn" ? 1.32 : 1.14, marginTop: i ? fit(10) : 0 }}>
          {joined.join(` ${dictionary[lang].and} `)}
        </div>
      );
    }
    return (
      <div key={lang} lang={lang} style={{ ...base, color, fontSize: fit(size), lineHeight: lang === "bn" ? 1.3 : 1.08 }}>
        <div>{first}</div>
        <div style={{ fontSize: fit(size * 0.42), lineHeight: 1.35, color: secondColor }}>{dictionary[lang].and}</div>
        <div>{second}</div>
      </div>
    );
  });
}

/** When, where and who invites: one column for each language of the card. */
export function Details({
  props,
  align = "center",
  color,
  size = 28,
  divider,
}: {
  props: InvitationProps;
  align?: "left" | "center";
  color: string;
  size?: number;
  divider?: string;
}) {
  const { content, language, dictionary } = props;
  const languages = languagesOf(language);
  const small = languages.length > 1 ? size * 0.88 : size;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "flex-start" }}>
      {languages.map((lang, i) => {
        const word = dictionary[lang];
        const date = isLocalDate(content.date) ? formatDate(content.date, lang, "full") : "";
        const time = isLocalTime(content.time) ? formatTime(content.time, lang) : "";
        const venue = wordsFor(content.venue, lang);
        const address = wordsFor(content.address, lang);
        const hosts = wordsFor(content.hosts, lang);
        return (
          <div
            key={lang}
            lang={lang}
            style={{
              flex: "1 1 0",
              minWidth: 0,
              textAlign: align,
              color,
              fontSize: fit(small),
              lineHeight: lang === "bn" ? 1.5 : 1.42,
              padding: languages.length > 1 ? `0 ${align === "left" && i === 0 ? "36px 0 0" : "28px"}` : 0,
              borderLeft: i > 0 && divider ? `2px solid ${divider}` : "none",
            }}
          >
            {date || time ? (
              <div style={{ fontWeight: 600, fontSize: "1.12em" }}>
                {date}
                {date && time ? <br /> : null}
                {time}
              </div>
            ) : null}
            {venue ? <div style={{ marginTop: fit(12), fontWeight: 600 }}>{venue}</div> : null}
            {address ? <div style={{ whiteSpace: "pre-line" }}>{address}</div> : null}
            {hosts ? (
              <div style={{ marginTop: fit(16) }}>
                <div style={{ fontSize: "0.84em", opacity: 0.86 }}>{word.hosts}</div>
                <div style={{ whiteSpace: "pre-line" }}>{hosts}</div>
              </div>
            ) : null}
          </div>
        );
      })}
      <Reply props={props} align={align} />
    </div>
  );
}

/** The guest's reply link and code on a white tile, so a phone can read it on every colour. */
function Reply({ props, align }: { props: InvitationProps; align: "left" | "center" }) {
  const { reply, language, dictionary } = props;
  if (!reply) return null;
  const { size, path } = reply.qr;
  const languages = languagesOf(language);
  return (
    <>
      <div data-reply="" style={{ flex: "none", width: 204, marginLeft: 20, textAlign: "center", fontSize: 20, lineHeight: 1.35, fontWeight: 600 }}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`-4 -4 ${size + 8} ${size + 8}`}
          role="img"
          aria-label={languages.map((lang) => dictionary[lang].reply).join(" / ")}
          shapeRendering="crispEdges"
          style={{ width: 172, height: 172, display: "block", background: "#ffffff", margin: "0 auto 8px" }}
        >
          <path d={path} fill="#000000" />
        </svg>
        {languages.map((lang) => (
          <div key={lang} lang={lang}>
            {dictionary[lang].reply}
          </div>
        ))}
      </div>
      <div style={{ flex: "1 0 100%", marginTop: 12, textAlign: align, fontSize: 19, lineHeight: 1.4, overflowWrap: "anywhere" }}>
        {reply.url.replace(/^https?:\/\//, "")}
      </div>
    </>
  );
}

/** The customer's own photo, cut to the shape the template gives it. */
export function Photo({ url, style }: { url: string; style: CSSProperties }) {
  // A plain picture from our own address: it must also work inside the saved image.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" data-card-photo="" style={{ display: "block", maxWidth: "none", objectFit: "cover", ...style }} />;
}
