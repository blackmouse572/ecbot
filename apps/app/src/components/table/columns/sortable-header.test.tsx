import "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useSearchParams } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { SortableHeader } from "./sortable-header";

const Order = () => {
  const [params] = useSearchParams();
  return <output>{params.get("order") ?? "none"}</output>;
};

const renderHeader = (url = "/", isDefault = false) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <SortableHeader
        field="lastMessageAt"
        label="Last message"
        isDefault={isDefault}
      />
      <Order />
    </MemoryRouter>,
  );

describe("SortableHeader", () => {
  it("sorts newest first on the first click", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: /Last message/ }));
    expect(screen.getByRole("status")).toHaveTextContent("-lastMessageAt");
  });

  it("flips a descending sort to ascending", () => {
    renderHeader("/?order=-lastMessageAt&page=3");
    fireEvent.click(screen.getByRole("button", { name: /Last message/ }));
    expect(screen.getByRole("status")).toHaveTextContent(/^lastMessageAt$/);
  });

  it("marks the default column as sorted when the URL names none", () => {
    renderHeader("/", true);
    expect(
      screen.getByRole("button", { name: /Last message/ }),
    ).toHaveAttribute("aria-sort", "descending");
  });
});
