import "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PermissionsField } from "./permissions-field";

const renderField = (value: object[]) => {
  const onChange = vi.fn();
  render(<PermissionsField value={value as never} onChange={onChange} />);
  return onChange;
};

describe("PermissionsField", () => {
  it("lists the areas by the app's names, in the order of a shop's day", () => {
    renderField([]);

    expect(
      screen
        .getAllByRole("radiogroup")
        .map((g) => g.getAttribute("aria-label")),
    ).toEqual([
      "Conversations",
      "Customers",
      "Orders",
      "Marketing",
      "Agent",
      "Knowledge",
      "Skills",
      "Tools",
      "Export and delete customer data",
      "Team",
      "API keys",
      "Workspace settings",
    ]);
  });

  it("grants read only when View is picked", () => {
    const onChange = renderField([]);

    fireEvent.click(screen.getByRole("radio", { name: "Skills: View" }));

    expect(onChange).toHaveBeenCalledWith([
      { subject: "SKILL", action: ["read"] },
    ]);
  });

  // Knowledge stands for the knowledge bases and their files (RAG) alike.
  it("saves Knowledge on both of its parts", () => {
    const onChange = renderField([]);

    fireEvent.click(
      screen.getByRole("radio", { name: "Knowledge: Full access" }),
    );

    expect(onChange).toHaveBeenCalledWith([
      { subject: "KNOWLEDGE_BASE", action: ["manage"] },
      { subject: "RAG", action: ["manage"] },
    ]);
  });

  it("reads Knowledge from its parts", () => {
    renderField([
      { subject: "KNOWLEDGE_BASE", action: ["read"] },
      { subject: "RAG", action: ["read"] },
    ]);

    expect(
      screen
        .getByRole("radio", { name: "Knowledge: View" })
        .getAttribute("data-state"),
    ).toBe("checked");
  });

  // The old form set the two apart; the role page calls that custom, so no
  // level is picked until the owner chooses one for both.
  it("picks no level for Knowledge when its parts differ", () => {
    const onChange = renderField([
      { subject: "KNOWLEDGE_BASE", action: ["read"] },
      { subject: "RAG", action: ["manage"] },
    ]);

    for (const name of ["No access", "View", "Full access"]) {
      expect(
        screen
          .getByRole("radio", { name: `Knowledge: ${name}` })
          .getAttribute("data-state"),
      ).toBe("unchecked");
    }

    fireEvent.click(screen.getByRole("radio", { name: "Knowledge: View" }));

    expect(onChange).toHaveBeenCalledWith([
      { subject: "KNOWLEDGE_BASE", action: ["read"] },
      { subject: "RAG", action: ["read"] },
    ]);
  });

  it("switches an area to full access", () => {
    const onChange = renderField([{ subject: "TOOL", action: ["read"] }]);

    fireEvent.click(screen.getByRole("radio", { name: "Tools: Full access" }));

    expect(onChange).toHaveBeenCalledWith([
      { subject: "TOOL", action: ["manage"] },
    ]);
  });

  it("removes an area when No access is picked", () => {
    const onChange = renderField([
      { subject: "CHATBOT", action: ["manage"] },
      { subject: "TOOL", action: ["read"] },
    ]);

    fireEvent.click(screen.getByRole("radio", { name: "Agent: No access" }));

    expect(onChange).toHaveBeenCalledWith([
      { subject: "TOOL", action: ["read"] },
    ]);
  });

  it("keeps permissions the picker does not show", () => {
    const onChange = renderField([
      { subject: "TOKEN_USAGE", action: ["read"] },
    ]);

    fireEvent.click(screen.getByRole("radio", { name: "Tools: View" }));

    expect(onChange).toHaveBeenCalledWith([
      { subject: "TOKEN_USAGE", action: ["read"] },
      { subject: "TOOL", action: ["read"] },
    ]);
  });
});
