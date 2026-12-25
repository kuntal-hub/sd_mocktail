"use client";

import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from "lucide-react";
import * as React from "react";
import { Controller, useFieldArray } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MEDIA_PURPOSES } from "@/core/media";
import { uploadFile } from "@/modules/media/components/upload-file";
import { addContentPhotoAction, saveContentBlockAction } from "../../actions";
import { type BlockKey, BLOCKS, isPolicy } from "../../blocks";
import { type ContentBlockForm, contentBlock } from "../../schema";

const EMPTY = { titleEn: "", titleBn: "", textEn: "", textBn: "", photoId: "" };

/** One form for every website text (D-022): what it shows comes from the block's rule. */
export function ContentEditor({ blockKey, values, photos }: { blockKey: BlockKey; values: ContentBlockForm; photos: Record<string, string> }) {
  const rule = BLOCKS[blockKey];
  const save = useVersionedSave(values.version);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: contentBlock,
    defaultValues: values,
    action: (v) => save((version) => saveContentBlockAction({ ...v, version })),
  });
  const list = useFieldArray({ control: form.control, name: "items" });
  const [addresses, setAddresses] = React.useState(photos);
  const itemsError = form.formState.errors.items?.message ?? form.formState.errors.items?.root?.message;
  const text = useErrorText();
  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-8">
      {rule.heading ? (
        <Pair>
          <Field label={`${rule.heading} (English)`} optional error={errorFor("headingEn")}>
            <Input {...form.register("headingEn")} />
          </Field>
          <Field label={`${rule.heading} (Bengali)`} optional error={errorFor("headingBn")}>
            <Input lang="bn" {...form.register("headingBn")} />
          </Field>
        </Pair>
      ) : null}
      {rule.text ? (
        <Pair>
          <Field label={`${rule.text} (English)`} optional error={errorFor("textEn")}>
            <Textarea rows={blockKey === "about" ? 8 : 3} {...form.register("textEn")} />
          </Field>
          <Field label={`${rule.text} (Bengali)`} optional error={errorFor("textBn")}>
            <Textarea rows={blockKey === "about" ? 8 : 3} lang="bn" {...form.register("textBn")} />
          </Field>
        </Pair>
      ) : null}
      {rule.items ? (
        <div className="flex flex-col gap-4">
          {list.fields.length === 0 ? <p className="text-charcoal-muted">Nothing here yet.</p> : null}
          <ol className="flex flex-col gap-4">
            {list.fields.map((field, i) => {
              const name = `${rule.items!.one[0]!.toUpperCase()}${rule.items!.one.slice(1)} ${i + 1}`;
              return (
                <li key={field.id} className="rounded-panel border border-line bg-white p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="font-display text-h4 text-forest">{name}</h2>
                    <div className="flex">
                      <IconButton type="button" label={`Move ${name} up`} disabled={i === 0} onClick={() => list.move(i, i - 1)}>
                        <ArrowUpIcon />
                      </IconButton>
                      <IconButton type="button" label={`Move ${name} down`} disabled={i === list.fields.length - 1} onClick={() => list.move(i, i + 1)}>
                        <ArrowDownIcon />
                      </IconButton>
                      <IconButton type="button" label={`Remove ${name}`} onClick={() => list.remove(i)}>
                        <Trash2Icon />
                      </IconButton>
                    </div>
                  </div>
                  <div className="flex flex-col gap-4">
                    <Pair>
                      <Field label={`${rule.items!.title} (English)`} error={errorFor(`items.${i}.titleEn`)}>
                        <Input {...form.register(`items.${i}.titleEn`)} />
                      </Field>
                      <Field label={`${rule.items!.title} (Bengali)`} optional error={errorFor(`items.${i}.titleBn`)}>
                        <Input lang="bn" {...form.register(`items.${i}.titleBn`)} />
                      </Field>
                    </Pair>
                    <Pair>
                      <Field label={`${rule.items!.text} (English)`} error={errorFor(`items.${i}.textEn`)}>
                        <Textarea rows={4} {...form.register(`items.${i}.textEn`)} />
                      </Field>
                      <Field label={`${rule.items!.text} (Bengali)`} optional error={errorFor(`items.${i}.textBn`)}>
                        <Textarea rows={4} lang="bn" {...form.register(`items.${i}.textBn`)} />
                      </Field>
                    </Pair>
                    {rule.items!.photo ? (
                      <Controller
                        control={form.control}
                        name={`items.${i}.photoId`}
                        render={({ field: photo }) => (
                          <PhotoField
                            src={photo.value ? addresses[photo.value] : undefined}
                            onRemove={() => photo.onChange("")}
                            onAdded={(id, src) => {
                              setAddresses((old) => ({ ...old, [id]: src }));
                              photo.onChange(id);
                            }}
                          />
                        )}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
          <FormMessage>{itemsError ? text({ messageKey: itemsError }) : null}</FormMessage>
          {list.fields.length < rule.items.max ? (
            <Button type="button" variant="secondary" className="self-start" onClick={() => list.append(EMPTY)}>
              Add {rule.items.one}
            </Button>
          ) : null}
        </div>
      ) : null}
      {isPolicy(blockKey) ? (
        <Controller
          control={form.control}
          name="reviewed"
          render={({ field }) => (
            <div className="flex min-h-11 items-start gap-3 rounded-panel border border-line bg-white p-4">
              <Checkbox id="reviewed" checked={field.value} onCheckedChange={(on) => field.onChange(on === true)} className="mt-0.5" />
              <label htmlFor="reviewed">
                I have read this text and it is right for my business.
                <span className="block text-small text-charcoal-muted">Until you tick this, visitors see the note “Draft: owner must review”.</span>
              </label>
            </div>
          )}
        />
      ) : null}
      <div className="sticky bottom-20 z-10 flex flex-col items-start gap-3 border-t border-line bg-ivory py-4 lg:bottom-0">
        {saved ? <FormMessage tone="success">Saved. The website shows it now.</FormMessage> : null}
        <FormMessage>{formError}</FormMessage>
        <Button type="submit" loading={busy}>
          Save changes
        </Button>
      </div>
    </form>
  );
}

const Pair = ({ children }: { children: React.ReactNode }) => <div className="grid gap-4 md:grid-cols-2">{children}</div>;

/** One photo: uploaded at once, used when the form is saved. */
function PhotoField({ src, onAdded, onRemove }: { src?: string; onAdded: (id: string, src: string) => void; onRemove: () => void }) {
  const text = useErrorText();
  const added = React.useRef<{ id: string; src: string } | null>(null);
  if (src) {
    return (
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- our own copy, already in the right size */}
        <img src={src} alt="The chosen photo" className="size-20 rounded-crisp object-cover" />
        <Button type="button" variant="secondary" size="sm" onClick={onRemove}>
          Remove photo
        </Button>
      </div>
    );
  }
  return (
    <Field label="Photo" optional>
      <FileUpload
        accept={[...MEDIA_PURPOSES.photo.types]}
        typesLabel="JPG, PNG or WebP"
        maxBytes={MEDIA_PURPOSES.photo.maxBytes}
        upload={async (file, onProgress, signal) => {
          const assetId = await uploadFile("photo", file, text, onProgress, signal);
          const result = await addContentPhotoAction(assetId).catch(() => null);
          if (!result?.ok) throw new Error(text(result ? result.error : { messageKey: "errors.offline" }));
          added.current = result.data;
          return { key: result.data.id, name: file.name, size: file.size };
        }}
        onUploaded={() => added.current && onAdded(added.current.id, added.current.src)}
      />
    </Field>
  );
}
