import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ identify: vi.fn(async () => {}) }));

vi.mock("@/hooks/api", () => ({
  useMe: () => ({ user: { id: "u1", email: "a@b.vn", name: "Lan" } }),
}));
vi.mock("./error-tracking", () => ({
  identifyForErrorTracking: calls.identify,
}));

import { ErrorTrackingIdentity } from "./error-tracking-identity";

describe("ErrorTrackingIdentity", () => {
  it("sets the user, and clears it when sign-out unmounts it", () => {
    const { unmount } = render(<ErrorTrackingIdentity />);
    expect(calls.identify).toHaveBeenLastCalledWith({
      id: "u1",
      email: "a@b.vn",
      name: "Lan",
    });

    unmount();

    expect(calls.identify).toHaveBeenLastCalledWith(undefined);
  });
});
