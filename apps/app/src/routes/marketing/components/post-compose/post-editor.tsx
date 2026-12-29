import {
  toPlainDoc,
  toPlainText,
} from "@/components/common/plain-text-editor/utils";
import { clx, IconButton, Tooltip } from "@medusajs/ui";
import { EmojiPickerButton } from "@repo/ui/common-components";
import {
  IconBold,
  IconItalic,
  IconList,
  IconListNumbers,
  IconPhotoPlus,
  IconStrikethrough,
} from "@tabler/icons-react";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, type FC, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ListKind, TextStyle } from "./format";
import {
  activeFormats,
  listSelection,
  PostEditorShortcuts,
  styleSelection,
} from "./post-editor-commands";
import { PostEditorHighlight } from "./post-editor-highlight";

type PostEditorProps = {
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  label: string;
  placeholder?: string;
  invalid?: boolean;
  /** Photos, inside the box under the text. */
  children?: ReactNode;
  onAddPhoto: () => void;
  /** Characters left, beside the tools. */
  status?: ReactNode;
  /** The AI button, at the end of the toolbar. */
  actions?: ReactNode;
};

const STYLES: { style: TextStyle; icon: typeof IconBold }[] = [
  { style: "bold", icon: IconBold },
  { style: "italic", icon: IconItalic },
  { style: "strike", icon: IconStrikethrough },
];

const LISTS: { kind: ListKind; icon: typeof IconBold }[] = [
  { kind: "bullet", icon: IconList },
  { kind: "number", icon: IconListNumbers },
];

/**
 * Nội dung: the post, its photos and the tools other schedulers have. Bold,
 * italic and lists stay plain text (see ./format), so every channel shows
 * them the same way.
 */
export const PostEditor: FC<PostEditorProps> = ({
  value,
  onChange,
  onBlur,
  label,
  placeholder,
  invalid,
  children,
  onAddPhoto,
  status,
  actions,
}) => {
  const { t } = useTranslation();
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        blockquote: false,
        bold: false,
        bulletList: false,
        code: false,
        codeBlock: false,
        heading: false,
        horizontalRule: false,
        italic: false,
        link: false,
        listItem: false,
        listKeymap: false,
        orderedList: false,
        strike: false,
        underline: false,
      }),
      Placeholder.configure({ placeholder }),
      PostEditorHighlight,
      PostEditorShortcuts,
    ],
    content: toPlainDoc(value),
    onUpdate: ({ editor }) => onChange(toPlainText(editor.getJSON())),
    onBlur,
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        class:
          "txt-medium min-h-40 whitespace-pre-wrap px-3.5 pt-3 pb-2 outline-none",
      },
    },
  });

  const active = useEditorState({
    editor,
    selector: ({ editor }) => (editor ? activeFormats(editor.state) : null),
  });

  // A saved post, an AI rewrite or a reset replaces the text; typing is already in.
  useEffect(() => {
    if (!editor || toPlainText(editor.getJSON()) === value) return;
    editor.commands.setContent(toPlainDoc(value), { emitUpdate: false });
  }, [editor, value]);

  const tool = (
    key: string,
    name: string,
    Icon: typeof IconBold,
    pressed: boolean,
    run: () => void,
  ) => (
    <Tooltip key={key} content={name}>
      <IconButton
        type="button"
        size="small"
        variant="transparent"
        aria-label={name}
        aria-pressed={pressed}
        // Keep the selection: a click would move focus off the text first.
        onMouseDown={(event) => event.preventDefault()}
        onClick={run}
        className={clx(
          "text-ui-fg-subtle",
          pressed && "bg-ui-bg-base-pressed text-ui-fg-base",
        )}
      >
        <Icon size={16} stroke={2} />
      </IconButton>
    </Tooltip>
  );

  return (
    <div
      className={clx(
        "bg-ui-bg-field shadow-borders-base focus-within:shadow-borders-interactive-with-active flex flex-col rounded-lg transition-shadow",
        invalid && "shadow-borders-error",
      )}
    >
      <EditorContent editor={editor} />
      {children && <div className="px-3.5 pt-1 pb-3">{children}</div>}
      <div className="border-ui-border-base flex flex-wrap items-center gap-0.5 border-t px-2 py-1.5">
        {STYLES.map(({ style, icon }) =>
          tool(
            style,
            t(`marketing.compose.format.${style}`),
            icon,
            !!active?.[style],
            () => editor && styleSelection(editor, style),
          ),
        )}
        {LISTS.map(({ kind, icon }) =>
          tool(
            kind,
            t(`marketing.compose.format.${kind}`),
            icon,
            !!active?.[kind],
            () => editor && listSelection(editor, kind),
          ),
        )}
        <span className="bg-ui-border-base mx-1 h-4 w-px" />
        <EmojiPickerButton
          aria-label={t("general.emojiTooltip")}
          searchPlaceholder={t("general.emojiSearch")}
          noResultsLabel={t("general.emojiNoResults")}
          loadingLabel={t("general.emojiLoading")}
          className="text-ui-fg-subtle bg-transparent shadow-none"
          onChange={(emoji) =>
            editor?.chain().focus().insertContent(emoji).run()
          }
        />
        {tool(
          "photo",
          t("marketing.compose.images.add"),
          IconPhotoPlus,
          false,
          onAddPhoto,
        )}
        {status && (
          <>
            <span className="bg-ui-border-base mx-1 h-4 w-px" />
            {status}
          </>
        )}
        <span className="flex-1" />
        {actions}
      </div>
    </div>
  );
};
