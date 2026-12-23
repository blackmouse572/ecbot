import { CopyField } from "@/routes/accounts/account-create/components/account-create-form/copy-field";
import { Badge, Text } from "@medusajs/ui";
import { CodeView } from "@repo/ui/components";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { TEST_SENDER_ID } from "./api-channel-curl";
import { ApiChannelReplyTarget } from "./api-channel-reply-target";
import { ApiChannelTestCommand } from "./api-channel-test-command";
import type { Issued } from "./issued";

type ApiChannelStepsProps = {
  issued: Extract<Issued, { kind: "API_CHANNEL" }>;
};

/** What to do with a new API channel: save the secret, send, receive. */
export const ApiChannelSteps: FC<ApiChannelStepsProps> = ({ issued }) => {
  const { t } = useTranslation();

  const steps: { id: string; title: string; body: ReactNode }[] = [
    {
      id: "save",
      title: t("accounts.apiChannel.usage.saveTitle"),
      body: (
        <>
          <Badge size="small" color="orange" className="self-start">
            {t("accounts.apiChannel.secretOnce")}
          </Badge>
          <CopyField
            label={t("accounts.create.provision.apiChannel.secretLabel")}
            value={issued.signingSecret}
          />
        </>
      ),
    },
    {
      id: "send",
      title: t("accounts.apiChannel.usage.sendTitle"),
      body: (
        <>
          <Text size="small" className="text-ui-fg-subtle">
            {t("accounts.apiChannel.usage.sendHint")}
          </Text>
          <ApiChannelTestCommand
            accountKey={issued.accountKey}
            secret={issued.signingSecret}
          />
        </>
      ),
    },
    {
      id: "receive",
      title: t("accounts.apiChannel.usage.receiveTitle"),
      body: (
        <>
          <ApiChannelReplyTarget callbackUrl={issued.callbackUrl} />
          <CodeView
            lang="json"
            code={[
              "{",
              `  "senderId": "${TEST_SENDER_ID}",`,
              `  "text": "${t("accounts.apiChannel.usage.sampleReply")}",`,
              "  ...",
              "}",
            ].join("\n")}
          />
          <Text size="small" className="text-ui-fg-subtle">
            {t("accounts.apiChannel.usage.agentNext")}
          </Text>
        </>
      ),
    },
  ];

  return (
    <ol className="flex flex-col">
      {steps.map((step, index) => (
        <li key={step.id} className="flex gap-x-3">
          <div className="flex flex-col items-center gap-y-1" aria-hidden>
            <span className="border-ui-border-base bg-ui-bg-subtle txt-compact-xsmall-plus flex size-6 shrink-0 items-center justify-center rounded-full border">
              {index + 1}
            </span>
            {index < steps.length - 1 && (
              <span className="bg-ui-border-base w-px flex-1" />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-y-2 pb-6">
            <Text weight="plus">{step.title}</Text>
            {step.body}
          </div>
        </li>
      ))}
    </ol>
  );
};
