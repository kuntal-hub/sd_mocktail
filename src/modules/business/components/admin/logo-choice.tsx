"use client";

import * as React from "react";
import { DecisionButton } from "@/components/admin/decision-button";
import { type BrandLogo, BrandMark } from "@/components/brand/logo/brand-mark";
import { LOGO_OPTIONS, type LogoOption } from "@/components/brand/logo/marks";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { StatusPill } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { MEDIA_PURPOSES } from "@/core/media";
import { uploadFile } from "@/modules/media/components/upload-file";
import { chooseLogoAction, replaceLogoAction } from "../../actions";

const NAMES: Record<LogoOption, string> = { 1: "The Pour", 2: "Alpona seal", 3: "Rim mark" };
const rule = MEDIA_PURPOSES.logo;

/** Choose a drawn logo or upload another one (LOGO-07). */
export function LogoChoice({ logo }: { logo: BrandLogo }) {
  const text = useErrorText();
  const [replaced, setReplaced] = React.useState(false);
  const own = logo.imageUrl !== null;
  return (
    <div className="flex flex-col gap-6">
      <ul className="grid gap-3 sm:grid-cols-3">
        {LOGO_OPTIONS.map((option) => {
          const inUse = !own && logo.option === option;
          return (
            <li key={option} className="flex flex-col items-center gap-3 rounded-panel border border-line bg-white p-4 text-center">
              <BrandMark logo={{ option, imageUrl: null }} surface="light" size={72} />
              <h3 className="font-medium">{NAMES[option]}</h3>
              {inUse ? (
                <span className="flex min-h-11 items-center">
                  <StatusPill tone="success">In use</StatusPill>
                </span>
              ) : (
                <DecisionButton
                  label={`Use ${NAMES[option]}`}
                  title={`Use ${NAMES[option]} as your logo?`}
                  description={own ? "Your own logo file is removed. You can upload it again later." : "It changes on the sign-in pages and in the panels at once."}
                  done="Logo changed."
                  action={() => chooseLogoAction(option)}
                />
              )}
            </li>
          );
        })}
      </ul>
      {own ? (
        <div className="flex items-center gap-4 rounded-panel border border-line bg-white p-4">
          <BrandMark logo={logo} surface="light" size={72} />
          <div className="flex flex-col items-start gap-1">
            <h3 className="font-medium">Your own logo</h3>
            <StatusPill tone="success">In use</StatusPill>
          </div>
        </div>
      ) : null}
      {replaced && own ? <FormMessage tone="success">Your logo is in use.</FormMessage> : null}
      <Field label={own ? "Replace your own logo" : "Upload your own logo"} help="A square picture works best. It is shown on a white tile.">
        <FileUpload
          accept={[...rule.types]}
          typesLabel="PNG, WebP or JPG"
          maxBytes={rule.maxBytes}
          upload={async (file, onProgress, signal) => {
            setReplaced(false);
            const assetId = await uploadFile("logo", file, text, onProgress, signal);
            const saved = await replaceLogoAction(assetId).catch(() => null);
            if (!saved?.ok) throw new Error(text(saved ? saved.error : { messageKey: "errors.offline" }));
            return { key: assetId, name: file.name, size: file.size };
          }}
          onUploaded={() => setReplaced(true)}
        />
      </Field>
    </div>
  );
}
