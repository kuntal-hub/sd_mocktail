"use client";

import { CalendarDaysIcon, CreditCardIcon, PlusIcon, SettingsIcon, StarIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { AlponaCorner, AlponaDivider, AlponaRosette, MeniscusEdge } from "@/components/brand/alpona";
import { EVENT_TYPE_KEYS, EventTypeIllustration } from "@/components/brand/illustrations";
import { LogoLockup } from "@/components/brand/logo/logo-lockup";
import { PourLineDraw } from "@/components/motion/pour-line-draw";
import { Reveal, StaggerGroup } from "@/components/motion/reveal";
import { SplitWords } from "@/components/motion/split-words";
import { ConfirmDialog, ReasonDialog } from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, initials } from "@/components/ui/avatar";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/command";
import { DatePicker, DateRangePicker, type LocalDateRange, TimePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, SheetContent } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { HelpTip } from "@/components/ui/help-tip";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { MoneyInput } from "@/components/ui/money-input";
import { MoreSheet } from "@/components/ui/more-sheet";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { PhoneInput } from "@/components/ui/phone-input";
import { PriceBreakdown } from "@/components/ui/price/price-breakdown";
import { PriceDisplay, type PriceView } from "@/components/ui/price/price-display";
import { PriceSummaryBar } from "@/components/ui/price/price-summary-bar";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Stepper } from "@/components/ui/stepper";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Timeline } from "@/components/ui/timeline";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDateTime, type LocalDate, type LocalTime } from "@/core/dates";
import { formatINR, type Paise } from "@/core/money";
import { cn } from "@/lib/utils";
import type { SectionKey } from "./sections";

type T = ReturnType<typeof useTranslations<"dev.gallery">>;

function Section({ id, title, children, className }: { id: SectionKey; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={`g-${id}`} aria-labelledby={`g-${id}-title`} className={cn("flex scroll-mt-6 flex-col gap-6", className)}>
      <div className="flex flex-col gap-3">
        <h2 id={`g-${id}-title`} className="font-display text-h2 text-forest">
          {title}
        </h2>
        <AlponaDivider className="h-3 w-40 text-gold-ink" />
      </div>
      {children}
    </section>
  );
}

function Specimen({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-3 rounded-panel border border-line bg-white p-5", className)}>
      <h3 className="text-small font-medium text-charcoal-muted">{title}</h3>
      {children}
    </div>
  );
}

const grid = "grid gap-4 md:grid-cols-2 xl:grid-cols-3";

export function Gallery({ today, blocked }: { today: LocalDate; blocked: LocalDate[] }) {
  const t = useTranslations("dev.gallery");
  return (
    <div className="flex flex-col gap-16">
      <TypeSection t={t} />
      <ButtonsSection t={t} />
      <FieldsSection t={t} today={today} blocked={blocked} />
      <StatusSection t={t} />
      <OverlaysSection t={t} />
      <NavigationSection t={t} />
      <DataSection t={t} />
      <PricesSection t={t} />
      <MotionSection t={t} />
      <BrandSection t={t} />
      <UploadSection t={t} />
    </div>
  );
}

function sampleAction(t: T) {
  return () => toast.info(t("sampleToast"));
}

function TypeSection({ t }: { t: T }) {
  const amounts: Paise[] = [11_400_000, 1_811_100, 99_900, 45_000];
  return (
    <Section id="type" title={t("sections.type")}>
      <div className="flex flex-col gap-4">
        <p className="font-display text-hero text-forest">{t("type.hero")}</p>
        <p className="font-display text-display text-forest">{t("type.display")}</p>
        <p className="font-display text-h3 text-forest">{t("type.h3")}</p>
        <p className="font-display text-h4 text-forest">{t("type.h4")}</p>
        <p className="max-w-measure text-lead">{t("type.lead")}</p>
        <p className="max-w-measure">{t("type.body")}</p>
        <p className="text-small text-charcoal-muted">{t("type.small")}</p>
        <p className="text-caption text-charcoal-muted">{t("type.caption")}</p>
      </div>
      <div className={grid}>
        <Specimen title={t("type.conjunctLabel")} className="md:col-span-2">
          <p lang="bn" className="font-display text-h2 text-forest">
            {t("type.conjunct")}
          </p>
          <p lang="bn" className="text-lead">
            {t("type.conjunct")}
          </p>
        </Specimen>
        <Specimen title={t("type.digitsLabel")}>
          <ul className="flex flex-col items-end gap-1 text-lead tabular-nums" data-testid="tabular-digits">
            {amounts.map((a) => (
              <li key={a}>{formatINR(a, { paise: "always" })}</li>
            ))}
          </ul>
        </Specimen>
      </div>
    </Section>
  );
}

function ButtonsSection({ t }: { t: T }) {
  const act = sampleAction(t);
  return (
    <Section id="buttons" title={t("sections.buttons")}>
      <div className={grid}>
        <Specimen title={t("buttons.variants")}>
          <div className="flex flex-wrap gap-3">
            <Button onClick={act}>{t("buttons.primary")}</Button>
            <Button variant="secondary" onClick={act}>
              {t("buttons.secondary")}
            </Button>
            <Button variant="quiet" onClick={act}>
              {t("buttons.quiet")}
            </Button>
            <Button variant="danger" onClick={act}>
              {t("buttons.danger")}
            </Button>
          </div>
        </Specimen>
        <Specimen title={t("buttons.sizes")}>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={act}>
              {t("buttons.small")}
            </Button>
            <Button onClick={act}>{t("buttons.secondary")}</Button>
            <Button size="lg" onClick={act}>
              {t("buttons.large")}
            </Button>
            <IconButton label={t("buttons.icon")} variant="secondary" onClick={act}>
              <PlusIcon />
            </IconButton>
          </div>
        </Specimen>
        <Specimen title={t("buttons.states")}>
          <div className="flex flex-wrap gap-3">
            <Button loading>{t("buttons.loading")}</Button>
            <Button disabled>{t("buttons.disabled")}</Button>
          </div>
        </Specimen>
        <div className="surface-forest flex flex-col gap-3 rounded-panel p-5 md:col-span-2 xl:col-span-3">
          <h3 className="text-small font-medium text-ivory/80">{t("buttons.onDark")}</h3>
          <div className="flex flex-wrap gap-3">
            <Button onClick={act}>{t("buttons.large")}</Button>
            <Button variant="secondary" onClick={act}>
              {t("buttons.secondary")}
            </Button>
            <Button variant="quiet" onClick={act}>
              {t("buttons.quiet")}
            </Button>
            <LanguageSwitch />
          </div>
        </div>
      </div>
    </Section>
  );
}

function FieldsSection({ t, today, blocked }: { t: T; today: LocalDate; blocked: LocalDate[] }) {
  const [name, setName] = React.useState("");
  const [guests, setGuests] = React.useState("12");
  const [eventType, setEventType] = React.useState<string>("");
  const [dish, setDish] = React.useState<string | null>(null);
  const [diet, setDiet] = React.useState("veg");
  const [style, setStyle] = React.useState("buffet");
  const [whatsapp, setWhatsapp] = React.useState(true);
  const [terms, setTerms] = React.useState(false);
  const [phone, setPhone] = React.useState({ raw: "", normalised: null as string | null });
  const [amount, setAmount] = React.useState<Paise | null>(null);
  const [date, setDate] = React.useState<LocalDate | null>(null);
  const [range, setRange] = React.useState<LocalDateRange>({ from: null, to: null });
  const [time, setTime] = React.useState<LocalTime | null>("18:30");
  const [query, setQuery] = React.useState("");

  const dishes = [
    { value: "fish-fry", label: t("fields.dishes.fishFry"), keywords: ["fish fry", "ফিশ ফ্রাই"] },
    { value: "kosha", label: t("fields.dishes.kosha"), keywords: ["kosha mangsho", "কষা মাংস"] },
    { value: "biryani", label: t("fields.dishes.biryani"), keywords: ["biryani", "বিরিয়ানি"] },
    { value: "paneer", label: t("fields.dishes.paneer"), keywords: ["paneer", "পনির"] },
    { value: "mishti-doi", label: t("fields.dishes.mishti"), keywords: ["mishti doi", "মিষ্টি দই"] },
  ];

  return (
    <Section id="fields" title={t("sections.fields")}>
      <div className={grid}>
        <Specimen title={t("fields.name")}>
          <Field label={t("fields.name")} help={t("fields.nameHelp")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </Field>
          <Field label={t("fields.guests")} error={Number(guests) < 25 ? t("fields.guestsError") : undefined}>
            <Input value={guests} onChange={(e) => setGuests(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="tabular-nums" />
          </Field>
          <Field label={t("fields.notes")} optional>
            <Textarea />
          </Field>
        </Specimen>
        <Specimen title={t("fields.eventType")}>
          <Field label={t("fields.eventType")}>
            <SelectFieldDemo t={t} value={eventType} onValueChange={setEventType} />
          </Field>
          <Field label={t("fields.dish")} help={t("fields.dishHint")}>
            <Combobox options={dishes} value={dish} onValueChange={setDish} searchPlaceholder={t("fields.dishSearch")} />
          </Field>
          <div className="flex flex-col gap-2">
            <span className="text-small font-medium">{t("fields.diet")}</span>
            <SegmentedControl aria-label={t("fields.diet")} value={diet} onValueChange={setDiet}>
              <SegmentedControlItem value="veg">{t("fields.veg")}</SegmentedControlItem>
              <SegmentedControlItem value="non-veg">{t("fields.nonVeg")}</SegmentedControlItem>
              <SegmentedControlItem value="both">{t("fields.both")}</SegmentedControlItem>
            </SegmentedControl>
          </div>
        </Specimen>
        <Specimen title={t("fields.style")}>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-small font-medium">{t("fields.style")}</legend>
            <RadioGroup value={style} onValueChange={setStyle}>
              {(["buffet", "plated", "live"] as const).map((v) => (
                <div key={v} className="flex min-h-11 items-center gap-3">
                  <RadioGroupItem value={v} id={`style-${v}`} />
                  <Label htmlFor={`style-${v}`}>{t(`fields.${v}`)}</Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>
          <div className="flex min-h-11 items-center gap-3">
            <Switch id="g-whatsapp" checked={whatsapp} onCheckedChange={setWhatsapp} />
            <Label htmlFor="g-whatsapp">{t("fields.whatsapp")}</Label>
          </div>
          <div className="flex min-h-11 items-center gap-3">
            <Checkbox id="g-terms" checked={terms} onCheckedChange={(v) => setTerms(v === true)} />
            <Label htmlFor="g-terms">{t("fields.terms")}</Label>
          </div>
        </Specimen>
        <Specimen title={t("fields.phone")}>
          <Field label={t("fields.phone")} help={phone.normalised ? t("fields.phoneOk", { number: phone.normalised }) : t("fields.phoneNo")}>
            <PhoneInput value={phone.raw} onValueChange={(raw, normalised) => setPhone({ raw, normalised })} />
          </Field>
          <Field label={t("fields.amount")} help={amount !== null ? t("fields.amountOk", { paise: String(amount) }) : t("fields.amountNo")}>
            <MoneyInput value={amount} onValueChange={setAmount} />
          </Field>
        </Specimen>
        <Specimen title={t("fields.date")}>
          <Field label={t("fields.date")} help={t("fields.dateHelp")}>
            <DatePicker value={date} onValueChange={setDate} min={today} blocked={blocked} />
          </Field>
          <Field label={t("fields.range")}>
            <DateRangePicker value={range} onValueChange={setRange} min={today} blocked={blocked} />
          </Field>
          <Field label={t("fields.time")}>
            <TimePicker value={time} onValueChange={setTime} minTime="06:00" maxTime="23:00" />
          </Field>
        </Specimen>
        <Specimen title={t("fields.search")}>
          <SearchInput value={query} onValueChange={setQuery} placeholder={t("fields.search")} />
          {query ? <p className="text-small text-charcoal-muted">{t("fields.searchOk", { query })}</p> : null}
        </Specimen>
      </div>
    </Section>
  );
}

function SelectFieldDemo({ t, value, onValueChange, ...rest }: { t: T; value: string; onValueChange: (v: string) => void; id?: string }) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger {...rest}>
        <SelectValue placeholder={t("fields.eventType")} />
      </SelectTrigger>
      <SelectContent>
        {(["wedding", "reception", "birthday", "annaprashan", "corporate"] as const).map((k) => (
          <SelectItem key={k} value={k}>
            {t(`fields.eventTypes.${k}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function StatusSection({ t }: { t: T }) {
  const act = sampleAction(t);
  return (
    <Section id="status" title={t("sections.status")}>
      <div className={grid}>
        <Specimen title={t("status.badges")}>
          <div className="flex flex-wrap gap-2">
            <Badge>{t("status.new")}</Badge>
            <Badge variant="outline">{t("status.count")}</Badge>
            <Badge variant="forest">{t("status.featured")}</Badge>
            <Badge variant="gold">{t("status.featured")}</Badge>
          </div>
        </Specimen>
        <Specimen title={t("status.pills")}>
          <div className="flex flex-wrap gap-2">
            <StatusPill tone="success">{t("status.paid")}</StatusPill>
            <StatusPill tone="warning">{t("status.due")}</StatusPill>
            <StatusPill tone="danger">{t("status.cancelled")}</StatusPill>
            <StatusPill tone="info">{t("status.sent")}</StatusPill>
            <StatusPill tone="pending">{t("status.waiting")}</StatusPill>
            <StatusPill tone="neutral">{t("status.draft")}</StatusPill>
          </div>
        </Specimen>
        <Specimen title={t("status.skeleton")}>
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          </div>
          <Skeleton className="h-24 w-full rounded-panel" />
        </Specimen>
        <EmptyState
          className="md:col-span-2 xl:col-span-1"
          title={t("status.emptyTitle")}
          description={t("status.emptyText")}
          action={<Button onClick={act}>{t("status.emptyAction")}</Button>}
        />
        <ErrorState description={t("status.errorText")} onRetry={act} />
        <Specimen title={t("status.helpTerm")}>
          <p className="flex items-center gap-1">
            {t("status.helpTerm")}
            <HelpTip>{t("status.helpText")}</HelpTip>
          </p>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="secondary" size="sm">
                {t("status.tooltipTrigger")}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("status.tooltip")}</TooltipContent>
          </Tooltip>
        </Specimen>
      </div>
    </Section>
  );
}

function OverlaysSection({ t }: { t: T }) {
  const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 1000));
  return (
    <Section id="overlays" title={t("sections.overlays")}>
      <div className="flex flex-wrap gap-3">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">{t("overlays.dialog")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("overlays.dialogTitle")}</DialogTitle>
              <DialogDescription>{t("overlays.dialogText")}</DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
        <ConfirmDialog
          trigger={<Button>{t("overlays.confirm")}</Button>}
          title={t("overlays.confirmTitle")}
          description={t("overlays.confirmText")}
          confirmLabel={t("overlays.confirm")}
          onConfirm={async () => {
            await wait();
            toast.info(t("overlays.demoDone"));
          }}
        />
        <ReasonDialog
          trigger={<Button variant="danger">{t("overlays.reason")}</Button>}
          title={t("overlays.reasonTitle")}
          description={t("overlays.reasonText")}
          confirmLabel={t("overlays.reason")}
          destructive
          onConfirm={async () => {
            await wait();
            toast.info(t("overlays.demoDone"));
          }}
        />
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">{t("overlays.sheet")}</Button>
          </DialogTrigger>
          <SheetContent side="right">
            <DialogHeader>
              <DialogTitle>{t("overlays.sheetTitle")}</DialogTitle>
              <DialogDescription>{t("overlays.sheetText")}</DialogDescription>
            </DialogHeader>
          </SheetContent>
        </Dialog>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">{t("overlays.bottom")}</Button>
          </DialogTrigger>
          <SheetContent side="bottom">
            <DialogHeader>
              <DialogTitle>{t("overlays.bottomTitle")}</DialogTitle>
              <DialogDescription>{t("overlays.bottomText")}</DialogDescription>
            </DialogHeader>
          </SheetContent>
        </Dialog>
        <Drawer>
          <DrawerTrigger asChild>
            <Button variant="secondary">{t("overlays.drawer")}</Button>
          </DrawerTrigger>
          <DrawerContent>
            <DrawerTitle>{t("overlays.drawerTitle")}</DrawerTitle>
            <DrawerDescription className="mt-2">{t("overlays.drawerText")}</DrawerDescription>
          </DrawerContent>
        </Drawer>
        <Button variant="secondary" onClick={() => toast.success(t("overlays.toastText"))}>
          {t("overlays.toast")}
        </Button>
      </div>
      <Specimen title={t("overlays.more")} className="w-fit">
        <MoreSheet
          className="rounded-panel border border-line"
          items={[
            { href: "#g-overlays", label: t("overlays.payments"), icon: CreditCardIcon, current: true },
            { href: "#g-status", label: t("overlays.reviews"), icon: StarIcon },
            { href: "#g-fields", label: t("overlays.settings"), icon: SettingsIcon },
          ]}
        />
      </Specimen>
    </Section>
  );
}

function usePageFromHash(): number {
  const [page, setPage] = React.useState(2);
  React.useEffect(() => {
    const read = () => {
      const m = /^#page-(\d+)$/.exec(window.location.hash);
      if (m) setPage(Number(m[1]));
    };
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return page;
}

function NavigationSection({ t }: { t: T }) {
  const locale = useLocale() as "en" | "bn";
  const [step, setStep] = React.useState(1);
  const [reached, setReached] = React.useState(1);
  const [period, setPeriod] = React.useState("week");
  const page = usePageFromHash();
  const steps = [
    { id: "event", label: t("navigation.stepEvent") },
    { id: "guests", label: t("navigation.stepGuests") },
    { id: "menu", label: t("navigation.stepMenu") },
    { id: "extras", label: t("navigation.stepExtras") },
    { id: "review", label: t("navigation.stepReview") },
  ];
  const sample = (iso: string) => formatDateTime(new Date(iso), locale);
  return (
    <Section id="navigation" title={t("sections.navigation")}>
      <div className={grid}>
        <Specimen title={t("navigation.tabOverview")} className="md:col-span-2 xl:col-span-1">
          <Tabs defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">{t("navigation.tabOverview")}</TabsTrigger>
              <TabsTrigger value="menu">{t("navigation.tabMenu")}</TabsTrigger>
              <TabsTrigger value="payments">{t("navigation.tabPayments")}</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">{t("navigation.tabOverviewText")}</TabsContent>
            <TabsContent value="menu">{t("navigation.tabMenuText")}</TabsContent>
            <TabsContent value="payments">{t("navigation.tabPaymentsText")}</TabsContent>
          </Tabs>
        </Specimen>
        <Specimen title={t("navigation.bookings")}>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="#g-type">{t("navigation.home")}</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href="#g-data">{t("navigation.bookings")}</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{t("navigation.booking")}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <Pagination page={page} totalPages={9} hrefFor={(p) => `#page-${p}`} />
        </Specimen>
        <Specimen title={t("navigation.segmented")}>
          <SegmentedControl aria-label={t("navigation.period")} value={period} onValueChange={setPeriod}>
            <SegmentedControlItem value="day">{t("navigation.day")}</SegmentedControlItem>
            <SegmentedControlItem value="week">{t("navigation.week")}</SegmentedControlItem>
            <SegmentedControlItem value="month">{t("navigation.month")}</SegmentedControlItem>
          </SegmentedControl>
        </Specimen>
        <Specimen title={t("navigation.stepMenu")} className="md:col-span-2">
          <Stepper steps={steps} current={step} reached={reached} onStepChange={setStep} />
          <div className="flex justify-between gap-3">
            <Button variant="secondary" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
              {t("navigation.back")}
            </Button>
            <Button
              disabled={step === steps.length - 1}
              onClick={() => {
                const next = Math.min(steps.length - 1, step + 1);
                setStep(next);
                setReached((r) => Math.max(r, next));
              }}
            >
              {t("navigation.next")}
            </Button>
          </div>
        </Specimen>
        <Specimen title={t("navigation.timelineNote")}>
          <Timeline
            entries={[
              { id: "e", title: t("navigation.enquiry"), time: sample("2026-11-02T11:20:00+05:30"), state: "done" },
              { id: "q", title: t("navigation.quotation"), time: sample("2026-11-04T16:05:00+05:30"), state: "done" },
              { id: "a", title: t("navigation.advance"), state: "current" },
              { id: "d", title: t("navigation.eventDay"), state: "upcoming" },
            ]}
          />
        </Specimen>
      </div>
    </Section>
  );
}

function DataSection({ t }: { t: T }) {
  const act = sampleAction(t);
  const rows = [
    { id: "m", item: t("data.mocktail"), qty: 1, amount: 1_200_000 },
    { id: "p", item: t("data.pasta"), qty: 1, amount: 1_850_000 },
    { id: "s", item: t("data.sweets"), qty: 150, amount: 2_250_000 },
  ];
  return (
    <Section id="data" title={t("sections.data")}>
      <PageHeader
        title={t("data.pageTitle")}
        description={t("data.pageText")}
        actions={
          <Button onClick={act}>
            <CalendarDaysIcon aria-hidden="true" />
            {t("data.pageAction")}
          </Button>
        }
        level={3}
        className="rounded-panel border border-line bg-white p-5"
      />
      <ResponsiveTable
        caption={t("data.caption")}
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "item", header: t("data.item"), cell: (r) => r.item, primary: true },
          { key: "qty", header: t("data.qty"), cell: (r) => r.qty, numeric: true },
          { key: "amount", header: t("data.amount"), cell: (r) => formatINR(r.amount), numeric: true },
        ]}
      />
      <Specimen title={t("data.avatar")} className="w-fit">
        <div className="flex items-center gap-3">
          <Avatar>
            <AvatarFallback>{initials(t("data.person"))}</AvatarFallback>
          </Avatar>
          <span>{t("data.person")}</span>
        </div>
      </Specimen>
    </Section>
  );
}

function PricesSection({ t }: { t: T }) {
  const act = sampleAction(t);
  const totals: Paise[] = [11_400_000, 13_250_000];
  const [which, setWhich] = React.useState(0);
  const partial: PriceView = { status: "PARTIAL", total: 11_400_000, onRequest: [t("prices.transport"), t("prices.decor")] };
  return (
    <Section id="prices" title={t("sections.prices")}>
      <div className={grid}>
        <Specimen title={t("prices.priced")}>
          <PriceDisplay price={{ status: "PRICED", total: 11_400_000 }} size="xl" estimate />
        </Specimen>
        <Specimen title={t("prices.partial")}>
          <PriceDisplay price={partial} size="lg" estimate />
        </Specimen>
        <Specimen title={t("prices.onRequest")}>
          <PriceDisplay price={{ status: "ON_REQUEST" }} size="lg" />
        </Specimen>
        <Specimen title={t("prices.from")}>
          <PriceDisplay price={{ status: "PRICED", total: 2_500_000 }} framing="from" />
          <PriceDisplay price={{ status: "PRICED", total: 45_000 }} framing="perPlate" size="sm" />
        </Specimen>
        <Specimen title={t("prices.animated")}>
          <PriceDisplay price={{ status: "PRICED", total: totals[which]! }} size="xl" animate announce />
          <Button variant="secondary" size="sm" className="w-fit" onClick={() => setWhich((w) => (w + 1) % totals.length)}>
            {t("prices.switch")}
          </Button>
        </Specimen>
      </div>
      <div className="grid gap-6 md:grid-cols-[1fr_22rem]">
        <p className="text-charcoal-muted">{t("prices.bar")}</p>
        <PriceSummaryBar
          price={partial}
          breakdown={
            <PriceBreakdown
              total={partial}
              lines={[
                { id: "food", label: t("prices.food"), amount: 9_000_000 },
                { id: "serving", label: t("prices.serving"), amount: 1_200_000 },
                { id: "counter", label: t("prices.counter"), amount: 1_700_000 },
                { id: "transport", label: t("prices.transport"), amount: null },
                { id: "decor", label: t("prices.decor"), amount: null },
                { id: "discount", label: t("prices.discount"), amount: -500_000 },
              ]}
            />
          }
          action={<Button onClick={act}>{t("prices.continue")}</Button>}
        />
      </div>
    </Section>
  );
}

function MotionSection({ t }: { t: T }) {
  const locale = useLocale() as "en" | "bn";
  return (
    <Section id="motion" title={t("sections.motion")}>
      <div className={grid}>
        <Specimen title={t("motion.words")} className="md:col-span-2">
          <SplitWords text={t("motion.wordsSample")} locale={locale} className="font-display text-h3 text-forest" wordClassName="rounded-crisp outline outline-1 outline-line" />
        </Specimen>
        <Specimen title={t("motion.pour")}>
          <PourLineDraw className="h-24 w-full text-gold-ink" />
        </Specimen>
      </div>
      <Reveal className="rounded-panel bg-ivory-deep p-6">
        <p className="max-w-measure">{t("motion.reveal")}</p>
      </Reveal>
      <div className="flex flex-col gap-3">
        <h3 className="text-small font-medium text-charcoal-muted">{t("motion.stagger")}</h3>
        <StaggerGroup className="grid gap-4 sm:grid-cols-3">
          {(["cardOne", "cardTwo", "cardThree"] as const).map((k) => (
            <div key={k} className="rounded-arch border border-line bg-white px-5 pt-10 pb-6 text-center font-display text-h4 text-forest">
              {t(`motion.${k}`)}
            </div>
          ))}
        </StaggerGroup>
      </div>
    </Section>
  );
}

function BrandSection({ t }: { t: T }) {
  const common = useTranslations("common");
  return (
    <Section id="brand" title={t("sections.brand")}>
      <div className={grid}>
        <Specimen title={t("brand.logo")}>
          <LogoLockup label={common("brand.name")} className="h-16 w-auto max-w-full" />
        </Specimen>
        <Specimen title={t("brand.rosette")}>
          <AlponaRosette className="size-28 text-gold-ink" />
        </Specimen>
        <Specimen title={t("brand.corner")}>
          <div className="relative h-28 rounded-panel bg-ivory">
            <AlponaCorner position="top-left" className="absolute top-2 left-2 size-12 text-gold-ink" />
            <AlponaCorner position="bottom-right" className="absolute right-2 bottom-2 size-12 text-gold-ink" />
          </div>
        </Specimen>
        <Specimen title={t("brand.language")}>
          <LanguageSwitch />
        </Specimen>
        <Specimen title={t("brand.meniscus")} className="md:col-span-2">
          <div className="overflow-hidden rounded-panel">
            <div className="h-16 bg-ivory" />
            <MeniscusEdge from="ivory" to="forest" className="block h-8 w-full" />
            <div className="h-16 bg-forest" />
          </div>
        </Specimen>
      </div>
      <Specimen title={t("brand.illustrations")}>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {EVENT_TYPE_KEYS.map((k) => (
            <li key={k} className="flex flex-col items-center gap-2 text-center">
              <EventTypeIllustration kind={k} className="size-24 text-forest" />
              <span className="text-small">{t(`brand.${k}`)}</span>
            </li>
          ))}
        </ul>
      </Specimen>
    </Section>
  );
}

function UploadSection({ t }: { t: T }) {
  const ui = useTranslations("ui");
  return (
    <Section id="upload" title={t("sections.upload")}>
      <Specimen title={t("upload.label")} className="max-w-xl">
        <Field label={t("upload.label")} help={t("upload.help")}>
          <FileUpload
            accept={["image/jpeg", "image/png", "application/pdf", ".pdf"]}
            typesLabel={t("upload.types")}
            maxBytes={5_000_000}
            upload={async () => {
              throw new Error(ui("upload.notConnected"));
            }}
            onUploaded={() => {}}
          />
        </Field>
      </Specimen>
    </Section>
  );
}
