import type { CSSProperties } from "react";
import type { LogoLayout } from "./marks";

/** Renders a logo layout as inline SVG. `label` names the image; omit it for decorative use. */
export function SvgParts({
  layout,
  label,
  className,
  style,
}: {
  layout: LogoLayout;
  label?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      className={className}
      style={style}
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
      {...a11y}
    >
      {layout.parts.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill={p.fill ?? "none"}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeLinecap={p.stroke ? "round" : undefined}
          strokeLinejoin={p.stroke ? "round" : undefined}
          transform={p.transform}
        />
      ))}
    </svg>
  );
}
