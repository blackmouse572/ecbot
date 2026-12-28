import "@/i18n";
import { toast } from "@medusajs/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const upload = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/marketing-posts", () => ({
  useUploadMarketingPostImage: () => ({ mutateAsync: upload }),
}));
vi.mock("./utils", () => ({
  toJpeg: async (file: File) => new Blob([file.name], { type: "image/jpeg" }),
}));

import { PostImages } from "./post-images";

const photo = (name: string) => new File(["x"], name, { type: "image/jpeg" });

describe("PostImages", () => {
  it("shows the API's reason once and stops when the shop hits its daily cap", async () => {
    const error = vi.spyOn(toast, "error");
    upload.mockRejectedValue({
      response: {
        status: 422,
        data: { message: "You can add up to 100 photos a day." },
      },
    });
    const onChange = vi.fn();
    render(<PostImages value={[]} onChange={onChange} />);

    fireEvent.change(screen.getByTestId("post-image-input"), {
      target: { files: [photo("a.jpg"), photo("b.jpg")] },
    });

    await waitFor(() =>
      expect(error).toHaveBeenCalledWith("You can add up to 100 photos a day."),
    );
    expect(upload).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps going photo by photo when the server fails for another reason", async () => {
    const error = vi.spyOn(toast, "error").mockClear();
    upload.mockReset();
    upload
      .mockRejectedValueOnce({
        response: { status: 500, data: { message: "Internal error" } },
      })
      .mockResolvedValueOnce("https://cdn.test/b.jpg");
    const onChange = vi.fn();
    render(<PostImages value={[]} onChange={onChange} />);

    fireEvent.change(screen.getAllByTestId("post-image-input").at(-1)!, {
      target: { files: [photo("a.jpg"), photo("b.jpg")] },
    });

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(["https://cdn.test/b.jpg"]),
    );
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toContain("a.jpg");
  });

  it("adds photos pasted with Ctrl+V and ignores a text paste", async () => {
    upload.mockReset();
    upload.mockResolvedValue("https://cdn.test/pasted.jpg");
    const onChange = vi.fn();
    render(<PostImages value={[]} onChange={onChange} />);

    fireEvent.paste(document, {
      clipboardData: { files: [], getData: () => "Hộp quà Tết" },
    });
    expect(upload).not.toHaveBeenCalled();

    fireEvent.paste(document, {
      clipboardData: { files: [photo("screenshot.png")], getData: () => "" },
    });

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(["https://cdn.test/pasted.jpg"]),
    );
  });

  it("adds photos dropped anywhere on the page and shows where they go while dragging", async () => {
    upload.mockReset();
    upload.mockResolvedValue("https://cdn.test/dropped.jpg");
    const onChange = vi.fn();
    render(<PostImages value={[]} onChange={onChange} />);
    const dataTransfer = { types: ["Files"], files: [photo("a.jpg")] };

    fireEvent.dragEnter(document, { dataTransfer });
    expect(screen.getByText("Drop photos here")).toBeInTheDocument();

    fireEvent.drop(document, { dataTransfer });

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(["https://cdn.test/dropped.jpg"]),
    );
    expect(screen.queryByText("Drop photos here")).not.toBeInTheDocument();
  });
});
