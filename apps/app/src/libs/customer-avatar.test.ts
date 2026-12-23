import { describe, expect, it } from "vitest";
import { customerAvatarSrc } from "./customer-avatar";

const generated = (seed: string) =>
  `https://api.dicebear.com/10.x/notionists-neutral/svg?seed=${seed}&backgroundColor=dbeafe,ede9fe,d1fae5,ffedd5,ffe4e6`;

describe("customer avatar", () => {
  it("keeps the photo the channel gave us", () => {
    expect(
      customerAvatarSrc({
        photo: "data:image/jpeg;base64,abc",
        seed: "c1f04a9e",
      }),
    ).toBe("data:image/jpeg;base64,abc");
  });

  it("draws a face from the customer id when there is no photo", () => {
    expect(customerAvatarSrc({ photo: null, seed: "c1f04a9e" })).toBe(
      generated("c1f04a9e"),
    );
    expect(customerAvatarSrc({ photo: "", seed: "c1f04a9e" })).toBe(
      generated("c1f04a9e"),
    );
  });

  it("escapes the seed", () => {
    expect(customerAvatarSrc({ seed: "a b&c" })).toBe(generated("a%20b%26c"));
  });

  it("has nothing to show without a photo or a seed", () => {
    expect(customerAvatarSrc({ photo: null, seed: null })).toBeUndefined();
    expect(customerAvatarSrc({})).toBeUndefined();
  });
});
