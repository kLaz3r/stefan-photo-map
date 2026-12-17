const ATLAS_VIEW_EVENT = "atlas:view-change";

export function notifyAtlasViewChange() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(ATLAS_VIEW_EVENT));
}

export function subscribeAtlasViewChange(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(ATLAS_VIEW_EVENT, listener);
  return () => window.removeEventListener(ATLAS_VIEW_EVENT, listener);
}
