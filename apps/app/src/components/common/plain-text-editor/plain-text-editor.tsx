import { clx } from "@medusajs/ui";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, type FC, type ReactNode } from "react";
import { toPlainDoc, toPlainText } from "./utils";

type PlainTextEditorProps = {
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  label: string;
  placeholder?: string;
  invalid?: boolean;
  /** Sits in the editor's bottom bar, such as the AI button. */
  actions?: ReactNode;
  /** Taller box for long text such as a post. */
  className?: string;
  disabled?: boolean;
};

/**
 * Text a customer reads (a post, a greeting, a reply), typed in an editor
 * rather than a bare textarea. Channels show plain text, so there is no
 * formatting: lines only. Text the agent reads as instructions uses
 * TipTapEditor instead.
 */
export const PlainTextEditor: FC<PlainTextEditorProps> = ({
  value,
  onChange,
  onBlur,
  label,
  placeholder,
  invalid,
  actions,
  className,
  disabled,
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
    content: toPlainDoc(value),
    editable: !disabled,
    onUpdate: ({ editor }) => onChange(toPlainText(editor.getJSON())),
    onBlur,
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        class: "txt-small whitespace-pre-wrap px-3 py-2 outline-none",
      },
    },
  });

  // A saved post or a reset replaces the text; the shop's own typing is already in.
  useEffect(() => {
    if (!editor || toPlainText(editor.getJSON()) === value) return;
    editor.commands.setContent(toPlainDoc(value), { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  return (
    <div
      className={clx(
        "[&_.ProseMirror]:min-h-24 bg-ui-bg-field shadow-borders-base focus-within:shadow-borders-interactive-with-active flex flex-col rounded-md transition-shadow",
        invalid && "shadow-borders-error",
        disabled && "bg-ui-bg-disabled",
        className,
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
