import "@/i18n";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { McpToolForm } from "./mcp-tool-form";

const renderForm = (placement: "header" | "query") =>
  render(
    <McpToolForm
      defaultValues={{
        name: "Search",
        description: "Searches the web",
        serverUrl: "https://mcp.example.com/mcp",
        auth: { type: "api_key", placement },
      }}
      onSubmit={vi.fn()}
      submitLabel="Create"
    />,
  );

describe("McpToolForm auth placement", () => {
  it("offers the API key as a query parameter", () => {
    renderForm("query");

    expect(screen.getAllByText("Query parameter").length).toBeGreaterThan(0);
    expect(screen.getByPlaceholderText("api_key")).toBeTruthy();
  });

  it("suggests a header name when the key goes in a header", () => {
    renderForm("header");

    expect(screen.getByPlaceholderText("X-API-Key")).toBeTruthy();
  });
});
