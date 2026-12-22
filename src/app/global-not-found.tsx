import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Page not found | পেজটি খুঁজে পাওয়া যায়নি",
};

/**
 * 404 for URLs that match no route at all (outside /en and /bn), shown in both languages because the
 * visitor's language is not known here. Unknown paths under /en or /bn use [locale]/not-found.tsx.
 */
export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body>
        <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 px-6 py-16">
          <section className="flex flex-col gap-2">
            <h1 className="text-2xl leading-snug">This page could not be found</h1>
            <p>
              <Link href="/en" className="underline underline-offset-4">
                Go to the home page
              </Link>
            </p>
          </section>
          <section lang="bn" className="flex flex-col gap-2">
            <h2 className="text-2xl leading-snug">পেজটি খুঁজে পাওয়া যায়নি</h2>
            <p>
              <Link href="/bn" className="underline underline-offset-4">
                হোম পেজে যান
              </Link>
            </p>
          </section>
        </main>
      </body>
    </html>
  );
}
