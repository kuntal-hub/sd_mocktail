"use client";

import Image from "next/image";
import { DecisionButton } from "@/components/admin/decision-button";
import { useQuickAction } from "@/components/admin/fields";
import { PictureUpload } from "@/components/admin/picture-upload";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { addPackageImageAction, makeMainPackageImageAction, removePackageImageAction } from "../../actions";
import { MAX_PACKAGE_IMAGES } from "../../constants";

/** The pictures of a package. The first one is the main picture in every list. */
export function PackagePictures({ packageId, images }: { packageId: string; images: { id: string; url: string }[] }) {
  const { run, busy } = useQuickAction();
  return (
    <div className="flex flex-col gap-5">
      {images.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {images.map((image, i) => (
            <li key={image.id} className="flex flex-col gap-3 rounded-panel border border-line bg-white p-3">
              <Image
                src={image.url}
                alt={`Picture ${i + 1} of this package`}
                width={400}
                height={300}
                unoptimized
                className="aspect-4/3 w-full rounded-crisp bg-ivory-deep object-cover"
              />
              <div className="flex flex-wrap items-center gap-2">
                {i === 0 ? (
                  <span className="flex min-h-11 items-center">
                    <StatusPill tone="success">Main picture</StatusPill>
                  </span>
                ) : (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    aria-label={`Make picture ${i + 1} the main picture`}
                    onClick={() => run(() => makeMainPackageImageAction({ packageId, assetId: image.id }), "Main picture changed.")}
                  >
                    Make main
                  </Button>
                )}
                <DecisionButton
                  label="Remove"
                  destructive
                  title={`Remove picture ${i + 1}?`}
                  description="The file is deleted. You can upload it again later."
                  done="Picture removed."
                  action={() => removePackageImageAction({ packageId, assetId: image.id })}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {images.length < MAX_PACKAGE_IMAGES ? (
        <PictureUpload
          purpose="package"
          label="Add a picture"
          help="Use photos of your own events. Until there is one, a drawing is shown."
          done="Picture added."
          attach={(assetId) => addPackageImageAction({ packageId, assetId })}
        />
      ) : (
        <p className="text-charcoal-muted">{MAX_PACKAGE_IMAGES} pictures is the most a package can have. Remove one to add another.</p>
      )}
    </div>
  );
}
