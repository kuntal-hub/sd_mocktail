"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { TimePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { addDays, toLocalDate } from "@/core/dates";
import {
  type CardLanguage,
  DESIGN_EVENT_TYPES,
  DESIGN_LIMITS,
  type DesignEventType,
  INVITATION_FOR,
  INVITATION_TEMPLATES,
  type InvitationContent,
  type InvitationTemplate,
  invitationWithSamples,
  nameFields,
  type Samples,
  type Words,
} from "@/core/designs";
import { MEDIA_PURPOSES } from "@/core/media";
import { MAX_PHOTO_PICK_BYTES } from "@/core/vendor-work";
import { cardReplyAction } from "@/modules/guests/actions";
import type { CardReplies } from "@/modules/guests/card";
import { shrinkPhoto } from "@/modules/media/components/shrink-photo";
import { uploadFile } from "@/modules/media/components/upload-file";
import type { CardDictionary } from "./card-parts";
import type { CardLook } from "./design-card";
import { ColorChoice, Editor, EditorPart, type EditorProps, LanguageChoice, TemplateChoice, WordsField } from "./editor-parts";
import { DateField } from "./menu-editor";

const same = (a: Words, b: Words) => a.en === b.en && a.bn === b.bn;

export function InvitationEditor({
  initial,
  dictionary,
  samples,
  starters,
  events,
  ...rest
}: EditorProps & {
  initial: { template: InvitationTemplate; colorSet: number; language: CardLanguage; content: InvitationContent; photoId: string | null; reply: ReplyChoice | null };
  /** the customer's own events, whose guests can answer from the card */
  events: { id: string; name: string }[];
  dictionary: CardDictionary;
  samples: Samples;
  starters: Record<DesignEventType, { title: Words; message: Words }>;
}) {
  const t = useTranslations("designs");
  const [template, setTemplate] = React.useState(initial.template);
  const [colorSet, setColorSet] = React.useState(initial.colorSet);
  const [language, setLanguage] = React.useState(initial.language);
  const [content, setContent] = React.useState(initial.content);
  const [photo, setPhoto] = React.useState<{ id: string; url: string } | null>(
    initial.photoId ? { id: initial.photoId, url: `/api/photos/${initial.photoId}` } : null,
  );
  const [reply, setReply] = React.useState(initial.reply);
  const [exampleDay] = React.useState(() => addDays(toLocalDate(), 60));
  const set = (change: Partial<InvitationContent>) => setContent((now) => ({ ...now, ...change }));

  const { eventType } = content;
  const sample = invitationWithSamples(content, samples, exampleDay);
  const look = (shown: InvitationContent, key = template, colors = colorSet, photoUrl = photo?.url ?? null): CardLook => ({
    kind: "invitation",
    template: key,
    content: shown,
    language,
    colorSet: colors,
    dictionary,
    photoUrl,
    reply: reply && reply.links[language === "en" ? "en" : "bn"],
  });

  const choose = (key: InvitationTemplate) => {
    setTemplate(key);
    setColorSet(0);
  };
  /** A new occasion brings its own first words and design, but never replaces what someone wrote. */
  const changeType = (type: DesignEventType) => {
    const [old, next] = [starters[eventType], starters[type]];
    set({
      eventType: type,
      title: same(content.title, old.title) ? next.title : content.title,
      message: same(content.message, old.message) ? next.message : content.message,
    });
    if (!INVITATION_FOR[template].includes(type)) choose(INVITATION_TEMPLATES.find((key) => INVITATION_FOR[key].includes(type))!);
  };

  const suited = INVITATION_TEMPLATES.filter((key) => INVITATION_FOR[key].includes(eventType));
  const others = INVITATION_TEMPLATES.filter((key) => !suited.includes(key));
  const example = (key: InvitationTemplate) => {
    const starter = starters[eventType];
    const empty = { en: "", bn: "" };
    const blank = { ...content, ...starter, names: empty, secondNames: empty, venue: empty, address: empty, hosts: empty, date: "", time: "" };
    return { ...look(invitationWithSamples(blank, samples, exampleDay).content, key, key === template ? colorSet : 0, null), reply: null };
  };
  const [first, second] = nameFields(eventType);
  const field = { language, max: DESIGN_LIMITS.short };

  return (
    <Editor
      {...rest}
      input={{ kind: "invitation", template, colorSet, language, content, photoId: photo?.id ?? "", replyEventId: reply?.eventId ?? "" } as { kind: "invitation" }}
      look={look(content)}
      preview={look(sample.content)}
      missing={sample.missing.map((name) => t(`fields.${name as Exclude<typeof name, "dishes">}`))}
    >
      <EditorPart title={t("style")}>
        <Field label={t("occasion")} className="max-w-sm">
          <ChoiceSelect value={eventType} onValueChange={changeType} options={DESIGN_EVENT_TYPES.map((value) => ({ value, label: t(`occasions.${value}`) }))} />
        </Field>
        <LanguageChoice value={language} onChange={setLanguage} />
        <TemplateChoice key={`for-${eventType}`} label={t("styleFor")} templates={suited} value={template} onChange={choose} lookFor={example} />
        <ColorChoice template={template} value={colorSet} onChange={setColorSet} />
        <TemplateChoice key={`other-${eventType}`} label={t("styleOther")} templates={others} value={template} onChange={choose} lookFor={example} />
      </EditorPart>

      <EditorPart title={t("words")}>
        <WordsField label={t("fields.title")} value={content.title} onChange={(title) => set({ title })} {...field} />
        <WordsField label={t(`fields.${first}`)} value={content.names} onChange={(names) => set({ names })} {...field} />
        {second ? <WordsField label={t(`fields.${second}`)} value={content.secondNames} onChange={(secondNames) => set({ secondNames })} {...field} /> : null}
        <WordsField label={t("fields.message")} value={content.message} onChange={(message) => set({ message })} language={language} max={DESIGN_LIMITS.message} rows={4} />
        <DateField value={content.date} onChange={(date) => set({ date })} />
        <Field label={t("fields.time")} className="max-w-xs">
          <TimePicker value={content.time || null} onValueChange={(time) => set({ time: time ?? "" })} />
        </Field>
        <WordsField label={t("fields.venue")} value={content.venue} onChange={(venue) => set({ venue })} language={language} max={DESIGN_LIMITS.line} />
        <WordsField label={t("fields.address")} value={content.address} onChange={(address) => set({ address })} language={language} max={DESIGN_LIMITS.message} rows={2} />
        <WordsField label={t("fields.hosts")} value={content.hosts} onChange={(hosts) => set({ hosts })} language={language} max={DESIGN_LIMITS.line} rows={2} />
      </EditorPart>

      <EditorPart title={t("fields.photo")}>
        <PhotoField photo={photo} onChange={setPhoto} />
      </EditorPart>

      {events.length > 0 ? (
        <EditorPart title={t("reply.title")}>
          <ReplyField events={events} value={reply} onChange={setReply} />
        </EditorPart>
      ) : null}
    </Editor>
  );
}

export interface ReplyChoice {
  eventId: string;
  links: CardReplies;
}

/** Puts the reply link of an event on the card. The link is made when the event is chosen. */
function ReplyField({ events, value, onChange }: { events: { id: string; name: string }[]; value: ReplyChoice | null; onChange: (value: ReplyChoice | null) => void }) {
  const t = useTranslations("designs.reply");
  const text = useErrorText();
  const [error, setError] = React.useState<string>();
  const [, start] = React.useTransition();
  const choose = (eventId: string) =>
    start(async () => {
      setError(undefined);
      if (!eventId) return onChange(null);
      const result = await cardReplyAction(eventId).catch(() => null);
      if (result?.ok) onChange({ eventId, links: result.data });
      else setError(text(result ? result.error : { messageKey: "errors.offline" }));
    });
  return (
    <Field label={t("event")} help={t("help")} error={error} className="max-w-sm">
      <ChoiceSelect value={value?.eventId ?? ""} onValueChange={choose} options={[{ value: "", label: t("none") }, ...events.map((e) => ({ value: e.id, label: e.name }))]} />
    </Field>
  );
}

/** The photo is sent at once but belongs to the card only after saving; forgotten ones are cleared away. */
function PhotoField({ photo, onChange }: { photo: { id: string; url: string } | null; onChange: (photo: { id: string; url: string } | null) => void }) {
  const t = useTranslations("designs");
  const text = useErrorText();
  const [added, setAdded] = React.useState(false);
  const picked = React.useRef<File | null>(null);
  if (photo) {
    return (
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.url} alt={t("photoAlt")} className="size-24 rounded-crisp bg-ivory-deep object-cover" />
        <div className="flex flex-col items-start gap-1">
          {added ? <p role="status">{t("photoReady")}</p> : null}
          <Button
            variant="quiet"
            size="sm"
            className="-ml-3"
            onClick={() => {
              setAdded(false);
              onChange(null);
            }}
          >
            {t("removePhoto")}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <Field label={t("fields.photo")} optional help={t("photoHelp")}>
      <FileUpload
        accept={[...MEDIA_PURPOSES.design_photo.types]}
        typesLabel={t("photoTypes")}
        maxBytes={MAX_PHOTO_PICK_BYTES}
        upload={async (file, onProgress, signal) => {
          const small = await shrinkPhoto(file);
          if (!small) throw new Error(t("photoUnreadable"));
          picked.current = small;
          const id = await uploadFile("design_photo", small, text, onProgress, signal);
          return { key: id, name: file.name, size: small.size };
        }}
        onUploaded={({ key }) => {
          setAdded(true);
          onChange({ id: key, url: URL.createObjectURL(picked.current!) });
        }}
      />
    </Field>
  );
}
