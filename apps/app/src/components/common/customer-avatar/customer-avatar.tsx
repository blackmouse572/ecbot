import { customerAvatarSrc } from "@/libs/customer-avatar";
import { Avatar } from "@medusajs/ui";
import type { ComponentProps, FC } from "react";

type Props = Omit<ComponentProps<typeof Avatar>, "src"> & {
  /** The customer's photo from the channel, when there is one. */
  photo?: string | null;
  /** Fixes the generated face when there is no photo: the customer id. */
  seed?: string | null;
};

/**
 * A customer's avatar: their channel photo, else a generated face fixed by
 * their id. The fallback (initials) shows while it loads or if it fails.
 */
export const CustomerAvatar: FC<Props> = ({ photo, seed, ...props }) => (
  <Avatar {...props} src={customerAvatarSrc({ photo, seed })} />
);
