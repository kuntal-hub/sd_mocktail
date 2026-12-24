import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { OwnerSignInForm } from "@/modules/users/components/admin/owner-sign-in";

export const metadata: Metadata = { title: "Sign in" };

export default function OwnerSignInPage({ searchParams }: PageProps<"/admin/sign-in">) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-h2 text-forest">Owner sign in</h1>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <FormFor query={searchParams} />
      </Suspense>
    </div>
  );
}

async function FormFor({ query }: { query: PageProps<"/admin/sign-in">["searchParams"] }) {
  const { next } = await query;
  return <OwnerSignInForm next={typeof next === "string" ? next : undefined} />;
}
