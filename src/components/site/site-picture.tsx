import { cn } from "@/lib/utils";
import type { Picture } from "@/modules/media/queries";

/**
 * One of our stored photos in the size the screen needs (AVIF, WebP), with its blur as background
 * while it loads. Pass `alt=""` when words next to it already say what it shows.
 */
export function SitePicture({
  picture,
  alt,
  sizes,
  eager = false,
  className,
  imgClassName,
}: {
  picture: Picture;
  alt: string;
  /** how wide it is shown, e.g. "(min-width: 1024px) 40vw, 100vw" */
  sizes: string;
  /** only for a picture that is on the first screen */
  eager?: boolean;
  className?: string;
  imgClassName?: string;
}) {
  return (
    <picture className={cn("block overflow-hidden bg-ivory-deep", className)}>
      <source type="image/avif" srcSet={picture.avif} sizes={sizes} />
      <source type="image/webp" srcSet={picture.webp} sizes={sizes} />
      <img
        src={picture.src}
        alt={alt}
        width={picture.width}
        height={picture.height}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        style={{ backgroundImage: `url("${picture.blur}")`, backgroundSize: "cover" }}
        className={cn("h-auto w-full", imgClassName)}
      />
    </picture>
  );
}

/** A photo the owner uploaded to a service or category, known only by its address. The words beside it say what it is. */
export function UrlPicture({ src, eager = false, className }: { src: string; eager?: boolean; className?: string }) {
  return (
    <picture className="contents">
      <img src={src} alt="" loading={eager ? "eager" : "lazy"} decoding="async" className={className} />
    </picture>
  );
}

/** "Sample picture" over the small label that is part of the drawing itself (D-091). */
export function SampleNote({ children }: { children: string }) {
  return <PictureNote className="pointer-events-none inset-x-0 top-auto bottom-3 mx-auto w-max min-w-1/5 text-center">{children}</PictureNote>;
}

/** Said once for a list of small drawings, where a label on each would cover them (AST-10). */
export function DrawingsNote({ children }: { children: string }) {
  return <p className="mt-6 text-small text-charcoal-muted">{children}</p>;
}

/** Small words on a picture: "Sample picture", "Illustration", "Inspiration" (D-091, AST-10). */
export function PictureNote({ children, className }: { children: string; className?: string }) {
  return <span className={cn("absolute top-3 left-3 rounded-pill bg-ivory px-3 py-1 text-caption font-medium text-forest", className)}>{children}</span>;
}
