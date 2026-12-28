import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UserLink } from "./user-link";

const renderLink = (props: Parameters<typeof UserLink>[0]) =>
  render(
    <MemoryRouter initialEntries={["/kunmart/tools/t1"]}>
      <Routes>
        <Route path="/:workspaceSlug/*" element={<UserLink {...props} />} />
      </Routes>
    </MemoryRouter>,
  );

describe("UserLink", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the user's name rather than their email", () => {
    renderLink({ id: "u1", name: "Lan Nguyen", email: "lan@shop.vn" });

    expect(screen.getByText("Lan Nguyen")).toBeInTheDocument();
    expect(screen.queryByText("lan@shop.vn")).toBeNull();
  });

  it("falls back to the email when there is no name", () => {
    renderLink({ id: "u1", name: "", email: "lan@shop.vn" });

    expect(screen.getByText("lan@shop.vn")).toBeInTheDocument();
  });

  it("opens the user's member page in this workspace", () => {
    renderLink({ id: "u1", name: "Lan Nguyen", email: "lan@shop.vn" });

    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/kunmart/settings/members/u1",
    );
  });

  it("shows the user's own picture", () => {
    // jsdom never loads images, so Radix would only show the initial.
    class LoadedImage extends EventTarget {
      complete = true;
      naturalWidth = 1;
      src = "";
    }
    vi.stubGlobal("Image", LoadedImage);
    const avatar = "https://api.dicebear.com/10.x/thumbs/svg?seed=lan";

    const { container } = renderLink({
      id: "u1",
      name: "Lan Nguyen",
      email: "lan@shop.vn",
      avatar,
    });

    expect(container.querySelector(`img[src="${avatar}"]`)).not.toBeNull();
  });
});
