import { Container, Heading, IconButton } from "@medusajs/ui";
import { IconPencil } from "@tabler/icons-react";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import type { ProfileSection } from "../../types";

type Props = {
  title: string;
  /** Beside the title: a source tag or a count. */
  badge?: ReactNode;
  /** Right of the header, before the pencil. */
  meta?: ReactNode;
  /** The drawer the pencil opens; no pencil without it. */
  edit?: ProfileSection;
  children: ReactNode;
};

/** One card of a Bài đăng content tab; its pencil opens the part's drawer. */
export const ProfileCard: FC<Props> = ({
  title,
  badge,
  meta,
  edit,
  children,
}) => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  return (
    <Container className="divide-y p-0">
      <div className="flex min-h-14 items-center gap-x-2 px-6 py-3">
        <Heading level="h2">{title}</Heading>
        {badge}
        <div className="ml-auto flex items-center gap-x-3">
          {meta}
          {edit && (
            <IconButton size="small" variant="transparent" asChild>
              <Link
                // The tab stays open behind the drawer and after it closes.
                to={{
                  pathname: `profile/${edit}`,
                  search: searchParams.toString(),
                }}
                state={{ restore_params: searchParams.toString() }}
                aria-label={t("marketing.profile.edit", { title })}
              >
                <IconPencil className="size-4" />
              </Link>
            </IconButton>
          )}
        </div>
      </div>
      {children}
    </Container>
  );
};
