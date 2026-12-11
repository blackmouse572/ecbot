import {
  IconCalendarEvent,
  IconHeartHandshake,
  IconMessageCircle,
  IconTag,
  IconUserShare,
} from "@tabler/icons-react";

// Artwork only: the headline and pills are text on top (app.auth.hero.*),
// so they follow the user's language.
export const AUTH_HERO_BACKGROUND = {
  login: "/images/auth/auth-hero-login-bg.webp",
  signup: "/images/auth/auth-hero-signup-bg.webp",
} as const;

export const AUTH_HERO_APP_PREVIEW = "/images/auth/auth-hero-signup-app.webp";

export const AUTH_HERO_PILLS = [
  { key: "reply", Icon: IconMessageCircle },
  { key: "quote", Icon: IconTag },
  { key: "booking", Icon: IconCalendarEvent },
  { key: "winBack", Icon: IconHeartHandshake },
  { key: "handoff", Icon: IconUserShare },
] as const;
