import { HelpMenu } from "../help-menu/help-menu";
import { NotificationMenu } from "../notification-menu/notification-menu";

/** The topbar's actions, shared by every sidebar layout. */
export const TopbarActions = () => (
  <>
    <HelpMenu />
    <NotificationMenu />
  </>
);
