import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { ownerPage } from "@/lib/auth/page-guards";
import { ReviewList } from "@/modules/reviews/components/admin/review-list";
import { listReviews } from "@/modules/reviews/queries";

export const metadata: Metadata = { title: "Reviews" };
export const instant = false;

export default async function ReviewsPage() {
  const items = await listReviews(await ownerPage());
  return (
    <>
      <PageHeader
        title="Reviews"
        description="Words people gave you directly. Reviews by customers after a completed booking will join this list."
        actions={
          <Button asChild>
            <Link href="/admin/reviews/new">Add testimonial</Link>
          </Button>
        }
      />
      {items.length === 0 ? (
        <EmptyState title="No reviews yet" description="Add only what a real person told you and agreed to share. The website leaves the page out of its menus while this list is empty." />
      ) : (
        <ReviewList items={items} />
      )}
    </>
  );
}
