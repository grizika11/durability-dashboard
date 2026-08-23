// Chrome's HTML5 drag ghost is a rectangular bitmap — it ignores border-radius
// on the source. Hide that ghost and follow the cursor with a rounded clone.

const TRANSPARENT_PIXEL =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

let activeCleanup = null;

function clearActivePreview() {
  activeCleanup?.();
  activeCleanup = null;
}

export function attachRoundedDragPreview(event, { radius } = {}) {
  const source = event.currentTarget;
  const transfer = event.dataTransfer;
  if (!source || !transfer) return;

  clearActivePreview();

  const rect = source.getBoundingClientRect();
  const offsetX = event.clientX - rect.left;
  const offsetY = event.clientY - rect.top;
  const resolvedRadius = radius ?? getComputedStyle(source).borderRadius;

  const shim = document.createElement("img");
  shim.src = TRANSPARENT_PIXEL;
  shim.alt = "";
  shim.style.position = "fixed";
  shim.style.top = "-9999px";
  shim.style.left = "0";
  document.body.appendChild(shim);
  transfer.setDragImage?.(shim, 0, 0);

  const ghost = source.cloneNode(true);
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed",
    left: `${event.clientX - offsetX}px`,
    top: `${event.clientY - offsetY}px`,
    width: `${rect.width}px`,
    margin: "0",
    zIndex: "10000",
    pointerEvents: "none",
    overflow: "hidden",
    borderRadius: resolvedRadius,
    opacity: "0.92",
    boxShadow: "0 8px 20px rgba(0,0,0,0.14)",
  });
  document.body.appendChild(ghost);

  const onDragOver = (e) => {
    if (e.clientX === 0 && e.clientY === 0) return;
    ghost.style.left = `${e.clientX - offsetX}px`;
    ghost.style.top = `${e.clientY - offsetY}px`;
  };

  const cleanup = () => {
    ghost.remove();
    shim.remove();
    document.removeEventListener("dragover", onDragOver, true);
    if (activeCleanup === cleanup) activeCleanup = null;
  };

  document.addEventListener("dragover", onDragOver, true);
  source.addEventListener("dragend", cleanup, { once: true });
  activeCleanup = cleanup;
}
