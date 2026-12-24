import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Panel } from "./ui";

it("closes with Escape from the first moment the panel can be seen", async () => {
  const act = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }, before = act.IS_REACT_ACT_ENVIRONMENT;
  act.IS_REACT_ACT_ENVIRONMENT = false; // React's own timing, as in a browser
  const onClose = vi.fn(), place = document.body.appendChild(document.createElement("div")), root = createRoot(place);
  try {
    await new Promise<void>((resolve) => {
      new MutationObserver((_changes, seen) => {
        seen.disconnect();
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        resolve();
      }).observe(place, { childList: true });
      root.render(<Panel label="Request" title="#5502" onClose={onClose}>Loading</Panel>);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  } finally {
    root.unmount();
    place.remove();
    act.IS_REACT_ACT_ENVIRONMENT = before;
  }
});
