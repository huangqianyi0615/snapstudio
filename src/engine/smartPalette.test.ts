import { describe, expect, it } from "vitest";
import { isHexColorDark } from "../data/presets";
import { extractPaletteFromPixels, rgbToHex } from "./smartPalette";

describe("Smart backdrop palette extractor", () => {
  it("extracts dominant chromatic accent and synthesizes light & dark harmonious studio backdrops", () => {
    // 10x10 canvas: 70% neutral white UI background + 30% emerald brand accent (#10B981)
    const width = 10;
    const height = 10;
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const idx = i * 4;
      if (i < 70) {
        rgba[idx] = 250;
        rgba[idx + 1] = 250;
        rgba[idx + 2] = 252;
        rgba[idx + 3] = 255;
      } else {
        rgba[idx] = 16;
        rgba[idx + 1] = 185;
        rgba[idx + 2] = 129;
        rgba[idx + 3] = 255;
      }
    }

    const palette = extractPaletteFromPixels(rgba, width, height);
    expect(palette.accentHex).toBe("#10B981");
    expect(isHexColorDark(palette.airyLightHex)).toBe(false);
    expect(isHexColorDark(palette.deepStudioHex)).toBe(true);
    // Airy tint should carry green bias (G > R)
    const r = Number.parseInt(palette.airyLightHex.slice(1, 3), 16);
    const g = Number.parseInt(palette.airyLightHex.slice(3, 5), 16);
    expect(g).toBeGreaterThan(r);
  });

  it("handles neutral grayscale captures and empty buffers gracefully", () => {
    expect(rgbToHex(15, 23, 42)).toBe("#0F172A");
    const empty = extractPaletteFromPixels(new Uint8ClampedArray(0), 0, 0);
    expect(empty.airyLightHex).toBe("#E8F1F8");
    expect(empty.deepStudioHex).toBe("#0F172A");
  });
});
