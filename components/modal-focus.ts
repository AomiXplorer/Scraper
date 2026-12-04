import type { KeyboardEvent } from "react";

/** Keep keyboard traversal within the active native modal, including at its boundaries. */
export function keepModalFocus(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== "Tab") return;
  const modal = event.currentTarget;
  const controls = Array.from(modal.querySelectorAll<HTMLElement>("a[href],button,input,select,textarea,[tabindex]"))
    .filter(node => node.tabIndex >= 0 && !node.matches(":disabled") && node.getClientRects().length > 0);
  const first = controls[0], last = controls.at(-1), current = document.activeElement;
  if (!first || !last) { event.preventDefault(); modal.focus(); return; }
  if (event.shiftKey && (current === first || !modal.contains(current))) {
    event.preventDefault(); last.focus();
  } else if (!event.shiftKey && (current === last || !modal.contains(current))) {
    event.preventDefault(); first.focus();
  }
}
