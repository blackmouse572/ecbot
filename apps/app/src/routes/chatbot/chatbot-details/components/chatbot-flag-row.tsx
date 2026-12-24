import { useUpdateChatbot } from "@/hooks/api/chatbot";
import { Switch, Text, toast } from "@medusajs/ui";
import type {
  ChatbotGetDetailResponseDto,
  ChatbotUpdateRequestDto,
} from "@repo/client";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** Agent settings a card turns on or off at once, with no drawer. */
type ChatbotFlag =
  | "typingIndicator"
  | "autoRead"
  | "guardrailEnabled"
  | "abandonedIntentFollowup";

type Props = {
  item: Pick<ChatbotGetDetailResponseDto, "id" | ChatbotFlag>;
  field: ChatbotFlag;
  title: string;
  /** What the owner's customers notice, in one line. */
  hint?: ReactNode;
};

/**
 * A card row whose switch saves its one setting as soon as it is flipped
 * (DESIGN.md: switches are for settings that apply at once). Laid out like
 * `SectionRow`, without its `truncate`, which would clip the switch's focus
 * ring.
 */
export const ChatbotFlagRow: FC<Props> = ({ item, field, title, hint }) => {
  const { t } = useTranslation();
  const update = useUpdateChatbot();
  // The new value shows while it saves; the update stays pending until the
  // agent has been read again, so the switch never jumps back.
  const checked = update.isPending
    ? Boolean(update.variables?.body[field])
    : Boolean(item[field]);

  const save = (next: boolean) => {
    const body: ChatbotUpdateRequestDto = {};
    body[field] = next;
    update.mutate(
      { id: item.id, body },
      {
        onSuccess: () => toast.success(t("chatbot.edit.success")),
        onError: () => toast.error(t("chatbot.edit.error")),
      },
    );
  };

  return (
    // On a phone the switch sits at the row's end so the title keeps the width.
    <div className="grid w-full grid-cols-2 items-center gap-4 px-6 py-4 max-sm:grid-cols-[1fr_auto]">
      <div className="flex flex-col gap-y-0.5">
        <Text
          size="small"
          weight="plus"
          leading="compact"
          className="text-ui-fg-subtle"
        >
          {title}
        </Text>
        {hint && (
          <Text size="xsmall" leading="compact" className="text-ui-fg-muted">
            {hint}
          </Text>
        )}
      </div>
      <div>
        <Switch
          aria-label={title}
          checked={checked}
          disabled={update.isPending}
          onCheckedChange={save}
        />
      </div>
    </div>
  );
};
