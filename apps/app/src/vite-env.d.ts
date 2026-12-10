/// <reference types="vite/client" />
/// <reference types="vite-plugin-svgr/client" />

interface ImportMetaEnv {
  readonly VITE_API_KEY: string;
  readonly VITE_API_KEY_SECRET: string;
  readonly VITE_API_URL: string;
  readonly VITE_ADMIN_URL: string;
  /** Origin of the docs site (privacy policy, terms). Defaults to https://ecbot.dev. */
  readonly VITE_DOCS_URL?: string;
  /** The Ecbot MCP server, for its OAuth sign-in page. Defaults to mcp.ecbot.dev. */
  readonly VITE_MCP_URL?: string;
  readonly VITE_TURNSTILE_SITE_KEY: string;
  readonly VITE_FACEBOOK_APP_ID: string;
  readonly VITE_FACEBOOK_REDIRECT_URI: string;
  /** Facebook Login for Business configuration for WhatsApp Embedded Signup. */
  readonly VITE_WHATSAPP_CONFIG_ID: string;
  readonly VITE_INSTAGRAM_APP_ID: string;
  readonly VITE_INSTAGRAM_REDIRECT_URI: string;
  readonly VITE_THREADS_APP_ID: string;
  readonly VITE_THREADS_REDIRECT_URI: string;
  readonly VITE_ZALO_APP_ID: string;
  readonly VITE_ZALO_REDIRECT_URI: string;
  readonly VITE_ECCHO_EDITION?: string;
  /** Sentry DSN for the dashboard. Unset: no error tracking, no Report a bug. */
  readonly VITE_SENTRY_DSN?: string;
  /** Sentry environment name, e.g. production or staging. */
  readonly VITE_SENTRY_ENVIRONMENT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
