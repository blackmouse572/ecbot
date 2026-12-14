/** Which OpenRouter models a picker offers. */
export interface IChatbotModelCatalogFilter {
    /** An input modality every listed model accepts. */
    input: 'text' | 'image';
    /** What the model returns: chat text, or Decisions API answers. */
    output: 'text' | 'decisions';
    /** Only models that support tool calling. */
    tools: boolean;
}
