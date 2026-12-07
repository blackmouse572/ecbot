import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@/i18n";
import { Outlet, RouterProvider, createMemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./error-boundary";
import { WorkspaceNotFound } from "./workspace-not-found";

const failure = (status: number, statusCode?: number) => ({
  status,
  response: { status, data: { statusCode } },
});

const shell = (loader: () => unknown) =>
  createMemoryRouter(
    [
      {
        path: "/ws",
        element: (
          <>
            <nav>Sidebar</nav>
            <Outlet />
          </>
        ),
        children: [
          {
            ErrorBoundary,
            children: [
              { path: "page", loader, element: <p>Page</p> },
              { path: "*", Component: WorkspaceNotFound },
            ],
          },
        ],
      },
    ],
    { initialEntries: ["/ws/page"] },
  );

describe("ErrorBoundary", () => {
  it("keeps the shell and names the error code", async () => {
    render(
      <RouterProvider
        router={shell(() => {
          throw failure(500, 5051);
        })}
      />,
    );

    expect(
      await screen.findByText("This page didn't open"),
    ).toBeInTheDocument();
    expect(screen.getByText("Sidebar")).toBeInTheDocument();
    expect(screen.getByText(/Error 5051 · \d\d:\d\d/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go Back" })).toBeInTheDocument();
  });

  it("loads the page again on Try again", async () => {
    const loader = vi
      .fn()
      .mockRejectedValueOnce(failure(500))
      .mockResolvedValue(null);
    render(<RouterProvider router={shell(loader)} />);

    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Try Again" }));

    expect(await screen.findByText("Page")).toBeInTheDocument();
  });

  it("says a missing page is missing", async () => {
    render(
      <RouterProvider
        router={shell(() => {
          throw failure(404);
        })}
      />,
    );

    expect(
      await screen.findByText("This page doesn't exist"),
    ).toBeInTheDocument();
  });
});

describe("WorkspaceNotFound", () => {
  it("shows a 404 inside the shell", async () => {
    const router = shell(() => null);
    render(<RouterProvider router={router} />);
    await router.navigate("/ws/nothing-here");

    expect(
      await screen.findByText("This page doesn't exist"),
    ).toBeInTheDocument();
    expect(screen.getByText("Sidebar")).toBeInTheDocument();
  });
});
