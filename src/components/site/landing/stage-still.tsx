import { cn } from "@/lib/utils";

/** A drawn picture of one of the 3D objects (scripts/stage-stills.mjs), for places without 3D. */
export function StageStill({ name, sizes = "(min-width: 1024px) 18rem, 45vw", eager = false, className }: { name: string; sizes?: string; eager?: boolean; className?: string }) {
  return (
    <picture className="contents">
      <source type="image/avif" srcSet={`/stage/${name}-480.avif 480w, /stage/${name}-960.avif 960w`} sizes={sizes} />
      <img src={`/stage/${name}-640.webp`} alt="" width={960} height={960} loading={eager ? "eager" : "lazy"} decoding="async" className={cn("object-contain", className)} />
    </picture>
  );
}
