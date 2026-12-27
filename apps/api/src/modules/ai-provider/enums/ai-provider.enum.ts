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
