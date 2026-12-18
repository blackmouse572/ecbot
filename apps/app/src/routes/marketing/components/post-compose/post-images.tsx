import { useUploadMarketingPostImage } from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Plus, Spinner, XMarkMini } from "@medusajs/icons";
import { IconButton, toast } from "@medusajs/ui";
import { readApiError } from "@/libs/api-error";
import { useRef, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import {
  MARKETING_POST_IMAGE_MAX_BYTES,
  MARKETING_POST_MAX_IMAGES,
} from "../../constants";
import { toJpeg } from "./utils";

type PostImagesProps = {
  value: string[];
  onChange: (value: string[]) => void;
};

/** Ảnh: thumbnails in post order, and a tile to add more. */
export const PostImages: FC<PostImagesProps> = ({ value, onChange }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const upload = useUploadMarketingPostImage(workspaceSlug);
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(0);

  const add = async (files: File[]) => {
    const room = MARKETING_POST_MAX_IMAGES - value.length;
    const picked = files
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, room);
    if (picked.length < files.length) {
      toast.warning(
        t("marketing.compose.images.skipped", {
          max: MARKETING_POST_MAX_IMAGES,
        }),
      );
    }
    setPending(picked.length);
    const urls: string[] = [];
    for (const file of picked) {
      try {
        const jpeg = await toJpeg(file);
        if (jpeg.size > MARKETING_POST_IMAGE_MAX_BYTES) throw new Error("big");
        urls.push(await upload.mutateAsync(jpeg));
      } catch (error) {
        // A 422 is the daily cap (the app already checks type and size),
        // which holds for the rest too, so say why once and stop.
        const { status, message } = readApiError(error);
        if (status === 422 && message) {
          toast.error(message);
          break;
        }
        toast.error(t("marketing.compose.images.failed", { name: file.name }));
      }
      setPending((count) => count - 1);
    }
    setPending(0);
    if (urls.length) onChange([...value, ...urls]);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {value.map((url, index) => (
        <div
          key={url}
          className="shadow-borders-base group relative size-20 overflow-hidden rounded-md"
        >
          <img src={url} alt="" className="size-full object-cover" />
          <IconButton
            size="2xsmall"
            type="button"
            aria-label={t("marketing.compose.images.remove", {
              index: index + 1,
            })}
            className="absolute top-1 right-1"
            onClick={() => onChange(value.filter((other) => other !== url))}
          >
            <XMarkMini />
          </IconButton>
        </div>
      ))}
      {Array.from({ length: pending }, (_, index) => (
        <div
          key={`pending-${index}`}
          className="bg-ui-bg-component flex size-20 items-center justify-center rounded-md"
        >
          <Spinner className="text-ui-fg-muted animate-spin" />
        </div>
      ))}
      {value.length + pending < MARKETING_POST_MAX_IMAGES && (
        <button
          type="button"
          aria-label={t("marketing.compose.images.add")}
          onClick={() => input.current?.click()}
          className="bg-ui-bg-subtle border-ui-border-strong text-ui-fg-subtle hover:bg-ui-bg-subtle-hover focus-visible:shadow-borders-focus flex size-20 border border-dashed items-center justify-center rounded-md outline-none"
        >
          <Plus />
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        data-testid="post-image-input"
        onChange={(event) => {
          void add([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
    </div>
  );
};
