import type { TrackedLinkGetResponseDto } from "@/hooks/api/tracked-links";
import { Share } from "@medusajs/icons";
import { Button } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

type Props = {
  link: Pick<TrackedLinkGetResponseDto, "id" | "url">;
  className?: string;
  hidden?: boolean;
};

/** Chia sẻ on a source's row or card: opens its share step. */
export const SourceShareButton: FC<Props> = ({ link, className, hidden }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  if (!link.url) return null;

  return (
    <Button
      size="small"
      variant="secondary"
      type="button"
      className={className}
      tabIndex={hidden ? -1 : undefined}
      aria-hidden={hidden || undefined}
      onClick={(event) => {
        // The row and the card link to the source; this opens its share step.
        event.preventDefault();
        event.stopPropagation();
        navigate(`${link.id}/share`);
      }}
    >
      <Share />
      {t("customerSources.share.action")}
    </Button>
  );
};
