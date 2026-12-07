import "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HttpToolForm, type HttpToolFormProps } from "./http-tool-form";

/** The request line is coloured code, so its text spans several elements. */
const requestLine = (line: string) => (_: string, el: Element | null) =>
  el?.tagName === "PRE" && el.textContent === line;

const renderForm = (
  onTest: HttpToolFormProps["onTest"],
  defaults: HttpToolFormProps["defaultValues"] = {},
) =>
  render(
    <HttpToolForm
      defaultValues={{
        name: "Search",
        description: "Search products",
        httpMethod: "GET",
        httpUrl: "https://api.example.com/search",
        ...defaults,
      }}
      onSubmit={vi.fn()}
      onTest={onTest}
      submitLabel="Create"
    />,
  );

// #178: the test result had a tiny scroll area, and an API error showed the
// axios text instead of the reason.
describe("HttpToolForm test endpoint", () => {
  it("shows the API's reason when the test call fails", async () => {
    const onTest = vi.fn().mockRejectedValue({
      message: "Request failed with status code 400",
      response: { status: 400, data: { message: "The URL is not allowed." } },
    });
    renderForm(onTest);

    fireEvent.click(screen.getByRole("button", { name: "Run Test" }));

    expect(await screen.findByText("The URL is not allowed.")).toBeTruthy();
  });

  it("gives a long result room to read", async () => {
    const onTest = vi.fn().mockResolvedValue({
      status: "SUCCESS",
      durationMs: 12,
      result: { items: Array.from({ length: 50 }, (_, i) => ({ id: i })) },
    });
    renderForm(onTest);

    fireEvent.click(screen.getByRole("button", { name: "Run Test" }));

    const result = await screen.findByText('"items"');
    expect(result.closest("pre")?.className).toContain("max-h-[60vh]");
  });

  it("previews where each test argument will be sent", async () => {
    renderForm(vi.fn(), {
      httpUrl: "https://api.example.com/products/{id}",
    });

    fireEvent.change(screen.getByPlaceholderText("{}"), {
      target: { value: '{"id": 1, "lang": "vi"}' },
    });

    expect(
      await screen.findByText(
        requestLine("GET https://api.example.com/products/1?lang=vi"),
      ),
    ).toBeTruthy();
  });

  it("shows Required under an empty path variable and does not run the test", async () => {
    const onTest = vi.fn();
    renderForm(onTest, {
      httpUrl: "https://api.example.com/products/{id}",
    });

    expect(screen.queryByText("Required")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Run Test" }));

    expect(await screen.findByText("Required")).toBeTruthy();
    expect(screen.getByLabelText("id").getAttribute("aria-invalid")).toBe(
      "true",
    );
    expect(onTest).not.toHaveBeenCalled();
    // The preview still shows where the value will go.
    expect(
      screen.getByText(
        requestLine("GET https://api.example.com/products/{id}"),
      ),
    ).toBeTruthy();
  });

  it("has a field for each {name} in the URL, sent with the test args", async () => {
    const onTest = vi
      .fn()
      .mockResolvedValue({ status: "SUCCESS", durationMs: 1 });
    renderForm(onTest, {
      httpUrl: "https://api.example.com/shops/{shop}/products/{id}",
    });

    fireEvent.change(screen.getByLabelText("shop"), {
      target: { value: "moc" },
    });
    fireEvent.change(screen.getByLabelText("id"), { target: { value: "1" } });
    fireEvent.change(screen.getByPlaceholderText("{}"), {
      target: { value: '{"lang": "vi"}' },
    });

    expect(
      await screen.findByText(
        requestLine("GET https://api.example.com/shops/moc/products/1?lang=vi"),
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Run Test" }));
    await vi.waitFor(() => expect(onTest).toHaveBeenCalled());
    expect(onTest.mock.calls[0][1]).toEqual({
      lang: "vi",
      shop: "moc",
      id: "1",
    });
  });
});
