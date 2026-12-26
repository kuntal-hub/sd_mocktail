import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { toLocalDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { listEventTypes } from "@/modules/catalog/queries";
import { TestimonialForm } from "@/modules/reviews/components/admin/testimonial-form";
import { getTestimonialForm } from "@/modules/reviews/queries";
import type { TestimonialFormValues } from "@/modules/reviews/schema";

export const metadata: Metadata = { title: "Testimonial" };
export const instant = false;

const EMPTY: TestimonialFormValues = { id: "", name: "", date: "", eventTypeId: "", text: "", locale: "bn", permissionNote: "", permission: false, version: 0 };

/** One screen adds ("new") and corrects a testimonial. */
export default async function TestimonialPage({ params }: PageProps<"/admin/reviews/[id]">) {
  const owner = await ownerPage();
  const { id } = await params;
  const [values, eventTypes] = await Promise.all([id === "new" ? EMPTY : getTestimonialForm(owner, id), listEventTypes(owner)]);
  if (!values) notFound();
  return (
    <>
      <BackLink href="/admin/reviews">Reviews</BackLink>
      <PageHeader title={id === "new" ? "Add testimonial" : "Testimonial"} />
      <TestimonialForm key={values.version} values={values} eventTypes={eventTypes.map((e) => ({ id: e.id, name: e.name.en }))} today={toLocalDate(new Date())} />
    </>
  );
}
