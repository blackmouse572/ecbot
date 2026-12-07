import { embedSnippet } from "@/components/account-connect/embed-snippet";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { PencilSquare, SquareTwoStack } from "@medusajs/icons";
import {
  Button,
  CodeBlock,
  Container,
  Heading,
  Text,
  toast,
} from "@medusajs/ui";
import type { AccountGetDetailResponseDto } from "@repo/client";
import { ActionMenu, Section, SectionRow } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

type AccountWebsiteWidgetSectionProps = {
  item: AccountGetDetailResponseDto;
};

/**
 * WEBSITE_WIDGET only: the embed code to paste first, then the sites allowed
 * to embed it.
 */
export const AccountWebsiteWidgetSection = ({
  item,
}: AccountWebsiteWidgetSectionProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspaceSlug } = useWorkspaceParams();

  if (item.type !== "WEBSITE_WIDGET") return null;

  const snippet = item.accountKey ? embedSnippet(item.accountKey) : null;

  const copySnippet = async () => {
    if (!snippet) return;
    await navigator.clipboard.writeText(snippet);
    toast.success(t("accounts.create.provision.copied"));
  };

  return (
    <Container className="divide-y p-0">
      {snippet && (
        <div className="flex flex-col gap-y-4 px-6 py-4">
          <div className="flex items-start justify-between gap-x-4">
            <div className="flex flex-col gap-y-1">
              <Heading level="h2">
                {t("accounts.details.websiteWidget.embedTitle")}
              </Heading>
              <Text size="small" className="text-ui-fg-subtle">
                {t("accounts.details.websiteWidget.embedHint")}
              </Text>
            </div>
            <Button
              size="small"
              variant="primary"
              className="shrink-0"
              onClick={copySnippet}
            >
              <SquareTwoStack />
              {t("accounts.details.websiteWidget.copyCode")}
            </Button>
          </div>
          <CodeBlock
            snippets={[
              {
                label: "HTML",
                language: "html",
                code: snippet,
                hideLineNumbers: true,
                hideCopy: true,
              },
            ]}
          >
            <CodeBlock.Body data-testid="embed-snippet" />
          </CodeBlock>
        </div>
      )}
      <div className="flex items-center justify-between px-6 py-4">
        <Heading level="h2">
          {t("accounts.details.websiteWidget.originsLabel")}
        </Heading>
        <ActionMenu
          groups={[
            {
              actions: [
                {
                  icon: <PencilSquare />,
                  label: t("actions.edit"),
                  onClick: () =>
                    navigate(
                      `/${workspaceSlug}/${ROUTES.Accounts}/${item.id}/allowed-origins/edit`,
                    ),
                },
              ],
            },
          ]}
        />
      </div>
      <Section variant="spaced">
        <SectionRow
          title={t("accounts.details.websiteWidget.originsLabel")}
          value={item.allowedOrigins?.join(", ")}
        />
        <SectionRow
          title={t("accounts.details.websiteWidget.privacyLabel")}
          value={
            item.privacyPolicyUrl ??
            t("accounts.details.websiteWidget.privacyDefault")
          }
        />
      </Section>
    </Container>
  );
};
