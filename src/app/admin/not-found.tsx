import Link from "next/link";

/** Same words as the public "not found" page, so it says nothing about what is behind this address. */
export default function AdminNotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-2xl leading-snug">This page could not be found</h1>
      <p>The link may be old or mistyped. Check the address, or start again from the home page.</p>
      <p>
        <Link href="/en" className="underline underline-offset-4">
          Go to the home page
        </Link>
      </p>
    </main>
  );
}
