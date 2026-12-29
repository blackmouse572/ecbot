/**
 * Settings a super admin can change from the admin app without a deploy.
 * Only keys listed here can be saved: anything else (secrets, connection
 * strings, callback URLs, data-shape settings) stays env-only. The names
 * match the env vars of the service that reads them, which keeps env as the
 * fallback.
 */
export enum ENUM_SYSTEM_SETTING_KEY {
    /** Default reply model for new agents, and for an agent whose own model's provider is gone. */
    CHAT_MODEL = 'CHAT_MODEL',
    CLASSIFIER_MODEL = 'CLASSIFIER_MODEL',
    CLASSIFIER_FALLBACK_MODEL = 'CLASSIFIER_FALLBACK_MODEL',
    GUARDRAIL_MODEL = 'GUARDRAIL_MODEL',
    DECISION_MODEL = 'DECISION_MODEL',
    EXTRACT_MODEL = 'EXTRACT_MODEL',
    WRITE_MODEL = 'WRITE_MODEL',
    VISION_MODEL = 'VISION_MODEL',
    CHAT_MODEL_TIMEOUT_SECONDS = 'CHAT_MODEL_TIMEOUT_SECONDS',
    CLASSIFIER_TIMEOUT_SECONDS = 'CLASSIFIER_TIMEOUT_SECONDS',
    /** The commerce-mcp Worker that Sapo, Pancake POS and Haravan install from. */
    ECCHO_COMMERCE_MCP_URL = 'ECCHO_COMMERCE_MCP_URL',
}

export enum ENUM_SYSTEM_SETTING_GROUP {
    AI_MODEL = 'AI_MODEL',
    AI_TIMEOUT = 'AI_TIMEOUT',
    TOOLS = 'TOOLS',
}

export enum ENUM_SYSTEM_SETTING_TYPE {
    /**
     * A model id: `<provider slug>:<model>` for an added AI provider (e.g.
     * `claude:claude-haiku-5-5`), or a bare OpenRouter id (e.g.
     * `z-ai/glm-5.3-flash`), which runs on the default OpenRouter provider.
     */
    MODEL = 'MODEL',
    SECONDS = 'SECONDS',
    /** A public https address with no secret in it. */
    URL = 'URL',
}

export enum ENUM_SYSTEM_SETTING_SOURCE {
    /** Saved from the admin app. */
    DATABASE = 'DATABASE',
    /** Nothing saved: the service that reads it uses its env, then its code default. */
    DEFAULT = 'DEFAULT',
}

/** What a MODEL setting's model must do, which decides the models its picker lists. */
export enum ENUM_SYSTEM_SETTING_MODEL_KIND {
    /** Text in, text out (classifier, guardrail, extract, write). */
    TEXT = 'TEXT',
    /** Reads images (describes customer photos). */
    VISION = 'VISION',
    /** Answers OpenRouter's Decisions API. */
    DECISIONS = 'DECISIONS',
}
