import { fireEvent, render, screen } from "@testing-library/react";
import "@/i18n";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

// SAFETY: the section only reads id, name and description of each template.
const list = vi.hoisted(() => ({
  skills: [] as unknown[],
  count: 0,
  params: [] as unknown[],
}));

vi.mock("@/hooks/api/skills", () => ({
  useListSkills: (_ws: string, params: unknown) => {
    list.params.push(params);
    return list;
  },
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "acme" }),
}));

import { SkillTemplatesSection } from "./skill-templates-section";

const template = (n: number) => ({
  id: `tpl-${n}`,
  name: `Template ${n}`,
  description: `Use when ${n}`,
  isBuiltin: true,
});

const renderSection = () =>
  render(
    <MemoryRouter>
      <SkillTemplatesSection />
    </MemoryRouter>,
  );

describe("SkillTemplatesSection", () => {
  it("lists ready-made templates under their own heading", () => {
    list.skills = [template(1), template(2)];
    list.count = 2;
    renderSection();

    expect(screen.getByText("Ready-made templates")).toBeInTheDocument();
    expect(screen.getByText("2 templates")).toBeInTheDocument();
    expect(list.params.at(-1)).toMatchObject({ source: "template" });
  });

  it("opens Create prefilled from the template on Use template", () => {
    list.skills = [template(1)];
    list.count = 1;
    renderSection();

    expect(screen.getByRole("link", { name: "Use template" })).toHaveAttribute(
      "href",
      "/create?from=tpl-1",
    );
    expect(screen.getByRole("link", { name: "Template 1" })).toHaveAttribute(
      "href",
      "/tpl-1",
    );
  });

  it("shows six, then the rest on See more", () => {
    list.skills = Array.from({ length: 6 }, (_, i) => template(i + 1));
    list.count = 20;
    renderSection();

    expect(screen.getAllByRole("link", { name: "Use template" })).toHaveLength(
      6,
    );
    fireEvent.click(screen.getByRole("button", { name: "See 14 more" }));
    expect(list.params.at(-1)).toMatchObject({ perPage: 100 });
  });

  it("hides itself when there are no templates", () => {
    list.skills = [];
    list.count = 0;
    const { container } = renderSection();

    expect(container).toBeEmptyDOMElement();
  });
});
