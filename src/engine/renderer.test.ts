import { describe, expect, it } from "vitest";
import { BUILTIN_CHANGELOG, compareSemver } from "../components/UpdateCenterModal";
import {
  ASPECT_SPECS,
  BACKDROPS,
  DEFAULT_STATE,
  HEADLINE_FONTS,
  HIGHLIGHT_COLORS,
  QUALITY_PRESETS,
  estimateScaledExportBytes,
  formatBytes,
  formatExportFilename,
  getAspectSpec,
  getBackdropPreset,
  isHexColorDark,
} from "../data/presets";
import {
  clamp,
  computeDuoCardLayout,
  computeExportDimensions,
  computeLineHighlightSegments,
  computeMosaicBlocks,
  computeSourceCropRect,
  listBackdropIds,
  truncateTextWithEllipsis,
  wrapBalancedText,
  wrapTextWithRanges,
} from "./renderer";

/** Deterministic mock width measurer: CJK = 20px, ASCII = 11px, space = 6px */
function mockMeasure(str: string): number {
  let w = 0;
  for (const ch of Array.from(str)) {
    if (ch === " ") w += 6;
    else if (/^[\x20-\x7E]$/.test(ch)) w += 11;
    else w += 20;
  }
  return w;
}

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
    expect(Object.keys(HEADLINE_FONTS)).toEqual(["editorial", "modern", "mono"]);
    expect(DEFAULT_STATE.headlineFont).toBe("editorial");
    expect(DEFAULT_STATE.backdropKind).toBe("preset");
    expect(DEFAULT_STATE.glowIntensity).toBe(100);
    expect(DEFAULT_STATE.filmGrain).toBe(false);
    expect(isHexColorDark("#0F172A")).toBe(true);
    expect(isHexColorDark("#F4F6FA")).toBe(false);
    expect(DEFAULT_STATE.headline).toContain(DEFAULT_STATE.highlightWord);
    expect(DEFAULT_STATE.padding).toBeGreaterThanOrEqual(28);
    expect(DEFAULT_STATE.padding).toBeLessThanOrEqual(140);
  });

  it("formats human-friendly export filenames, WebP/JPG compression estimates and byte labels cleanly", () => {
    expect(QUALITY_PRESETS.map((q) => q.buttonLabel)).toEqual(["保存标准图", "保存高清图", "保存超清图"]);
    expect(formatExportFilename("xhs", "3:4", "png", "2026-12-01")).toBe("SnapStudio-xhs-3x4-2026-12-01.png");
    expect(formatExportFilename("xhs", "3:4", "webp", "2026-12-01")).toBe("SnapStudio-xhs-3x4-2026-12-01.webp");
    expect(formatExportFilename("single", "16:9", "jpeg", "2026-12-01")).toBe("SnapStudio-single-16x9-2026-12-01.jpg");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(204800)).toBe("200 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.00 MB");
    expect(estimateScaledExportBytes(100_000, 2, "webp")).toBe(265_000);
    expect(estimateScaledExportBytes(100_000, 3, "png")).toBe(540_000);
  });

  it("keeps built-in changelog updated for v0.1.6 and compares semver cleanly", () => {
    expect(BUILTIN_CHANGELOG[0]?.version).toBe("0.1.6");
    expect(BUILTIN_CHANGELOG[0]?.highlights.length).toBeGreaterThanOrEqual(4);
    expect(compareSemver("v0.2.0", "0.1.6")).toBe(1);
    expect(compareSemver("0.1.6", "0.1.6")).toBe(0);
    expect(compareSemver("0.1.5", "0.1.6")).toBe(-1);
    expect(compareSemver("0.1.10", "0.1.6")).toBe(1);
  });

  it("wraps mixed CJK/English text within maxWidth without splitting words or orphan punctuation", () => {
    const text = "告别土味 Demo，用 SnapStudio 一键打造 Apple Keynote 级高质感封面";
    const lines = wrapTextWithRanges(text, 220, mockMeasure);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    for (const line of lines) {
      expect(mockMeasure(line.text)).toBeLessThanOrEqual(220);
      expect(line.text).toBe(text.slice(line.start, line.end));
      expect(line.text.startsWith("，")).toBe(false);
      expect(line.text.startsWith(" ")).toBe(false);
      expect(line.text.endsWith(" ")).toBe(false);
    }
    // English word "SnapStudio" should remain intact on a single line
    expect(lines.some((l) => l.text.includes("SnapStudio"))).toBe(true);
  });

  it("highlights keywords accurately even when split across multiple wrapped lines", () => {
    const headline = "告别土味 Demo，一键打造 Apple Keynote 级高质感封面";
    const keyword = "一键打造 Apple Keynote";
    const lines = wrapBalancedText(headline, 240, 3, mockMeasure);
    expect(lines.length).toBeGreaterThanOrEqual(2);

    const segments = computeLineHighlightSegments(headline, lines, keyword);
    const reconstructed = lines
      .map((line, i) => segments[i].map((s) => line.text.slice(s.start, s.end)).join(""))
      .filter(Boolean)
      .join(" ");

    // Every character of the keyword (excluding wrap whitespace) must be highlighted across lines
    expect(reconstructed.replace(/\s+/g, "")).toBe(keyword.replace(/\s+/g, ""));
    // Verify each segment aligns strictly inside its line bounds
    lines.forEach((line, i) => {
      for (const seg of segments[i]) {
        expect(seg.start).toBeGreaterThanOrEqual(0);
        expect(seg.end).toBeLessThanOrEqual(line.text.length);
        expect(seg.end).toBeGreaterThan(seg.start);
      }
    });
  });

  it("truncates overly long eyebrow text cleanly with an ellipsis inside maxWidth", () => {
    const longEyebrow = "SUPER LONG EDITORIAL BADGE · 小红书 2026 年度效率工具全栈实战指南与自动化发布";
    const truncated = truncateTextWithEllipsis(longEyebrow, 200, mockMeasure);
    expect(truncated.endsWith("…")).toBe(true);
    expect(mockMeasure(truncated)).toBeLessThanOrEqual(200);
  });

  it("computes true opaque mean-color mosaic macroblocks destroying fine stroke variance", () => {
    // Construct a 28x14 canvas region containing crisp white text strokes on a dark #0F1117 background
    const width = 28;
    const height = 14;
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        // Left block (x < 14): 50% dark (10,20,30), 50% bright white stroke (250,250,250)
        // Right block (x >= 14): solid emerald (16, 185, 129)
        if (x < 14) {
          const isStroke = x % 2 === 0;
          pixels[idx] = isStroke ? 250 : 10;
          pixels[idx + 1] = isStroke ? 250 : 20;
          pixels[idx + 2] = isStroke ? 250 : 30;
          pixels[idx + 3] = 255;
        } else {
          pixels[idx] = 16;
          pixels[idx + 1] = 185;
          pixels[idx + 2] = 129;
          pixels[idx + 3] = 255;
        }
      }
    }

    const blocks = computeMosaicBlocks(pixels, width, height, 14);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toEqual({ x: 0, y: 0, w: 14, h: 14, r: 130, g: 135, b: 140 });
    expect(blocks[1]).toEqual({ x: 14, y: 0, w: 14, h: 14, r: 16, g: 185, b: 129 });
  });

  it("computes non-destructive 4-edge screenshot crop rects safely within bounds", () => {
    expect(
      computeSourceCropRect(1000, 800, { cropTop: 10, cropBottom: 15, cropLeft: 5, cropRight: 5 })
    ).toEqual({ sx: 50, sy: 80, sw: 900, sh: 600 });

    // Extreme crop values clamp to keep at least 20% source area
    const extreme = computeSourceCropRect(1000, 1000, { cropTop: 90, cropBottom: 90, cropLeft: 80, cropRight: 80 });
    expect(extreme.sw).toBeGreaterThanOrEqual(200);
    expect(extreme.sh).toBeGreaterThanOrEqual(200);
  });

  it("computes balanced 2-Up duo card rects for desktop+mobile and side-by-side layouts", () => {
    const dm = computeDuoCardLayout(800, 500, 1200, 600, "desktop-mobile", 30);
    expect(dm.left.maxW).toBeGreaterThan(dm.right.maxW * 2);
    expect(dm.left.cx).toBeLessThan(dm.right.cx);

    const sbs = computeDuoCardLayout(800, 500, 1200, 600, "side-by-side", 30);
    expect(sbs.left.maxW).toBeCloseTo(sbs.right.maxW, 1);
    expect(sbs.left.cy).toBe(sbs.right.cy);
  });
});
