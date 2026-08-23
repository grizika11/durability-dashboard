// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import ComponentDetailModal from "../ComponentDetailModal";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const baseInstance = {
  instance_id: "inst-1",
  name: "Pair",
  origin: { kind: "exercise" },
  items: [
    {
      movement_id: 1,
      movement_name: "DB Farmer Carry (full)",
      order_index: 0,
      prescription: {
        sets: 3,
        target: { kind: "reps", value: 10, unit: null, nested: null },
        rest: { seconds: 60 },
      },
    },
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

function enterInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("ComponentDetailModal name field focus", () => {
  beforeEach(() => {
    window.matchMedia = (query) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
  });

  it("keeps focus on the name input when the instance object is replaced", () => {
    const onRename = vi.fn();
    const { container, root } = render(
      createElement(ComponentDetailModal, {
        instance: baseInstance,
        onClose: () => {},
        onRename,
      }),
    );

    const nameInput = container.querySelector('input[aria-label="Component name"]');
    expect(nameInput).toBeTruthy();

    act(() => {
      nameInput.focus();
    });
    expect(document.activeElement).toBe(nameInput);

    act(() => {
      root.render(
        createElement(ComponentDetailModal, {
          instance: { ...baseInstance, name: "Pairs" },
          onClose: () => {},
          onRename,
        }),
      );
    });

    expect(document.activeElement).toBe(nameInput);
  });

  it("allows a numeric prescription field to be temporarily empty while replacing its value", () => {
    const onUpdateItem = vi.fn();
    const { container } = render(
      createElement(ComponentDetailModal, {
        instance: baseInstance,
        onClose: () => {},
        onUpdateItem,
      }),
    );

    const setsInput = container.querySelector('input[type="number"]');
    expect(setsInput).toBeTruthy();
    expect(setsInput.value).toBe("3");

    act(() => {
      enterInputValue(setsInput, "");
    });

    expect(setsInput.value).toBe("");
    expect(onUpdateItem).not.toHaveBeenCalled();

    act(() => {
      enterInputValue(setsInput, "4");
    });

    expect(onUpdateItem).toHaveBeenLastCalledWith(0, { sets: 4 });
    expect(setsInput.value).toBe("4");
  });
});
