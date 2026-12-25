import { cn } from "@/lib/utils";

/** A plain select for tags: many of them stand side by side in the bulk bar, and "" means no choice. */
export function Choice({
  value,
  onChange,
  empty,
  options,
  className,
  ...field
}: {
  value: string;
  onChange: (value: string) => void;
  empty: string;
  options: { value: string; label: string }[];
  className?: string;
  id?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  return (
    <select
      {...field}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn("h-11 w-full rounded-crisp border border-line-strong bg-white px-3 text-body", className)}
    >
      <option value="">{empty}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
