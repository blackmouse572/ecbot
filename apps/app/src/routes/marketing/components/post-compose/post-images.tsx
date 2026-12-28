import { useUploadMarketingPostImage } from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Plus, Spinner, XMarkMini } from "@medusajs/icons";
import { clx, IconButton, Text, toast } from "@medusajs/ui";
import { readApiError } from "@/libs/api-error";
import { useEffect, useRef, useState, type FC } from "react";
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

/** Only file drags count: dragging text or a link around the page does nothing. */
const hasFiles = (event: DragEvent) =>
  [...(event.dataTransfer?.types ?? [])].includes("Files");

/**
 * Ảnh: thumbnails in post order, and a tile to add more. Photos also come in
 * by Ctrl+V (⌘V) anywhere in Soạn bài, or dropped anywhere on the page.
 */
export const PostImages: FC<PostImagesProps> = ({ value, onChange }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const upload = useUploadMarketingPostImage(workspaceSlug);
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(0);
  const [dragging, setDragging] = useState(false);

  // Batches (picker, paste, drop) upload one after another, each adding to
  // the photos the last one left, so a second paste never drops the first.
  const photos = useRef(value);
  photos.current = value;
  const queue = useRef(Promise.resolve());

  const uploadBatch = async (files: File[]) => {
    const room = MARKETING_POST_MAX_IMAGES - photos.current.length;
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
    setPending((count) => count + picked.length);
    const urls: string[] = [];
    let left = picked.length;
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
      left -= 1;
      setPending((count) => count - 1);
    }
    setPending((count) => count - left);
    if (urls.length) {
      photos.current = [...photos.current, ...urls];
      onChange(photos.current);
    }
  };

  const add = (files: File[]) => {
    queue.current = queue.current.then(() => uploadBatch(files));
    return queue.current;
  };

  // The listeners live on the document, so they always call the latest add.
  const addRef = useRef(add);
  addRef.current = add;

  useEffect(() => {
    // dragenter/dragleave fire for every child crossed; count to know when
    // the drag really left the page.
    let depth = 0;
    const onPaste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])].filter((file) =>
        file.type.startsWith("image/"),
      );
      if (!files.length) return;
      // Before the editor's own paste handler, so the photo is not pasted as text.
      event.preventDefault();
      event.stopPropagation();
      void addRef.current(files);
    };
    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setDragging(true);
    };
    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    // Without this the browser opens the dropped photo in place of the app.
    const onDragOver = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      void addRef.current([...(event.dataTransfer?.files ?? [])]);
    };
    document.addEventListener("paste", onPaste, true);
    document.addEventListener("dragenter", onDragEnter);
    document.addEventListener("dragleave", onDragLeave);
    document.addEventListener("dragover", onDragOver);
    document.addEventListener("drop", onDrop);
    return () => {
      document.removeEventListener("paste", onPaste, true);
      document.removeEventListener("dragenter", onDragEnter);
      document.removeEventListener("dragleave", onDragLeave);
      document.removeEventListener("dragover", onDragOver);
      document.removeEventListener("drop", onDrop);
    };
  }, []);

  return (
    <div className="flex flex-col gap-y-2">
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
            className={clx(
              "focus-visible:shadow-borders-focus flex items-center justify-center rounded-md border border-dashed outline-none transition-[width,background-color,border-color,color] duration-200 ease-out",
              dragging
                ? "bg-ui-bg-highlight border-ui-fg-interactive text-ui-fg-interactive txt-compact-small-plus h-20 w-40 px-3"
                : "bg-ui-bg-subtle border-ui-border-strong text-ui-fg-subtle hover:bg-ui-bg-subtle-hover size-20",
            )}
          >
            {dragging ? t("marketing.compose.images.drop") : <Plus />}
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
      <Text size="small" className="text-ui-fg-subtle">
        {t("marketing.compose.images.hint")}
      </Text>
    </div>
  );
};
