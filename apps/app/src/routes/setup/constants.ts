import { IconMail, IconMessageCircle, IconUser } from "@tabler/icons-react";

/** The read-only rows of the server panel beside the setup form. */
export const SETUP_PANEL_ROWS = [
  { key: "account", Icon: IconUser },
  { key: "email", Icon: IconMail },
  { key: "channels", Icon: IconMessageCircle },
] as const;

export type SetupPanelRowKey = (typeof SETUP_PANEL_ROWS)[number]["key"];
