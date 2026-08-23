// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import ProgramCalendar from "../ProgramCalendar";
import {
  addComponentToDay,
  componentFromBlock,
  createBlankDraft,
} from "../calendarDraftModel";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const block = {
  movement_block_id: 101,
  component_type: "linked_set",
  component_name: "Push-Up + Squat",
  items: [
    { movement_id: 1, movement_name: "Push-Up", prescription: {} },
    { movement_id: 2, movement_name: "Air Squat", prescription: {} },
  ],
};

function render(ui) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(ui);
  });
  return { container, root };
}

describe("ProgramCalendar block rename affordance", () => {
  beforeEach(() => {
    window.matchMedia = (query) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it("offers an explicit rename button that opens the existing persisted name editor", () => {
    const draft = addComponentToDay(
      createBlankDraft("Test"),
      1,
      componentFromBlock(block),
    );
    const { container } = render(createElement(ProgramCalendar, { draft }));

    const renameButton = container.querySelector(
      'button[aria-label="Rename block Push-Up + Squat"]',
    );
    expect(renameButton).toBeTruthy();

    act(() => {
      renameButton.click();
    });

    const nameInput = document.querySelector('input[aria-label="Component name"]');
    expect(nameInput).toBeTruthy();
    expect(nameInput.value).toBe("Push-Up + Squat");
  });
});
