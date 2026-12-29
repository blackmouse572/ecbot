import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PickChannelsStep } from "./pick-channels-step";

// NumberFlow needs a real browser's custom elements.
vi.mock("@number-flow/react", () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
}));

const page = (externalId: string, state: string, extra = {}) =>
  ({
    externalId,
    name: `Page ${externalId}`,
    type: "FACEBOOK_PAGE",
    state,
    ...extra,
  }) as A;

const renderStep = (candidates: A[], slotsLeft: number | null) => {
  const onConfirm = vi.fn();
  render(
    <TooltipProvider>
      <PickChannelsStep
        preview={{ selectionId: "sel-1", candidates, slotsLeft }}
        noun="page"
        isPending={false}
        onConfirm={onConfirm}
      />
    </TooltipProvider>,
  );
  return { onConfirm, user: userEvent.setup() };
};

describe("PickChannelsStep", () => {
  it("connects only the ticked Page; Pages in another workspace can't be ticked", async () => {
    const { onConfirm, user } = renderStep(
      [
        page("a", "AVAILABLE"),
        page("b", "AVAILABLE"),
        page("c", "LINKED_ELSEWHERE"),
        page("d", "LINKED_ELSEWHERE"),
        page("e", "LINKED_ELSEWHERE"),
      ],
      null,
    );

    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.getAllByText("Failed")).toHaveLength(3);
    const connect = screen.getByRole("button", { name: "Connect (0)" });
    expect(connect).toBeDisabled();

    await user.click(screen.getByText("Page a"));
    await user.click(screen.getByRole("button", { name: "Connect (1)" }));

    expect(onConfirm).toHaveBeenCalledWith(["a"]);
  });

  it("locks the rest once the plan's free channels are all ticked", async () => {
    const { user } = renderStep(
      ["a", "b", "c", "d", "e"].map((id) => page(id, "AVAILABLE")),
      3,
    );

    for (const id of ["a", "b", "c"])
      await user.click(screen.getByText(`Page ${id}`));

    const boxes = screen.getAllByRole("checkbox");
    expect(boxes.filter((box) => box.hasAttribute("disabled"))).toHaveLength(2);
    expect(screen.getByText("/3")).toBeInTheDocument();
    // No explanation line under the locked Pages.
    expect(screen.queryByText(/no channels left/i)).toBeNull();
  });

  it("does not name the other workspace unless the API sent its name", async () => {
    const { user } = renderStep(
      [page("c", "LINKED_ELSEWHERE", { workspace: { name: "Spa Hoa Xinh" } })],
      null,
    );

    await user.hover(screen.getByText("Failed"));
    expect((await screen.findAllByText(/Spa Hoa Xinh/)).length).toBeGreaterThan(
      0,
    );
  });
});
