import { useChooseTelegramPostChat } from "@/hooks/api";
import { readApiError } from "@/libs/api-error";
import { clx, Container, Heading, RadioGroup, Text, toast } from "@medusajs/ui";
import type { AccountGetDetailResponseDto } from "@repo/client";
import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";

type AccountTelegramChannelSectionProps = {
  item: Pick<
    AccountGetDetailResponseDto,
    "id" | "type" | "link" | "telegramPostChatId" | "telegramPostChats"
  >;
};

/** TELEGRAM_BOT only: the channel Bài đăng goes to, picked from those the bot can post in. */
export const AccountTelegramChannelSection: FC<
  AccountTelegramChannelSectionProps
> = ({ item }) => {
  const { t } = useTranslation();
  const choose = useChooseTelegramPostChat(item.id);

  if (item.type !== "TELEGRAM_BOT") return null;

  const chats = item.telegramPostChats ?? [];
  const bot = `@${item.link?.split("/").pop() || "bot"}`;

  const pick = (chatId: string) => {
    if (chatId === item.telegramPostChatId) return;
    choose.mutate(chatId, {
      onSuccess: () => toast.success(t("accounts.details.telegramPost.saved")),
      onError: (error) =>
        toast.error(
          readApiError(error).message ??
            t("accounts.details.telegramPost.failed"),
        ),
    });
  };

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("accounts.details.telegramPost.title")}</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {chats.length
            ? t("accounts.details.telegramPost.description")
            : t("accounts.details.telegramPost.empty")}
        </Text>
      </div>
      {chats.length ? (
        <div className="flex flex-col gap-2 px-6 py-4">
          <RadioGroup
            value={item.telegramPostChatId}
            onValueChange={pick}
            disabled={choose.isPending}
            className="flex flex-col gap-2"
          >
            {chats.map((chat) => (
              <label
                key={chat.id}
                className={clx(
                  "shadow-borders-base bg-ui-bg-base flex cursor-pointer items-start gap-x-3 rounded-lg p-3",
                  chat.id === item.telegramPostChatId &&
                    "shadow-borders-interactive-with-active",
                )}
              >
                <RadioGroup.Item
                  value={chat.id}
                  className="mt-0.5"
                  aria-label={chat.title}
                />
                <span className="flex flex-col">
                  <Text size="small" weight="plus">
                    {chat.title}
                  </Text>
                  <Text size="small" className="text-ui-fg-subtle">
                    {chat.username
                      ? `t.me/${chat.username}`
                      : t("accounts.details.telegramPost.private")}
                  </Text>
                </span>
              </label>
            ))}
          </RadioGroup>
          <Text size="small" className="text-ui-fg-subtle">
            {t("accounts.details.telegramPost.addMore", { bot })}
          </Text>
        </div>
      ) : (
        <div className="flex flex-col gap-3 px-6 py-4">
          <ol className="text-ui-fg-base txt-small flex list-decimal flex-col gap-1.5 pl-5">
            {(["open", "add", "wait"] as const).map((step) => (
              <li key={step}>
                <Trans
                  i18nKey={`accounts.details.telegramPost.steps.${step}`}
                  values={{ bot }}
                  components={{ b: <span className="font-medium" /> }}
                />
              </li>
            ))}
          </ol>
          <div className="bg-ui-bg-subtle text-ui-fg-subtle txt-small rounded-lg px-3 py-2.5">
            {t("accounts.details.telegramPost.readd")}
          </div>
        </div>
      )}
    </Container>
  );
};
