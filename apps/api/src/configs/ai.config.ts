import { registerAs } from '@nestjs/config';

export default registerAs('ai', (): Record<string, any> => ({
    backend: {
        url: process.env.AI_BACKEND_URL || 'http://localhost:8000',
    },
    internalToken: process.env.API_INTERNAL_TOKEN || '',
    // Set when the AI service gets its OpenRouter key from env (apps/ai's
    // OPENROUTER_API_KEY). The AI settings list it as a fixed provider, and
    // env wins over a saved key.
    openRouterApiKey: process.env.OPENROUTER_API_KEY || '',
}));
