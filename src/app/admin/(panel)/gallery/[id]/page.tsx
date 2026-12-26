import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { GalleryItemForm } from "@/modules/gallery/components/admin/item-form";
import { tagOptions } from "@/modules/gallery/components/admin/tag-options";
import { getGalleryItem } from "@/modules/gallery/queries";

export const metadata: Metadata = { title: "Gallery item" };
export const instant = false;

export default async function GalleryItemPage({ params }: PageProps<"/admin/gallery/[id]">) {
  const owner = await ownerPage();
  const { id } = await params;
  const [item, options] = await Promise.all([getGalleryItem(owner, id), tagOptions(owner)]);
  if (!item) notFound();
  return (
    <>
      <BackLink href="/admin/gallery">Gallery</BackLink>
      <PageHeader title={item.values.titleEn || "Gallery item"} />
      <div className="mb-8 flex flex-col gap-3">
        {item.picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- our own copy, already in the right size
          <img
            src={item.picture.src}
            alt={item.values.titleEn || "The photo"}
            width={item.picture.width}
            height={item.picture.height}
            className="h-auto max-h-96 w-auto max-w-full self-start rounded-panel"
          />
        ) : null}
        {item.videoUrl ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption -- the owner checks an uploaded file here
          <video src={item.videoUrl} controls preload="metadata" className="max-h-96 max-w-full self-start rounded-panel" />
        ) : null}
        {item.youtubeId ? (
          <a
            href={`https://youtu.be/${item.youtubeId}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center self-start text-forest underline underline-offset-4"
          >
            Open the video on YouTube
          </a>
        ) : null}
        <span className="flex flex-wrap gap-2">
          <StatusPill tone={item.published ? "success" : "neutral"}>{item.published ? "Published" : "Unpublished"}</StatusPill>
          {item.sample ? <StatusPill tone="info">Sample picture: never on the live website</StatusPill> : null}
        </span>
        {item.confirmedAt ? (
          <p className="text-small text-charcoal-muted">You confirmed consent and a real event on {formatDate(new Date(item.confirmedAt), "en", "long")}.</p>
        ) : null}
      </div>
      <GalleryItemForm values={item.values} options={options} />
    </>
  );
}
