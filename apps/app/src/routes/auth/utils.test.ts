import type { CountryListResponseDto } from "@repo/client";
import { describe, expect, it } from "vitest";
import { nameFromEmail, signupDefaultCountryId } from "./utils";

const countries = [
  { id: "id-1", alpha2Code: "ID", name: "Indonesia" },
  { id: "vn-1", alpha2Code: "VN", name: "Vietnam" },
] as CountryListResponseDto[];

describe("signupDefaultCountryId", () => {
  it("preselects Vietnam for the Vietnamese UI", () => {
    expect(signupDefaultCountryId(countries, "vi")).toBe("vn-1");
  });

  it("leaves the country empty for other languages", () => {
    expect(signupDefaultCountryId(countries, "en")).toBeUndefined();
  });

  it("leaves it empty when Vietnam is not in the list", () => {
    expect(signupDefaultCountryId(countries.slice(0, 1), "vi")).toBeUndefined();
  });
});

describe("nameFromEmail", () => {
  it("uses the part before the @", () => {
    expect(nameFromEmail("lan@shop.vn")).toBe("lan");
  });

  it("drops a +tag", () => {
    expect(nameFromEmail("lan+promo@shop.vn")).toBe("lan");
  });

  it("falls back to the whole address when the local part is empty", () => {
    expect(nameFromEmail("+tag@shop.vn")).toBe("+tag@shop.vn");
  });
});
