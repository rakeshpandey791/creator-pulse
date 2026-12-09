// @vitest-environment jsdom
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("../apps/web/components/discovery-ui", () => ({
  DiscoveryShell: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}));
vi.mock("../apps/web/lib/api", () => ({
  ApiError: class extends Error {},
  getAccessToken: () => "fixture-token",
  commercialApi: {
    plans: async () => [
      {
        id: "paid",
        name: "Creator",
        isFree: false,
        priceMinor: 50000,
        monthlyCredits: 100,
        operationCosts: { generation: 3 },
      },
    ],
    subscription: async () => ({ status: "none" }),
  },
}));

afterEach(() => vi.unstubAllEnvs());

it("shows the beta notice without exposing the mock checkout controls", async () => {
  vi.stubEnv("NEXT_PUBLIC_LIVE_BETA", "true");
  vi.resetModules();
  const { default: BillingPage } =
    await import("../apps/web/app/app/billing/page");
  render(<BillingPage />);
  await waitFor(() => expect(screen.getByText("Creator")).toBeTruthy());
  expect(
    screen.getByText("Paid plans are not available during the beta."),
  ).toBeTruthy();
  expect(screen.queryByText("Preview checkout result")).toBeNull();
  expect(
    screen.queryByRole("button", { name: /choose creator plan/i }),
  ).toBeNull();
});
