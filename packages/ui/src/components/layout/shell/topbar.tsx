import { SidebarLeft } from "@medusajs/icons";
import { IconButton } from "@medusajs/ui";
import { type ReactNode } from "react";
import { useSidebar } from "../sidebar";
import { Breadcrumbs } from "./breadcrumbs";

export const Topbar = ({
  topbarActions,
  mobileMenu = true,
}: {
  topbarActions?: ReactNode;
  /** Shows the button that opens the sidebar drawer on phones. */
  mobileMenu?: boolean;
}) => {
  return (
    <div className="grid w-full grid-cols-2 border-b p-3">
      <div className="flex items-center gap-x-1.5">
        <ToggleSidebar mobileMenu={mobileMenu} />
        <Breadcrumbs />
      </div>
      <div className="flex items-center justify-end gap-x-3">
        {topbarActions}
      </div>
    </div>
  );
};

const ToggleSidebar = ({ mobileMenu }: { mobileMenu: boolean }) => {
  const { toggle } = useSidebar();

  return (
    <div>
      <IconButton
        className="hidden lg:flex"
        variant="transparent"
        onClick={() => toggle("desktop")}
        data-sidebar-toggle
        size="small"
      >
        <SidebarLeft className="text-ui-fg-muted" />
      </IconButton>
      {mobileMenu && (
        <IconButton
          className="hidden max-lg:flex"
          variant="transparent"
          onClick={() => toggle("mobile")}
          data-sidebar-toggle
          size="small"
        >
          <SidebarLeft className="text-ui-fg-muted" />
        </IconButton>
      )}
    </div>
  );
};
