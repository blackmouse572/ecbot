import "@/i18n";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CustomerNameCell } from "./customer-name-cell";

describe("CustomerNameCell", () => {
  it("shows the name with the phone under it", () => {
    render(
      <CustomerNameCell
        customer={
          {
            id: "c1",
            name: "Trần Minh Anh",
            phone: "0903 412 885",
            channels: ["FACEBOOK_PAGE"],
          } as never
        }
      />,
    );
    expect(screen.getByText("Trần Minh Anh")).toBeInTheDocument();
    expect(screen.getByText("0903 412 885")).toBeInTheDocument();
    expect(screen.getByText("TM")).toBeInTheDocument();
  });

  it("says there is no phone yet", () => {
    render(
      <CustomerNameCell
        customer={{ id: "c1", name: "Linh", channels: [] } as never}
      />,
    );
    expect(screen.getByText("No phone yet")).toBeInTheDocument();
  });
});
