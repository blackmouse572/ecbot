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
