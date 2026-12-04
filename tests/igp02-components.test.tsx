// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { InstagramConnection } from "../apps/web/components/instagram-connection";
import Callback from "../apps/web/app/instagram/callback/page";
import { instagramRequest } from "../apps/web/lib/instagram-api";
vi.mock("../apps/web/lib/api", () => ({
  getAccessToken: () => "fixture-session",
}));
vi.mock("../apps/web/lib/instagram-api", () => ({ instagramRequest: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/");
});
const connected = {
  enabled: true,
  status: "connected",
  connection: {
    id: "fixture",
    username: "creatorpulse_official",
    checkedAt: Date.now(),
    expiresAt: null,
  },
  revocationPending: false,
};
it("shows a failed status request and lets the creator retry without reloading", async () => {
  vi.mocked(instagramRequest)
    .mockRejectedValueOnce(Error("Your session expired. Please sign in again."))
    .mockResolvedValueOnce(connected);
  render(<InstagramConnection />);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "session expired",
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Retry connection check" }),
  );
  await screen.findByText("Connected to Instagram");
  expect(screen.queryByRole("alert")).toBeNull();
});
it("shows the destination and lets the creator disconnect and retry pending provider removal", async () => {
  vi.mocked(instagramRequest)
    .mockResolvedValueOnce(connected)
    .mockResolvedValueOnce({
      ...connected,
      connection: null,
      status: "disconnected",
      revocationPending: true,
    })
    .mockResolvedValueOnce({
      ...connected,
      connection: null,
      status: "disconnected",
    });
  render(<InstagramConnection />);
  await screen.findByText("@creatorpulse_official");
  fireEvent.click(screen.getByRole("button", { name: "Disconnect Instagram" }));
  const retry = await screen.findByRole("button", {
    name: "Finish disconnecting",
  });
  expect(
    (
      screen.getByRole("button", {
        name: "Connect Instagram",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  fireEvent.click(retry);
  await waitFor(() =>
    expect(screen.queryByText("Finish disconnecting")).toBeNull(),
  );
  expect(instagramRequest).toHaveBeenLastCalledWith(
    "fixture-session",
    "",
    "DELETE",
  );
});
it("offers reconnect and reports a temporary check error without losing the destination", async () => {
  vi.mocked(instagramRequest)
    .mockResolvedValueOnce({ ...connected, status: "reconnect_required" })
    .mockRejectedValueOnce(Error("Temporary Meta outage"));
  render(<InstagramConnection />);
  await screen.findByRole("button", { name: "Reconnect Instagram" });
  fireEvent.click(screen.getByRole("button", { name: "Check connection" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Temporary Meta outage",
  );
  expect(screen.getByText("@creatorpulse_official")).toBeTruthy();
});
it("consumes a declined callback once and removes its code and state from browser history", async () => {
  window.history.replaceState(
    null,
    "",
    "/instagram/callback?state=private-state&code=private-code&error=access_denied",
  );
  vi.mocked(instagramRequest).mockResolvedValue({
    returnPath: "/app/settings/profile",
    cancelled: true,
  });
  render(<Callback />);
  await screen.findByText("Instagram connection was cancelled.");
  expect(window.location.search).toBe("");
  expect(instagramRequest).toHaveBeenCalledTimes(1);
  expect(instagramRequest).toHaveBeenCalledWith(
    "fixture-session",
    "/complete",
    "POST",
    { state: "private-state", code: "private-code", error: "access_denied" },
  );
});
