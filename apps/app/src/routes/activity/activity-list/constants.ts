/** Rows per page of the log. */
export const ACTIVITY_PAGE_SIZE = 20;

/**
 * The Loại filter: one choice per thing the owner knows by name. A choice
 * can stand for several log subjects (old knowledge rows say RAG).
 */
export const ACTIVITY_SUBJECTS: Record<string, string[]> = {
  CHATBOT: ["CHATBOT"],
  CONVERSATION: ["CONVERSATION"],
  CUSTOMER: ["CUSTOMER"],
  ORDER: ["ORDER"],
  MARKETING: ["MARKETING"],
  KNOWLEDGE_BASE: ["KNOWLEDGE_BASE", "RAG"],
  TOOL: ["TOOL"],
  SKILL: ["SKILL"],
  ACCOUNT: ["ACCOUNT"],
  MEMBER: ["MEMBER", "INVITATION", "ROLE"],
  // Settings, joins and member removals are logged on the workspace itself.
  WORKSPACE: ["WORKSPACE"],
};

/** The Người làm choice for what no member did. */
export const ACTIVITY_BY_BOT = "bot";
