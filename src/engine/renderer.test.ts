import { describe, expect, it } from "vitest";
import { BUILTIN_CHANGELOG } from "../components/UpdateCenterModal";
import {
  ASPECT_SPECS,
  BACKDROPS,
  DEFAULT_STATE,
  HIGHLIGHT_COLORS,
  QUALITY_PRESETS,
  formatExportFilename,
  getAspectSpec,
  getBackdropPreset,
} from "../data/presets";
import { clamp, computeExportDimensions, listBackdropIds } from "./renderer";

describe("SnapStudio renderer & presets", () => {
  it("clamps numeric values cleanly within bounds", () => {
    expect(clamp(50, 0, 100)).toBe(50);
    expect(clamp(-12, 0, 100)).toBe(0);
    expect(clamp(220, 0, 100)).toBe(100);
  });

  it("computes crisp 1x, 2x, and 3x export dimensions for every aspect ratio", () => {
    expect(computeExportDimensions({ ...DEFAULT_STATE, aspect: "16:9" }, 2)).toEqual({
      width: 3200,
      height: 1800,
    });
    expect(computeExportDimensions({ ...DEFAULT_STATE, aspect: "3:4" }, 2)).toEqual({
      width: 2400,
      height: 3200,
    });
    expect(computeExportDimensions({ ...DEFAULT_STATE, aspect: "1:1" }, 3)).toEqual({
      width: 3840,
      height: 3840,
    });
    // Multiplier clamps safely to 1..3
    expect(computeExportDimensions({ ...DEFAULT_STATE, aspect: "4:3" }, 9)).toEqual({
      width: 4320,
      height: 3240,
    });
  });

  it("provides 12 curated backdrops with valid 3-stop gradients", () => {
    const ids = listBackdropIds();
    expect(ids.length).toBe(12);
    expect(new Set(ids).size).toBe(12);
    for (const bp of BACKDROPS) {
      expect(bp.stops).toHaveLength(3);
      expect(bp.name.length).toBeGreaterThan(0);
    }
  });

  it("falls back safely when requesting unknown aspect or backdrop IDs", () => {
    expect(getBackdropPreset("non-existent-id").id).toBe(BACKDROPS[0].id);
    expect(getAspectSpec("16:9").width).toBe(1600);
    expect(ASPECT_SPECS.map((s) => s.id)).toEqual(["16:9", "3:4", "4:3", "1:1"]);
  });

  it("keeps OpenDesign editorial highlight palette and default state valid", () => {
    expect(Object.keys(HIGHLIGHT_COLORS)).toEqual(["mint", "lemon", "blush", "sky"]);
    expect(DEFAULT_STATE.headline).toContain(DEFAULT_STATE.highlightWord);
    expect(DEFAULT_STATE.padding).toBeGreaterThanOrEqual(28);
    expect(DEFAULT_STATE.padding).toBeLessThanOrEqual(140);
  });

  it("formats human-friendly export filenames and quality presets cleanly", () => {
    expect(QUALITY_PRESETS.map((q) => q.buttonLabel)).toEqual(["保存标准图", "保存高清图", "保存超清图"]);
    expect(formatExportFilename("xhs", "3:4", "png", "2026-12-01")).toBe("SnapStudio-xhs-3x4-2026-12-01.png");
    expect(formatExportFilename("single", "16:9", "jpeg", "2026-12-01")).toBe("SnapStudio-single-16x9-2026-12-01.jpg");
  });

  it("keeps built-in changelog updated for v0.1.3 PWA & GitHub Pages release", () => {
    expect(BUILTIN_CHANGELOG[0]?.version).toBe("0.1.3");
    expect(BUILTIN_CHANGELOG[0]?.highlights.length).toBeGreaterThanOrEqual(2);
  });
});
