"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { formatDateTime } from "@/core/dates";
import {
  CARD_COLORS,
  CARD_LANGUAGES,
  type CardLanguage,
  type InvitationTemplate,
  languagesOf,
  type MenuTemplate,
  type Words,
} from "@/core/designs";
import type { ShareDays } from "@/core/share";
import { useRouter } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import { SharePanel } from "@/modules/shares/components/share-panel";
import type { ShareLinkItem } from "@/modules/shares/queries";
import { saveDesignAction, shareDesignAction } from "../actions";
import { designEditorPath, designPrintPath } from "../paths";
import { type CardLook, DesignCard } from "./design-card";
import { SavePicture } from "./save-picture";

/** One text of the card in each language the card uses, both boxes side by side. */
export function WordsField({
  label,
  value,
  onChange,
  language,
  max,
  rows,
  help,
  error,
}: {
  label: string;
  value: Words;
  onChange: (value: Words) => void;
  language: CardLanguage;
  max: number;
  /** more than one makes it a larger box with line breaks */
  rows?: number;
  help?: string;
  error?: string;
}) {
  const t = useTranslations("designs");
  const languages = languagesOf(language);
  return (
    <div className={cn("grid gap-5", languages.length > 1 && "sm:grid-cols-2")}>
      {languages.map((lang, i) => {
        const props = {
          lang,
          maxLength: max,
          value: value[lang],
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [lang]: e.target.value }),
        };
        const name = languages.length === 1 ? label : lang === "bn" ? t("inBengali", { label }) : t("inEnglish", { label });
        return (
          <Field key={lang} label={name} help={help} error={i === 0 ? error : undefined}>
            {rows ? <Textarea rows={rows} {...props} /> : <Input {...props} />}
          </Field>
        );
      })}
    </div>
  );
}

/** A heading for one part of the form. */
export function EditorPart({ title, children }: { title: string; children: React.ReactNode }) {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5 border-t border-line pt-6 first:border-t-0 first:pt-0">
      <h2 id={id} className="font-display text-h4 text-forest">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function LanguageChoice({ value, onChange }: { value: CardLanguage; onChange: (value: CardLanguage) => void }) {
  const t = useTranslations("designs");
  return (
    <div className="flex flex-col items-start gap-1.5">
      <p className="font-medium">{t("language")}</p>
      <SegmentedControl aria-label={t("language")} value={value} onValueChange={(v) => onChange(v as CardLanguage)}>
        {CARD_LANGUAGES.map((lang) => (
          <SegmentedControlItem key={lang} value={lang}>
            {t(`languages.${lang}`)}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  );
}

/** Designs to pick from, each a small real card with example words. */
export function TemplateChoice<Key extends MenuTemplate | InvitationTemplate>({
  label,
  templates,
  value,
  onChange,
  lookFor,
}: {
  label: string;
  templates: readonly Key[];
  value: Key;
  onChange: (key: Key) => void;
  lookFor: (key: Key) => CardLook;
}) {
  const t = useTranslations("designs.templates");
  const name = React.useId();
  return (
    <fieldset className="min-w-0">
      <legend className="pb-3 font-medium">{label}</legend>
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
        {templates.map((key) => (
          <label key={key} className="group flex cursor-pointer flex-col gap-2">
            <input type="radio" name={name} value={key} checked={key === value} onChange={() => onChange(key)} className="peer sr-only" />
            <span
              aria-hidden="true"
              className="pointer-events-none block overflow-hidden rounded-crisp border border-line outline-offset-3 outline-forest group-hover:border-line-strong peer-checked:outline-3 peer-focus-visible:outline-3 peer-focus-visible:outline-dashed"
            >
              <Thumb look={lookFor(key)} />
            </span>
            <span className="flex flex-col">
              <span className="font-medium">{t(`${key as MenuTemplate | InvitationTemplate}.name`)}</span>
              <span className="text-small text-charcoal-muted">{t(`${key as MenuTemplate | InvitationTemplate}.about`)}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Drawn only once it comes near the screen: a form can show nine of them. */
const Thumb = React.memo(
  function Thumb({ look }: { look: CardLook }) {
    const frame = React.useRef<HTMLSpanElement>(null);
    const [near, setNear] = React.useState(false);
    React.useEffect(() => {
      if (near) return;
      const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "300px" });
      observer.observe(frame.current!);
      return () => observer.disconnect();
    }, [near]);
    return (
      <span ref={frame} className="block aspect-[1080/1527] w-full bg-ivory-deep">
        {near ? <DesignCard look={look} /> : null}
      </span>
    );
  },
  (a, b) => a.look.template === b.look.template && a.look.language === b.look.language && a.look.colorSet === b.look.colorSet,
);

export function ColorChoice({ template, value, onChange }: { template: MenuTemplate | InvitationTemplate; value: number; onChange: (n: number) => void }) {
  const t = useTranslations("designs");
  const name = React.useId();
  return (
    <fieldset>
      <legend className="pb-2 font-medium">{t("colors")}</legend>
      <div className="flex gap-4">
        {CARD_COLORS[template].map((c, i) => (
          <label key={i} className="cursor-pointer">
            <input type="radio" name={name} checked={i === value} onChange={() => onChange(i)} className="peer sr-only" />
            <span className="sr-only">{t("colorSet", { number: i + 1 })}</span>
            <span
              aria-hidden="true"
              className="flex h-11 w-20 overflow-hidden rounded-crisp border border-line-strong outline-offset-3 outline-forest peer-checked:outline-3 peer-focus-visible:outline-3 peer-focus-visible:outline-dashed"
            >
              {[c.paper, c.tint, c.accent, c.ink].map((color, k) => (
                <span key={k} className="flex-1" style={{ background: color }} />
              ))}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export interface EditorProps {
  /** null for a card that has not been saved */
  saved: { id: string; version: number; updatedAt: string } | null;
  links: ShareLinkItem[];
}

/**
 * The frame of both editors: the form beside the card on wide screens, one of the two at a time on
 * phones, and saving always within reach. `input` is what will be saved, `look` the card with only the
 * customer's own words, `preview` the same with examples where something is missing.
 */
export function Editor({
  saved,
  links,
  input,
  look,
  preview,
  missing,
  children,
}: EditorProps & {
  input: { kind: "menu_card" | "invitation" };
  look: CardLook;
  preview: CardLook;
  missing: string[];
  children: React.ReactNode;
}) {
  const t = useTranslations("designs");
  const locale = useLocale() as "en" | "bn";
  const text = useErrorText();
  const router = useRouter();
  const [tab, setTab] = React.useState<"edit" | "preview">("edit");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fits, setFits] = React.useState(true);
  const [version, setVersion] = React.useState(saved?.version ?? 0);

  const now = JSON.stringify(input);
  const [stored, setStored] = React.useState(saved ? now : null);
  const [touched, setTouched] = React.useState(false);
  const [first] = React.useState(now);
  if (!touched && now !== first) setTouched(true);
  const dirty = stored === null ? touched : stored !== now;

  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    setBusy(true);
    setError(null);
    const result = await saveDesignAction({ ...input, id: saved?.id ?? "", version }).catch(() => null);
    setBusy(false);
    if (!result?.ok) return setError(text(result ? result.error : { messageKey: "errors.offline" }));
    setStored(now);
    if (saved) setVersion(version + 1);
    else router.replace(designEditorPath(input.kind, result.data));
  }

  // Typing stays quick: the card follows a moment later.
  const shown = React.useDeferredValue(preview);
  const previewLook = useSame(shown);
  const status = dirty
    ? t("unsaved")
    : saved
      ? t("saved", { date: formatDateTime(new Date(saved.updatedAt), locale) })
      : t("notSaved");

  return (
    <div className="flex flex-col gap-8">
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-ivory px-4 py-3 md:-mx-6 md:px-6">
        <SegmentedControl aria-label={t("view")} value={tab} onValueChange={(v) => setTab(v as "edit" | "preview")} className="lg:hidden">
          <SegmentedControlItem value="edit">{t("edit")}</SegmentedControlItem>
          <SegmentedControlItem value="preview">{t("preview")}</SegmentedControlItem>
        </SegmentedControl>
        <Button size="sm" onClick={save} loading={busy}>
          {t("save")}
        </Button>
        <p role="status" className="text-small text-charcoal-muted max-sm:basis-full">
          {status}
        </p>
      </div>
      <FormMessage>{error}</FormMessage>

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className={cn("flex min-w-0 flex-col gap-8", tab === "preview" && "max-lg:hidden")}>{children}</div>
        <section aria-label={t("previewLabel")} className={cn("flex min-w-0 flex-col gap-4 lg:sticky lg:top-24", tab === "edit" && "max-lg:hidden")}>
          <DesignCard look={previewLook} onFit={setFits} className="rounded-crisp shadow-float" />
          {fits ? null : <FormMessage>{t("tooMuch")}</FormMessage>}
          {missing.length > 0 ? <p className="text-small text-charcoal-muted">{t("examplesFor", { fields: missing.join(", ") })}</p> : null}
        </section>
      </div>

      <EditorUse>
        <UsePart title={t("picture")} help={t("pictureHelp")}>
          <SavePicture look={look} />
        </UsePart>
        <UsePart title={t("print")} help={t("printHelp")}>
          {saved ? (
            <Button asChild variant="secondary">
              <a href={designPrintPath(input.kind, saved.id)} target="_blank" rel="noreferrer">
                {t("openPrint")}
              </a>
            </Button>
          ) : (
            <p>{t("saveFirst")}</p>
          )}
        </UsePart>
        <UsePart title={t("share")} help={t("shareHelp")}>
          {saved ? (
            <SharePanel
              links={links}
              create={(days: ShareDays) => shareDesignAction({ id: saved.id, days })}
              message={(url) => t(input.kind === "menu_card" ? "shareMenu" : "shareInvitation", { url })}
            />
          ) : (
            <p>{t("saveFirst")}</p>
          )}
        </UsePart>
      </EditorUse>
    </div>
  );
}

function EditorUse({ children }: { children: React.ReactNode }) {
  const t = useTranslations("designs");
  return (
    <section className="flex flex-col gap-6 border-t border-line pt-8">
      <h2 className="font-display text-h3 text-forest">{t("use")}</h2>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[1fr_1fr_2fr]">{children}</div>
    </section>
  );
}

function UsePart({ title, help, children }: { title: string; help: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-stretch gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">{title}</h3>
        <p className="text-small text-charcoal-muted">{help}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** The same object while its content is the same, so the card is not measured again for nothing. */
function useSame(look: CardLook): CardLook {
  const key = JSON.stringify(look);
  const [kept, setKept] = React.useState({ key, look });
  if (kept.key === key) return kept.look;
  setKept({ key, look });
  return look;
}
