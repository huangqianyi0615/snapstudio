import { describe, expect, it } from "vitest";
import { DEFAULT_STATE } from "../data/presets";
import {
  buildSlideStudioState,
  computeLongScreenshotSlices,
  createDefaultXhsCarousel,
  createNewDetailSlide,
  formatCarouselSlideFilename,
} from "./carousel";

describe("Xiaohongshu multi-slide carousel & long-screenshot slicer", () => {
  it("creates a 4-slide cohesive cover + 3 details carousel by default", () => {
    const slides = createDefaultXhsCarousel(DEFAULT_STATE);
    expect(slides).toHaveLength(4);
    expect(slides[0].role).toBe("cover");
    expect(slides.slice(1).every((s) => s.role === "detail")).toBe(true);
    expect(new Set(slides.map((s) => s.sampleId)).size).toBe(4);
  });

  it("splits long screenshots into overlapping vertical slices covering full height", () => {
    const slices = computeLongScreenshotSlices(1200, 3600, 3, 0.05);
    expect(slices).toHaveLength(3);
    expect(slices[0].sy).toBe(0);
    expect(slices[0].sw).toBe(1200);
    // Middle slice overlaps slightly above 1200 and below 2400
    expect(slices[1].sy).toBeLessThan(1200);
    expect(slices[1].sy + slices[1].sh).toBeGreaterThan(2400);
    // Final slice reaches exact bottom 3600
    expect(slices[2].sy + slices[2].sh).toBe(3600);
  });

  it("builds per-slide StudioState with unified brand styling and automatic page footer badges", () => {
    const shared = {
      ...DEFAULT_STATE,
      backdropId: "kyoto-moss",
      frame: "glass" as const,
      padding: 68,
      watermark: "@SnapBrand",
      annotations: [{ id: "a1", kind: "step" as const, x: 0.3, y: 0.3, w: 0, h: 0, stepNumber: 1 }],
    };
    const slides = createDefaultXhsCarousel(shared);

    const coverState = buildSlideStudioState(shared, slides[0], 0, slides.length);
    expect(coverState.aspect).toBe("3:4");
    expect(coverState.backdropId).toBe("kyoto-moss");
    expect(coverState.frame).toBe("glass");
    expect(coverState.watermark).toBe("@SnapBrand · 01/04");
    expect(coverState.annotations).toHaveLength(1);

    const detailState = buildSlideStudioState(shared, slides[2], 2, slides.length);
    expect(detailState.watermark).toBe("@SnapBrand · 03/04");
    expect(detailState.headline).toBe(slides[2].headline);
    expect(detailState.annotations).toHaveLength(0);
  });

  it("formats ordered carousel export filenames cleanly across PNG/WebP/JPG", () => {
    expect(formatCarouselSlideFilename(0, "cover", "png", "2026-12-02")).toBe("SnapStudio-XHS-2026-12-02-01-cover.png");
    expect(formatCarouselSlideFilename(2, "detail", "webp", "2026-12-02")).toBe("SnapStudio-XHS-2026-12-02-03-detail.webp");
    expect(createNewDetailSlide(5).eyebrow).toContain("05");
  });
});
