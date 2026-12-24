import { Container, Heading, StatusBadge, Text } from "@medusajs/ui";
import type { RoleGetResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import {
  type AreaAccess,
  summarizePermissions,
} from "../members-details/permission-summary";

const ROW_CLASS =
  "grid grid-cols-[minmax(0,240px)_1fr] items-center gap-x-4 px-6 py-3";

const LEVEL_COLOR = { full: "green", view: "blue", custom: "grey" } as const;

/**
 * What a role can do, read as a sentence (Doop 10d): one line per area it
 * reaches, then the areas it does not reach on one line. The owner can do
 * everything, whatever rows its role holds.
 */
export const RoleAccessCard: FC<{ role: RoleGetResponseDto }> = ({ role }) => {
  const { t } = useTranslation();
  const isOwner = role.type === "WORKSPACE_OWNER";
  const areas = summarizePermissions(role.permissions).map(
    (area): AreaAccess => (isOwner ? { ...area, level: "full" } : area),
  );
  const granted = areas.filter((area) => area.level !== "none");
  const missing = areas.filter((area) => area.level === "none");

  const accessLabel = (area: AreaAccess) =>
    area.level === "custom"
      ? area.actions.map((action) => t(`roles.actions.${action}`)).join(", ")
      : t(`roles.access.${area.level}`);

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2" id="role-access">
          {t("roles.detail.permissions")}
        </Heading>
      </div>
      <ul aria-labelledby="role-access" className="divide-y">
        {granted.map((area) => (
          <li key={area.key} className={ROW_CLASS}>
            <Text size="small" weight="plus" leading="compact">
              {t(area.labelKey)}
            </Text>
            <span>
              <StatusBadge
                color={LEVEL_COLOR[area.level as keyof typeof LEVEL_COLOR]}
              >
                {accessLabel(area)}
              </StatusBadge>
            </span>
          </li>
        ))}
        {missing.length > 0 && (
          <li className={ROW_CLASS}>
            <Text size="small" leading="compact" className="text-ui-fg-subtle">
              {t("roles.access.none")}
            </Text>
            <Text size="small" leading="compact" className="text-ui-fg-subtle">
              {missing.map((area) => t(area.labelKey)).join(", ")}
            </Text>
          </li>
        )}
      </ul>
    </Container>
  );
};
