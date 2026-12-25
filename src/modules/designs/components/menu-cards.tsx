import type { ReactNode } from "react";
import { cornerPaths, petalRing, polar, rosettePaths } from "@/components/brand/alpona/geometry";
import type { MenuSection, MenuTemplate } from "@/core/designs";
import { Buti, PlateRim, Strand } from "./card-art";
import {
  Art,
  CARD_HEIGHT,
  CARD_WIDTH,
  cardTitle,
  CardRoot,
  Dish,
  DISPLAY,
  fit,
  FitBox,
  type MenuCardProps,
  MenuIntro,
  mix,
  Text,
} from "./card-parts";

const rosette = rosettePaths();
const corner = cornerPaths();

const dishCount = (sections: MenuSection[]) => sections.reduce((n, s) => n + s.dishes.length, 0);
/** From here on a card is packed tighter: both languages on one line, and more columns. */
const isDense = (sections: MenuSection[]) => dishCount(sections) > 24;

/** Courses flowing through one or two columns, whichever suits their number. */
function Courses({ props, align, titleColor, columns, rule }: { props: MenuCardProps; align: "left" | "center"; titleColor: string; columns: 1 | 2 | 3; rule?: string }) {
  return (
    <div style={{ columnCount: columns, columnGap: columns === 3 ? 40 : 64, columnFill: "balance" }}>
      {props.content.sections.map((section, i) => (
        <div key={i} style={{ breakInside: "avoid", padding: `${fit(12)} 0 ${fit(20)}` }}>
          <Text
            words={section.title}
            language={props.language}
            size={40}
            secondSize={26}
            font={DISPLAY}
            lineHeight={1.36}
            style={{ textAlign: align, color: titleColor }}
            secondStyle={{ marginTop: 0 }}
          />
          <div style={{ marginTop: fit(6), paddingTop: fit(6), borderTop: rule ? `2px solid ${rule}` : "none" }}>
            {section.dishes.map((dish, k) => (
              <Dish key={k} dish={dish} language={props.language} size={29} align={align} dense={isDense(props.content.sections)} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Title({ props, size, align, color }: { props: MenuCardProps; size: number; align: "left" | "center"; color: string }) {
  return <Text words={cardTitle(props)} language={props.language} size={size} secondSize={size * 0.46} font={DISPLAY} lineHeight={1.26} style={{ textAlign: align, color }} />;
}

/** Layers: the menu poured like one of our layered drinks, one course in each layer. */
function Layers(props: MenuCardProps): ReactNode {
  const { colors, content, language } = props;
  const n = content.sections.length;
  const shade = (i: number) => (n > 1 && i === n - 1 ? colors.accent : mix(colors.paper, colors.tint, 0.3 + (0.7 * i) / Math.max(1, n - 2)));
  return (
    <CardRoot colors={colors}>
      <FitBox largest={1.7} style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ padding: `76px 84px calc(22px + 34px * var(--fit, 1))` }}>
          <Title props={props} size={118} align="left" color={colors.ink} />
          <MenuIntro props={props} align="left" color={colors.ink} />
        </div>
        {content.sections.map((section, i) => {
          const last = n > 1 && i === n - 1;
          return (
            <div
              key={i}
              style={{
                position: "relative",
                flex: `${Math.max(2, section.dishes.length)} 0 auto`,
                display: "flex",
                alignItems: "center",
                background: shade(i),
                color: last ? colors.onAccent : colors.ink,
                padding: `${fit(28)} 84px calc(30px + ${last ? 24 : 12}px * var(--fit, 1))`,
              }}
            >
              {/* The curved surface of each layer (the brand's meniscus). */}
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 34" aria-hidden="true" focusable="false" style={{ position: "absolute", left: 0, top: -33, width: 1080, height: 34, display: "block" }}>
                <path d={i % 2 ? "M0 12C300 40 700 -8 1080 20V34H0Z" : "M0 20C360 -8 760 42 1080 10V34H0Z"} fill={shade(i)} />
                {last ? null : <path d={i % 2 ? "M0 12C300 40 700 -8 1080 20" : "M0 20C360 -8 760 42 1080 10"} fill="none" stroke={colors.accent} strokeWidth={2} opacity={0.5} />}
              </svg>
              <div style={{ flex: "0 0 290px", paddingRight: 30 }}>
                <Text words={section.title} language={language} size={42} secondSize={26} font={DISPLAY} lineHeight={1.32} style={{ color: last ? colors.onAccent : colors.accent }} secondStyle={{ marginTop: 0 }} />
              </div>
              <div style={{ flex: "1 1 0", minWidth: 0, columnCount: section.dishes.length > 3 ? 2 : 1, columnGap: 40 }}>
                {section.dishes.map((dish, k) => (
                  <Dish key={k} dish={dish} language={language} size={29} dense={isDense(content.sections)} />
                ))}
              </div>
            </div>
          );
        })}
      </FitBox>
    </CardRoot>
  );
}

/** Thala: the brass plate a Bengali feast is served on, with its small bowls along the rim. */
function Thala(props: MenuCardProps): ReactNode {
  const { colors, content } = props;
  const [cx, cy, r] = [CARD_WIDTH / 2, 236, 452];
  const bowls = [-1.02, -0.68, -0.34, 0, 0.34, 0.68, 1.02].map((a) => polar(cx, cy, r - 2, Math.PI / 2 + a));
  return (
    <CardRoot colors={colors}>
      <Art>
        <circle cx={cx} cy={cy} r={r} fill={colors.tint} />
        <PlateRim cx={cx} cy={cy} r={r} color={colors.accent} />
        {bowls.map((b, i) => (
          <g key={i}>
            <circle cx={b.x} cy={b.y} r={56} fill={colors.paper} stroke={colors.accent} strokeWidth={4} />
            <circle cx={b.x} cy={b.y} r={42} fill={i % 2 ? colors.accent : colors.tint} />
            <path d={petalRing(b.x, b.y, 8, 6, 26, 0, 0.36)} fill="none" stroke={i % 2 ? colors.paper : colors.accent} strokeWidth={2} />
          </g>
        ))}
      </Art>
      <FitBox group="title" largest={1.15} style={{ flex: "0 0 548px", display: "flex", flexDirection: "column", justifyContent: "center", padding: "40px 264px 0" }}>
        <Title props={props} size={104} align="center" color={colors.accent} />
        <MenuIntro props={props} align="center" color={colors.ink} />
      </FitBox>
      <FitBox largest={1.7} style={{ display: "flex", flexDirection: "column", justifyContent: "center", margin: "212px 92px 56px" }}>
        <Courses props={props} align="center" titleColor={colors.accent} columns={content.sections.length > 1 ? (isDense(content.sections) ? 3 : 2) : 1} />
      </FitBox>
    </CardRoot>
  );
}

/** Khata: the cloth-bound account book opened on Poila Boishakh, its cover, cord and ruled page. */
function Khata(props: MenuCardProps): ReactNode {
  const { colors, content, language } = props;
  const line = mix(colors.paper, colors.ink, 0.2);
  const cord = mix(colors.accent, colors.paper, 0.84);
  return (
    <CardRoot colors={colors} style={{ flexDirection: "row" }}>
      <div style={{ position: "relative", flex: "0 0 196px", background: colors.accent }}>
        <Art viewBox="0 0 196 1527">
          <path d="M26 0V1527M40 0V1527" stroke={cord} strokeWidth={2} opacity={0.5} />
          <path d={Array.from({ length: 5 }, (_, i) => `M0 ${712 + i * 15}Q98 ${724 + i * 15} 196 ${712 + i * 15}`).join("")} fill="none" stroke={cord} strokeWidth={9} />
          <path d="M104 700C60 640 40 690 100 724C160 690 150 640 104 700M100 780C92 850 116 900 96 968M110 780C124 850 98 890 122 950" fill="none" stroke={cord} strokeWidth={8} strokeLinecap="round" />
          <path d={petalRing(98, 250, 12, 18, 62, 0, 0.34)} fill="none" stroke={cord} strokeWidth={3} />
          <path d={petalRing(98, 1277, 12, 18, 62, 0, 0.34)} fill="none" stroke={cord} strokeWidth={3} />
        </Art>
      </div>
      <div style={{ position: "relative", flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", padding: "72px 72px 60px 92px" }}>
        <div aria-hidden="true" style={{ position: "absolute", left: 48, top: 0, bottom: 0, width: 9, borderLeft: `2px solid ${colors.accent}`, borderRight: `2px solid ${colors.accent}` }} />
        <FitBox largest={1.7} style={{ display: "flex", flexDirection: "column" }}>
          <Title props={props} size={104} align="left" color={colors.accent} />
          <MenuIntro props={props} align="left" color={colors.ink} />
          <div style={{ flex: "1 0 auto", display: "flex", flexDirection: "column", justifyContent: "space-evenly", paddingTop: fit(24) }}>
            {content.sections.map((section, i) => {
              const two = dishCount(content.sections) > 9 && section.dishes.length > 1;
              return (
                <div key={i} style={{ paddingTop: fit(14) }}>
                  <Text words={section.title} language={language} size={38} secondSize={25} font={DISPLAY} lineHeight={1.36} style={{ color: colors.accent }} secondStyle={{ marginTop: 0 }} />
                  <div style={{ display: "grid", gridTemplateColumns: two ? "1fr 1fr" : "1fr", columnGap: 40, borderTop: `2px solid ${line}`, marginTop: fit(4) }}>
                    {section.dishes.map((dish, k) => (
                      <div key={k} style={{ borderBottom: `2px solid ${line}`, padding: `${fit(4)} 0` }}>
                        <Dish dish={dish} language={language} size={29} dense={isDense(content.sections)} />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </FitBox>
      </div>
    </CardRoot>
  );
}

/** Alpona: the floor painting drawn for a feast day, around the page and at its head. */
function Alpona(props: MenuCardProps): ReactNode {
  const { colors, content } = props;
  const places = ["", `translate(${CARD_WIDTH} 0) scale(-1 1)`, `translate(0 ${CARD_HEIGHT}) scale(1 -1)`, `translate(${CARD_WIDTH} ${CARD_HEIGHT}) scale(-1 -1)`];
  const line = { fill: "none", stroke: colors.accent, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <CardRoot colors={colors}>
      <Art>
        {places.map((transform) => (
          <g key={transform} transform={transform}>
            <g transform="translate(34 34) scale(3.6)">
              <path d={corner.lines} {...line} strokeWidth={0.9} />
              <path d={corner.dots} {...line} strokeWidth={2.4} />
            </g>
          </g>
        ))}
        <path d={`M270 48H810M270 72H810M270 ${CARD_HEIGHT - 48}H810M270 ${CARD_HEIGHT - 72}H810M48 270V${CARD_HEIGHT - 270}M72 270V${CARD_HEIGHT - 270}M${CARD_WIDTH - 48} 270V${CARD_HEIGHT - 270}M${CARD_WIDTH - 72} 270V${CARD_HEIGHT - 270}`} {...line} strokeWidth={3} />
        <g transform="translate(420 96) scale(2)">
          <path d={rosette.lines} {...line} strokeWidth={1.4} />
          <path d={rosette.dots} {...line} strokeWidth={3.4} />
        </g>
      </Art>
      <FitBox largest={1.7} style={{ display: "flex", flexDirection: "column", justifyContent: "space-evenly", margin: "350px 130px 120px" }}>
        <div>
          <Title props={props} size={100} align="center" color={colors.accent} />
          <MenuIntro props={props} align="center" color={colors.ink} />
        </div>
        <div style={{ paddingTop: fit(34) }}>
          <Courses props={props} align="center" titleColor={colors.accent} columns={isDense(content.sections) ? 3 : dishCount(content.sections) > 9 && content.sections.length > 1 ? 2 : 1} />
        </div>
      </FitBox>
    </CardRoot>
  );
}

/** Garland: marigold strands as they hang at the door, longest at the sides. */
function Garland(props: MenuCardProps): ReactNode {
  const { colors, content } = props;
  const leaf = mix("#3C6B2E", colors.ink, 0.25);
  const flower = mix(colors.accent, colors.tint, 0.35);
  const lengths = [1240, 900, 560, 330, 200, 140, 140, 200, 330, 560, 900, 1240];
  const xs = [44, 104, 164, 260, 368, 480, 600, 712, 820, 916, 976, 1036];
  return (
    <CardRoot colors={colors}>
      <Art>
        <rect width={CARD_WIDTH} height={14} fill={leaf} />
        {xs.map((x, i) => (
          <Strand key={x} x={x} length={lengths[i]!} r={i < 3 || i > 8 ? 27 : 30} color={i % 2 ? flower : colors.accent} heart={i % 2 ? colors.accent : colors.tint} leaf={leaf} />
        ))}
      </Art>
      <FitBox largest={1.7} style={{ display: "flex", flexDirection: "column", justifyContent: "space-evenly", margin: "370px 214px 84px" }}>
        <div>
          <Title props={props} size={100} align="center" color={colors.accent} />
          <MenuIntro props={props} align="center" color={colors.ink} />
        </div>
        <div style={{ paddingTop: fit(28) }}>
          <Courses props={props} align="center" titleColor={colors.accent} columns={dishCount(content.sections) > 10 && content.sections.length > 1 ? 2 : 1} />
        </div>
      </FitBox>
    </CardRoot>
  );
}

/** Jamdani: the woven border of a sari runs down one side, and its small flowers cross the page foot. */
function Jamdani(props: MenuCardProps): ReactNode {
  const { colors, content } = props;
  const band = 232;
  const rows = 14;
  const step = CARD_HEIGHT / rows;
  return (
    <CardRoot colors={colors} style={{ flexDirection: "row" }}>
      <FitBox largest={1.7} style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", margin: "88px 72px 72px 84px" }}>
        <div>
          <Title props={props} size={116} align="left" color={colors.accent} />
          <MenuIntro props={props} align="left" color={colors.ink} />
        </div>
        <div style={{ paddingTop: fit(40) }}>
          <Courses props={props} align="left" titleColor={colors.accent} columns={content.sections.length > 1 ? 2 : 1} rule={mix(colors.paper, colors.accent, 0.45)} />
        </div>
      </FitBox>
      <div style={{ position: "relative", flex: `0 0 ${band}px` }}>
        <Art viewBox={`0 0 ${band} ${CARD_HEIGHT}`}>
          <rect width={band} height={CARD_HEIGHT} fill={colors.accent} />
          <path d={`M14 0V${CARD_HEIGHT}M${band - 14} 0V${CARD_HEIGHT}`} stroke={colors.tint} strokeWidth={4} />
          {Array.from({ length: rows }, (_, i) => (
            <Buti key={i} x={band / 2} y={step * (i + 0.5)} s={96} color={colors.tint} inner={colors.accent} />
          ))}
          {Array.from({ length: rows + 1 }, (_, i) => (
            <g key={i}>
              <Buti x={46} y={step * i} s={36} color={colors.tint} inner={colors.accent} />
              <Buti x={band - 46} y={step * i} s={36} color={colors.tint} inner={colors.accent} />
            </g>
          ))}
        </Art>
      </div>
    </CardRoot>
  );
}

const TEMPLATES: Record<MenuTemplate, (props: MenuCardProps) => ReactNode> = {
  layers: Layers,
  thala: Thala,
  khata: Khata,
  alpona: Alpona,
  garland: Garland,
  jamdani: Jamdani,
};

export function MenuCard({ template, ...props }: MenuCardProps & { template: MenuTemplate }) {
  return TEMPLATES[template](props);
}
