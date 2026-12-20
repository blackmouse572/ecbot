import {
  WORKSPACE_AVATAR_PRESETS,
  presetSeedFromAvatarUrl,
  workspaceAvatarFromUrl,
  workspaceAvatarUrl,
} from "./workspace-avatar";

describe("workspace avatar helpers", () => {
  it("reads the seed from a generated avatar URL", () => {
    expect(
      presetSeedFromAvatarUrl(workspaceAvatarUrl(WORKSPACE_AVATAR_PRESETS[2])),
    ).toBe(WORKSPACE_AVATAR_PRESETS[2]);
  });

  // The API builds the same URL (HelperAvatarService), so a saved avatar can
  // be read back into the picker.
  it("tints the background with the picked colour, as the API does", () => {
    expect(workspaceAvatarUrl("aurora", "blue")).toBe(
      "https://api.dicebear.com/10.x/loops/svg?seed=aurora&scale=1.4&backgroundColor=dbeafe",
    );
    expect(workspaceAvatarUrl("aurora")).not.toContain("backgroundColor");
  });

  it("reads the seed and colour back from a saved avatar", () => {
    expect(
      workspaceAvatarFromUrl(workspaceAvatarUrl("aurora", "pink")),
    ).toEqual({ seed: "aurora", color: "pink" });
    expect(workspaceAvatarFromUrl(workspaceAvatarUrl("aurora"))).toEqual({
      seed: "aurora",
      color: undefined,
    });
    expect(workspaceAvatarFromUrl("https://cdn.example.com/a.png")).toBe(
      undefined,
    );
  });

  it("ignores a custom URL that only mimics the generated path", () => {
    expect(
      presetSeedFromAvatarUrl(
        `https://cdn.example.com/loops/svg?seed=${WORKSPACE_AVATAR_PRESETS[0]}`,
      ),
    ).toBeUndefined();
  });
});
