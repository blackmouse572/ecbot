import {
  useMarketingSavedAudiences,
  type MarketingSavedAudienceGetResponseDto,
} from "@/hooks/api/marketing-audiences";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { FolderOpen } from "@medusajs/icons";
import { Button, DropdownMenu, Text } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { AUDIENCE_TEMPLATES, SAVED_AUDIENCES_PAGE_SIZE } from "../../constants";
import type { AudienceConditionFormData } from "../../schemas";
import type { AudienceMatch } from "../../types";

type AudienceTemplatesProps = {
  onApply: (
    match: AudienceMatch,
    conditions: AudienceConditionFormData[],
  ) => void;
};

/** Saved audiences of a preset have no rows to fill in, so they are left out. */
const rowsOf = (audience: MarketingSavedAudienceGetResponseDto) =>
  (audience.conditions ?? []).map((c) => ({ ...c, values: c.values ?? [] }));

/** "Bắt đầu nhanh từ mẫu": a template or a saved audience fills the rows. */
export const AudienceTemplates: FC<AudienceTemplatesProps> = ({ onApply }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const [open, setOpen] = useState(false);

  const { audiences, isLoading } = useMarketingSavedAudiences(
    workspaceSlug,
    { perPage: SAVED_AUDIENCES_PAGE_SIZE },
    { enabled: open },
  );

  const saved = audiences.filter((a) => a.conditions?.length);

  return (
    <div className="flex flex-col gap-y-2">
      <Text size="small" weight="plus">
        {t("marketing.custom.audience.templates")}
      </Text>
      <div className="flex flex-wrap gap-2">
        {AUDIENCE_TEMPLATES.map((template) => (
          <Button
            key={template.key}
            type="button"
            size="small"
            variant="secondary"
            onClick={() => onApply("ALL", template.conditions)}
          >
            {t(`marketing.custom.audience.template.${template.key}`)}
          </Button>
        ))}
        <DropdownMenu open={open} onOpenChange={setOpen}>
          <DropdownMenu.Trigger asChild>
            <Button type="button" size="small" variant="secondary">
              <FolderOpen />
              {t("marketing.custom.audience.saved")}
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="start">
            {saved.map((audience) => (
              <DropdownMenu.Item
                key={audience.id}
                onSelect={() =>
                  onApply(audience.match ?? "ALL", rowsOf(audience))
                }
              >
                {audience.name}
              </DropdownMenu.Item>
            ))}
            {!isLoading && saved.length === 0 && (
              <DropdownMenu.Label>
                {t("marketing.custom.audience.savedEmpty")}
              </DropdownMenu.Label>
            )}
          </DropdownMenu.Content>
        </DropdownMenu>
      </div>
    </div>
  );
};
