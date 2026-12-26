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
        description="Reviews customers wrote after a completed booking, and words people gave you directly. A customer review is on the website only after you show it."
        actions={
          <Button asChild>
            <Link href="/admin/reviews/new">Add testimonial</Link>
          </Button>
        }
      />
      {items.length === 0 ? (
        <EmptyState title="No reviews yet" description="Customers can write one after their event. You can also add what a real person told you and agreed to share. The website leaves the page out of its menus while this list is empty." />
      ) : (
        <ReviewList items={items} />
      )}
    </>
  );
}
