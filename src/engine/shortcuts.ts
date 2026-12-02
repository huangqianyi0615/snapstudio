export type ShortcutAction =
  | "toggle-palette"
  | "escape"
  | "save"
  | "copy-image"
  | "undo-annotation"
  | "redo-annotation"
  | "delete-annotation"
  | "peek-original"
  | null;

export interface ShortcutEventLike {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
}

export interface ShortcutContext {
  isEditingText: boolean;
  hasTextSelection: boolean;
  hasModalOpen: boolean;
  hasSelectedAnnotation: boolean;
}

const NON_TEXT_INPUT_TYPES = new Set(["checkbox", "radio", "range", "color", "button", "submit", "reset", "file"]);

export function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag === "input") {
    const inputType = ((el as HTMLInputElement).type || "text").toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }
  return (el as HTMLElement).isContentEditable === true;
}

export function resolveGlobalShortcut(ev: ShortcutEventLike, ctx: ShortcutContext): ShortcutAction {
  const mod = Boolean(ev.ctrlKey || ev.metaKey);
  const key = (ev.key || "").toLowerCase();

  if (mod && key === "k") {
    return "toggle-palette";
  }

  if (key === "escape") {
    return "escape";
  }

  if (ctx.hasModalOpen) {
    return null;
  }

  // Ctrl+S / Cmd+S always exports finished artwork instead of browser Save Page dialog
  if (mod && key === "s" && !ev.altKey) {
    return "save";
  }

  if (ctx.isEditingText) {
    return null;
  }

  if (mod && key === "c" && !ev.shiftKey && !ev.altKey) {
    return ctx.hasTextSelection ? null : "copy-image";
  }

  if (mod && key === "z" && !ev.altKey) {
    return ev.shiftKey ? "redo-annotation" : "undo-annotation";
  }

  if (mod && key === "y" && !ev.shiftKey && !ev.altKey) {
    return "redo-annotation";
  }

  if ((key === "delete" || key === "backspace") && ctx.hasSelectedAnnotation && !mod && !ev.altKey) {
    return "delete-annotation";
  }

  if ((ev.code === "Space" || ev.key === " ") && !mod && !ev.altKey && !ev.shiftKey) {
    return "peek-original";
  }

  return null;
}
