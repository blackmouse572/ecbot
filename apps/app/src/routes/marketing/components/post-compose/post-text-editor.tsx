import { clx } from "@medusajs/ui";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, type FC, type ReactNode } from "react";
import { toPostDoc, toPostText } from "./utils";

type PostTextEditorProps = {
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  label: string;
  placeholder?: string;
  invalid?: boolean;
  /** Sits in the editor's bottom bar, such as the AI button. */
  actions?: ReactNode;
};

/**
 * The post text, in the same box as the send message. Channels post plain
 * text, so there is no formatting and no {name} chips: a post goes to everyone.
 */
export const PostTextEditor: FC<PostTextEditorProps> = ({
  value,
  onChange,
  onBlur,
  label,
  placeholder,
  invalid,
  actions,
}) => {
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
    ],
    content: toPostDoc(value),
    onUpdate: ({ editor }) => onChange(toPostText(editor.getJSON())),
    onBlur,
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        class: "txt-small min-h-48 whitespace-pre-wrap px-3 py-2 outline-none",
      },
    },
  });

  // A saved post or a reset replaces the text; the shop's own typing is already in.
  useEffect(() => {
    if (!editor || toPostText(editor.getJSON()) === value) return;
    editor.commands.setContent(toPostDoc(value), { emitUpdate: false });
  }, [editor, value]);

  return (
    <div
      className={clx(
        "bg-ui-bg-field shadow-borders-base focus-within:shadow-borders-interactive-with-active flex flex-col rounded-md transition-shadow",
        invalid && "shadow-borders-error",
      )}
    >
      <EditorContent editor={editor} />
      {actions && (
        <div className="border-ui-border-base flex items-center gap-1 border-t px-2 py-1.5">
          {actions}
        </div>
      )}
    </div>
  );
};
