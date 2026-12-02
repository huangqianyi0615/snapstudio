import { describe, expect, it } from "vitest";
import { isEditableElement, resolveGlobalShortcut } from "./shortcuts";

const BASE_CTX = {
  isEditingText: false,
  hasTextSelection: false,
  hasModalOpen: false,
  hasSelectedAnnotation: false,
};

describe("Global keyboard shortcuts router", () => {
  it("routes Ctrl+S, Ctrl+C, Ctrl+Z, Ctrl+Shift+Z, Space and Ctrl+K cleanly", () => {
    expect(resolveGlobalShortcut({ key: "k", ctrlKey: true }, BASE_CTX)).toBe("toggle-palette");
    expect(resolveGlobalShortcut({ key: "s", ctrlKey: true }, BASE_CTX)).toBe("save");
    expect(resolveGlobalShortcut({ key: "S", metaKey: true }, BASE_CTX)).toBe("save");
    expect(resolveGlobalShortcut({ key: "c", ctrlKey: true }, BASE_CTX)).toBe("copy-image");
    expect(resolveGlobalShortcut({ key: "z", ctrlKey: true }, BASE_CTX)).toBe("undo-annotation");
    expect(resolveGlobalShortcut({ key: "z", ctrlKey: true, shiftKey: true }, BASE_CTX)).toBe("redo-annotation");
    expect(resolveGlobalShortcut({ key: "y", ctrlKey: true }, BASE_CTX)).toBe("redo-annotation");
    expect(resolveGlobalShortcut({ key: " ", code: "Space" }, BASE_CTX)).toBe("peek-original");
  });

  it("never hijacks native text editing or text copy selection", () => {
    const editingCtx = { ...BASE_CTX, isEditingText: true, hasSelectedAnnotation: true };
    expect(resolveGlobalShortcut({ key: "c", ctrlKey: true }, editingCtx)).toBeNull();
    expect(resolveGlobalShortcut({ key: "z", ctrlKey: true }, editingCtx)).toBeNull();
    expect(resolveGlobalShortcut({ key: " ", code: "Space" }, editingCtx)).toBeNull();
    expect(resolveGlobalShortcut({ key: "Backspace" }, editingCtx)).toBeNull();
    // Ctrl+S still saves artwork cleanly
    expect(resolveGlobalShortcut({ key: "s", ctrlKey: true }, editingCtx)).toBe("save");

    // Selected prose on page keeps native Ctrl+C
    expect(resolveGlobalShortcut({ key: "c", ctrlKey: true }, { ...BASE_CTX, hasTextSelection: true })).toBeNull();
  });

  it("respects open modals and selected annotation deletion", () => {
    expect(resolveGlobalShortcut({ key: "s", ctrlKey: true }, { ...BASE_CTX, hasModalOpen: true })).toBeNull();
    expect(resolveGlobalShortcut({ key: "Escape" }, { ...BASE_CTX, hasModalOpen: true })).toBe("escape");
    expect(resolveGlobalShortcut({ key: "Delete" }, { ...BASE_CTX, hasSelectedAnnotation: true })).toBe("delete-annotation");
    expect(resolveGlobalShortcut({ key: "Delete" }, BASE_CTX)).toBeNull();
  });

  it("treats text inputs as editable while letting range/checkbox/color controls keep shortcuts active", () => {
    expect(isEditableElement({ tagName: "INPUT", type: "text" } as unknown as Element)).toBe(true);
    expect(isEditableElement({ tagName: "TEXTAREA" } as unknown as Element)).toBe(true);
    expect(isEditableElement({ tagName: "INPUT", type: "checkbox" } as unknown as Element)).toBe(false);
    expect(isEditableElement({ tagName: "INPUT", type: "range" } as unknown as Element)).toBe(false);
    expect(isEditableElement({ tagName: "INPUT", type: "color" } as unknown as Element)).toBe(false);
  });
});
