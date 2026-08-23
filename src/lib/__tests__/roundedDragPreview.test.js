// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { attachRoundedDragPreview } from "../roundedDragPreview";

function makeEvent(source, { clientX = 24, clientY = 18 } = {}) {
  const setDragImage = vi.fn();
  return {
    currentTarget: source,
    clientX,
    clientY,
    dataTransfer: { setDragImage },
  };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("attachRoundedDragPreview", () => {
  it("hides the native rectangular ghost and shows a rounded clone", () => {
    const source = document.createElement("div");
    source.textContent = "Band Standing Skier Pull-Down";
    source.style.borderRadius = "10px";
    source.getBoundingClientRect = () => ({
      left: 10,
      top: 8,
      width: 220,
      height: 44,
      right: 230,
      bottom: 52,
    });
    document.body.appendChild(source);

    const event = makeEvent(source);
    attachRoundedDragPreview(event);

    expect(event.dataTransfer.setDragImage).toHaveBeenCalled();
    const ghosts = [...document.body.querySelectorAll("[aria-hidden='true']")];
    expect(ghosts).toHaveLength(1);
    expect(ghosts[0].style.overflow).toBe("hidden");
    expect(ghosts[0].style.borderRadius).toBe("10px");
    expect(ghosts[0].style.width).toBe("220px");
    expect(ghosts[0].textContent).toContain("Band Standing Skier Pull-Down");
  });

  it("tracks the pointer and removes the clone on dragend", () => {
    const source = document.createElement("div");
    source.style.borderRadius = "10px";
    source.getBoundingClientRect = () => ({
      left: 10,
      top: 8,
      width: 200,
      height: 40,
      right: 210,
      bottom: 48,
    });
    document.body.appendChild(source);

    attachRoundedDragPreview(makeEvent(source, { clientX: 30, clientY: 20 }));

    document.dispatchEvent(
      new MouseEvent("dragover", { clientX: 80, clientY: 60, bubbles: true }),
    );

    const ghost = document.body.querySelector("[aria-hidden='true']");
    expect(ghost.style.left).toBe("60px");
    expect(ghost.style.top).toBe("48px");

    source.dispatchEvent(new Event("dragend"));
    expect(document.body.querySelector("[aria-hidden='true']")).toBeNull();
  });
});
