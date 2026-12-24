import zod from "zod";
import { TAG_AGENT_ACTIONS } from "./constants";

export const TagFormSchema = zod.object({
  name: zod.string().min(1).max(64),
  emoji: zod.string().max(16).optional().nullable(),
  description: zod.string().max(2000).optional().nullable(),
  agentAction: zod.enum(TAG_AGENT_ACTIONS),
});

export type TagFormValues = zod.infer<typeof TagFormSchema>;
