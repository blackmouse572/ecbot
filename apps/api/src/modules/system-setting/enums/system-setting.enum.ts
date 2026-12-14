/**
 * Settings a super admin can change from the admin app without a deploy.
 * Only keys listed here can be saved: anything else (secrets, connection
 * strings, URLs, data-shape settings) stays env-only. The names match the
 * env vars of the service that reads them, which keeps env as the fallback.
 */
export enum ENUM_SYSTEM_SETTING_KEY {
    CLASSIFIER_MODEL = 'CLASSIFIER_MODEL',
    CLASSIFIER_FALLBACK_MODEL = 'CLASSIFIER_FALLBACK_MODEL',
    GUARDRAIL_MODEL = 'GUARDRAIL_MODEL',
    DECISION_MODEL = 'DECISION_MODEL',
    EXTRACT_MODEL = 'EXTRACT_MODEL',
    WRITE_MODEL = 'WRITE_MODEL',
    VISION_MODEL = 'VISION_MODEL',
    CHAT_MODEL_TIMEOUT_SECONDS = 'CHAT_MODEL_TIMEOUT_SECONDS',
    CLASSIFIER_TIMEOUT_SECONDS = 'CLASSIFIER_TIMEOUT_SECONDS',
}

export enum ENUM_SYSTEM_SETTING_GROUP {
    AI_MODEL = 'AI_MODEL',
    AI_TIMEOUT = 'AI_TIMEOUT',
}

export enum ENUM_SYSTEM_SETTING_TYPE {
    /** An OpenRouter model id, e.g. `z-ai/glm-5.3-flash` or `~deepseek/deepseek-flash-latest`. */
    MODEL = 'MODEL',
    SECONDS = 'SECONDS',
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
