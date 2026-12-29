import { Extension } from "@tiptap/react";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** Hashtags and links, which every channel shows in its link colour. */
export const POST_LINK =
  /#[\p{L}\p{N}_]+|(?:https?:\/\/|www\.)\S+|\b[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:vn|com|net|org|io|me|shop|store|app)(?:\/\S*)?/giu;

/** Colours hashtags and links blue as the shop types, the way feeds show them. */
export const PostEditorHighlight = Extension.create({
  name: "postEditorHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations: (state) => {
            const found: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (!node.isText || !node.text) return;
              for (const match of node.text.matchAll(POST_LINK)) {
                const from = pos + (match.index ?? 0);
                found.push(
                  Decoration.inline(from, from + match[0].length, {
                    class: "text-ui-fg-interactive",
                  }),
                );
              }
            });
            return DecorationSet.create(state.doc, found);
          },
        },
      }),
    ];
  },
});
