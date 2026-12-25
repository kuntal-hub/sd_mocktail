import type { CSSProperties, ReactNode } from "react";
import { circle, dotRing, petalRing, polar } from "@/components/brand/alpona/geometry";
import { type InvitationTemplate, languagesOf, wordsFor } from "@/core/designs";
import { formatDate, isLocalDate } from "@/core/dates";
import { Balloon, Butterfly, Buti, Kite, Lights, Marigold, PlateRim, Strand, Wreath } from "./card-art";
import { Art, CARD_HEIGHT, CARD_WIDTH, CardRoot, Details, DISPLAY, fit, FitBox, type InvitationProps, mix, Names, Photo, Text } from "./card-parts";

const W = CARD_WIDTH;
const H = CARD_HEIGHT;
const middle: CSSProperties = { display: "flex", flexDirection: "column", justifyContent: "space-evenly", gap: fit(26) };

function Heading({ props, size = 44, align = "center", color }: { props: InvitationProps; size?: number; align?: "left" | "center"; color: string }) {
  return (
    <div>
      <Text words={props.content.title} language={props.language} size={size} secondSize={size * 0.62} font={DISPLAY} lineHeight={1.35} style={{ textAlign: align, color }} />
    </div>
  );
}

function Message({ props, align = "center", color, size = 29 }: { props: InvitationProps; align?: "left" | "center"; color: string; size?: number }) {
  return (
    <div>
      <Text words={props.content.message} language={props.language} size={size} secondSize={size * 0.84} lineHeight={1.55} style={{ textAlign: align, color }} secondStyle={{ marginTop: fit(10) }} />
    </div>
  );
}

/** Mandap: the arch of the wedding stage with garlands along it; the words stand where the couple will. */
function Mandap(props: InvitationProps): ReactNode {
  const { colors, photoUrl } = props;
  const leaf = mix("#2F6B3C", colors.accent, 0.15);
  const arch = (inset: number) => {
    const r = W / 2 - inset;
    return `M${inset} ${H}V${inset + r}A${r} ${r} 0 0 1 ${W - inset} ${inset + r}V${H}`;
  };
  const centre = { x: W / 2, y: W / 2 };
  const flowers = Array.from({ length: 23 }, (_, i) => polar(centre.x, centre.y, W / 2 - 78, Math.PI + (i * Math.PI) / 22));
  return (
    <CardRoot colors={{ ...colors }} style={{ background: colors.accent }}>
      <Art>
        <path d={`${arch(56)}Z`} fill={colors.paper} />
        <path d={arch(104)} fill="none" stroke={colors.accent} strokeWidth={3} />
        <path d={arch(118)} fill="none" stroke={colors.accent} strokeWidth={1.5} />
        {/* Corner flowers above the arch, on the cloth of the mandap. */}
        {[88, W - 88].map((x) => (
          <g key={x}>
            <path d={petalRing(x, 88, 12, 14, 54, 0, 0.36)} fill="none" stroke={colors.paper} strokeWidth={3} />
            <path d={dotRing(x, 88, 12, 66)} fill="none" stroke={colors.paper} strokeWidth={8} strokeLinecap="round" />
          </g>
        ))}
        {flowers.map((p, i) => (
          <Marigold key={i} x={p.x} y={p.y} r={34} color={i % 3 === 1 ? colors.tint : colors.accent} heart={i % 3 === 1 ? colors.accent : colors.tint} />
        ))}
        {[80, W - 80].map((x) => (
          <g key={x} transform={`translate(0 ${W / 2 + 20})`}>
            <Strand x={x} length={880} r={32} color={colors.accent} heart={colors.tint} leaf={leaf} />
          </g>
        ))}
        {photoUrl ? <circle cx={W / 2} cy={330} r={182} fill="none" stroke={colors.accent} strokeWidth={5} /> : null}
      </Art>
      {photoUrl ? <Photo url={photoUrl} style={{ position: "absolute", left: W / 2 - 172, top: 158, width: 344, height: 344, borderRadius: 172 }} /> : null}
      <FitBox style={{ ...middle, margin: `${photoUrl ? 536 : 250}px 176px 60px` }}>
        <Heading props={props} size={50} color={colors.ink} />
        <div>
          <Names props={props} size={photoUrl ? 78 : 104} color={colors.ink} stacked={!photoUrl} />
        </div>
        <Message props={props} color={colors.ink} />
        <Details props={props} color={colors.ink} divider={colors.accent} />
      </FitBox>
    </CardRoot>
  );
}

/** Prajapati: the butterfly that opens a Bengali wedding card, as large as the page allows. */
function Prajapati(props: InvitationProps): ReactNode {
  const { colors, photoUrl } = props;
  return (
    <CardRoot colors={colors}>
      <Art>
        <circle cx={W / 2} cy={150} r={470} fill={colors.tint} />
        <path d={dotRing(W / 2, 150, 64, 496)} fill="none" stroke={colors.accent} strokeWidth={9} strokeLinecap="round" />
        {photoUrl ? (
          <>
            <path d={petalRing(W / 2, 300, 24, 222, 268, 0, 0.7)} fill={colors.accent} />
            <Butterfly cx={W / 2} cy={628} s={74} color={colors.accent} inner={colors.tint} />
          </>
        ) : (
          <Butterfly cx={W / 2} cy={322} s={360} color={colors.accent} inner={colors.tint} />
        )}
        <rect y={H - 26} width={W} height={26} fill={colors.accent} />
        <path d={Array.from({ length: 27 }, (_, i) => `M${20 + i * 40} ${H - 44}l0 0`).join("")} stroke={colors.accent} strokeWidth={9} strokeLinecap="round" />
      </Art>
      {photoUrl ? <Photo url={photoUrl} style={{ position: "absolute", left: W / 2 - 214, top: 86, width: 428, height: 428, borderRadius: 214 }} /> : null}
      <FitBox style={{ ...middle, margin: "710px 100px 78px" }}>
        <Heading props={props} size={46} color={colors.accent} />
        <div>
          <Names props={props} size={80} color={colors.ink} stacked={false} />
        </div>
        <Message props={props} color={colors.ink} />
        <Details props={props} color={colors.ink} divider={colors.accent} />
      </FitBox>
    </CardRoot>
  );
}

/** Sandhya: the lit evening of a reception. Lights above, the names large and quiet at the left. */
function Sandhya(props: InvitationProps): ReactNode {
  const { colors, photoUrl } = props;
  const wire = mix(colors.paper, colors.ink, 0.45);
  return (
    <CardRoot colors={colors}>
      {photoUrl ? (
        <>
          <Photo url={photoUrl} style={{ position: "absolute", left: 0, top: 0, width: W, height: 700 }} />
          <div style={{ position: "absolute", left: 0, top: 0, width: W, height: 330, background: `linear-gradient(${colors.paper}, ${colors.paper}00)` }} />
        </>
      ) : null}
      <Art>
        {photoUrl ? (
          <>
            <path d={`M0 610C300 560 760 680 1080 600V${H}H0Z`} fill={colors.paper} />
            <path d="M0 610C300 560 760 680 1080 600" fill="none" stroke={colors.accent} strokeWidth={4} />
          </>
        ) : null}
        <Lights from={-20} to={620} y1={20} y2={64} drop={90} count={8} color={colors.accent} wire={wire} />
        <Lights from={420} to={1100} y1={8} y2={110} drop={photoUrl ? 60 : 150} count={8} color={colors.accent} wire={wire} />
        {photoUrl ? null : (
          <>
            <Lights from={-20} to={1100} y1={230} y2={170} drop={190} count={13} color={colors.accent} wire={wire} />
            <path d={`M0 ${H - 60}C280 ${H - 110} 760 ${H - 10} 1080 ${H - 76}V${H}H0Z`} fill={colors.tint} />
          </>
        )}
      </Art>
      <FitBox style={{ ...middle, margin: `${photoUrl ? 660 : 520}px 96px ${photoUrl ? 64 : 110}px` }}>
        <div>
          <Heading props={props} size={46} align="left" color={colors.accent} />
          <div style={{ marginTop: fit(16) }}>
            <Names props={props} size={photoUrl ? 88 : 124} align="left" color={colors.ink} secondColor={colors.accent} stacked={!photoUrl} />
          </div>
        </div>
        <Message props={props} align="left" color={colors.ink} />
        <div>
          <Details props={props} align="left" color={colors.ink} divider={colors.accent} />
        </div>
      </FitBox>
    </CardRoot>
  );
}

/** Malabadal: the exchange of garlands. One wreath of flowers holds the names, or the couple's photo. */
function Malabadal(props: InvitationProps): ReactNode {
  const { colors, photoUrl } = props;
  const leaf = mix("#3C6B2E", colors.ink, 0.2);
  const cy = photoUrl ? 372 : 520;
  const radius = photoUrl ? 268 : 420;
  return (
    <CardRoot colors={colors}>
      <Art>
        <path d={`M0 0H${W}V${cy}Q${W / 2} ${cy + 190} 0 ${cy}Z`} fill={colors.tint} />
        <circle cx={W / 2} cy={cy} r={radius} fill={colors.paper} />
        <Wreath cx={W / 2} cy={cy} radius={radius} r={photoUrl ? 40 : 46} count={photoUrl ? 24 : 33} color={colors.accent} heart={mix(colors.accent, colors.tint, 0.55)} leaf={leaf} />
      </Art>
      {photoUrl ? <Photo url={photoUrl} style={{ position: "absolute", left: W / 2 - 212, top: cy - 212, width: 424, height: 424, borderRadius: 212 }} /> : null}
      {photoUrl ? null : (
        <FitBox group="names" style={{ ...middle, justifyContent: "center", flex: `0 0 ${cy + 250}px`, padding: `${cy - 270}px 232px 0` }}>
          <Heading props={props} size={42} color={colors.accent} />
          <div style={{ marginTop: fit(14) }}>
            <Names props={props} size={92} color={colors.ink} secondColor={colors.accent} />
          </div>
        </FitBox>
      )}
      <FitBox style={{ ...middle, margin: photoUrl ? `${cy + 352}px 110px 60px` : "264px 110px 60px" }}>
        {photoUrl ? (
          <div>
            <Heading props={props} size={42} color={colors.accent} />
            <Names props={props} size={84} color={colors.ink} stacked={false} />
          </div>
        ) : null}
        <Message props={props} color={colors.ink} />
        <Details props={props} color={colors.ink} divider={colors.accent} />
      </FitBox>
    </CardRoot>
  );
}

/** Rings: two engagement rings, large enough to hold a name each. */
function Rings(props: InvitationProps): ReactNode {
  const { colors, content, language, photoUrl } = props;
  const [first, second] = languagesOf(language);
  const r = 316;
  const [ax, ay, bx, by] = [366, 432, 714, 660];
  const name = (words: InvitationProps["content"]["names"]) => (
    <>
      <div lang={first} style={{ fontFamily: DISPLAY, fontSize: fit(74), lineHeight: first === "bn" ? 1.3 : 1.1, color: colors.ink }}>
        {wordsFor(words, first!)}
      </div>
      {second ? (
        <div lang={second} style={{ fontFamily: DISPLAY, fontSize: fit(36), lineHeight: 1.2, color: colors.accent, marginTop: fit(6) }}>
          {wordsFor(words, second)}
        </div>
      ) : null}
    </>
  );
  const inside = (cx: number, cy: number): CSSProperties => ({ position: "absolute", left: cx - 172, top: cy - 170, width: 344, height: 340, display: "flex", flexDirection: "column", justifyContent: "center", textAlign: "center" });
  return (
    <CardRoot colors={colors}>
      <Art>
        <path d={`M0 0H${W}V470L0 900Z`} fill={colors.tint} />
        <circle cx={ax} cy={ay} r={r} fill={colors.paper} />
        <circle cx={bx} cy={by} r={r} fill={colors.paper} />
      </Art>
      {photoUrl ? <Photo url={photoUrl} style={{ position: "absolute", left: ax - r + 26, top: ay - r + 26, width: (r - 26) * 2, height: (r - 26) * 2, borderRadius: r }} /> : null}
      <Art>
        <circle cx={ax} cy={ay} r={r} fill="none" stroke={colors.accent} strokeWidth={20} />
        <path d={circle(ax, ay, r - 20)} fill="none" stroke={colors.accent} strokeWidth={2} />
        <circle cx={bx} cy={by} r={r} fill={photoUrl ? colors.paper : "none"} stroke={colors.accent} strokeWidth={20} />
        {/* The first ring passes over the second once, so they are linked and not only stacked. */}
        <path d={(() => {
          const a = polar(ax, ay, r, -0.24);
          const b = polar(ax, ay, r, 0.24);
          return `M${a.x} ${a.y}A${r} ${r} 0 0 1 ${b.x} ${b.y}`;
        })()} fill="none" stroke={colors.accent} strokeWidth={20} />
        <path d={circle(bx, by, r - 20)} fill="none" stroke={colors.accent} strokeWidth={2} />
        {/* The stone. */}
        <g transform={`translate(${ax} ${ay - r - 8})`} fill={colors.paper} stroke={colors.accent} strokeWidth={5} strokeLinejoin="round">
          <path d="M-46 -20L-24 -52H24L46 -20L0 34Z" />
          <path d="M-46 -20H46M-24 -52L-14 -20L0 34L14 -20L24 -52M-14 -20L0 -52L14 -20" fill="none" strokeWidth={3} />
        </g>
      </Art>
      {photoUrl ? (
        <FitBox group="names" style={{ ...inside(bx, by), flex: "none" }}>
          <Names props={props} size={62} color={colors.ink} secondColor={colors.accent} />
        </FitBox>
      ) : (
        <>
          <FitBox group="names" style={{ ...inside(ax - 92, ay - 26), flex: "none" }}>{name(content.names)}</FitBox>
          <FitBox group="names" style={{ ...inside(bx + 78, by + 26), flex: "none" }}>{name(content.secondNames)}</FitBox>
        </>
      )}
      <FitBox style={{ ...middle, margin: "1006px 96px 60px" }}>
        <Heading props={props} size={50} align="left" color={colors.accent} />
        <Message props={props} align="left" color={colors.ink} />
        <div>
          <Details props={props} align="left" color={colors.ink} divider={colors.accent} />
        </div>
      </FitBox>
    </CardRoot>
  );
}

/** Ghuri: kites over the roofs. The birthday child's name flies on the wind, or their photo does. */
function Ghuri(props: InvitationProps): ReactNode {
  const { colors, photoUrl } = props;
  const pale = mix(colors.paper, "#ffffff", 0.75);
  const thread = mix(colors.ink, colors.paper, 0.35);
  const big = { x: 690, y: 356, s: 290 };
  return (
    <CardRoot colors={colors}>
      <Art>
        <path d={`M0 900C260 820 520 1010 1080 860V${H}H0Z`} fill={colors.tint} />
        <path d={`M${big.x} ${big.y + 40}C700 720 1000 960 1044 ${H}`} fill="none" stroke={thread} strokeWidth={3} />
        <path d="M232 320C210 480 90 620 0 700M932 800C960 1000 1040 1160 1064 1527" fill="none" stroke={thread} strokeWidth={2} />
        <Kite cx={230} cy={210} s={118} turn={-14} body={pale} half={colors.ink} line={colors.paper} />
        <Kite cx={932} cy={742} s={84} turn={18} body={colors.ink} half={pale} line={thread} />
        <Kite cx={big.x} cy={big.y} s={big.s} turn={8} body={colors.accent} half={mix(colors.accent, pale, 0.18)} line={pale} />
        <path d="M70 640q34 -26 60 0q26 -26 60 0M330 560q24 -18 42 0q18 -18 42 0" fill="none" stroke={colors.ink} strokeWidth={4} strokeLinecap="round" />
      </Art>
      {photoUrl ? (
        <Photo url={photoUrl} style={{ position: "absolute", left: big.x - 232, top: big.y - 232, width: 464, height: 464, clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)", transform: "rotate(8deg)" }} />
      ) : null}
      <FitBox style={{ ...middle, margin: "776px 96px 72px" }}>
        <div>
          <Names props={props} size={128} align="left" color={colors.ink} secondColor={colors.accent} />
          <Heading props={props} size={48} align="left" color={colors.accent} />
        </div>
        <Message props={props} align="left" color={colors.ink} />
        <div>
          <Details props={props} align="left" color={colors.ink} divider={colors.accent} />
        </div>
      </FitBox>
    </CardRoot>
  );
}

/** Balloons: one balloon large enough for the name, the others crowding in from the edge. */
function Balloons(props: InvitationProps): ReactNode {
  const { colors, photoUrl } = props;
  const soft = mix(colors.tint, colors.accent, 0.28);
  const [cx, cy, r] = photoUrl ? [552, 380, 292] : [560, 486, 356];
  const top = photoUrl ? 792 : 976;
  return (
    <CardRoot colors={colors}>
      <Art>
        <Balloon cx={96} cy={250} r={168} color={colors.tint} shine={colors.paper} string="M96 440C130 560 60 640 40 740" />
        <Balloon cx={1010} cy={170} r={150} color={soft} shine={colors.paper} />
        <Balloon cx={988} cy={photoUrl ? 620 : 798} r={132} color={colors.tint} shine={colors.paper} string={`M988 ${photoUrl ? 770 : 948}C1040 1130 960 1300 1010 1527`} />
        <Balloon cx={118} cy={photoUrl ? 640 : 800} r={108} color={soft} shine={colors.paper} string={`M118 ${photoUrl ? 762 : 922}C70 1100 120 1300 60 1527`} />
        <Balloon cx={cx} cy={cy} r={r} color={colors.accent} shine={colors.paper} string={`M${cx} ${cy + r * 1.2}V${top + 14}`} />
        <rect x={150} y={top} width={780} height={H - top - 64} rx={16} fill={colors.paper} />
      </Art>
      {photoUrl ? (
        <Photo url={photoUrl} style={{ position: "absolute", left: cx - r * 0.86, top: cy - r * 0.97, width: r * 1.72, height: r * 1.94, borderRadius: "50%" }} />
      ) : (
        <FitBox group="names" style={{ position: "absolute", left: cx - 280, top: cy - 230, width: 560, height: 460, flex: "none", display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <Names props={props} size={128} color={colors.onAccent} />
        </FitBox>
      )}
      <FitBox style={{ ...middle, margin: `${top + 20}px 150px 60px` }}>
        <div>
          {photoUrl ? <Names props={props} size={92} color={colors.ink} secondColor={colors.accent} /> : null}
          <Heading props={props} size={50} color={colors.accent} />
        </div>
        <Message props={props} color={colors.ink} />
        <Details props={props} color={colors.ink} divider={colors.accent} />
      </FitBox>
    </CardRoot>
  );
}

/** Payesh: the bowl of rice pudding for a child's first rice; the words rise from it. */
function Payesh(props: InvitationProps): ReactNode {
  const { colors, photoUrl } = props;
  const bowl = mix(colors.accent, colors.paper, 0.04);
  const rice = mix(colors.paper, "#ffffff", 0.7);
  const grains = Array.from({ length: 58 }, (_, i) => {
    const t = (i * 0.618034) % 1;
    const row = (i * 0.414214) % 1;
    const x = 200 + t * 680;
    const bulge = Math.sqrt(1 - ((x - 540) / 372) ** 2);
    return { x, y: 1244 - bulge * 60 + row * bulge * 92, turn: (i * 47) % 180 };
  });
  return (
    <CardRoot colors={colors}>
      <Art style={photoUrl ? { top: 124 } : undefined}>
        <circle cx={W / 2} cy={1764} r={610} fill={colors.tint} />
        <path d={dotRing(W / 2, 1764, 88, 634)} fill="none" stroke={colors.accent} strokeWidth={8} strokeLinecap="round" />
        <ellipse cx={540} cy={1244} rx={404} ry={84} fill={bowl} />
        <ellipse cx={540} cy={1240} rx={376} ry={66} fill={rice} />
        {grains.map((g, i) => (
          <ellipse key={i} cx={g.x} cy={g.y} rx={13} ry={5} transform={`rotate(${g.turn} ${g.x} ${g.y})`} fill={i % 9 === 0 ? colors.accent : mix(colors.tint, colors.paper, 0.3)} />
        ))}
        <path d={`M136 1244C150 1420 300 ${H - 40} 540 ${H - 40}S930 1420 944 1244C900 1316 760 1330 540 1330S180 1316 136 1244Z`} fill={bowl} />
        <path d={Array.from({ length: 9 }, (_, i) => petalRing(300 + i * 60, 1412 - Math.abs(i - 4) * 7, 8, 5, 22, 0, 0.4)).join("")} fill={colors.tint} />
      </Art>
      {photoUrl ? (
        <>
          <Art>
            <PlateRim cx={W / 2} cy={254} r={226} color={colors.accent} count={32} />
          </Art>
          <Photo url={photoUrl} style={{ position: "absolute", left: W / 2 - 154, top: 100, width: 308, height: 308, borderRadius: 154 }} />
        </>
      ) : null}
      <FitBox style={{ ...middle, margin: photoUrl ? "496px 110px 310px" : "84px 120px 432px" }}>
        <Heading props={props} size={photoUrl ? 42 : 54} color={colors.accent} />
        <div>
          <Names props={props} size={photoUrl ? 96 : 150} color={colors.ink} secondColor={colors.accent} />
        </div>
        <Message props={props} color={colors.ink} />
        <Details props={props} color={colors.ink} divider={colors.accent} />
      </FitBox>
    </CardRoot>
  );
}

/** Agenda: for a company. The day itself is the picture, set as large as it goes, on a woven strip. */
function Agenda(props: InvitationProps): ReactNode {
  const { colors, content, language, photoUrl } = props;
  const [first] = languagesOf(language);
  const day = isLocalDate(content.date) ? String(Number(content.date.slice(8))) : "";
  const strip = 210;
  return (
    <CardRoot colors={colors}>
      <div style={{ position: "relative", flex: `0 0 ${photoUrl ? 470 : strip}px`, background: colors.accent }}>
        {photoUrl ? (
          <Photo url={photoUrl} style={{ width: W, height: 470 }} />
        ) : (
          <Art viewBox={`0 0 ${W} ${strip}`}>
            {Array.from({ length: 10 }, (_, i) => (
              <Buti key={i} x={54 + i * 108} y={strip / 2} s={84} color={colors.paper} inner={colors.accent} />
            ))}
            {Array.from({ length: 11 }, (_, i) => (
              <g key={i}>
                <Buti x={i * 108} y={28} s={30} color={colors.paper} inner={colors.accent} />
                <Buti x={i * 108} y={strip - 28} s={30} color={colors.paper} inner={colors.accent} />
              </g>
            ))}
          </Art>
        )}
      </div>
      <FitBox style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", margin: "56px 84px 64px" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 48 }}>
          <div style={{ flex: "1 1 0", minWidth: 0, paddingTop: fit(26) }}>
            <Names props={props} size={44} align="left" color={colors.accent} />
          </div>
          {day ? (
            <div style={{ flex: "none", textAlign: "right", color: colors.accent }}>
              <div style={{ fontFamily: DISPLAY, fontSize: fit(photoUrl ? 230 : 330), lineHeight: 0.92 }}>{day}</div>
              <div lang={first} style={{ fontSize: fit(34), fontWeight: 600, lineHeight: 1.5 }}>
                {formatDate(content.date, first!, "long").replace(/^\s*\d+\s+/, "")}
              </div>
            </div>
          ) : null}
        </div>
        <div>
          <Text words={content.title} language={language} size={photoUrl ? 74 : 92} secondSize={46} font={DISPLAY} lineHeight={language === "en" ? 1.12 : 1.3} style={{ color: colors.ink }} />
        </div>
        <Message props={props} align="left" color={colors.ink} />
        <div style={{ borderTop: `3px solid ${colors.accent}`, paddingTop: fit(22) }}>
          <Details props={props} align="left" color={colors.ink} divider={mix(colors.paper, colors.accent, 0.4)} />
        </div>
      </FitBox>
    </CardRoot>
  );
}

const TEMPLATES: Record<InvitationTemplate, (props: InvitationProps) => ReactNode> = {
  mandap: Mandap,
  prajapati: Prajapati,
  sandhya: Sandhya,
  malabadal: Malabadal,
  rings: Rings,
  ghuri: Ghuri,
  balloons: Balloons,
  payesh: Payesh,
  agenda: Agenda,
};

export function InvitationCard({ template, ...props }: InvitationProps & { template: InvitationTemplate }) {
  return TEMPLATES[template](props);
}
