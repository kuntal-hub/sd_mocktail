"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** The list component refuses an empty value, so "" travels under this name. */
const NONE = "none";

/** One choice from a short list. An option may have the value "", such as "The business". */
export function ChoiceSelect<Value extends string>({
  value,
  onValueChange,
  options,
  placeholder,
  ...field
}: {
  value: Value | "";
  onValueChange: (value: Value) => void;
  options: readonly { value: Value; label: string }[];
  placeholder?: string;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const hasEmpty = options.some((o) => o.value === "");
  return (
    <Select
      value={value === "" && hasEmpty ? NONE : value}
      onValueChange={(v) => onValueChange((v === NONE ? "" : v) as Value)}
    >
      <SelectTrigger {...field}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value === "" ? NONE : o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Options from a list of keys and their labels, in the order of the list. */
export function optionsFrom<Key extends string>(keys: readonly Key[], labels: Readonly<Record<Key, string>>) {
  return keys.map((value) => ({ value, label: labels[value] }));
}
