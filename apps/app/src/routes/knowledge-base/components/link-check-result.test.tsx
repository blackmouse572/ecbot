import "@/i18n";
import type { KnowledgeItemLinkCheckResponseDto } from "@/hooks/api/knowledge-base";
import type { UseQueryResult } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LinkCheckResult } from "./link-check-result";

type Check = UseQueryResult<KnowledgeItemLinkCheckResponseDto>;

const check = (state: Partial<Check>) =>
  ({ refetch: vi.fn(), ...state }) as unknown as Check;

// The avatar sits right before the state badge.
const logoClass = (container: HTMLElement) =>
  container.querySelector('[data-testid^="link-logo-badge"]')
    ?.previousElementSibling?.className;

describe("LinkCheckResult", () => {
  it("keeps the logo size when reading turns into an error", () => {
    const view = render(
      <LinkCheckResult
        provider="google_docs"
        check={check({ isFetching: true })}
      />,
    );
    const reading = logoClass(view.container);
    expect(view.getByTestId("link-source-card")).toBeTruthy();

    view.rerender(
      <LinkCheckResult
        provider="google_docs"
        check={check({ isFetching: false, isError: true })}
      />,
    );

    // The reading card may still be fading out, so look inside the alert.
    const alert = view.getByTestId("link-source-alert-error");
    expect(alert.textContent).toContain("Couldn't read this file");
    expect(reading).toBeTruthy();
    expect(logoClass(alert)).toBe(reading);
  });
});
