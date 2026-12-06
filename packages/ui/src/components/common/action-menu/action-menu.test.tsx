import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PencilSquare } from "@medusajs/icons";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ActionMenu } from "./action-menu";

describe("ActionMenu", () => {
  it("resolves a relative link against the current route", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/settings/profile",
          element: (
            <ActionMenu
              groups={[
                {
                  actions: [
                    { label: "Edit", to: "edit", icon: <PencilSquare /> },
                  ],
                },
              ]}
            />
          ),
        },
      ],
      { initialEntries: ["/settings/profile"] },
    );
    render(<RouterProvider router={router} />);

    await userEvent.setup().click(screen.getByRole("button"));

    expect(
      await screen.findByRole("menuitem", { name: "Edit" }),
    ).toHaveAttribute("href", "/settings/profile/edit");
  });
});
