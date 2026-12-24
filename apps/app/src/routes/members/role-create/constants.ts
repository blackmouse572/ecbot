import type { ParseKeys } from "i18next";
import type { RoleFormData } from "./schemas";

export const ROLE_FORM_DEFAULTS: RoleFormData = {
  name: "",
  description: "",
  permissions: [],
};

type Subject = RoleFormData["permissions"][number]["subject"];

/**
 * Areas a custom workspace role can be given, by the app's own names and in
 * the order of a shop's day (Doop 10d). Each subject is enforced by the API
 * (ALLOWED_WORKSPACE_POLICY_SUBJECT). Kiến thức stands for the knowledge
 * bases and their files (RAG): the form saves both at the same level.
 */
export const ROLE_AREAS: readonly {
  key: string;
  labelKey: ParseKeys;
  subjects: readonly Subject[];
}[] = [
  {
    key: "conversation",
    labelKey: "roles.subjects.conversation",
    subjects: ["CONVERSATION"],
  },
  {
    key: "customer",
    labelKey: "roles.subjects.customer",
    subjects: ["CUSTOMER"],
  },
  { key: "order", labelKey: "roles.subjects.order", subjects: ["ORDER"] },
  {
    key: "marketing",
    labelKey: "roles.subjects.marketing",
    subjects: ["MARKETING"],
  },
  { key: "chatbot", labelKey: "roles.subjects.chatbot", subjects: ["CHATBOT"] },
  {
    key: "knowledge",
    labelKey: "roles.subjects.knowledge",
    subjects: ["KNOWLEDGE_BASE", "RAG"],
  },
  { key: "skill", labelKey: "roles.subjects.skill", subjects: ["SKILL"] },
  { key: "tool", labelKey: "roles.subjects.tool", subjects: ["TOOL"] },
  {
    key: "customerData",
    labelKey: "roles.subjects.customerData",
    subjects: ["CUSTOMER_DATA"],
  },
  { key: "member", labelKey: "roles.subjects.member", subjects: ["MEMBER"] },
  {
    key: "clientCredential",
    labelKey: "roles.subjects.clientCredential",
    subjects: ["CLIENT_CREDENTIAL"],
  },
  {
    key: "workspace",
    labelKey: "roles.subjects.workspace",
    subjects: ["WORKSPACE"],
  },
];

// What each access level grants on an area.
export const ROLE_ACCESS_LEVELS = [
  { value: "none", labelKey: "roles.access.none", action: [] },
  { value: "view", labelKey: "roles.access.view", action: ["read"] },
  { value: "full", labelKey: "roles.access.full", action: ["manage"] },
] as const;
