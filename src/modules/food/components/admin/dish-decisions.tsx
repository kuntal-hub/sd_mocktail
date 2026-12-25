"use client";

import { DecisionButton } from "@/components/admin/decision-button";
import { PictureUpload } from "@/components/admin/picture-upload";
import { archiveDishAction, removeDishImageAction, restoreDishAction, setDishImageAction } from "../../actions";
import type { DishCategoryKey } from "../../constants";
import { DishThumb } from "./dish-thumb";

export function DishPicture({ dishId, imageUrl, kind }: { dishId: string; imageUrl: string | null; kind: DishCategoryKey | null }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <DishThumb imageUrl={imageUrl} kind={kind} className="h-36 w-48 rounded-panel" />
      {imageUrl ? (
        <DecisionButton
          label="Remove the photo"
          destructive
          title="Remove this photo?"
          description="The file is deleted and the drawing of the category is shown again."
          done="Photo removed."
          action={() => removeDishImageAction(dishId)}
        />
      ) : null}
      <PictureUpload
        purpose="dish"
        label={imageUrl ? "Use another photo" : "Add a photo"}
        help="Use a photo of your own food. Until there is one, the drawing above is shown."
        done="Photo saved."
        attach={(assetId) => setDishImageAction({ dishId, assetId })}
      />
    </div>
  );
}

export function DishArchive({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  return archived ? (
    <DecisionButton
      label="Bring back"
      title={`Bring back “${name}”?`}
      description="It can be put on menus again."
      done="The dish is back."
      action={() => restoreDishAction(id)}
    />
  ) : (
    <DecisionButton
      label="Archive"
      destructive
      title={`Archive “${name}”?`}
      description="It can no longer be put on a menu. Old quotations and bookings keep it. Menus that contain it need another dish in its place."
      done="Archived."
      action={() => archiveDishAction(id)}
    />
  );
}
