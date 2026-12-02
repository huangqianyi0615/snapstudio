export type SceneMode = "single" | "xhs" | "compare" | "duo";

export type DuoLayoutId = "desktop-mobile" | "side-by-side";

export type AspectRatioId = "16:9" | "3:4" | "4:3" | "1:1";

export type FrameStyleId = "macos" | "glass" | "browser" | "iphone" | "minimal";

export type TiltPresetId = "flat" | "left" | "right" | "hero";

export type HighlightColorId = "mint" | "lemon" | "blush" | "sky";

export type HeadlineFontId = "editorial" | "modern" | "mono";

export type BackdropSourceMode = "preset" | "solid" | "wallpaper";

export type SampleId = "workspace" | "analytics" | "terminal" | "mobile";

export interface BackdropPreset {
  id: string;
  name: string;
  cssPreview: string;
  stops: [string, string, string];
  angleDeg: number;
  meshOrbs?: Array<{ x: number; y: number; r: number; color: string }>;
  pattern?: "none" | "dots" | "grid";
  isDark: boolean;
}

export interface AspectSpec {
  id: AspectRatioId;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
}

export type AnnotationKind = "blur" | "spotlight" | "arrow" | "step" | "callout";

export type AnnotationColorId = "rose" | "emerald" | "slate";

export const ANNOTATION_COLORS: Record<
  AnnotationColorId,
  { label: string; stroke: string; fill: string; softFill: string; text: string }
> = {
  rose: {
    label: "警示红",
    stroke: "#F43F5E",
    fill: "#F43F5E",
    softFill: "rgba(244, 63, 94, 0.12)",
    text: "#FFFFFF",
  },
  emerald: {
    label: "翡翠青",
    stroke: "#10B981",
    fill: "#10B981",
    softFill: "rgba(16, 185, 129, 0.12)",
    text: "#FFFFFF",
  },
  slate: {
    label: "极简墨",
    stroke: "#0F172A",
    fill: "#0F172A",
    softFill: "rgba(15, 23, 42, 0.12)",
    text: "#FFFFFF",
  },
};

export interface BlurSpot {
  id: string;
  /** Normalized 0..1 coordinates inside the canvas */
  x: number;
  y: number;
  w: number;
  h: number;
  kind: AnnotationKind;
  color?: AnnotationColorId;
  /** Arrow end coordinates (normalized 0..1) */
  x2?: number;
  y2?: number;
  /** Numbered step badge (1, 2, 3...) */
  stepNumber?: number;
  /** Text callout bubble label */
  text?: string;
}

export type CanvasAnnotation = BlurSpot;

export interface StudioState {
  mode: SceneMode;
  aspect: AspectRatioId;
  backdropId: string;
  backdropKind: BackdropSourceMode;
  customSolidColor: string;
  glowIntensity: number; // 0..160
  filmGrain: boolean;
  frame: FrameStyleId;
  tilt: TiltPresetId;
  padding: number; // 28..140
  radius: number; // 0..32
  shadow: number; // 0..100
  scale: number; // 75..108
  cropTop: number; // 0..40 (%)
  cropBottom: number; // 0..40 (%)
  cropLeft: number; // 0..40 (%)
  cropRight: number; // 0..40 (%)
  showHeader: boolean;
  eyebrow: string;
  headline: string;
  headlineFont: HeadlineFontId;
  highlightWord: string;
  highlightColor: HighlightColorId;
  subtitle: string;
  watermark: string;
  showWatermark: boolean;
  browserUrl: string;
  compareSplit: number; // 15..85
  compareLeftLabel: string;
  compareRightLabel: string;
  duoLayout: DuoLayoutId;
  sampleId: SampleId;
  annotations: BlurSpot[];
}

export const ASPECT_SPECS: AspectSpec[] = [
  { id: "16:9", label: "16:9 演示宽屏", shortLabel: "16:9", width: 1600, height: 900 },
  { id: "3:4", label: "3:4 小红书封面", shortLabel: "3:4", width: 1200, height: 1600 },
  { id: "4:3", label: "4:3 产品展示", shortLabel: "4:3", width: 1440, height: 1080 },
  { id: "1:1", label: "1:1 社交方图", shortLabel: "1:1", width: 1280, height: 1280 },
];

export const HIGHLIGHT_COLORS: Record<HighlightColorId, { label: string; fill: string; swatch: string }> = {
  mint: { label: "荧光青", fill: "#B7F7B0", swatch: "#86EFAC" },
  lemon: { label: "柔光黄", fill: "#FEF08A", swatch: "#FDE047" },
  blush: { label: "樱花粉", fill: "#FBCFE8", swatch: "#F9A8D4" },
  sky: { label: "晴空蓝", fill: "#BAE6FD", swatch: "#7DD3FC" },
};

export const HEADLINE_FONTS: Record<
  HeadlineFontId,
  { label: string; shortLabel: string; canvasFamily: string; previewClass: string }
> = {
  editorial: {
    label: "杂志衬线",
    shortLabel: "衬线",
    canvasFamily: 'Georgia, "Songti SC", "Noto Serif SC", "PingFang SC", serif',
    previewClass: "font-editorial",
  },
  modern: {
    label: "现代无衬线",
    shortLabel: "无衬线",
    canvasFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Microsoft YaHei", sans-serif',
    previewClass: "font-sans",
  },
  mono: {
    label: "极客等宽",
    shortLabel: "等宽",
    canvasFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, "PingFang SC", monospace',
    previewClass: "font-mono",
  },
};

export const BACKDROPS: BackdropPreset[] = [
  {
    id: "apple-dawn",
    name: "晨曦极光",
    cssPreview: "radial-gradient(circle at 20% 20%, #7DD3FC 0%, transparent 55%), radial-gradient(circle at 82% 75%, #FDBA74 0%, transparent 55%), linear-gradient(135deg, #E0F2FE 0%, #FFF7ED 100%)",
    stops: ["#D9F0FF", "#F2F7FF", "#FFEBD6"],
    angleDeg: 135,
    meshOrbs: [
      { x: 0.18, y: 0.2, r: 0.52, color: "rgba(56, 189, 248, 0.36)" },
      { x: 0.84, y: 0.78, r: 0.56, color: "rgba(251, 146, 60, 0.34)" },
      { x: 0.52, y: 0.42, r: 0.42, color: "rgba(134, 239, 172, 0.24)" },
    ],
    pattern: "none",
    isDark: false,
  },
  {
    id: "aurora-mint",
    name: "翡翠雾光",
    cssPreview: "radial-gradient(circle at 22% 24%, #A7F3D0 0%, transparent 56%), linear-gradient(135deg, #ECFDF5 0%, #F0F9FF 100%)",
    stops: ["#E6FBF1", "#F2FCF8", "#E9F4FF"],
    angleDeg: 130,
    meshOrbs: [
      { x: 0.2, y: 0.22, r: 0.5, color: "rgba(52, 211, 153, 0.34)" },
      { x: 0.82, y: 0.76, r: 0.48, color: "rgba(96, 165, 250, 0.22)" },
    ],
    pattern: "none",
    isDark: false,
  },
  {
    id: "editorial-paper",
    name: "宣纸画廊",
    cssPreview: "linear-gradient(145deg, #FAF7F0 0%, #EFE9DC 100%)",
    stops: ["#FAF7F0", "#F5F0E4", "#EBE3D2"],
    angleDeg: 145,
    pattern: "dots",
    isDark: false,
  },
  {
    id: "obsidian-titanium",
    name: "钛金暗夜",
    cssPreview: "radial-gradient(circle at 75% 20%, #334155 0%, transparent 55%), linear-gradient(135deg, #0D1017 0%, #1B202C 100%)",
    stops: ["#0C0F16", "#151923", "#202736"],
    angleDeg: 135,
    meshOrbs: [
      { x: 0.78, y: 0.18, r: 0.5, color: "rgba(56, 189, 248, 0.20)" },
      { x: 0.2, y: 0.85, r: 0.48, color: "rgba(16, 185, 129, 0.16)" },
    ],
    pattern: "grid",
    isDark: true,
  },
  {
    id: "peach-sunset",
    name: "落日蜜桃",
    cssPreview: "radial-gradient(circle at 80% 22%, #FDA4AF 0%, transparent 54%), linear-gradient(135deg, #FFF1F2 0%, #FEF3C7 100%)",
    stops: ["#FFE4E6", "#FFF2E2", "#FEF3C7"],
    angleDeg: 135,
    meshOrbs: [
      { x: 0.78, y: 0.22, r: 0.52, color: "rgba(251, 113, 133, 0.30)" },
      { x: 0.22, y: 0.78, r: 0.5, color: "rgba(251, 191, 36, 0.28)" },
    ],
    pattern: "none",
    isDark: false,
  },
  {
    id: "kyoto-moss",
    name: "京都深林",
    cssPreview: "linear-gradient(135deg, #0B2F26 0%, #165B46 55%, #1E7A5E 100%)",
    stops: ["#0A2921", "#134E3C", "#1F785B"],
    angleDeg: 135,
    meshOrbs: [
      { x: 0.82, y: 0.2, r: 0.48, color: "rgba(110, 231, 183, 0.22)" },
    ],
    pattern: "dots",
    isDark: true,
  },
  {
    id: "cobalt-air",
    name: "瑞士晴空",
    cssPreview: "linear-gradient(135deg, #DBEAFE 0%, #EEF2FF 55%, #F8FAFC 100%)",
    stops: ["#D5E8FF", "#EDF2FF", "#F8FAFC"],
    angleDeg: 135,
    meshOrbs: [
      { x: 0.16, y: 0.8, r: 0.5, color: "rgba(59, 130, 246, 0.24)" },
    ],
    pattern: "grid",
    isDark: false,
  },
  {
    id: "sandstone",
    name: "建筑砂岩",
    cssPreview: "linear-gradient(145deg, #ECE5D8 0%, #F7F4EE 100%)",
    stops: ["#E8E0D1", "#F2ECE2", "#FAF8F3"],
    angleDeg: 145,
    pattern: "none",
    isDark: false,
  },
  {
    id: "midnight-studio",
    name: "午夜极客",
    cssPreview: "radial-gradient(circle at 25% 20%, #1E40AF 0%, transparent 55%), linear-gradient(135deg, #090D16 0%, #111827 100%)",
    stops: ["#080C14", "#0F172A", "#1E293B"],
    angleDeg: 135,
    meshOrbs: [
      { x: 0.22, y: 0.22, r: 0.52, color: "rgba(59, 130, 246, 0.26)" },
      { x: 0.8, y: 0.82, r: 0.45, color: "rgba(14, 165, 233, 0.20)" },
    ],
    pattern: "none",
    isDark: true,
  },
  {
    id: "rose-quartz",
    name: "香槟蔷薇",
    cssPreview: "linear-gradient(135deg, #FCE7F3 0%, #FFF5F5 60%, #FFEDD5 100%)",
    stops: ["#FBE4F0", "#FFF4F6", "#FFEDD5"],
    angleDeg: 135,
    pattern: "none",
    isDark: false,
  },
  {
    id: "pure-gallery",
    name: "极简白墙",
    cssPreview: "linear-gradient(180deg, #F8FAFC 0%, #F1F5F9 100%)",
    stops: ["#F8FAFC", "#F4F7FA", "#ECEFF4"],
    angleDeg: 180,
    pattern: "grid",
    isDark: false,
  },
  {
    id: "amber-glow",
    name: "暖金胶片",
    cssPreview: "linear-gradient(135deg, #FEF3C7 0%, #FDE68A 50%, #FED7AA 100%)",
    stops: ["#FEF6D4", "#FDE79B", "#FED5A7"],
    angleDeg: 135,
    meshOrbs: [
      { x: 0.8, y: 0.25, r: 0.48, color: "rgba(245, 158, 11, 0.24)" },
    ],
    pattern: "none",
    isDark: false,
  },
];

export const DEFAULT_STATE: StudioState = {
  mode: "single",
  aspect: "16:9",
  backdropId: "apple-dawn",
  backdropKind: "preset",
  customSolidColor: "#E8F1F8",
  glowIntensity: 100,
  filmGrain: false,
  frame: "macos",
  tilt: "flat",
  padding: 54,
  radius: 18,
  shadow: 74,
  scale: 98,
  cropTop: 0,
  cropBottom: 0,
  cropLeft: 0,
  cropRight: 0,
  showHeader: true,
  eyebrow: "PRODUCT SHOWCASE · 2026",
  headline: "让每一张产品截图，都像苹果发布会",
  headlineFont: "editorial",
  highlightWord: "苹果发布会",
  highlightColor: "mint",
  subtitle: "Ctrl+V 粘贴即成片 · 零水印 2× 高清导出 · 专为独立开发者与小红书创作者打造",
  watermark: "Made with SnapStudio",
  showWatermark: true,
  browserUrl: "snapstudio.app/workspace",
  compareSplit: 52,
  compareLeftLabel: "原图 Demo",
  compareRightLabel: "升级成品",
  duoLayout: "desktop-mobile",
  sampleId: "workspace",
  annotations: [],
};

export const SOLID_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: "#F4F6FA", label: "雾白" },
  { hex: "#E8F1F8", label: "晴空灰" },
  { hex: "#F5EFE4", label: "暖宣纸" },
  { hex: "#0F172A", label: "深墨蓝" },
  { hex: "#112E26", label: "松石绿" },
];

export function isHexColorDark(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance < 140;
}

export function getAspectSpec(id: AspectRatioId): AspectSpec {
  return ASPECT_SPECS.find((a) => a.id === id) || ASPECT_SPECS[0];
}

export function getBackdropPreset(id: string): BackdropPreset {
  return BACKDROPS.find((b) => b.id === id) || BACKDROPS[0];
}

export type ExportFormat = "png" | "webp" | "jpeg";

export const EXPORT_FORMAT_META: Record<
  ExportFormat,
  { label: string; shortLabel: string; mime: string; ext: string; pickerDesc: string; acceptExts: string[]; supportsQuality: boolean }
> = {
  png: {
    label: "PNG 无损",
    shortLabel: "PNG",
    mime: "image/png",
    ext: "png",
    pickerDesc: "PNG 无损高清图片",
    acceptExts: [".png"],
    supportsQuality: false,
  },
  webp: {
    label: "WebP 极省",
    shortLabel: "WebP",
    mime: "image/webp",
    ext: "webp",
    pickerDesc: "WebP 高压缩高清图片",
    acceptExts: [".webp"],
    supportsQuality: true,
  },
  jpeg: {
    label: "JPG 兼容",
    shortLabel: "JPG",
    mime: "image/jpeg",
    ext: "jpg",
    pickerDesc: "JPG 高清图片",
    acceptExts: [".jpg", ".jpeg"],
    supportsQuality: true,
  },
};

export const QUALITY_PRESETS: Array<{ scale: number; label: string; buttonLabel: string }> = [
  { scale: 1, label: "标准画质", buttonLabel: "保存标准图" },
  { scale: 2, label: "高清推荐", buttonLabel: "保存高清图" },
  { scale: 3, label: "4K 超清", buttonLabel: "保存超清图" },
];

export function formatExportFilename(mode: SceneMode, aspect: AspectRatioId, format: ExportFormat, dateStr: string): string {
  const ext = EXPORT_FORMAT_META[format]?.ext || "png";
  return `SnapStudio-${mode}-${aspect.replace(":", "x")}-${dateStr}.${ext}`;
}

export function estimateScaledExportBytes(base1xBytes: number, scale: number, format: ExportFormat): number {
  if (!Number.isFinite(base1xBytes) || base1xBytes <= 0) return 0;
  const s = Math.min(3, Math.max(1, Math.round(scale)));
  // Real-world PNG/WebP/JPEG compression scales sub-quadratically with pixel area
  const factor =
    format === "png"
      ? s === 1
        ? 1
        : s === 2
          ? 2.85
          : 5.4
      : s === 1
        ? 1
        : s === 2
          ? 2.65
          : 4.8;
  return Math.round(base1xBytes * factor);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
