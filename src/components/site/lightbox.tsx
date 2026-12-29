"use client";

import { ChevronLeftIcon, ChevronRightIcon, PlayIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import type * as Motion from "@/components/motion/gsap";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";
import { cn } from "@/lib/utils";
import type { Picture } from "@/modules/media/queries";
import { SampleNote, SitePicture } from "./site-picture";

/** A gallery item in one language, with only what the browser shows. */
export interface LightboxItem {
  id: string;
  title: string;
  caption: string;
  facts: string[];
  picture: Picture | null;
  videoUrl: string | null;
  youtubeId: string | null;
  sample: boolean;
}

const ROUND = "inline-flex size-12 items-center justify-center rounded-pill bg-forest text-ivory hover:bg-emerald disabled:opacity-40";

/**
 * Pictures that open large (PUB-08). The browser's own dialog keeps the focus inside, closes with
 * Escape and gives the focus back. Arrow keys move on; videos start only when asked.
 */
export function PictureGrid({ items, sizes, className, itemClassName, firstClassName = itemClassName, onFirstScreen = false }: { items: LightboxItem[]; sizes: string; className?: string; itemClassName?: string; firstClassName?: string; onFirstScreen?: boolean }) {
  const t = useTranslations("site.gallery");
  const common = useTranslations("common");
  const words = useTranslations("site.common");
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [at, setAt] = React.useState<number | null>(null);
  const item = at === null ? undefined : items[at];
  // The picture grows out of the small one that was tapped. GSAP comes when the pointer nears the pictures;
  // if it is not there yet, the picture simply opens.
  const reduced = useReducedMotion();
  const motion = React.useRef<Pick<typeof Motion, "gsap"> | null>(null);
  const from = React.useRef<DOMRect | null>(null);
  const prepare = () => {
    if (!reduced && !motion.current) void import("@/components/motion/gsap").then((m) => (motion.current = m), () => {});
  };
  const open = (index: number, small: HTMLElement) => {
    from.current = small.getBoundingClientRect();
    setAt(index);
    dialog.current?.showModal();
  };
  React.useLayoutEffect(() => {
    const start = from.current;
    from.current = null;
    const large = dialog.current?.querySelector("figure img");
    if (at === null || !start || !large || !motion.current || reduced) return;
    const end = large.getBoundingClientRect();
    if (end.width < 1 || end.height < 1) return;
    motion.current.gsap.from(large, {
      x: start.left + start.width / 2 - end.left - end.width / 2,
      y: start.top + start.height / 2 - end.top - end.height / 2,
      scale: Math.max(start.width / end.width, start.height / end.height),
      duration: 0.5,
      ease: "power3.out",
      clearProps: "transform",
    });
  }, [at, reduced]);
  const move = (by: number) => setAt((now) => (now === null ? now : Math.min(items.length - 1, Math.max(0, now + by))));
  const name = (i: LightboxItem) => i.title || t("untitled");
  return (
    <>
      <ul className={className} onPointerEnter={prepare} onFocus={prepare}>
        {items.map((i, index) => (
          <li key={i.id} className={cn("relative", index === 0 ? firstClassName : itemClassName)}>
            <button
              type="button"
              onClick={(e) => open(index, e.currentTarget)}
              aria-label={i.videoUrl || i.youtubeId ? t("playVideo", { title: name(i) }) : t("open", { title: name(i) })}
              className="group/pic relative block size-full overflow-hidden rounded-crisp bg-forest"
            >
              {i.picture ? (
                <SitePicture
                  picture={i.picture}
                  alt=""
                  sizes={sizes}
                  eager={onFirstScreen && index === 0}
                  className="size-full"
                  imgClassName="size-full object-cover transition-transform duration-(--dur-panel) ease-out group-hover/pic:scale-[1.02]"
                />
              ) : (
                <span className="flex aspect-4/3 size-full items-end p-4 text-left font-display text-h4 text-ivory">{name(i)}</span>
              )}
              {i.videoUrl || i.youtubeId ? (
                <span className="absolute inset-0 m-auto flex size-16 items-center justify-center rounded-pill bg-ivory text-forest">
                  <PlayIcon className="size-7 translate-x-0.5" aria-hidden="true" />
                </span>
              ) : null}
            </button>
            {i.sample ? <SampleNote>{words("sample")}</SampleNote> : null}
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        aria-label={item ? name(item) : undefined}
        onClose={() => setAt(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") move(-1);
          if (e.key === "ArrowRight") move(1);
        }}
        className="surface-forest m-0 h-dvh max-h-none w-screen max-w-none backdrop:bg-forest"
      >
        {item ? (
          <div className="grid h-full grid-rows-[auto_1fr_auto] gap-4 p-4 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <p className="tabular-nums" aria-live="polite">
                {t("position", { current: (at ?? 0) + 1, total: items.length })}
              </p>
              <button type="button" onClick={() => dialog.current?.close()} aria-label={common("actions.close")} className={ROUND}>
                <XIcon className="size-6" aria-hidden="true" />
              </button>
            </div>
            <figure className="flex min-h-0 flex-col items-center justify-center gap-4">
              <Large key={item.id} item={item} name={name(item)} note={t("youtubeNote")} play={t("playVideo", { title: name(item) })} />
              <figcaption className="max-w-measure text-center">
                <span className="block font-display text-h4">{name(item)}</span>
                {item.caption && item.caption !== item.title ? <span className="mt-1 block text-ivory/85">{item.caption}</span> : null}
                {[...(item.sample ? [words("sample")] : []), ...item.facts].length > 0 ? (
                  <span className="mt-2 flex flex-wrap justify-center gap-x-4 text-small text-ivory/85">
                    {[...(item.sample ? [words("sample")] : []), ...item.facts].map((f) => (
                      <span key={f}>{f}</span>
                    ))}
                  </span>
                ) : null}
              </figcaption>
            </figure>
            <div className="flex justify-center gap-4">
              <button type="button" onClick={() => move(-1)} disabled={at === 0} aria-label={t("previous")} className={ROUND}>
                <ChevronLeftIcon className="size-6" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => move(1)} disabled={at === items.length - 1} aria-label={t("next")} className={ROUND}>
                <ChevronRightIcon className="size-6" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

function Large({ item, name, note, play }: { item: LightboxItem; name: string; note: string; play: string }) {
  const [playing, setPlaying] = React.useState(false);
  // eslint-disable-next-line jsx-a11y/media-has-caption -- the owner's own event clips; there is no caption file to offer
  if (item.videoUrl) return <video src={item.videoUrl} controls autoPlay playsInline className="max-h-full min-h-0 max-w-full" aria-label={name} />;
  if (item.youtubeId) {
    return playing ? (
      <iframe
        title={name}
        src={`https://www.youtube-nocookie.com/embed/${item.youtubeId}?autoplay=1&rel=0`}
        allow="autoplay; encrypted-media; fullscreen"
        className="aspect-video min-h-0 w-full max-w-5xl"
      />
    ) : (
      <div className="flex flex-col items-center gap-4">
        <button type="button" onClick={() => setPlaying(true)} aria-label={play} className="flex size-24 items-center justify-center rounded-pill bg-ivory text-forest">
          <PlayIcon className="size-10 translate-x-0.5" aria-hidden="true" />
        </button>
        <p className="text-small">{note}</p>
      </div>
    );
  }
  if (!item.picture) return null;
  return (
    <SitePicture
      picture={item.picture}
      alt={name}
      sizes="100vw"
      eager
      className="flex min-h-0 shrink items-center justify-center bg-transparent"
      imgClassName="h-auto max-h-full w-auto max-w-full object-contain"
    />
  );
}
