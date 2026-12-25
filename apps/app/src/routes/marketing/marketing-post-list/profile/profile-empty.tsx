import { Text } from "@medusajs/ui";
import type { FC } from "react";

/** One muted line in a profile card that has nothing saved yet. */
export const ProfileEmpty: FC<{ text: string }> = ({ text }) => (
  <Text size="small" className="text-ui-fg-muted px-6 py-4">
    {text}
  </Text>
);
