"use client";

import { ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button, IconButton } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import {
  DESIGN_LIMITS,
  type CardLanguage,
  MENU_TEMPLATES,
  type MenuCardContent,
  menuWithSamples,
  type MenuTemplate,
  NO_WORDS,
  printedMenu,
  type Samples,
  type Words,
} from "@/core/designs";
import type { CardDictionary } from "./card-parts";
import type { CardLook } from "./design-card";
import { ColorChoice, Editor, EditorPart, type EditorProps, LanguageChoice, TemplateChoice, WordsField } from "./editor-parts";

/** A course as it is typed: one dish on each line, so a list can be pasted in at once. */
interface TypedCourse {
  key: number;
  title: Words;
  dishes: Words;
}

const LONGEST = DESIGN_LIMITS.dishes * (DESIGN_LIMITS.line + 1);
const linesOf = (text: string) => text.split("\n").map((l) => l.trim());

function dishesOf(typed: Words): Words[] {
  const [en, bn] = [linesOf(typed.en), linesOf(typed.bn)];
  return Array.from({ length: Math.max(en.length, bn.length) }, (_, i) => ({ en: en[i] ?? "", bn: bn[i] ?? "" })).filter((d) => d.en || d.bn);
}

const typed = (dishes: Words[]): Words => ({
  en: dishes.some((d) => d.en) ? dishes.map((d) => d.en).join("\n") : "",
  bn: dishes.some((d) => d.bn) ? dishes.map((d) => d.bn).join("\n") : "",
});

export function MenuEditor({
  initial,
  dictionary,
  samples,
  ...rest
}: EditorProps & {
  initial: { template: MenuTemplate; colorSet: number; language: CardLanguage; content: MenuCardContent };
  dictionary: CardDictionary;
  samples: Samples;
}) {
  const t = useTranslations("designs");
  const [template, setTemplate] = React.useState(initial.template);
  const [colorSet, setColorSet] = React.useState(initial.colorSet);
  const [language, setLanguage] = React.useState(initial.language);
  const [words, setWords] = React.useState(initial.content);
  const [courses, setCourses] = React.useState<TypedCourse[]>(() =>
    initial.content.sections.map((s, key) => ({ key, title: s.title, dishes: typed(s.dishes) })),
  );
  const nextKey = React.useRef(courses.length);

  const content: MenuCardContent = { ...words, sections: courses.map((c) => ({ title: c.title, dishes: dishesOf(c.dishes) })) };
  const sample = menuWithSamples(content, samples);
  const look = (shown: MenuCardContent, key = template, colors = colorSet): CardLook => ({
    kind: "menu_card",
    template: key,
    content: shown,
    language,
    colorSet: colors,
    dictionary,
  });
  const starter = menuWithSamples({ ...initial.content, sections: initial.content.sections.slice(0, 3) }, samples).content;

  const setCourse = (key: number, change: Partial<TypedCourse>) =>
    setCourses((list) => list.map((c) => (c.key === key ? { ...c, ...change } : c)));
  const problem = (course: TypedCourse): string | undefined => {
    const dishes = dishesOf(course.dishes);
    if (dishes.length > DESIGN_LIMITS.dishes) return t("tooManyDishes");
    return dishes.some((d) => d.en.length > DESIGN_LIMITS.line || d.bn.length > DESIGN_LIMITS.line) ? t("dishTooLong") : undefined;
  };

  return (
    <Editor
      {...rest}
      input={{ kind: "menu_card", template, colorSet, language, content } as { kind: "menu_card" }}
      look={look(printedMenu(content))}
      preview={look(sample.content)}
      missing={sample.missing.map((field) => (field === "dishes" ? t("dishes") : t(`fields.${field}`)))}
    >
      <EditorPart title={t("style")}>
        <LanguageChoice value={language} onChange={setLanguage} />
        <TemplateChoice
          label={t("style")}
          templates={MENU_TEMPLATES}
          value={template}
          onChange={(key) => {
            setTemplate(key);
            setColorSet(0);
          }}
          lookFor={(key) => look(starter, key, key === template ? colorSet : 0)}
        />
        <ColorChoice template={template} value={colorSet} onChange={setColorSet} />
      </EditorPart>

      <EditorPart title={t("words")}>
        <WordsField label={t("fields.title")} value={words.title} onChange={(title) => setWords({ ...words, title })} language={language} max={DESIGN_LIMITS.short} />
        <WordsField label={t("fields.names")} value={words.names} onChange={(names) => setWords({ ...words, names })} language={language} max={DESIGN_LIMITS.line} />
        <DateField value={words.date} onChange={(date) => setWords({ ...words, date })} />
        <WordsField label={t("fields.message")} value={words.message} onChange={(message) => setWords({ ...words, message })} language={language} max={DESIGN_LIMITS.message} rows={2} />
      </EditorPart>

      <EditorPart title={t("courses")}>
        <ol className="flex flex-col gap-8">
          {courses.map((course, i) => (
            <li key={course.key} className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-medium">{t("course", { number: i + 1 })}</h3>
                <div className="flex">
                  {i > 0 ? (
                    <IconButton
                      label={t("moveUp", { number: i + 1 })}
                      onClick={() => setCourses((list) => [...list.slice(0, i - 1), list[i]!, list[i - 1]!, ...list.slice(i + 1)])}
                    >
                      <ArrowUpIcon />
                    </IconButton>
                  ) : null}
                  <IconButton label={t("removeCourse", { number: i + 1 })} onClick={() => setCourses((list) => list.filter((c) => c.key !== course.key))}>
                    <XIcon />
                  </IconButton>
                </div>
              </div>
              <WordsField label={t("courseTitle")} value={course.title} onChange={(title) => setCourse(course.key, { title })} language={language} max={DESIGN_LIMITS.short} />
              <WordsField
                label={t("dishes")}
                value={course.dishes}
                onChange={(dishes) => setCourse(course.key, { dishes })}
                language={language}
                max={LONGEST}
                rows={5}
                help={language === "both" ? t("dishesBoth") : t("dishesHelp")}
                error={problem(course)}
              />
            </li>
          ))}
        </ol>
        {courses.length < DESIGN_LIMITS.sections ? (
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => setCourses((list) => [...list, { key: nextKey.current++, title: NO_WORDS, dishes: NO_WORDS }])}
          >
            <PlusIcon aria-hidden="true" />
            {t("addCourse")}
          </Button>
        ) : (
          <p className="text-charcoal-muted">{t("tooManyCourses")}</p>
        )}
      </EditorPart>
    </Editor>
  );
}

export function DateField({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const t = useTranslations("designs");
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label={t("fields.date")} className="w-full max-w-xs">
        <DatePicker value={value || null} onValueChange={(date) => onChange(date ?? "")} />
      </Field>
      {value ? (
        <Button variant="quiet" size="sm" className="min-h-11" onClick={() => onChange("")}>
          {t("clearDate")}
        </Button>
      ) : null}
    </div>
  );
}
