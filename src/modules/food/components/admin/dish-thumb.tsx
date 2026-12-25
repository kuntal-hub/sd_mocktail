import Image from "next/image";
import { DishIllustration } from "@/components/brand/illustrations";
import { cn } from "@/lib/utils";
import type { DishCategoryKey } from "../../constants";

/** The dish's photo, or the drawing of its category. Decorative: the name stands beside it. */
export function DishThumb({ imageUrl, kind, className }: { imageUrl: string | null; kind: DishCategoryKey | null; className?: string }) {
  const box = cn("h-12 w-16 shrink-0 rounded-crisp bg-ivory-deep", className);
  return imageUrl ? (
    <Image src={imageUrl} alt="" width={128} height={96} unoptimized className={cn(box, "object-cover")} />
  ) : (
    <DishIllustration kind={kind ?? "custom"} className={cn(box, "p-1 text-forest")} />
  );
}
