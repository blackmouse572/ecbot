import { describe, expect, it } from "vitest";
import { hasStyle, toggleList, toggleStyle } from "./format";

describe("toggleStyle", () => {
  it("turns letters and digits bold, and back", () => {
    const bold = toggleStyle("Sale 15%", "bold");
    expect(bold).toBe("𝗦𝗮𝗹𝗲 𝟭𝟱%");
    expect(hasStyle(bold, "bold")).toBe(true);
    expect(toggleStyle(bold, "bold")).toBe("Sale 15%");
  });

  it("keeps Vietnamese accents on bold and italic letters", () => {
    const bold = toggleStyle("Tết", "bold");
    expect(bold.normalize("NFC")).not.toBe("Tết");
    expect(toggleStyle(bold, "bold").normalize("NFC")).toBe("Tết");
    const italic = toggleStyle("quà", "italic");
    expect(hasStyle(italic, "italic")).toBe(true);
    expect(toggleStyle(italic, "italic").normalize("NFC")).toBe("quà");
  });

  it("switches bold to italic instead of stacking them", () => {
    expect(toggleStyle(toggleStyle("Mộc", "bold"), "italic")).toBe(
      toggleStyle("Mộc", "italic"),
    );
  });

  it("strikes through every letter but spaces, and takes it off again", () => {
    const struck = toggleStyle("giá cũ", "strike");
    expect(struck).toBe("g\u0336i\u0336a\u0336\u0301 c\u0336u\u0336\u0303");
    expect(hasStyle(struck, "strike")).toBe(true);
    expect(toggleStyle(struck, "strike").normalize("NFC")).toBe("giá cũ");
  });

  it("does not call plain text styled", () => {
    expect(hasStyle("Sale", "bold")).toBe(false);
    expect(hasStyle("", "bold")).toBe(false);
    expect(hasStyle("🎁 !", "bold")).toBe(false);
  });
});

describe("toggleList", () => {
  it("adds bullets to each line, and takes them off", () => {
    const listed = toggleList(["Serum", "Kem dưỡng"], "bullet");
    expect(listed).toEqual(["• Serum", "• Kem dưỡng"]);
    expect(toggleList(listed, "bullet")).toEqual(["Serum", "Kem dưỡng"]);
  });

  it("numbers lines, and turns bullets into numbers", () => {
    expect(toggleList(["• Serum", "Kem"], "number")).toEqual([
      "1. Serum",
      "2. Kem",
    ]);
    expect(toggleList(["1. Serum", "2. Kem"], "number")).toEqual([
      "Serum",
      "Kem",
    ]);
  });

  it("leaves empty lines alone", () => {
    expect(toggleList(["Serum", "", "Kem"], "bullet")).toEqual([
      "• Serum",
      "",
      "• Kem",
    ]);
  });
});
