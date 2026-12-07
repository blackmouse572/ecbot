import i18n from "@/i18n";
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { HttpToolStepHeading } from "./http-tool-step-heading";

describe("HttpToolStepHeading", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("shows the URL's placeholders as typed, not percent-encoded", () => {
    render(
      <HttpToolStepHeading
        step="params"
        method="GET"
        url="https://api.lumi.vn/orders/{code}"
      />,
    );

    expect(screen.getByText("GET api.lumi.vn/orders/{code}")).toBeTruthy();
  });
});
