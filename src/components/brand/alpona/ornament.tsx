import type { CSSProperties } from "react";

/**
 * Shared SVG wrapper for alpona pieces: decorative (aria-hidden), drawn in currentColor, strokes that
 * keep their width at any size (1.25 px lines, 3 px dots).
 */
export function Ornament({
  viewBox,
  lines,
  dots,
  className,
  style,
  preserveAspectRatio,
  strokeWidth = 1.25,
}: {
  viewBox: string;
  lines: string;
  dots?: string;
  className?: string;
  style?: CSSProperties;
  preserveAspectRatio?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox={viewBox}
      className={className}
      style={style}
      preserveAspectRatio={preserveAspectRatio}
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d={lines} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {dots ? (
        <path d={dots} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ) : null}
    </svg>
  );
}
