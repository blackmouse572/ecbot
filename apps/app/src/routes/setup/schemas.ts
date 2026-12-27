import { isStrongPassword } from "@repo/ui/utils";
import { z } from "zod/v4";

export const setupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "required" })
    .max(100, { error: "tooLong" }),
  email: z.email({ error: "invalidEmail" }),
  password: z.string().refine(isStrongPassword, { error: "weak" }),
  signUpOpen: z.boolean(),
});

export type TSetupSchema = z.infer<typeof setupSchema>;

/**
 * One form for every provider kind: the fields a kind does not use stay
 * empty and are left out of the request. The API checks formats and the
 * key itself (it calls the provider before saving).
 */
export const aiProviderSchema = z
  .object({
    kind: z.enum([
      "OPENROUTER",
      "ANTHROPIC",
      "OPENAI",
      "GOOGLE",
      "WORKERS_AI",
      "BEDROCK",
      "OPENAI_COMPATIBLE",
    ]),
    // Editing a saved provider: an empty key keeps the saved one.
    editing: z.boolean(),
    name: z.string().trim().max(80, { error: "tooLong" }),
    apiKey: z.string().trim(),
    baseUrl: z.string().trim(),
    accountId: z.string().trim(),
    region: z.string().trim(),
  })
  .superRefine((values, ctx) => {
    const required = (path: "name" | "apiKey" | "accountId" | "region") =>
      ctx.addIssue({
        code: "custom",
        path: [path],
        message: `${path}Required`,
      });
    const compatible = values.kind === "OPENAI_COMPATIBLE";

    if (!values.apiKey && !compatible && !values.editing) required("apiKey");
    if (compatible && !values.name) required("name");
    // Same as the API: http or https only.
    const url = z.url({ protocol: /^https?$/ }).safeParse(values.baseUrl);
    if (compatible && !url.success) {
      ctx.addIssue({ code: "custom", path: ["baseUrl"], message: "url" });
    }
    if (values.kind === "WORKERS_AI" && !values.accountId)
      required("accountId");
    if (values.kind === "BEDROCK" && !values.region) required("region");
  });

export type TAiProviderSchema = z.infer<typeof aiProviderSchema>;
