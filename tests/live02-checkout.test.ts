import { afterEach, expect, it, vi } from "vitest";
import { ServiceUnavailableException } from "@nestjs/common";
import { CommercialController } from "../apps/api/src/commercial/commercial.controller.js";

afterEach(() => vi.unstubAllEnvs());

it("blocks simulated checkout and its webhook in a live deployment", async () => {
  vi.stubEnv("LIVE_DEPLOYMENT", "true");
  const commercial = { checkout: vi.fn(), settlePayment: vi.fn() };
  const identity = { authenticate: vi.fn() };
  const controller = new CommercialController(
    commercial as never,
    identity as never,
    {} as never,
  );
  await expect(
    controller.checkout({ planId: "plan" }, "Bearer test", "key"),
  ).rejects.toBeInstanceOf(ServiceUnavailableException);
  await expect(
    controller.webhook(
      { providerTransactionId: "mock", status: "succeeded" },
      "local-payment-webhook",
    ),
  ).rejects.toBeInstanceOf(ServiceUnavailableException);
  expect(commercial.checkout).not.toHaveBeenCalled();
  expect(commercial.settlePayment).not.toHaveBeenCalled();
});
