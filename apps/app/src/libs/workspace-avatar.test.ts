import {
  WORKSPACE_AVATAR_PRESETS,
  presetSeedFromAvatarUrl,
  workspaceAvatarUrl,
} from "./workspace-avatar";

describe("workspace avatar helpers", () => {
  it("reads the seed from a generated avatar URL", () => {
    expect(
      presetSeedFromAvatarUrl(workspaceAvatarUrl(WORKSPACE_AVATAR_PRESETS[2])),
    ).toBe(WORKSPACE_AVATAR_PRESETS[2]);
  });

  it("ignores a custom URL that only mimics the generated path", () => {
    expect(
      presetSeedFromAvatarUrl(
        `https://cdn.example.com/loops/svg?seed=${WORKSPACE_AVATAR_PRESETS[0]}`,
      ),
    ).toBeUndefined();
  });
});
