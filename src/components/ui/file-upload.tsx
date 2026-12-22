"use client";

import { FileIcon, UploadIcon, XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { intlLocale } from "@/core/dates";
import { cn } from "@/lib/utils";
import { IconButton } from "./button";

/**
 * FileUpload (DESIGN-SYSTEM §6.1). Checks type and size in the browser for a quick answer, shows
 * real progress reported by the `upload` function, and shows the server's error if it refuses.
 * The component never uploads by itself: the caller passes `upload` (signed direct upload, wired
 * in Phase 2 task 2.11). The server checks type, size and content again.
 */
export interface UploadedFile {
  key: string;
  name: string;
  size: number;
}

export interface FileUploadProps {
  /** MIME types or extensions, e.g. ["image/jpeg", "image/png", ".pdf"] */
  accept: string[];
  /** human list for the hint, e.g. "JPG, PNG or PDF" */
  typesLabel: string;
  maxBytes: number;
  upload: (file: File, onProgress: (fraction: number) => void, signal: AbortSignal) => Promise<UploadedFile>;
  onUploaded: (file: UploadedFile) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

function matches(file: File, accept: string[]): boolean {
  const name = file.name.toLowerCase();
  return accept.some((a) => (a.startsWith(".") ? name.endsWith(a.toLowerCase()) : a.endsWith("/*") ? file.type.startsWith(a.slice(0, -1)) : file.type === a));
}

type State = { kind: "idle" } | { kind: "uploading"; name: string; progress: number } | { kind: "error"; message: string };

export function FileUpload({ accept, typesLabel, maxBytes, upload, onUploaded, id, disabled, className, ...aria }: FileUploadProps) {
  const t = useTranslations("ui");
  const locale = useLocale() as "en" | "bn";
  const [state, setState] = React.useState<State>({ kind: "idle" });
  const [dragging, setDragging] = React.useState(false);
  const abortRef = React.useRef<AbortController | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const autoId = React.useId();
  const inputId = id ?? autoId;

  const size = new Intl.NumberFormat(intlLocale(locale), { style: "unit", unit: "megabyte", maximumFractionDigits: 1 }).format(maxBytes / 1_000_000);

  async function handle(file: File | undefined) {
    if (!file) return;
    if (!matches(file, accept)) return setState({ kind: "error", message: t("upload.wrongType", { name: file.name, types: typesLabel }) });
    if (file.size > maxBytes) return setState({ kind: "error", message: t("upload.tooLarge", { name: file.name, size }) });
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ kind: "uploading", name: file.name, progress: 0 });
    try {
      const done = await upload(file, (p) => setState({ kind: "uploading", name: file.name, progress: Math.max(0, Math.min(1, p)) }), controller.signal);
      setState({ kind: "idle" });
      onUploaded(done);
    } catch (err) {
      if (controller.signal.aborted) return setState({ kind: "idle" });
      setState({ kind: "error", message: err instanceof Error ? err.message : t("error.title") });
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const busy = state.kind === "uploading";

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!busy && !disabled) void handle(e.dataTransfer.files[0]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-2 rounded-panel border border-dashed border-line-strong bg-white px-4 py-6 text-center",
          "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--focus-ring) hover:bg-ivory",
          dragging && "border-forest bg-ivory-deep",
          (busy || disabled) && "pointer-events-none opacity-60",
        )}
      >
        <UploadIcon className="size-6 text-forest" aria-hidden="true" />
        <span className="font-medium text-forest">
          {t("upload.choose")} <span className="font-normal text-charcoal-muted">{t("upload.drop")}</span>
        </span>
        <span className="text-small text-charcoal-muted">{t("upload.allowed", { types: typesLabel, size })}</span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept.join(",")}
          disabled={busy || disabled}
          className="sr-only"
          onChange={(e) => void handle(e.target.files?.[0])}
          {...aria}
        />
      </label>
      {state.kind === "uploading" ? (
        <div className="flex items-center gap-3 rounded-crisp border border-line bg-white p-3">
          <FileIcon className="size-5 shrink-0 text-charcoal-muted" aria-hidden="true" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="truncate text-small">{t("upload.uploading", { name: state.name })}</span>
            <div
              role="progressbar"
              aria-label={t("upload.uploading", { name: state.name })}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(state.progress * 100)}
              className="h-1.5 overflow-hidden rounded-pill bg-ivory-deep"
            >
              <div className="h-full origin-left bg-forest transition-transform duration-120" style={{ transform: `scaleX(${state.progress})` }} />
            </div>
          </div>
          <IconButton label={t("upload.remove", { name: state.name })} onClick={() => abortRef.current?.abort()}>
            <XIcon />
          </IconButton>
        </div>
      ) : null}
      {state.kind === "error" ? (
        <p role="alert" className="text-small font-medium text-danger">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
