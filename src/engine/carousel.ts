import { EXPORT_FORMAT_META, ExportFormat, SampleId, StudioState } from "../data/presets";

export interface CarouselSlide {
  id: string;
  role: "cover" | "detail";
  eyebrow: string;
  headline: string;
  highlightWord: string;
  subtitle: string;
  sampleId: SampleId;
  image?: CanvasImageSource | null;
  imageName?: string;
}

export interface SliceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export const MAX_CAROUSEL_SLIDES = 8;

export function createDefaultXhsCarousel(baseState: StudioState): CarouselSlide[] {
  return [
    {
      id: "slide-cover",
      role: "cover",
      eyebrow: baseState.eyebrow || "小红书爆款工具笔记 · 2026",
      headline: baseState.headline || "告别土味 Demo，一键出片",
      highlightWord: baseState.highlightWord || "一键出片",
      subtitle: baseState.subtitle || "统一视觉规范 · 4 张连发套图一键批量保存",
      sampleId: "workspace",
    },
    {
      id: "slide-detail-1",
      role: "detail",
      eyebrow: "亮点 01 · 数据与界面质感",
      headline: "高级光影画框，截图瞬间变官网大片",
      highlightWord: "官网大片",
      subtitle: "内置 12 款策展渐变、纯色取色与胶片颗粒，拒绝毛坯截图",
      sampleId: "analytics",
    },
    {
      id: "slide-detail-2",
      role: "detail",
      eyebrow: "亮点 02 · 脱敏与重点标注",
      headline: "真像素马赛克 + 贝塞尔箭头直指核心",
      highlightWord: "直指核心",
      subtitle: "邮箱密钥一键不可逆抹除，序号圆标 ①②③ 与文字气泡清晰讲透",
      sampleId: "terminal",
    },
    {
      id: "slide-detail-3",
      role: "detail",
      eyebrow: "亮点 03 · 零水印离线出图",
      headline: "2× 高清与 WebP 压缩，直接发笔记",
      highlightWord: "直接发笔记",
      subtitle: "纯本地渲染零上传，手机 PWA 与三端桌面开箱即用",
      sampleId: "mobile",
    },
  ];
}

export function createNewDetailSlide(index1Based: number): CarouselSlide {
  const samples: SampleId[] = ["workspace", "analytics", "terminal", "mobile"];
  const numStr = String(index1Based).padStart(2, "0");
  return {
    id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: "detail",
    eyebrow: `亮点 ${numStr} · 统一样式详情页`,
    headline: `第 ${index1Based} 页核心功能展示`,
    highlightWord: "核心功能",
    subtitle: "拖拽或粘贴本页专属截图，自动套用整套品牌视觉规范",
    sampleId: samples[(index1Based - 1) % samples.length],
  };
}

/**
 * Computes evenly spaced vertical slice rectangles for splitting a long screenshot
 * into multiple cohesive detail slides, with a small vertical overlap (default 4%)
 * so lines of text near slice boundaries are never awkwardly cut in half.
 */
export function computeLongScreenshotSlices(
  imgWidth: number,
  imgHeight: number,
  sliceCount: number,
  overlapRatio = 0.04
): SliceRect[] {
  const w = Math.max(1, Math.round(imgWidth));
  const h = Math.max(1, Math.round(imgHeight));
  const count = Math.min(MAX_CAROUSEL_SLIDES, Math.max(1, Math.round(sliceCount)));
  if (count === 1) {
    return [{ sx: 0, sy: 0, sw: w, sh: h }];
  }

  const safeOverlap = Math.min(0.15, Math.max(0, overlapRatio));
  const step = h / count;
  const pad = Math.round(step * safeOverlap);
  const slices: SliceRect[] = [];

  for (let i = 0; i < count; i++) {
    const rawStart = Math.round(i * step);
    const rawEnd = i === count - 1 ? h : Math.round((i + 1) * step);
    const sy = Math.max(0, rawStart - (i > 0 ? pad : 0));
    const endY = Math.min(h, rawEnd + (i < count - 1 ? pad : 0));
    slices.push({
      sx: 0,
      sy,
      sw: w,
      sh: Math.max(1, endY - sy),
    });
  }
  return slices;
}

export function sliceImageToCanvases(img: HTMLImageElement, sliceCount: number): HTMLCanvasElement[] {
  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  const rects = computeLongScreenshotSlices(imgW, imgH, sliceCount);
  return rects.map((r) => {
    const c = document.createElement("canvas");
    c.width = r.sw;
    c.height = r.sh;
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, r.sw, r.sh);
    }
    return c;
  });
}

export function buildSlideStudioState(
  sharedState: StudioState,
  slide: CarouselSlide,
  slideIndex: number,
  totalSlides: number
): StudioState {
  const pageTag = `${String(slideIndex + 1).padStart(2, "0")}/${String(totalSlides).padStart(2, "0")}`;
  const baseWatermark = sharedState.watermark.trim();
  const pagedWatermark = baseWatermark ? `${baseWatermark} · ${pageTag}` : pageTag;

  return {
    ...sharedState,
    mode: "xhs",
    aspect: "3:4",
    eyebrow: slide.eyebrow,
    headline: slide.headline,
    highlightWord: slide.highlightWord,
    subtitle: slide.subtitle,
    sampleId: slide.sampleId,
    watermark: pagedWatermark,
    showWatermark: true,
    // Annotations stay scoped per-cover or clean on detail pages to avoid misaligning across slides
    annotations: slideIndex === 0 ? sharedState.annotations : [],
  };
}

export function formatCarouselSlideFilename(
  index0: number,
  role: "cover" | "detail",
  format: ExportFormat,
  dateStr: string
): string {
  const ext = EXPORT_FORMAT_META[format]?.ext || "png";
  const num = String(index0 + 1).padStart(2, "0");
  return `SnapStudio-XHS-${dateStr}-${num}-${role}.${ext}`;
}
