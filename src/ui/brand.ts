import { h } from "./dom";

export function brandMark(size = 26) {
  return h("span", {
    class: "brand-mark",
    "aria-hidden": "true",
    html: `<svg viewBox="0 0 32 32" width="${size}" height="${size}"><rect width="32" height="32" rx="9" fill="currentColor"/><path d="M12.5 7h7M13.5 7v5.2c-3.4 1.2-5.5 4-5.5 7.3 0 4.2 3.6 7.5 8 7.5s8-3.3 8-7.5c0-3.3-2.1-6.1-5.5-7.3V7" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.5 19.5c2 1.2 3.7 1.3 5.5.4 1.8-.9 3.5-.8 5.5.4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`,
  });
}
