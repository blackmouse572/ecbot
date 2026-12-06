import { describe, expect, it } from "vitest";
import {
  USER_AVATAR_COLORS,
  USER_AVATAR_PRESETS,
  presetFromUserAvatarUrl,
  userAvatarUrl,
} from "./user-avatar";

describe("user avatar presets", () => {
  it("builds the URL the API accepts, commas unescaped", () => {
    expect(userAvatarUrl({ seed: "coral", color: "blue" })).toBe(
      "https://api.dicebear.com/10.x/thumbs/svg?seed=coral&backgroundColor=dbeafe&shapeColor=1d4ed8",
    );
    expect(userAvatarUrl({ seed: "coral", color: "grey" })).toBe(
      "https://api.dicebear.com/10.x/thumbs/svg?seed=coral&backgroundColor=343437,5e5e62,8c8c90,b6b6b9&shapeColor=c4c4c8,9a9a9e,6e6e72",
    );
  });

  it("reads a preset back from its URL", () => {
    for (const color of USER_AVATAR_COLORS) {
      const preset = { seed: USER_AVATAR_PRESETS[3], color: color.id };
      expect(presetFromUserAvatarUrl(userAvatarUrl(preset))).toEqual(preset);
    }
  });

  it("ignores the generated default and other URLs", () => {
    // Sign-up seeds the default avatar with the user id, not a preset.
    expect(
      presetFromUserAvatarUrl(
        "https://api.dicebear.com/10.x/thumbs/svg?seed=8f1c&backgroundColor=343437,5e5e62,8c8c90,b6b6b9&shapeColor=c4c4c8,9a9a9e,6e6e72",
      ),
    ).toBeUndefined();
    expect(
      presetFromUserAvatarUrl("https://cdn.example.com/user/1/a.png"),
    ).toBeUndefined();
    expect(presetFromUserAvatarUrl(undefined)).toBeUndefined();
  });
});
