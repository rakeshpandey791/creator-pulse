// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ScriptSourceReview } from "../apps/web/components/script-source-review";
import { reviewScriptClaims, sourceHref } from "../apps/web/lib/script-sources";
import {
  evaporation,
  originalScript,
  ragOperation,
  unresolved,
} from "./fixtures/rag04";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps source notes separate and marks only the changed passage for recheck", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const operation = ragOperation();
  // Give the second statement its link to distinguish edits from missing citations.
  operation.pilotGrounding!.sources[1]!.url =
    "https://water-cycle.example/rain";
  const props = {
    asset: operation.assets![1]!,
    grounding: operation.pilotGrounding,
  };
  const view = render(
    <ScriptSourceReview {...props} script={originalScript} />,
  );
  const claims = await screen.findByRole("list", { name: "Script claims" });
  expect(
    within(claims).getAllByRole("button", { name: "Check source" }),
  ).toHaveLength(2);
  expect(within(claims).queryByText(unresolved)).toBeNull();
  expect(screen.getByText(unresolved)).toBeTruthy();
  view.rerender(
    <ScriptSourceReview
      {...props}
      script={originalScript.replace(
        evaporation,
        "मैंने इस दावे को संपादित किया।",
      )}
    />,
  );
  expect(within(claims).getByText("Needs recheck")).toBeTruthy();
  expect(
    within(claims).getByRole("button", { name: "Review original source" }),
  ).toBeTruthy();
  expect(within(claims).getAllByText("Checked")).toHaveLength(1);
  view.rerender(<ScriptSourceReview {...props} script={originalScript} />);
  expect(within(claims).getAllByText("Checked")).toHaveLength(2);
});

it("keeps notes visible and withholds anchors when the saved revision fails verification", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const { assets, pilotGrounding } = ragOperation();
  render(
    <ScriptSourceReview
      asset={{ ...assets![1]!, content: "Different revision" }}
      grounding={pilotGrounding}
      script={originalScript}
    />,
  );
  expect(await screen.findByText("Sources unavailable")).toBeTruthy();
  expect(screen.queryByRole("list", { name: "Script claims" })).toBeNull();
  expect(screen.getByText(unresolved)).toBeTruthy();
});

it("withholds attribution if claim text is duplicated or its context is rewritten", () => {
  const { pilotGrounding } = ragOperation();
  for (const changed of [
    `${originalScript}\n\n${evaporation}`,
    originalScript.replace(evaporation, `यह कथन गलत है। ${evaporation}`),
  ]) {
    expect(
      reviewScriptClaims(originalScript, changed, pilotGrounding!).map(
        ({ checked }) => checked,
      ),
    ).toEqual([false, true]);
  }
  expect(sourceHref("javascript:alert(1)")).toBeUndefined();
  expect(
    sourceHref("https://user:secret@water-cycle.example/"),
  ).toBeUndefined();
});
