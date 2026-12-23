import { CopyField } from "@/routes/accounts/account-create/components/account-create-form/copy-field";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { apiChannelCurl, SECRET_PLACEHOLDER } from "./api-channel-curl";

type ApiChannelTestCommandProps = {
  accountKey: string;
  /** Known only right after creating the channel or changing its secret. */
  secret?: string;
  label?: string;
  onCopied?: () => void;
};

/** The command that sends a test message, with the secret highlighted. */
export const ApiChannelTestCommand: FC<ApiChannelTestCommandProps> = ({
  accountKey,
  secret = SECRET_PLACEHOLDER,
  label,
  onCopied,
}) => {
  const { t } = useTranslation();
  return (
    <CopyField
      label={label}
      value={apiChannelCurl({
        accountKey,
        secret,
        text: t("accounts.apiChannel.usage.sampleMessage"),
      })}
      lang="shell"
      mark={secret}
      onCopied={onCopied}
    />
  );
};
