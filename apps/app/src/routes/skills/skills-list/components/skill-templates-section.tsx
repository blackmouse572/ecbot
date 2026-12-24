import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useListSkills } from "@/hooks/api/skills";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Button, Container, Heading, Text } from "@medusajs/ui";
import { IconSparkles } from "@tabler/icons-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

// Six cards on a computer, four rows on a phone (Doop 08f, 08h).
const SHOWN = { desktop: 6, phone: 4 };
// Ecbot's own templates (about 20), in the API's largest page, so Xem thêm
// shows the rest without loading again.
const ALL = 100;

/**
 * Mẫu có sẵn: Ecbot's templates under the shop's own table. Dùng mẫu opens
 * Tạo quy trình filled from the template, like Sao chép in ⋯.
 */
export const SkillTemplatesSection = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [all, setAll] = useState(false);
  const { skills = [], count } = useListSkills(workspaceSlug, {
    source: "template",
    page: 1,
    perPage: ALL,
  });

  if (skills.length === 0) return null;

  const shown = all
    ? skills
    : skills.slice(0, isPhone ? SHOWN.phone : SHOWN.desktop);

  return (
    // A phone drops the card: a small heading on the page, then one list with
    // Xem thêm as its last row (08h).
    <Container className="flex flex-col gap-y-3 px-6 py-4 max-sm:gap-y-2 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none">
      <div className="flex items-center justify-between gap-x-2 max-sm:px-1">
        <Heading level="h2" className="max-sm:txt-compact-small-plus">
          {t("skills.templates.title")}
        </Heading>
        <Text size="small" className="text-ui-fg-muted">
          {t("skills.templates.count", { count })}
        </Text>
      </div>
      <div className="max-sm:bg-ui-bg-base max-sm:shadow-elevation-card-rest flex flex-col gap-y-3 max-sm:gap-y-0 max-sm:rounded-lg">
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 max-sm:gap-0 max-sm:divide-y">
          {shown.map((template) => (
            <li
              key={template.id}
              className="bg-ui-bg-base shadow-elevation-card-rest relative flex flex-col gap-y-2 rounded-lg p-4 max-sm:flex-row max-sm:items-center max-sm:gap-x-2 max-sm:rounded-none max-sm:bg-transparent max-sm:px-3 max-sm:py-2.5 max-sm:shadow-none"
            >
              <div className="flex min-w-0 items-center gap-x-2 max-sm:flex-1">
                <IconSparkles className="text-ui-tag-purple-icon size-4 shrink-0" />
                <Link
                  to={template.id}
                  className="txt-compact-small-plus truncate outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:shadow-borders-focus"
                >
                  {template.name}
                </Link>
              </div>
              {template.description && (
                <Text
                  size="small"
                  className="text-ui-fg-subtle line-clamp-2 max-sm:hidden"
                >
                  {template.description}
                </Text>
              )}
              <Button
                size="small"
                variant="secondary"
                className="relative z-10 self-end sm:mt-auto"
                asChild
              >
                <Link to={`create?from=${template.id}`}>
                  {t("skills.templates.use")}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
        {/* Counted from what loaded, so it never offers what it can't show. */}
        {!all && skills.length > shown.length && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="txt-compact-small-plus text-ui-fg-interactive hover:text-ui-fg-interactive-hover self-start px-1 max-sm:border-ui-border-base max-sm:w-full max-sm:border-t max-sm:px-3 max-sm:py-2.5 max-sm:text-left"
          >
            {t("skills.templates.more", {
              count: skills.length - shown.length,
            })}
          </button>
        )}
      </div>
    </Container>
  );
};
