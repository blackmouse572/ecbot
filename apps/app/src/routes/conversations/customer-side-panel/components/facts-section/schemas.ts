import zod from "zod";
import { FACT_KINDS, FACT_TEXT_MAX } from "./constants";

export const factFormSchema = zod.object({
  kind: zod.enum(FACT_KINDS as [string, ...string[]]),
  text: zod.string().trim().min(1).max(FACT_TEXT_MAX),
});

export type FactFormData = zod.infer<typeof factFormSchema>;
