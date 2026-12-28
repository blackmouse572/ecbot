import "@/i18n";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LinkSourceAlert } from "./link-source-alert";
import { LinkSourceCard } from "./link-source-card";

// The avatar sits right before the state badge.
const logoClass = (container: HTMLElement) =>
  container.querySelector('[data-testid^="link-logo-badge"]')
    ?.previousElementSibling?.className;

describe("LinkSourceAlert", () => {
  it("can keep the logo the size of the card it replaces", () => {
    const card = render(<LinkSourceCard provider="google_docs" reading />);
    const alert = render(
      <LinkSourceAlert
        provider="google_docs"
        variant="error"
        title="Couldn't read this file"
        description="Try again."
        logoSize="large"
      />,
    );
    const small = render(
      <LinkSourceAlert
        provider="google_docs"
        variant="warning"
        title="Couldn't update"
        description="Try again."
      />,
    );

    expect(logoClass(card.container)).toBeTruthy();
    expect(logoClass(alert.container)).toBe(logoClass(card.container));
    expect(logoClass(small.container)).not.toBe(logoClass(card.container));
  });
});
