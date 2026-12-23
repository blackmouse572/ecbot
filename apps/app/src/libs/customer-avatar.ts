/**
 * Customer avatars: the photo the channel gave us, else a DiceBear
 * "notionists-neutral" face on one of five pastel tag backgrounds (DESIGN.md
 * tag colours: blue, purple, green, orange, pink). DiceBear picks the face and
 * the colour from the seed, the customer id, so renaming a customer keeps them.
 */
const CUSTOMER_AVATAR_BASE_URL =
  "https://api.dicebear.com/10.x/notionists-neutral/svg";

const CUSTOMER_AVATAR_BACKGROUNDS = "dbeafe,ede9fe,d1fae5,ffedd5,ffe4e6";

export interface CustomerAvatarSource {
  /** The customer's photo from the channel, when there is one. */
  photo?: string | null;
  /** What fixes the generated face: the customer id. */
  seed?: string | null;
}

export function customerAvatarSrc({
  photo,
  seed,
}: CustomerAvatarSource): string | undefined {
  if (photo) {
    return photo;
  }

  if (!seed) {
    return undefined;
  }

  return `${CUSTOMER_AVATAR_BASE_URL}?seed=${encodeURIComponent(seed)}&backgroundColor=${CUSTOMER_AVATAR_BACKGROUNDS}`;
}
