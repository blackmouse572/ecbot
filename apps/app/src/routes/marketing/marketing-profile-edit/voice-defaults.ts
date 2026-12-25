import type {
  MarketingProfileGetResponseDto,
  MarketingProfileUpdateRequestDto,
} from "@/hooks/api/marketing-profile";
import { MARKETING_PROFILE_FORMALITY } from "../constants";

type Voice = NonNullable<MarketingProfileUpdateRequestDto["voice"]>;

const isFormality = (
  value?: string | null,
): value is (typeof MARKETING_PROFILE_FORMALITY)[number] =>
  MARKETING_PROFILE_FORMALITY.some((key) => key === value);

/**
 * The voice to save: what the page shows (saved, or read from the agent),
 * or a blank one. The API replaces the voice whole, so every form that
 * changes part of it starts here.
 */
export const voiceToSave = (profile: MarketingProfileGetResponseDto): Voice => {
  const voice = profile.voice;
  return {
    personality: voice?.personality ?? [],
    formality: isFormality(voice?.formality) ? voice.formality : "balanced",
    addressSelf: voice?.addressSelf ?? null,
    addressCustomer: voice?.addressCustomer ?? null,
    emoji: voice?.emoji ?? false,
    use: voice?.use ?? [],
    avoid: voice?.avoid ?? [],
    right: voice?.right ?? null,
    wrong: voice?.wrong ?? null,
    samples: voice?.samples ?? [],
  };
};
