import Form from "next/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Search above an owner list. The words live in the address bar, so a result can be kept or shared. */
export function ListSearch({
  path,
  label,
  value,
  keep = {},
  className,
}: {
  path: string;
  label: string;
  value: string;
  /** other address-bar values to keep, such as the chosen tab */
  keep?: Record<string, string | undefined>;
  className?: string;
}) {
  return (
    <Form action={path} role="search" className={cn("mb-6 flex max-w-xl gap-2", className)}>
      {Object.entries(keep).map(([name, v]) => (v ? <input key={name} type="hidden" name={name} value={v} /> : null))}
      <Input type="search" name="q" aria-label={label} placeholder={label} defaultValue={value} key={value} />
      <Button type="submit" variant="secondary">
        Search
      </Button>
    </Form>
  );
}

/** Reads one value from the address bar; repeated values are ignored. */
export function oneParam(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim().slice(0, 100) : "";
}
