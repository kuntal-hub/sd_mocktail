import type { Metadata } from "next";
import Link from "next/link";
import { ViewTabs } from "@/components/admin/view-tabs";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { AddPhotos, AddVideo, AddYoutube } from "@/modules/gallery/components/admin/add-media";
import { GalleryList } from "@/modules/gallery/components/admin/gallery-list";
import { tagOptions } from "@/modules/gallery/components/admin/tag-options";
import { type GalleryView, listGalleryItems } from "@/modules/gallery/queries";

export const metadata: Metadata = { title: "Gallery" };
export const instant = false;

const PATH = "/admin/gallery";
const VIEWS: { key: GalleryView; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unpublished", label: "Unpublished" },
  { key: "published", label: "Published" },
];

export default async function GalleryPage({ searchParams }: PageProps<"/admin/gallery">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const view = VIEWS.find((v) => v.key === query.view)?.key ?? "all";
  const page = pageNumber(query.page);
  const [{ items, totalPages }, options] = await Promise.all([listGalleryItems(owner, { view, page }), tagOptions(owner)]);
  return (
    <>
      <PageHeader title="Gallery" description="Photos and videos of your own events. Nothing appears on the website until you publish it." />
      <PanelSection title="Add photos" description="Choose many at once.">
        <AddPhotos />
      </PanelSection>
      <details className="mb-8 rounded-panel border border-line bg-white p-4">
        <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-forest">Add a video</summary>
        <div className="grid gap-8 pt-4 md:grid-cols-2">
          <AddYoutube />
          <AddVideo />
        </div>
      </details>
      <ViewTabs
        label="Gallery lists"
        current={view}
        tabs={VIEWS.map((v) => ({ ...v, href: v.key === "all" ? PATH : `${PATH}?view=${v.key}` }))}
      />
      {items.length === 0 ? (
        <EmptyState title={view === "all" ? "No photos yet" : "Nothing here"} />
      ) : (
        <GalleryList key={`${view}-${page}`} items={items} options={options} />
      )}
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={(p) => `${PATH}?view=${view}&page=${p}`} linkAs={Link} />
    </>
  );
}
