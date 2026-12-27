import { IconMail, IconPhoto, IconShieldCheck } from "@tabler/icons-react";

/** Rows of the server status card, each read from GET /admin/instance. */
export const SERVER_STATUS_ROWS = [
  { key: "storage", field: "storageEnabled", Icon: IconPhoto },
  { key: "email", field: "emailEnabled", Icon: IconMail },
  { key: "turnstile", field: "turnstileEnabled", Icon: IconShieldCheck },
] as const;
