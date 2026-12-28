import type { AiProviderKind } from "@/hooks/api/ai-providers";
import {
  IconArrowsExchange,
  IconLock,
  IconMail,
  IconMessageCircle,
  IconPlug,
  IconUser,
} from "@tabler/icons-react";

/** The read-only rows of the server panel beside the setup form. */
export const SETUP_PANEL_ROWS = [
  { key: "account", Icon: IconUser },
  { key: "email", Icon: IconMail },
  { key: "channels", Icon: IconMessageCircle },
] as const;

export type SetupPanelRowKey = (typeof SETUP_PANEL_ROWS)[number]["key"];

/**
 * The AI providers an owner can add, in the order the picker shows them.
 * `logo` is a ProviderLogo slug; the OpenAI-compatible kind has no logo of
 * its own. `fields` are the inputs its form asks for, beside the key.
 */
export const AI_PROVIDER_KINDS = [
  { kind: "OPENROUTER", logo: "openrouter", fields: [] },
  { kind: "ANTHROPIC", logo: "anthropic", fields: [] },
  { kind: "OPENAI", logo: "openai", fields: [] },
  { kind: "GOOGLE", logo: "google", fields: [] },
  { kind: "WORKERS_AI", logo: "cloudflare", fields: ["accountId"] },
  { kind: "BEDROCK", logo: "bedrock", fields: ["region"] },
  { kind: "OPENAI_COMPATIBLE", logo: null, fields: ["name", "baseUrl"] },
] as const satisfies readonly {
  kind: AiProviderKind;
  logo: string | null;
  fields: readonly ("name" | "baseUrl" | "accountId" | "region")[];
}[];

/** Where each kind's owner creates a key, linked under the key field. */
export const AI_PROVIDER_KEY_URLS: Partial<Record<AiProviderKind, string>> = {
  OPENROUTER: "https://openrouter.ai/settings/keys",
  ANTHROPIC: "https://console.anthropic.com/settings/keys",
  OPENAI: "https://platform.openai.com/api-keys",
  GOOGLE: "https://aistudio.google.com/apikey",
  WORKERS_AI: "https://dash.cloudflare.com/profile/api-tokens",
  BEDROCK: "https://console.aws.amazon.com/bedrock/home#/api-keys",
};

/** API codes for a key the provider refused, and an address that did not answer. */
export const API_ERROR_KEY_REJECTED = 8701;
export const API_ERROR_UNREACHABLE = 8702;

/** The rows of the panel beside the AI step. */
export const SETUP_AI_PANEL_ROWS = [
  { key: "encrypted", Icon: IconLock },
  { key: "anyProvider", Icon: IconPlug },
  { key: "later", Icon: IconArrowsExchange },
] as const;
