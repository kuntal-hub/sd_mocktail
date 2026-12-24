import { LogoMark } from "@/components/brand/logo/logo-mark";

/** The owner's own door: nothing on the public site links here (ACC-05). */
export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-forest px-4 py-10">
      <main id="main" className="surface-ivory w-full max-w-md rounded-panel p-6 sm:p-10">
        <LogoMark label="SD Mocktail & Event Management" size={56} className="mb-6" />
        {children}
      </main>
    </div>
  );
}
