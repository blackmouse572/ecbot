import { KakaoOpenBuilderSteps } from "@/components/account-connect/kakao-open-builder-steps";
import { useKakaoSkillUrl } from "@/hooks/api/accounts";
import { SquareTwoStack } from "@medusajs/icons";
import {
  Button,
  Container,
  Heading,
  Skeleton,
  Text,
  toast,
} from "@medusajs/ui";
import type { AccountGetDetailResponseDto } from "@repo/client";
import { CodeView } from "@repo/ui/components";
import { useTranslation } from "react-i18next";

type AccountKakaoChannelSectionProps = {
  item: AccountGetDetailResponseDto;
};

/**
 * KAKAO_CHANNEL only: the skill URL to paste into Kakao i Open Builder, then
 * where it goes, laid out like the website widget's embed code.
 */
export const AccountKakaoChannelSection = ({
  item,
}: AccountKakaoChannelSectionProps) => {
  const isKakao = item.type === "KAKAO_CHANNEL";
  const { t } = useTranslation();
  const skill = useKakaoSkillUrl(item.id, isKakao);

  if (!isKakao) return null;

  const skillUrl = skill.data?.skillUrl;

  const copyUrl = async () => {
    if (!skillUrl) return;
    await navigator.clipboard.writeText(skillUrl);
    toast.success(t("accounts.create.provision.copied"));
  };

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-col gap-y-4 px-6 py-4">
        <div className="flex items-start justify-between gap-x-4">
          <div className="flex flex-col gap-y-1">
            <Heading level="h2">{t("accounts.kakao.skillUrlLabel")}</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              {t("accounts.kakao.details.hint")}
            </Text>
          </div>
          {skillUrl && (
            <Button
              size="small"
              variant="primary"
              className="shrink-0"
              onClick={copyUrl}
            >
              <SquareTwoStack />
              {t("accounts.kakao.details.copy")}
            </Button>
          )}
        </div>
        {skillUrl ? (
          <CodeView code={skillUrl} lang="plaintext" data-testid="skill-url" />
        ) : skill.isError ? (
          <div className="flex items-center justify-between gap-x-4">
            <Text size="small" className="text-ui-fg-error">
              {t("accounts.kakao.details.loadFailed")}
            </Text>
            <Button
              size="small"
              variant="secondary"
              onClick={() => skill.refetch()}
            >
              {t("actions.tryAgain")}
            </Button>
          </div>
        ) : (
          <Skeleton className="h-10 w-full" />
        )}
      </div>
      <div className="flex flex-col gap-y-3 px-6 py-4">
        <Heading level="h2">{t("accounts.kakao.stepsTitle")}</Heading>
        <KakaoOpenBuilderSteps />
      </div>
    </Container>
  );
};
