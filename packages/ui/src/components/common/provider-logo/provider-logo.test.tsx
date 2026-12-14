import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProviderLogo } from "./provider-logo";

const logo = (provider: string) =>
  render(<ProviderLogo provider={provider} />).container.querySelector("img");

describe("ProviderLogo", () => {
  it("renders the provider's logo file", () => {
    expect(logo("openai")?.dataset.provider).toBe("openai");
    expect(logo("google")?.getAttribute("src")).toBeTruthy();
  });

  it("reuses a shared logo for aliased providers", () => {
    expect(logo("meta-llama")?.dataset.provider).toBe("meta");
  });

  it("falls back to the provider's first letter", () => {
    expect(logo("sakana")).toBeNull();
    expect(screen.getByText("S")).toBeInTheDocument();
  });
});
