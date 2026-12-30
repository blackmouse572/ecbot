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

  it("keeps an external URL as is", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/accounts",
          element: (
            <ActionMenu
              groups={[
                {
                  actions: [
                    {
                      label: "View profile",
                      to: "https://www.facebook.com/1",
                      icon: <PencilSquare />,
                    },
                  ],
                },
              ]}
            />
          ),
        },
      ],
      { initialEntries: ["/accounts"] },
    );
    render(<RouterProvider router={router} />);

    await userEvent.setup().click(screen.getByRole("button"));

    expect(
      await screen.findByRole("menuitem", { name: "View profile" }),
    ).toHaveAttribute("href", "https://www.facebook.com/1");
  });

  it("sits above the popover or sheet it opens from", async () => {
    const router = createMemoryRouter([
      {
        path: "/",
        element: (
          <ActionMenu
            groups={[
              {
                actions: [
                  {
                    label: "Delete",
                    onClick: () => {},
                    icon: <PencilSquare />,
                  },
                ],
              },
            ]}
          />
        ),
      },
    ]);
    render(<RouterProvider router={router} />);

    await userEvent.setup().click(screen.getByRole("button"));

    // Radix copies this onto the portaled wrapper; popovers are z-50.
    expect(await screen.findByRole("menu")).toHaveClass("z-50");
  });
  // A risky action (Suspend, Delete) reads red, so it stands apart from the
  // safe ones above it.
  it("shows a risky action in red, as a button or a link", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <ActionMenu
              groups={[
                {
                  actions: [
                    { label: "Edit", to: "edit", icon: <PencilSquare /> },
                  ],
                },
                {
                  actions: [
                    {
                      label: "Delete",
                      onClick: () => {},
                      icon: <PencilSquare />,
                      variant: "danger",
                    },
                    // A link item renders through its own branch.
                    {
                      label: "Suspend",
                      to: "suspend",
                      icon: <PencilSquare />,
                      variant: "danger",
                    },
                  ],
                },
              ]}
            />
          ),
        },
      ],
      { initialEntries: ["/"] },
    );
    render(<RouterProvider router={router} />);

    await userEvent.setup().click(screen.getByRole("button"));

    expect(await screen.findByRole("menuitem", { name: "Delete" })).toHaveClass(
      "text-ui-fg-error",
    );
    expect(screen.getByRole("menuitem", { name: "Suspend" })).toHaveClass(
      "text-ui-fg-error",
    );
    expect(screen.getByRole("menuitem", { name: "Edit" })).not.toHaveClass(
      "text-ui-fg-error",
    );
  });
});
