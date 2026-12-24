import type { Metadata } from "next";
import { OwnerTwoFactorForm } from "@/modules/users/components/admin/owner-sign-in";

export const metadata: Metadata = { title: "Two-step sign in" };

export default function OwnerTwoFactorPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-h2 text-forest">Second step</h1>
        <p className="text-charcoal-muted">Your password was right. Now confirm it is really you.</p>
      </div>
      <OwnerTwoFactorForm />
    </div>
  );
}
