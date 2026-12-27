/** The kinds of AI provider an instance can add. One kind can be added more than once. */
export enum ENUM_AI_PROVIDER_KIND {
    OPENROUTER = 'OPENROUTER',
    ANTHROPIC = 'ANTHROPIC',
    OPENAI = 'OPENAI',
    GOOGLE = 'GOOGLE',
    WORKERS_AI = 'WORKERS_AI',
    BEDROCK = 'BEDROCK',
    /** "Dịch vụ khác": any server that speaks the OpenAI chat API (vLLM, Ollama, DeepSeek...). */
    OPENAI_COMPATIBLE = 'OPENAI_COMPATIBLE',
}

export enum ENUM_AI_PROVIDER_SOURCE {
    /** Added on the AI settings page, key encrypted in the database. */
    DATABASE = 'DATABASE',
    /** OPENROUTER_API_KEY in env: shown, not editable, and wins over a saved key. */
    ENV = 'ENV',
}

/** How an AI feature runs now, shown as Bật, Dự phòng or Tắt on the AI settings page. */
export enum ENUM_AI_PROVIDER_FEATURE_STATE {
    ON = 'ON',
    /** Runs another way: decisions on the extract model, search by keywords only. */
    FALLBACK = 'FALLBACK',
    OFF = 'OFF',
}

/** Why a feature is not ON. */
export enum ENUM_AI_PROVIDER_FEATURE_REASON {
    /** The job's provider was removed, or no added provider can do it. */
    NO_PROVIDER = 'NO_PROVIDER',
    /** Only OpenRouter has it (Decisions API, embeddings), and none is added. */
    NO_OPENROUTER = 'NO_OPENROUTER',
}

/** A feature that is not a model setting of its own. */
export enum ENUM_AI_PROVIDER_FEATURE {
    KNOWLEDGE_SEARCH = 'KNOWLEDGE_SEARCH',
}
