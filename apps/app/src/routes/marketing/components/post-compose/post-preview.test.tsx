import "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "moc" }),
}));
vi.mock("@/hooks/api/marketing-posts", () => ({
  useMarketingPostVariants: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { PostPreview } from "./post-preview";

const long = `Holiday gift box, 3 items.\n${"Pre-order now. ".repeat(30)}#giftbox`;

const renderIt = (over = {}) =>
  render(
    <PostPreview
      platforms={["FACEBOOK", "INSTAGRAM"]}
      accountNames={{ FACEBOOK: "Willow Spa", INSTAGRAM: "willow.spa" }}
      counts={{}}
      text={long}
      imageUrls={["https://cdn.test/a.jpg"]}
      variants={{ INSTAGRAM: "Gift box for the holidays #giftbox" }}
      problems={[]}
      time="Just now"
      writing={false}
      onVariant={vi.fn()}
      {...over}
    />,
  );

describe("PostPreview", () => {
  it("cuts a long post where Facebook does, and shows Instagram's own version", () => {
    renderIt();

    expect(screen.getByText("Willow Spa")).toBeInTheDocument();
    expect(screen.getByText(/See more/)).toBeInTheDocument();
    expect(screen.queryByText("#giftbox")).toBeNull();
    expect(screen.getByText(/Uses the shared post/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Instagram/ }));
    expect(screen.getByRole("tab", { name: /Instagram/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("#giftbox")).toHaveClass("text-ui-fg-interactive");
    expect(screen.getByText(/Own version for Instagram/)).toBeInTheDocument();
  });

  it("covers the card with the AI wave while it writes, and hides Edit", () => {
    renderIt({ writing: true });

    expect(
      screen.getByText("Writing the Facebook version"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Edit this version/ }),
    ).toBeNull();
    expect(document.querySelector("canvas[aria-hidden]")).not.toBeNull();
  });
});
