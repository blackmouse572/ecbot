import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CodeView } from "./code-view";

describe("CodeView", () => {
  it("colours each kind of token with a design-system tag colour", () => {
    render(<CodeView code={'{ "sdt": "0903", "ok": true }'} lang="json" />);

    expect(screen.getByText('"sdt"')).toHaveClass("text-ui-tag-blue-text");
    expect(screen.getByText('"0903"')).toHaveClass("text-ui-tag-green-text");
    expect(screen.getByText("true")).toHaveClass("text-ui-tag-blue-text");
  });

  it("keeps the code exactly as given, so copying from it matches", () => {
    const code =
      '<script\n  src="https://lumi.vn/widget.js"\n  async\n></script>';

    render(<CodeView code={code} lang="html" data-testid="code" />);

    expect(screen.getByTestId("code").textContent).toBe(code);
    expect(screen.getAllByText("script")[0]).toHaveClass(
      "text-ui-tag-purple-text",
    );
  });

  it("highlights the marked text without changing the code", () => {
    const code =
      'curl https://lumi.vn \\\n  -H "Authorization: Bearer <SECRET>"';

    render(
      <CodeView
        code={code}
        lang="shell"
        mark="<SECRET>"
        data-testid="marked"
      />,
    );

    expect(screen.getByText("<SECRET>").tagName).toBe("MARK");
    expect(screen.getByTestId("marked").textContent).toBe(code);
  });

  it("shows plain text for a language it does not know", () => {
    render(<CodeView code="Không tìm thấy đơn" lang="plaintext" />);

    expect(screen.getByText("Không tìm thấy đơn")).toBeInTheDocument();
  });
});
