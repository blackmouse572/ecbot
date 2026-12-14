import { IChatbotModelCatalogFilter } from '../interfaces/chatbot-model-catalog.interface';

/** An agent's own model: text in and out, with tool calling. */
export const CHATBOT_MODEL_CATALOG_FILTER: IChatbotModelCatalogFilter = {
    input: 'text',
    output: 'text',
    tools: true,
};
