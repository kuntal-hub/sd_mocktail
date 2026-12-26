"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { CheckField, ChoiceSelect } from "@/components/admin/fields";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Combobox } from "@/components/ui/command";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { formatINR } from "@/core/money";
import { COMPONENT_KEYS, QUANTITY_RULE_TYPES, type ComponentKey } from "@/core/pricing";
import { TYPE_NAMES } from "@/modules/catering/names";
import { dishChoices } from "@/modules/food/components/admin/dish-form";
import { discardDraftAction, previewDraftAction, saveDraftAction, sendDraftAction } from "../../actions";
import type { Preview, QuotationRecord, QuoteChoices } from "../../queries";
import { quoteInput, type QuoteInput } from "../../schema";
import { PriceTable } from "./price-table";

const COMPONENT_NAMES: Record<ComponentKey, string> = {
  serving_staff: "Serving staff",
  buffet_setup: "Buffet setup",
  buffet_management: "Buffet management",
  plate_distribution: "Plate distribution",
  water_service: "Water service",
  table_service: "Table service",
  utensils_crockery: "Plates and utensils",
  transport: "Transport",
  cleanup: "Cleaning up",
  additional_counters: "Extra counters",
  catering_management: "Catering manager",
};

let counter = 0;
const newKey = (kind: string) => `${kind}${Date.now().toString(36)}${(counter++).toString(36)}`;
const wholeOrZero = (text: string) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : 0);

/**
 * The quotation builder (QT-01, QT-02, QT-04). The owner chooses, the server prices: every change is
 * sent to the engine and the table on the right shows its answer. Nothing is added up here.
 */
export function Builder({ quotation, choices, first }: { quotation: QuotationRecord; choices: QuoteChoices; first: Preview }) {
  const router = useRouter();
  const text = useErrorText();
  const [draft, setDraft] = React.useState<QuoteInput>(quotation.input);
  const [version, setVersion] = React.useState(quotation.version);
  const [savedDraft, setSavedDraft] = React.useState(quotation.input);
  const [preview, setPreview] = React.useState(first);
  /** the draft whose price is on the screen */
  const [priced, setPriced] = React.useState(quotation.input);
  const [problems, setProblems] = React.useState<Map<string, string>>(new Map());
  const [message, setMessage] = React.useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const set = (part: Partial<QuoteInput>) => {
    setDraft((d) => ({ ...d, ...part }));
    setMessage(null);
  };
  const changed = draft !== savedDraft;

  // Ask the server for the price a moment after the last change; a late answer never replaces a newer one.
  React.useEffect(() => {
    if (priced === draft || !quoteInput.safeParse(draft).success) return;
    let current = true;
    const timer = setTimeout(async () => {
      const result = await previewDraftAction({ revisionId: quotation.id, input: draft }).catch(() => null);
      if (!current) return;
      if (result?.ok) setPreview(result.data);
      setPriced(draft); // without an answer the old price stays, and sending asks the server again
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [draft, priced, quotation.id]);

  /** Returns the version after saving, or null when it was not saved. */
  const save = async (): Promise<number | null> => {
    const parsed = quoteInput.safeParse(draft);
    if (!parsed.success) {
      setProblems(new Map(parsed.error.issues.map((i) => [i.path.join("."), text({ messageKey: i.message })])));
      setMessage({ tone: "error", text: "Not saved yet. The fields marked in red need another look." });
      return null;
    }
    setProblems(new Map());
    if (!changed) return version;
    const result = await saveDraftAction({ revisionId: quotation.id, version, input: draft }).catch(() => null);
    if (!result?.ok) {
      setMessage({ tone: "error", text: text(result ? result.error : { messageKey: "errors.offline" }) });
      return null;
    }
    setSavedDraft(draft);
    setVersion(version + 1);
    return version + 1;
  };

  const onSave = async () => {
    setBusy(true);
    if ((await save()) !== null) setMessage({ tone: "success", text: "Saved." });
    setBusy(false);
  };

  const onSend = async () => {
    const saved = await save();
    if (saved === null) return;
    const fresh = await previewDraftAction({ revisionId: quotation.id, input: draft }).catch(() => null);
    const total = fresh?.ok ? fresh.data.totals?.totalPaise : undefined;
    if (total !== preview.totals?.totalPaise && fresh?.ok) {
      setPreview(fresh.data);
      setMessage({ tone: "error", text: "The price changed while you were writing. Check the new total, then send it again." });
      return;
    }
    const result = await sendDraftAction({ revisionId: quotation.id, version: saved, expectedTotalPaise: total ?? 0 }).catch(() => null);
    if (!result?.ok) {
      setMessage({ tone: "error", text: text(result ? result.error : { messageKey: "errors.offline" }) });
      return;
    }
    toast.success(`Quotation ${quotation.number} is sent.`);
    router.refresh();
  };

  const error = (path: string) => problems.get(path);
  const pkg = choices.packages.find((p) => p.id === draft.packageId);
  const choosePackage = (id: string) => {
    const next = choices.packages.find((p) => p.id === id);
    // An own price for a part of the other package means nothing for this one.
    const keep = (x: { lineId: string }) => !x.lineId.startsWith("package_");
    set({ packageId: id, ...next?.set, overrides: draft.overrides.filter(keep), costs: draft.costs.filter(keep) });
  };
  const outside = pkg && ((pkg.minGuests !== null && draft.guests < pkg.minGuests) || (pkg.maxGuests !== null && draft.guests > pkg.maxGuests));
  const type = choices.cateringTypes.find((t) => t.type === draft.cateringType);
  // Transport is normally a matter of the zone; in a package it can be one of the extras.
  const extras = COMPONENT_KEYS.filter((k) => type?.optional.includes(k) || draft.components.some((c) => c.key === k));
  const dish = React.useMemo(() => new Map(choices.dishes.map((d) => [d.id, d])), [choices.dishes]);
  const service = (id: string) => choices.services.find((s) => s.id === id);
  // A draft with a mistake in it gets no new price; "send" then points at the mistake.
  const calculating = priced !== draft && quoteInput.safeParse(draft).success;
  const canSend = preview.ready && !calculating && !busy;

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:items-start">
      <div className="flex min-w-0 flex-col gap-10">
        <Part title="Guests and catering">
          {choices.packages.length > 0 ? (
            <Field
              label="Package"
              help="Choosing one replaces the menu, the extras and the services below with what is in it. Whatever you change after that changes the price by the difference."
            >
              <ChoiceSelect
                value={draft.packageId}
                none="No package"
                onValueChange={choosePackage}
                choices={choices.packages.map((p) => ({ value: p.id, label: `${p.name}, ${p.pricePaise === null ? "no price yet" : formatINR(p.pricePaise)}` }))}
              />
            </Field>
          ) : null}
          {outside ? (
            <p className="text-small text-warning">
              On the website this package is {pkg.minGuests !== null ? `from ${pkg.minGuests} ` : ""}
              {pkg.maxGuests !== null ? `up to ${pkg.maxGuests} ` : ""}guests. You may still offer it.
            </p>
          ) : null}
          <Field label="Guests" error={error("guests")}>
            <Input
              inputMode="numeric"
              className="max-w-40"
              value={draft.guests || ""}
              onChange={(e) => set({ guests: wholeOrZero(e.target.value) })}
            />
          </Field>
          <Field label="Catering type" error={error("cateringType")}>
            <ChoiceSelect
              value={draft.cateringType}
              none={pkg ? undefined : "No catering"}
              onValueChange={(cateringType) =>
                set({
                  cateringType,
                  components: draft.components.filter((c) => choices.cateringTypes.find((t) => t.type === cateringType)?.optional.includes(c.key)),
                })
              }
              choices={choices.cateringTypes.map((t) => ({ value: t.type, label: TYPE_NAMES[t.type] }))}
            />
          </Field>
          {type && type.type !== "SERVING_ONLY" ? (
            <div className="flex flex-col gap-3">
              <h3 className="font-medium">
                Menu <span className="font-normal text-charcoal-muted">({preview.itemCount ?? 0} items for the plate rate)</span>
              </h3>
              {draft.menu.length === 0 && choices.menus.length > 0 ? (
                <Field label="Start from a menu of yours" optional>
                  <ChoiceSelect
                    value=""
                    onValueChange={(id) => set({ menu: (choices.menus.find((m) => m.id === id)?.slots ?? []).map((s) => ({ ...s, dishIds: [...s.dishIds] })) })}
                    choices={choices.menus.map((m) => ({ value: m.id, label: m.name }))}
                  />
                </Field>
              ) : null}
              <Combobox
                value={null}
                placeholder="Add a dish"
                searchPlaceholder="Search in English or Bengali"
                aria-label="Add a dish"
                options={dishChoices(choices.dishes.filter((d) => d.usable && !draft.menu.some((m) => m.dishIds.includes(d.id))))}
                onValueChange={(id) => id && set({ menu: [...draft.menu, { key: newKey("dish"), rule: "single", dishIds: [id] }] })}
              />
              {draft.menu.length > 0 ? (
                <ol className="grid gap-x-6 rounded-panel border border-line bg-white px-4 py-2 sm:grid-cols-2">
                  {draft.menu.map((slot, i) => {
                    const names = slot.dishIds.map((id) => dish.get(id)?.nameEn ?? "Archived dish");
                    const label = slot.rule === "alternatives" ? names.join(" and ") : (names[0] ?? "");
                    return (
                      <li key={slot.key} className="flex min-h-11 items-center gap-2">
                        <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
                        {slot.dishIds.some((id) => dish.get(id)?.premium) ? <Badge>Premium</Badge> : null}
                        <IconButton type="button" label={`Remove ${label}`} onClick={() => set({ menu: draft.menu.filter((_, j) => j !== i) })}>
                          <XIcon />
                        </IconButton>
                      </li>
                    );
                  })}
                </ol>
              ) : null}
            </div>
          ) : null}
          {type && extras.length > 0 ? (
            <fieldset>
              <legend className="mb-2 font-medium">Extras for the catering</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {extras.map((key) => (
                  <CheckField
                    key={key}
                    label={COMPONENT_NAMES[key]}
                    value={draft.components.some((c) => c.key === key)}
                    onValueChange={(on) =>
                      set({ components: on ? [...draft.components, { key, qty: null }] : draft.components.filter((c) => c.key !== key) })
                    }
                  />
                ))}
              </div>
            </fieldset>
          ) : null}
        </Part>

        <Part title="Services">
          {draft.services.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {draft.services.map((s, i) => {
                const info = service(s.serviceId);
                const rule = info?.rules.find((r) => r.id === s.ruleId) ?? info?.rules[0];
                const change = (part: Partial<QuoteInput["services"][number]>) =>
                  set({ services: draft.services.map((x, j) => (j === i ? { ...x, ...part } : x)) });
                const name = info?.name ?? "Archived service";
                return (
                  <li key={`${s.serviceId}-${i}`} className="flex flex-col gap-3 rounded-panel border border-line bg-white p-4">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                        {name} {info ? <span className="font-normal text-charcoal-muted">({info.category})</span> : null}
                      </span>
                      <IconButton type="button" label={`Remove ${name}`} onClick={() => set({ services: draft.services.filter((_, j) => j !== i) })}>
                        <XIcon />
                      </IconButton>
                    </div>
                    {info && (info.rules.length > 1 || (rule && QUANTITY_RULE_TYPES.includes(rule.type))) ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {info.rules.length > 1 ? (
                          <Field label="Price to use">
                            <ChoiceSelect
                              value={s.ruleId}
                              none="Main price"
                              onValueChange={(ruleId) => change({ ruleId })}
                              choices={info.rules.map((r) => ({ value: r.id, label: r.name }))}
                            />
                          </Field>
                        ) : null}
                        {rule && QUANTITY_RULE_TYPES.includes(rule.type) ? (
                          <Field label="How many" help="Pieces, hours, days or trips, as the price says." error={error(`services.${i}.qty`)}>
                            <Input
                              inputMode="numeric"
                              value={s.qty ?? ""}
                              onChange={(e) => change({ qty: e.target.value.trim() === "" ? null : wholeOrZero(e.target.value) })}
                            />
                          </Field>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          <Combobox
            value={null}
            placeholder="Add a service"
            searchPlaceholder="Search services"
            aria-label="Add a service"
            options={choices.services.map((s) => ({ value: s.id, label: s.name, description: s.category }))}
            onValueChange={(id) => id && set({ services: [...draft.services, { serviceId: id, ruleId: "", qty: null }] })}
          />
          <Field label="Transport zone" optional error={error("zoneId")}>
            <ChoiceSelect
              value={draft.zoneId}
              none="No transport charge"
              onValueChange={(zoneId) => set({ zoneId })}
              choices={choices.zones.map((z) => ({ value: z.id, label: z.name }))}
            />
          </Field>
        </Part>

        <Part title="Your own lines" description="For something that is not in your catalogue. The customer sees the name and the price.">
          {draft.lines.map((line, i) => {
            const change = (part: Partial<QuoteInput["lines"][number]>) => set({ lines: draft.lines.map((l, j) => (j === i ? { ...l, ...part } : l)) });
            return (
              <div key={line.id} className="grid gap-3 rounded-panel border border-line bg-white p-4 sm:grid-cols-2">
                <Field label="Name in English" error={error(`lines.${i}.nameEn`)}>
                  <Input value={line.nameEn} onChange={(e) => change({ nameEn: e.target.value })} />
                </Field>
                <Field label="Name in Bengali" optional>
                  <Input lang="bn" value={line.nameBn} onChange={(e) => change({ nameBn: e.target.value })} />
                </Field>
                <Field label="Price" error={error(`lines.${i}.amountPaise`)}>
                  <MoneyInput value={line.amountPaise} onValueChange={(amountPaise) => change({ amountPaise })} />
                </Field>
                <Field label="Your note" optional help="Only you see it.">
                  <Input value={line.note} onChange={(e) => change({ note: e.target.value })} />
                </Field>
                <Button
                  type="button"
                  variant="quiet"
                  size="sm"
                  className="justify-self-start px-0"
                  onClick={() => set({ lines: draft.lines.filter((_, j) => j !== i), costs: draft.costs.filter((c) => c.lineId !== `owner:${line.id}`) })}
                >
                  Remove this line
                </Button>
              </div>
            );
          })}
          <Button
            type="button"
            variant="secondary"
            className="self-start"
            onClick={() => set({ lines: [...draft.lines, { id: newKey("l"), nameEn: "", nameBn: "", amountPaise: null, note: "" }] })}
          >
            <PlusIcon aria-hidden="true" />
            Add a line
          </Button>
        </Part>

        <Part title="Discount">
          <CheckField
            label="Leave out the automatic offer"
            help="Otherwise the best offer that applies is taken off by itself."
            value={draft.noAutomaticDiscount}
            onValueChange={(noAutomaticDiscount) => set({ noAutomaticDiscount })}
          />
          <Field label="A discount from you">
            <ChoiceSelect
              value={draft.discount?.kind ?? ""}
              none="None"
              onValueChange={(kind) =>
                set({
                  discount: (kind as string) === "" ? null : { kind, valueBp: null, valuePaise: null, nameEn: draft.discount?.nameEn ?? "", nameBn: draft.discount?.nameBn ?? "" },
                })
              }
              choices={[
                { value: "percent", label: "A percentage" },
                { value: "fixed", label: "An amount" },
              ]}
            />
          </Field>
          {draft.discount ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {draft.discount.kind === "percent" ? (
                <Field label="Percentage" error={error("discount.valueBp")}>
                  <PercentInput value={draft.discount.valueBp} onChange={(valueBp) => set({ discount: { ...draft.discount!, valueBp } })} />
                </Field>
              ) : (
                <Field label="Amount" error={error("discount.valueBp") ?? error("discount.valuePaise")}>
                  <MoneyInput value={draft.discount.valuePaise} onValueChange={(valuePaise) => set({ discount: { ...draft.discount!, valuePaise } })} />
                </Field>
              )}
              <Field label="Name in English" optional help="Empty: “Special discount”.">
                <Input value={draft.discount.nameEn} onChange={(e) => set({ discount: { ...draft.discount!, nameEn: e.target.value } })} />
              </Field>
              <Field label="Name in Bengali" optional>
                <Input lang="bn" value={draft.discount.nameBn} onChange={(e) => set({ discount: { ...draft.discount!, nameBn: e.target.value } })} />
              </Field>
            </div>
          ) : null}
        </Part>

        <Part title="Advance, validity and terms">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Advance">
              <ChoiceSelect
                value={draft.advance.kind}
                onValueChange={(kind) => set({ advance: kind === "percent" ? { kind, bp: 3000 } : { kind, paise: preview.advancePaise } })}
                choices={[
                  { value: "percent", label: "A share of the total" },
                  { value: "fixed", label: "An amount" },
                ]}
              />
            </Field>
            {draft.advance.kind === "percent" ? (
              <Field label="Share in %" error={error("advance.bp")}>
                <PercentInput value={draft.advance.bp} onChange={(bp) => set({ advance: { kind: "percent", bp: bp ?? 0 } })} />
              </Field>
            ) : (
              <Field label="Amount" error={error("advance.paise")}>
                <MoneyInput value={draft.advance.paise} onValueChange={(paise) => set({ advance: { kind: "fixed", paise: paise ?? 0 } })} />
              </Field>
            )}
          </div>
          <Field label="Valid for how many days" help="Counted from the day you send it, and never past the event." error={error("validDays")}>
            <Input inputMode="numeric" className="max-w-32" value={draft.validDays || ""} onChange={(e) => set({ validDays: wholeOrZero(e.target.value) })} />
          </Field>
          <Field label="A few words to the customer" optional error={error("message")}>
            <Textarea rows={3} lang={quotation.locale} value={draft.message} onChange={(e) => set({ message: e.target.value })} />
          </Field>
          <Field label="Terms in English" optional error={error("termsEn")}>
            <Textarea rows={4} value={draft.termsEn} onChange={(e) => set({ termsEn: e.target.value })} />
          </Field>
          <Field
            label="Terms in Bengali"
            optional
            help={quotation.locale === "bn" ? "This customer reads Bengali. If this is empty, they see the English terms." : undefined}
            error={error("termsBn")}
          >
            <Textarea rows={4} lang="bn" value={draft.termsBn} onChange={(e) => set({ termsBn: e.target.value })} />
          </Field>
        </Part>
      </div>

      <section aria-label="Price" className="flex min-w-0 flex-col gap-5 rounded-panel border border-line bg-white p-4 md:p-5 xl:sticky xl:top-20">
        <PriceTable preview={preview} calculating={calculating} draft={draft} onChange={set} error={error} />
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
          <div className="flex flex-wrap gap-3">
            <ConfirmDialog
              title={`Send ${quotation.number}?`}
              description={
                <>
                  {quotation.customer} gets a price of {preview.totals ? formatINR(preview.totals.totalPaise) : "nothing yet"}, with an advance of{" "}
                  {formatINR(preview.advancePaise)}. You cannot change it afterwards, only send a new revision.{" "}
                  {quotation.customerRegistered
                    ? "They are told in the app and by email."
                    : "They have no account, so send them the private link that you can make on the next page."}
                </>
              }
              confirmLabel="Send the quotation"
              onConfirm={onSend}
              trigger={
                <Button type="button" disabled={!canSend}>
                  Send to the customer
                </Button>
              }
            />
            <Button type="button" variant="secondary" loading={busy} onClick={onSave}>
              {changed ? "Save the draft" : "Saved"}
            </Button>
          </div>
          {!preview.ready ? <p className="text-small text-charcoal-muted">It can be sent once everything has a price.</p> : null}
          <ConfirmDialog
            title="Put this draft away?"
            description="The customer never saw it. You can start a new one at any time."
            confirmLabel="Put it away"
            destructive
            onConfirm={async () => {
              const result = await discardDraftAction(quotation.id, version).catch(() => null);
              if (!result?.ok) {
                toast.error(text(result ? result.error : { messageKey: "errors.offline" }));
                throw new Error("not discarded");
              }
              router.push(`/admin/bookings/${quotation.booking.id}`);
            }}
            trigger={
              <Button type="button" variant="quiet" size="sm" className="self-start px-0">
                Put this draft away
              </Button>
            }
          />
        </div>
      </section>
    </div>
  );
}

function Part({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-h4 text-forest">{title}</h2>
        {description ? <p className="max-w-measure text-charcoal-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** A percentage with up to two decimals, kept as basis points. */
function PercentInput({ value, onChange, ...rest }: { value: number | null; onChange: (bp: number | null) => void; id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) {
  const [text, setText] = React.useState(value === null ? "" : String(value / 100));
  return (
    <Input
      {...rest}
      inputMode="decimal"
      className="max-w-32"
      value={text}
      onChange={(e) => {
        const next = e.target.value.trim();
        setText(next);
        onChange(/^\d{1,3}(\.\d{1,2})?$/.test(next) ? Math.round(Number(next) * 100) : null);
      }}
    />
  );
}
