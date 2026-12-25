import { RouteDrawer } from "@/components/modals";
import { Button } from "@medusajs/ui";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";

type Props = { isPending: boolean; children?: ReactNode };

/** Hủy then Lưu; `children` sit on the left, such as a delete. */
export const ProfileFormFooter: FC<Props> = ({ isPending, children }) => {
  const { t } = useTranslation();
  return (
    <RouteDrawer.Footer>
      <div className="flex w-full items-center justify-between gap-x-2">
        <div>{children}</div>
        <div className="flex items-center gap-x-2">
          <RouteDrawer.Close asChild>
            <Button size="small" variant="secondary" type="button">
              {t("actions.cancel")}
            </Button>
          </RouteDrawer.Close>
          <Button size="small" type="submit" isLoading={isPending}>
            {t("actions.save")}
          </Button>
        </div>
      </div>
    </RouteDrawer.Footer>
  );
};
