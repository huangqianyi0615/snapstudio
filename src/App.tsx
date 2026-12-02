import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Camera,
  Check,
  CircleDot,
  CloudDownload,
  Columns2,
  Command,
  Copy,
  Download,
  EyeOff,
  Focus,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Maximize2,
  MessageSquareText,
  Minus,
  Moon,
  MousePointer2,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Sun,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { BrandPresetPanel } from "./components/BrandPresetPanel";
import { UpdateCenterModal, compareSemver } from "./components/UpdateCenterModal";
import { XhsCarouselBar } from "./components/XhsCarouselBar";
import {
  BrandPreset,
  applyBrandPresetToState,
  formatBrandPresetsExportFilename,
  loadBrandPresets,
  parseAndMergeBrandPresets,
  saveBrandPresets,
  serializeBrandPresets,
  upsertBrandPreset,
} from "./data/brandPresets";
import {
  ANNOTATION_COLORS,
  ASPECT_SPECS,
  AnnotationColorId,
  AspectRatioId,
  BACKDROPS,
  BlurSpot,
  DEFAULT_STATE,
  EXPORT_FORMAT_META,
  ExportFormat,
  FrameStyleId,
  HEADLINE_FONTS,
  HIGHLIGHT_COLORS,
  HeadlineFontId,
  HighlightColorId,
  QUALITY_PRESETS,
  SOLID_COLOR_SWATCHES,
  SampleId,
  SceneMode,
  StudioState,
  TiltPresetId,
  estimateScaledExportBytes,
  formatBytes,
  formatExportFilename,
  getAspectSpec,
  getBackdropPreset,
} from "./data/presets";
import {
  computeBezierArrowControlPoint,
  deleteAnnotationById,
  findTopmostAnnotationAt,
  getNextStepNumber,
  moveAnnotationByDelta,
  resolveAnnotationColor,
} from "./engine/annotations";
import {
  CarouselSlide,
  MAX_CAROUSEL_SLIDES,
  buildSlideStudioState,
  createDefaultXhsCarousel,
  createNewDetailSlide,
  formatCarouselSlideFilename,
  sliceImageToCanvases,
} from "./engine/carousel";
import { computeExportDimensions, createProceduralSample, renderOriginalPreviewCanvas, renderStudioCanvas } from "./engine/renderer";
import { isEditableElement, resolveGlobalShortcut } from "./engine/shortcuts";
import { extractSmartPaletteFromImage } from "./engine/smartPalette";

type InspectorTab = "style" | "copy" | "layout";
type CanvasTool = "pointer" | "blur" | "spotlight" | "arrow" | "step" | "callout";

interface DraftRect {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
}

interface PaletteAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  run: () => void;
}

interface TauriUpdateCheckInfo {
  available: boolean;
  current_version: string;
  version: string | null;
  body: string | null;
  date: string | null;
}

interface TauriUpdateProgress {
  downloaded: number;
  total: number | null;
  finished: boolean;
}

declare global {
  interface Window {
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      types?: Array<{ description?: string; accept: Record<string, string[]> }>;
    }) => Promise<{
      name?: string;
      createWritable: () => Promise<{
        write: (data: Blob) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
    showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<{
      name?: string;
      getFileHandle: (
        name: string,
        options?: { create?: boolean }
      ) => Promise<{
        createWritable: () => Promise<{
          write: (data: Blob) => Promise<void>;
          close: () => Promise<void>;
        }>;
      }>;
    }>;
    __TAURI__?: {
      core?: {
        invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
      };
      event?: {
        listen: <T = unknown>(
          event: string,
          handler: (event: { event: string; id?: number; payload: T }) => void
        ) => Promise<() => void>;
      };
      window?: {
        getCurrentWindow: () => {
          minimize: () => Promise<void>;
          toggleMaximize: () => Promise<void>;
          close: () => Promise<void>;
          startDragging: () => Promise<void>;
        };
      };
    };
  }
}

const FRAME_OPTIONS: Array<{ id: FrameStyleId; label: string; desc: string }> = [
  { id: "macos", label: "macOS 窗口", desc: "经典三色红绿灯" },
  { id: "glass", label: "磨砂玻璃", desc: "苹果通透折射边框" },
  { id: "browser", label: "浏览器框", desc: "带极简地址栏" },
  { id: "iphone", label: "iPhone 样机", desc: "钛金属灵动岛真机" },
  { id: "minimal", label: "极简无框", desc: "纯圆角与深层阴影" },
];

const TILT_OPTIONS: Array<{ id: TiltPresetId; label: string }> = [
  { id: "flat", label: "平视" },
  { id: "left", label: "左轻倾" },
  { id: "right", label: "右轻倾" },
  { id: "hero", label: "发布会" },
];

const SAMPLE_OPTIONS: Array<{ id: SampleId; label: string; tag: string }> = [
  { id: "workspace", label: "创意工作台", tag: "UI" },
  { id: "analytics", label: "经营数据舱", tag: "SaaS" },
  { id: "terminal", label: "发布流水线", tag: "Dev" },
  { id: "mobile", label: "移动杂志卡", tag: "App" },
];

const APP_VERSION = "0.1.6";
const GITHUB_REPO = "huangqianyi0615/snapstudio";

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("无法读取该图片格式"));
    };
    img.src = url;
  });
}

export default function App() {
  const [state, setState] = useState<StudioState>(() => {
    try {
      const saved = localStorage.getItem("snapstudio_state_v1");
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<StudioState>;
        return { ...DEFAULT_STATE, ...parsed };
      }
    } catch {
      // ignore corrupted storage
    }
    return DEFAULT_STATE;
  });

  const [darkUi, setDarkUi] = useState<boolean>(() => {
    try {
      return localStorage.getItem("snapstudio_theme") === "dark";
    } catch {
      return false;
    }
  });

  const [activeTab, setActiveTab] = useState<InspectorTab>("style");
  const [tool, setTool] = useState<CanvasTool>("pointer");
  const [annotationColor, setAnnotationColor] = useState<AnnotationColorId>("rose");
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [redoAnnotations, setRedoAnnotations] = useState<BlurSpot[]>([]);
  const [peekOriginal, setPeekOriginal] = useState<boolean>(false);
  const [exportScale, setExportScale] = useState<number>(2);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("png");
  const [exportQuality, setExportQuality] = useState<number>(90);
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [primaryImg, setPrimaryImg] = useState<HTMLImageElement | null>(null);
  const [beforeImg, setBeforeImg] = useState<HTMLImageElement | null>(null);
  const [wallpaperImg, setWallpaperImg] = useState<HTMLImageElement | null>(null);
  const [primaryName, setPrimaryName] = useState<string>("");
  const [beforeName, setBeforeName] = useState<string>("");
  const [wallpaperName, setWallpaperName] = useState<string>("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [draftRect, setDraftRect] = useState<DraftRect | null>(null);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteIdx, setPaletteIdx] = useState(0);
  const [appVersion, setAppVersion] = useState<string>(APP_VERSION);
  const [updateState, setUpdateState] = useState<"idle" | "checking" | "available" | "downloading" | "latest" | "error">("idle");
  const [availableVersion, setAvailableVersion] = useState<string>("");
  const [downloadPercent, setDownloadPercent] = useState<number>(0);
  const [updateError, setUpdateError] = useState<string>("");
  const [updateCenterOpen, setUpdateCenterOpen] = useState<boolean>(false);
  const [brandPresets, setBrandPresets] = useState<BrandPreset[]>(() => loadBrandPresets());
  const [presetComposerOpen, setPresetComposerOpen] = useState<boolean>(false);
  const [carouselEnabled, setCarouselEnabled] = useState<boolean>(false);
  const [carouselSlides, setCarouselSlides] = useState<CarouselSlide[]>(() => createDefaultXhsCarousel(DEFAULT_STATE));
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
  const [exportingBatch, setExportingBatch] = useState<boolean>(false);
  const [smartToneDark, setSmartToneDark] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const primaryInputRef = useRef<HTMLInputElement | null>(null);
  const beforeInputRef = useRef<HTMLInputElement | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const paletteInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const dragAnnRef = useRef<{ id: string; lastX: number; lastY: number } | null>(null);

  const isTauri = typeof window !== "undefined" && Boolean(window.__TAURI__?.core?.invoke);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Persist studio state & theme cleanly
  useEffect(() => {
    try {
      localStorage.setItem("snapstudio_state_v1", JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    saveBrandPresets(brandPresets);
  }, [brandPresets]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkUi) root.classList.add("dark");
    else root.classList.remove("dark");
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.content = darkUi ? "#0B0D12" : "#ECEFF4";
    }
    const iosStatusMeta = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (iosStatusMeta) {
      iosStatusMeta.content = darkUi ? "black-translucent" : "default";
    }
    try {
      localStorage.setItem("snapstudio_theme", darkUi ? "dark" : "light");
    } catch {
      // ignore
    }
  }, [darkUi]);

  const isCarouselActive = state.mode === "xhs" && carouselEnabled && carouselSlides.length > 0;
  const safeSlideIdx = Math.min(Math.max(0, activeSlideIdx), Math.max(0, carouselSlides.length - 1));
  const currentCarouselSlide = isCarouselActive ? carouselSlides[safeSlideIdx] : null;

  const activeStudioState = useMemo<StudioState>(() => {
    if (isCarouselActive && currentCarouselSlide) {
      return buildSlideStudioState(state, currentCarouselSlide, safeSlideIdx, carouselSlides.length);
    }
    return state;
  }, [isCarouselActive, currentCarouselSlide, state, safeSlideIdx, carouselSlides.length]);

  const activePrimaryImage = useMemo<CanvasImageSource | null>(() => {
    if (isCarouselActive && currentCarouselSlide) {
      if (currentCarouselSlide.image) return currentCarouselSlide.image;
      return safeSlideIdx === 0 ? primaryImg : null;
    }
    return primaryImg;
  }, [isCarouselActive, currentCarouselSlide, safeSlideIdx, primaryImg]);

  // Render live canvas on every state / image / selection / peek-original / wallpaper change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (peekOriginal) {
      renderOriginalPreviewCanvas(canvas, activeStudioState, activePrimaryImage, beforeImg);
    } else {
      renderStudioCanvas(canvas, activeStudioState, activePrimaryImage, beforeImg, 1, selectedAnnotationId, wallpaperImg);
    }
  }, [activeStudioState, activePrimaryImage, beforeImg, selectedAnnotationId, peekOriginal, wallpaperImg]);

  // Clear stale selection if annotation was removed
  useEffect(() => {
    if (selectedAnnotationId && !state.annotations.some((a) => a.id === selectedAnnotationId)) {
      setSelectedAnnotationId(null);
    }
  }, [state.annotations, selectedAnnotationId]);

  const updateStateField = useCallback(
    <K extends keyof StudioState>(key: K, value: StudioState[K]) => {
      if (
        isCarouselActive &&
        (key === "eyebrow" ||
          key === "headline" ||
          key === "highlightWord" ||
          key === "subtitle" ||
          key === "sampleId")
      ) {
        setCarouselSlides((prev) =>
          prev.map((slide, idx) =>
            idx === safeSlideIdx
              ? {
                  ...slide,
                  [key]: value,
                  ...(key === "sampleId" ? { image: null, imageName: "" } : {}),
                }
              : slide
          )
        );
        if (safeSlideIdx === 0) {
          setState((prev) => ({ ...prev, [key]: value }));
        }
        return;
      }
      setState((prev) => ({ ...prev, [key]: value }));
    },
    [isCarouselActive, safeSlideIdx]
  );

  const switchMode = useCallback(
    (mode: SceneMode) => {
      setTool("pointer");
      setState((prev) => {
        if (mode === "xhs") {
          return {
            ...prev,
            mode,
            aspect: "3:4",
            backdropId: prev.backdropId === "obsidian-titanium" ? "editorial-paper" : prev.backdropId,
            showHeader: true,
            eyebrow: "小红书爆款工具笔记 · 2026",
            headline: "告别土味 Demo，一键出片",
            highlightWord: "一键出片",
            highlightColor: "mint",
            subtitle: "拖拽截图即可套入高级画框 · 支持隐私马赛克与 2× 高清导出",
            padding: 64,
            frame: "macos",
          };
        }
        if (mode === "compare") {
          return {
            ...prev,
            mode,
            aspect: "16:9",
            showHeader: true,
            eyebrow: "BEFORE / AFTER · 视觉升级实拍",
            headline: "从毛坯网页到专业桌面产品",
            highlightWord: "专业桌面产品",
            highlightColor: "lemon",
            subtitle: "左右拖动中线即可直观对比改版前后的视觉质感",
            frame: "macos",
            tilt: "flat",
          };
        }
        if (mode === "duo") {
          return {
            ...prev,
            mode,
            aspect: "16:9",
            showHeader: true,
            eyebrow: "MULTI-DEVICE SHOWCASE · 2026",
            headline: "桌面与移动端，一套视觉全端呈现",
            highlightWord: "全端呈现",
            highlightColor: "mint",
            subtitle: "支持桌面+iPhone 灵动岛联动或双图并排对比，一键导出 2× 发布大片",
            frame: "macos",
            tilt: "flat",
            padding: 46,
          };
        }
        return {
          ...prev,
          mode: "single",
          aspect: prev.aspect === "3:4" ? "16:9" : prev.aspect,
          eyebrow: "PRODUCT SHOWCASE · 2026",
          headline: "让每一张产品截图，都像苹果发布会",
          highlightWord: "苹果发布会",
          highlightColor: "mint",
          subtitle: "Ctrl+V 粘贴即成片 · 零水印 2× 高清导出 · 专为独立开发者与创作者打造",
        };
      });
    },
    []
  );

  const handleFileImport = useCallback(
    async (file: File, target: "primary" | "before" | "wallpaper" = "primary") => {
      if (!file.type.startsWith("image/")) {
        showToast("请拖入 PNG / JPG / WebP 图片文件");
        return;
      }
      try {
        const img = await loadImageFromFile(file);
        if (target === "before") {
          setBeforeImg(img);
          setBeforeName(file.name);
          showToast(`已载入对比原图：${file.name}`);
        } else if (target === "wallpaper") {
          setWallpaperImg(img);
          setWallpaperName(file.name);
          setState((prev) => ({ ...prev, backdropKind: "wallpaper" }));
          showToast(`已应用自定义壁纸：${file.name}`);
        } else if (isCarouselActive) {
          setCarouselSlides((prev) =>
            prev.map((slide, idx) => (idx === safeSlideIdx ? { ...slide, image: img, imageName: file.name } : slide))
          );
          showToast(`已载入第 ${safeSlideIdx + 1} 页截图：${file.name}`);
        } else {
          setPrimaryImg(img);
          setPrimaryName(file.name);
          showToast(`已载入截图：${file.name} (${img.naturalWidth}×${img.naturalHeight})`);
        }
      } catch {
        showToast("图片解析失败，请换一张截图重试");
      }
    },
    [showToast, isCarouselActive, safeSlideIdx]
  );

  // Global paste handler
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            void handleFileImport(blob, "primary");
          }
          break;
        }
      }
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleFileImport]);

  useEffect(() => {
    if (paletteOpen) {
      window.setTimeout(() => paletteInputRef.current?.focus(), 20);
    }
  }, [paletteOpen]);

  const exportHighResCanvas = useCallback((): HTMLCanvasElement => {
    const out = document.createElement("canvas");
    renderStudioCanvas(out, activeStudioState, activePrimaryImage, beforeImg, exportScale, null, wallpaperImg);
    return out;
  }, [activeStudioState, activePrimaryImage, beforeImg, exportScale, wallpaperImg]);

  const handleToggleCarousel = useCallback(
    (next: boolean) => {
      setCarouselEnabled(next);
      if (next) {
        setActiveSlideIdx(0);
        setCarouselSlides((prev) =>
          prev.length >= 2
            ? prev.map((s, idx) =>
                idx === 0
                  ? {
                      ...s,
                      eyebrow: state.eyebrow,
                      headline: state.headline,
                      highlightWord: state.highlightWord,
                      subtitle: state.subtitle,
                      image: s.image || primaryImg,
                    }
                  : s
              )
            : createDefaultXhsCarousel(state)
        );
        showToast("已开启小红书 4 连发套图模式，切换下方页签逐页精修");
      } else {
        showToast("已切回单张小红书封面模式");
      }
    },
    [state, primaryImg, showToast]
  );

  const handleAddCarouselSlide = useCallback(() => {
    setCarouselSlides((prev) => {
      if (prev.length >= MAX_CAROUSEL_SLIDES) return prev;
      const added = createNewDetailSlide(prev.length + 1);
      setActiveSlideIdx(prev.length);
      return [...prev, added];
    });
    showToast("已新增一张统一样式详情页");
  }, [showToast]);

  const handleRemoveCarouselSlide = useCallback(
    (idx: number) => {
      setCarouselSlides((prev) => {
        if (prev.length <= 2 || idx === 0) return prev;
        const next = prev.filter((_, i) => i !== idx);
        setActiveSlideIdx((cur) => Math.min(cur, next.length - 1));
        return next;
      });
      showToast("已移除该详情页");
    },
    [showToast]
  );

  const handleSliceLongScreenshot = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        showToast("请上传长截图图片文件（PNG / JPG / WebP）");
        return;
      }
      try {
        const img = await loadImageFromFile(file);
        const detailCount = Math.max(2, carouselSlides.length - 1);
        const canvases = sliceImageToCanvases(img, detailCount);
        setCarouselSlides((prev) =>
          prev.map((slide, idx) => {
            if (idx === 0) return slide;
            const sliceCanvas = canvases[idx - 1];
            return sliceCanvas
              ? { ...slide, image: sliceCanvas, imageName: `${file.name} #${idx}` }
              : slide;
          })
        );
        setActiveSlideIdx(1);
        showToast(`长截图已智能切分为 ${detailCount} 张详情页切片并套入统一画框`);
      } catch {
        showToast("长截图解析失败，请更换图片重试");
      }
    },
    [carouselSlides.length, showToast]
  );

  const handleBatchExportCarousel = useCallback(async () => {
    if (exportingBatch || !isCarouselActive) return;
    setExportingBatch(true);
    try {
      const fmt = EXPORT_FORMAT_META[exportFormat];
      const quality = fmt.supportsQuality ? exportQuality / 100 : undefined;
      const stamp = new Date().toISOString().slice(0, 10);

      const rendered: Array<{ filename: string; blob: Blob }> = [];
      let totalBytes = 0;

      for (let i = 0; i < carouselSlides.length; i++) {
        const slide = carouselSlides[i];
        const slideState = buildSlideStudioState(state, slide, i, carouselSlides.length);
        const slideImg = slide.image ?? (i === 0 ? primaryImg : null);
        const out = document.createElement("canvas");
        renderStudioCanvas(out, slideState, slideImg, beforeImg, exportScale, null, wallpaperImg);
        const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, fmt.mime, quality));
        if (!blob) continue;
        totalBytes += blob.size;
        rendered.push({
          filename: formatCarouselSlideFilename(i, slide.role, exportFormat, stamp),
          blob,
        });
      }

      if (rendered.length === 0) {
        showToast("套图生成失败，请重试");
        return;
      }

      if (typeof window.showDirectoryPicker === "function") {
        try {
          const dir = await window.showDirectoryPicker({ mode: "readwrite" });
          for (const item of rendered) {
            const fh = await dir.getFileHandle(item.filename, { create: true });
            const writable = await fh.createWritable();
            await writable.write(item.blob);
            await writable.close();
          }
          showToast(`已批量保存 ${rendered.length} 张套图至「${dir.name || "所选目录"}」（共 ${formatBytes(totalBytes)}）`);
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
        }
      }

      for (let i = 0; i < rendered.length; i++) {
        const item = rendered[i];
        const objUrl = URL.createObjectURL(item.blob);
        const a = document.createElement("a");
        a.download = item.filename;
        a.href = objUrl;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(objUrl), 3000);
        if (i < rendered.length - 1) {
          await new Promise((r) => window.setTimeout(r, 150));
        }
      }
      showToast(`已批量导出 ${rendered.length} 张小红书套图（共 ${formatBytes(totalBytes)}）`);
    } finally {
      setExportingBatch(false);
    }
  }, [
    exportingBatch,
    isCarouselActive,
    exportFormat,
    exportQuality,
    carouselSlides,
    state,
    primaryImg,
    beforeImg,
    exportScale,
    wallpaperImg,
    showToast,
  ]);

  // Debounced live export file-size estimator (samples 1x preview canvas with zero UI jank)
  useEffect(() => {
    if (activeTab !== "layout") return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      const fmt = EXPORT_FORMAT_META[exportFormat];
      const q = fmt.supportsQuality ? exportQuality / 100 : undefined;
      canvas.toBlob(
        (blob) => {
          if (cancelled || !blob) return;
          setEstimatedBytes(estimateScaledExportBytes(blob.size, exportScale, exportFormat));
        },
        fmt.mime,
        q
      );
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeTab, state, primaryImg, beforeImg, exportFormat, exportQuality, exportScale]);

  const handleSaveImage = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      const out = exportHighResCanvas();
      const fmt = EXPORT_FORMAT_META[exportFormat];
      const quality = fmt.supportsQuality ? exportQuality / 100 : undefined;
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, fmt.mime, quality));
      if (!blob) {
        showToast("图片生成失败，请重试");
        return;
      }
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = formatExportFilename(state.mode, state.aspect, exportFormat, stamp);

      // Native OS "Save As" dialog (works cleanly on Windows Tauri WebView2 / Edge / Chrome)
      if (typeof window.showSaveFilePicker === "function") {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: filename,
            types: [{ description: fmt.pickerDesc, accept: { [fmt.mime]: fmt.acceptExts } }],
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          showToast(`已保存图片：${handle.name || filename}（${out.width}×${out.height} · ${formatBytes(blob.size)}）`);
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return; // User cancelled Save As dialog
          }
          // Fall through cleanly to Blob download if picker blocked
        }
      }

      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.download = filename;
      a.href = objUrl;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
      showToast(`已保存到「下载」文件夹：${filename}（${formatBytes(blob.size)}）`);
    } finally {
      setSaving(false);
    }
  }, [saving, exportHighResCanvas, exportFormat, exportQuality, state.mode, state.aspect, showToast]);

  const handleCopyPng = useCallback(async () => {
    const out = exportHighResCanvas();
    try {
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
      if (blob && navigator.clipboard && "ClipboardItem" in window) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setCopied(true);
        showToast("已复制高清图片，直接 Ctrl+V 可粘贴到微信/小红书");
        window.setTimeout(() => setCopied(false), 1800);
        return;
      }
      await handleSaveImage();
    } catch {
      await handleSaveImage();
    }
  }, [exportHighResCanvas, handleSaveImage, showToast]);

  // Sync real desktop version & run delayed silent update check on desktop launch
  useEffect(() => {
    const invoke = window.__TAURI__?.core?.invoke;
    if (!invoke) return;
    let cancelled = false;

    void invoke<string>("get_app_version")
      .then((ver) => {
        if (!cancelled && typeof ver === "string" && ver.trim()) {
          setAppVersion(ver.trim());
        }
      })
      .catch(() => {
        // fall back to bundled APP_VERSION
      });

    const timer = window.setTimeout(async () => {
      try {
        const info = await invoke<TauriUpdateCheckInfo>("check_app_update");
        if (cancelled || !info) return;
        if (info.current_version) {
          setAppVersion(info.current_version);
        }
        if (info.available && info.version) {
          setAvailableVersion(info.version);
          setUpdateState("available");
        }
      } catch {
        // silent on offline launch
      }
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isTauri]);

  const handleReset = useCallback(() => {
    setState(DEFAULT_STATE);
    setPrimaryImg(null);
    setBeforeImg(null);
    setWallpaperImg(null);
    setPrimaryName("");
    setBeforeName("");
    setWallpaperName("");
    setTool("pointer");
    showToast("已恢复默认工作室参数");
  }, [showToast]);

  const handleSmartAutoColor = useCallback(() => {
    const src = activePrimaryImage || createProceduralSample(activeStudioState.sampleId, "after");
    const palette = extractSmartPaletteFromImage(src);
    const useDark = smartToneDark;
    const picked = useDark ? palette.deepStudioHex : palette.airyLightHex;
    setState((prev) => ({
      ...prev,
      backdropKind: "solid",
      customSolidColor: picked,
      glowIntensity: Math.max(85, prev.glowIntensity),
    }));
    setSmartToneDark((d) => !d);
    showToast(`已按截图智能配色（${useDark ? "沉稳暗调" : "清雅浅雾"} ${picked}），再点可切明暗`);
  }, [activePrimaryImage, activeStudioState.sampleId, smartToneDark, showToast]);

  const handleSaveBrandPreset = useCallback(
    (name: string) => {
      try {
        const result = upsertBrandPreset(brandPresets, name, state);
        setBrandPresets(result.presets);
        showToast(result.updated ? `已更新品牌预设「${result.saved.name}」` : `已保存品牌预设「${result.saved.name}」`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "保存品牌预设失败");
      }
    },
    [brandPresets, state, showToast]
  );

  const handleApplyBrandPreset = useCallback(
    (preset: BrandPreset) => {
      setTool("pointer");
      setState((prev) => applyBrandPresetToState(prev, preset));
      showToast(`已应用品牌预设「${preset.name}」`);
    },
    [showToast]
  );

  const handleOverwriteBrandPreset = useCallback(
    (preset: BrandPreset) => {
      const result = upsertBrandPreset(brandPresets, preset.name, state);
      setBrandPresets(result.presets);
      showToast(`已用当前风格更新「${preset.name}」`);
    },
    [brandPresets, state, showToast]
  );

  const handleDeleteBrandPreset = useCallback(
    (preset: BrandPreset) => {
      setBrandPresets((prev) => prev.filter((item) => item.id !== preset.id));
      showToast(`已删除品牌预设「${preset.name}」`);
    },
    [showToast]
  );

  const handleExportBrandPresets = useCallback(async () => {
    if (brandPresets.length === 0) {
      showToast("暂无可导出的品牌预设");
      return;
    }
    const json = serializeBrandPresets(brandPresets);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = formatBrandPresetsExportFilename(stamp);

    if (typeof window.showSaveFilePicker === "function") {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: "SnapStudio 品牌预设 JSON", accept: { "application/json": [".json"] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        showToast(`已导出 ${brandPresets.length} 套品牌预设：${handle.name || filename}`);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.download = filename;
    a.href = objUrl;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    showToast(`已导出 ${brandPresets.length} 套品牌预设到「下载」文件夹`);
  }, [brandPresets, showToast]);

  const handleImportBrandPresets = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const res = parseAndMergeBrandPresets(text, brandPresets);
        setBrandPresets(res.merged);
        const parts: string[] = [];
        if (res.importedCount > 0) parts.push(`新增 ${res.importedCount} 套`);
        if (res.replacedCount > 0) parts.push(`更新 ${res.replacedCount} 套`);
        if (res.skippedCount > 0) parts.push(`跳过 ${res.skippedCount} 条无效项`);
        showToast(`品牌预设导入成功：${parts.join("，")}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "导入失败，请确认文件为有效 JSON");
      }
    },
    [brandPresets, showToast]
  );

  const handleOpenExternalUrl = useCallback(
    async (url: string) => {
      const invoke = window.__TAURI__?.core?.invoke;
      if (invoke) {
        try {
          await invoke("open_external_url", { url });
          return;
        } catch (err) {
          const msg = typeof err === "string" ? err : err instanceof Error ? err.message : "外部链接打开失败";
          showToast(`外链跳转失败：${msg}`);
          return;
        }
      }
      window.open(url, "_blank", "noopener,noreferrer");
    },
    [showToast]
  );

  const handleCheckUpdate = useCallback(async () => {
    setUpdateError("");
    const invoke = window.__TAURI__?.core?.invoke;
    if (invoke) {
      setUpdateState("checking");
      try {
        const info = await invoke<TauriUpdateCheckInfo>("check_app_update");
        if (info?.current_version) {
          setAppVersion(info.current_version);
        }
        if (info?.available && info.version) {
          setAvailableVersion(info.version);
          setUpdateState("available");
        } else {
          setAvailableVersion("");
          setUpdateState("latest");
        }
      } catch (err) {
        setUpdateState("error");
        setUpdateError(typeof err === "string" ? err : err instanceof Error ? err.message : "网络连接失败");
      }
      return;
    }

    // Web version: query GitHub Releases latest API honestly without faking desktop auto-update
    setUpdateState("checking");
    try {
      const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!resp.ok) {
        setUpdateState("idle");
        return;
      }
      const data = (await resp.json()) as { tag_name?: string };
      const latestVer = String(data?.tag_name || "").replace(/^v/i, "").trim();
      if (latestVer && compareSemver(latestVer, appVersion) > 0) {
        setAvailableVersion(latestVer);
        setUpdateState("available");
      } else {
        setAvailableVersion("");
        setUpdateState("latest");
      }
    } catch {
      // Offline or rate-limited on web: stay calm and show web status cleanly
      setUpdateState("idle");
    }
  }, [appVersion]);

  const handleOpenUpdateCenter = useCallback(() => {
    setUpdateCenterOpen(true);
    if (updateState === "idle" || updateState === "error") {
      void handleCheckUpdate();
    }
  }, [updateState, handleCheckUpdate]);

  const handleInstallUpdate = useCallback(async () => {
    const invoke = window.__TAURI__?.core?.invoke;
    if (!invoke) return;
    setUpdateState("downloading");
    setDownloadPercent(0);
    setUpdateError("");

    let unlisten: (() => void) | null = null;
    try {
      const listen = window.__TAURI__?.event?.listen;
      if (listen) {
        unlisten = await listen<TauriUpdateProgress>("updater://progress", (ev) => {
          const payload = ev?.payload;
          if (!payload) return;
          if (payload.finished) {
            setDownloadPercent(100);
          } else if (typeof payload.total === "number" && payload.total > 0) {
            const pct = Math.min(99, Math.max(0, Math.round((payload.downloaded / payload.total) * 100)));
            setDownloadPercent(pct);
          }
        });
      }
      await invoke("install_app_update");
      setDownloadPercent(100);
    } catch (err) {
      setUpdateState("error");
      setUpdateError(typeof err === "string" ? err : err instanceof Error ? err.message : "更新安装失败");
    } finally {
      if (unlisten) {
        try {
          unlisten();
        } catch {
          // ignore unlisten failure
        }
      }
    }
  }, []);

  // Interactive Canvas Pointer Logic (Compare Split Drag + Select/Move + Mosaic/Spotlight/Bezier Arrow/Step/Callout)
  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);

    if (tool === "blur" || tool === "spotlight" || tool === "arrow") {
      setSelectedAnnotationId(null);
      setDraftRect({ startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y });
      return;
    }

    if (tool === "step") {
      const nextNum = getNextStepNumber(state.annotations);
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const badge: BlurSpot = {
        id,
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
        kind: "step",
        color: annotationColor,
        stepNumber: nextNum,
      };
      setState((prev) => ({ ...prev, annotations: [...prev.annotations, badge] }));
      setSelectedAnnotationId(id);
      showToast(`已放置序号圆标 #${nextNum}`);
      return;
    }

    if (tool === "callout") {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const bubble: BlurSpot = {
        id,
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
        kind: "callout",
        color: annotationColor,
        text: "核心亮点",
      };
      setState((prev) => ({ ...prev, annotations: [...prev.annotations, bubble] }));
      setSelectedAnnotationId(id);
      showToast("已添加文字气泡，可在下方直接修改文案");
      return;
    }

    // Pointer / select mode: hit-test existing annotations first for selection & drag-move
    const spec = getAspectSpec(state.aspect);
    const hit = findTopmostAnnotationAt(state.annotations, pt.x, pt.y, spec.width, spec.height);
    if (hit) {
      setSelectedAnnotationId(hit.id);
      dragAnnRef.current = { id: hit.id, lastX: pt.x, lastY: pt.y };
      return;
    }

    setSelectedAnnotationId(null);
    if (state.mode === "compare") {
      setIsDraggingSplit(true);
      updateStateField("compareSplit", Math.round(Math.min(88, Math.max(12, pt.x * 100))));
    }
  };

  const onCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e);
    if (draftRect) {
      setDraftRect((prev) => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null));
      return;
    }
    if (dragAnnRef.current) {
      const { id, lastX, lastY } = dragAnnRef.current;
      const dx = pt.x - lastX;
      const dy = pt.y - lastY;
      dragAnnRef.current = { id, lastX: pt.x, lastY: pt.y };
      if (Math.abs(dx) > 1e-5 || Math.abs(dy) > 1e-5) {
        setState((prev) => ({
          ...prev,
          annotations: prev.annotations.map((ann) => (ann.id === id ? moveAnnotationByDelta(ann, dx, dy) : ann)),
        }));
      }
      return;
    }
    if (isDraggingSplit && state.mode === "compare") {
      updateStateField("compareSplit", Math.round(Math.min(88, Math.max(12, pt.x * 100))));
    }
  };

  const onCanvasPointerUp = () => {
    if (draftRect && (tool === "blur" || tool === "spotlight")) {
      const x = Math.min(draftRect.startX, draftRect.curX);
      const y = Math.min(draftRect.startY, draftRect.curY);
      const w = Math.abs(draftRect.curX - draftRect.startX);
      const h = Math.abs(draftRect.curY - draftRect.startY);
      if (w > 0.015 && h > 0.015) {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const spot: BlurSpot = {
          id,
          x,
          y,
          w,
          h,
          kind: tool,
          color: tool === "spotlight" ? annotationColor : undefined,
        };
        setState((prev) => ({ ...prev, annotations: [...prev.annotations, spot] }));
        setSelectedAnnotationId(id);
        showToast(tool === "blur" ? "已添加隐私马赛克区域" : "已添加聚光标注框");
      }
      setDraftRect(null);
    } else if (draftRect && tool === "arrow") {
      const dist = Math.hypot(draftRect.curX - draftRect.startX, draftRect.curY - draftRect.startY);
      if (dist > 0.025) {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const arrowAnn: BlurSpot = {
          id,
          x: draftRect.startX,
          y: draftRect.startY,
          x2: draftRect.curX,
          y2: draftRect.curY,
          w: 0,
          h: 0,
          kind: "arrow",
          color: annotationColor,
        };
        setState((prev) => ({ ...prev, annotations: [...prev.annotations, arrowAnn] }));
        setSelectedAnnotationId(id);
        showToast("已添加贝塞尔箭头标注");
      }
      setDraftRect(null);
    }
    dragAnnRef.current = null;
    setIsDraggingSplit(false);
  };

  const selectedAnnotation = useMemo(
    () => state.annotations.find((a) => a.id === selectedAnnotationId) || null,
    [state.annotations, selectedAnnotationId]
  );

  const updateSelectedAnnotation = useCallback(
    (patch: Partial<BlurSpot>) => {
      if (!selectedAnnotationId) return;
      setState((prev) => ({
        ...prev,
        annotations: prev.annotations.map((ann) => (ann.id === selectedAnnotationId ? { ...ann, ...patch } : ann)),
      }));
    },
    [selectedAnnotationId]
  );

  const deleteSelectedAnnotation = useCallback(() => {
    if (!selectedAnnotationId) return;
    setState((prev) => ({
      ...prev,
      annotations: deleteAnnotationById(prev.annotations, selectedAnnotationId),
    }));
    setSelectedAnnotationId(null);
    showToast("已删除选中标注");
  }, [selectedAnnotationId, showToast]);

  const undoAnnotation = useCallback(() => {
    setState((prev) => {
      if (prev.annotations.length === 0) return prev;
      const last = prev.annotations[prev.annotations.length - 1];
      setRedoAnnotations((stack) => [...stack.slice(-19), last]);
      return { ...prev, annotations: prev.annotations.slice(0, -1) };
    });
  }, []);

  const redoAnnotation = useCallback(() => {
    setRedoAnnotations((stack) => {
      if (stack.length === 0) return stack;
      const restored = stack[stack.length - 1];
      setState((prev) => ({ ...prev, annotations: [...prev.annotations, restored] }));
      setSelectedAnnotationId(restored.id);
      return stack.slice(0, -1);
    });
  }, []);

  const clearAnnotations = useCallback(() => {
    setState((prev) => ({ ...prev, annotations: [] }));
    setRedoAnnotations([]);
    setSelectedAnnotationId(null);
    showToast("已清空全部画布标注");
  }, [showToast]);

  // Global keyboard shortcuts (Ctrl+K / Ctrl+S / Ctrl+C / Ctrl+Z / Ctrl+Shift+Z / Delete / Hold Space peek)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const sel = window.getSelection?.()?.toString() || "";
      const action = resolveGlobalShortcut(e, {
        isEditingText: isEditableElement(document.activeElement),
        hasTextSelection: sel.trim().length > 0,
        hasModalOpen: paletteOpen || updateCenterOpen,
        hasSelectedAnnotation: Boolean(selectedAnnotationId),
      });
      if (!action) return;

      if (action === "toggle-palette") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        setPaletteQuery("");
        setPaletteIdx(0);
      } else if (action === "escape") {
        setPaletteOpen(false);
        setSelectedAnnotationId(null);
        setPeekOriginal(false);
        setTool("pointer");
      } else if (action === "save") {
        e.preventDefault();
        void handleSaveImage();
      } else if (action === "copy-image") {
        e.preventDefault();
        void handleCopyPng();
      } else if (action === "undo-annotation") {
        if (state.annotations.length > 0) {
          e.preventDefault();
          undoAnnotation();
          showToast("已撤销上一步画布标注 (Ctrl+Z)");
        }
      } else if (action === "redo-annotation") {
        if (redoAnnotations.length > 0) {
          e.preventDefault();
          redoAnnotation();
          showToast("已恢复画布标注");
        }
      } else if (action === "delete-annotation") {
        e.preventDefault();
        deleteSelectedAnnotation();
      } else if (action === "peek-original") {
        e.preventDefault();
        if (!e.repeat) {
          setPeekOriginal(true);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.key === " ") {
        setPeekOriginal(false);
      }
    };

    const onBlur = () => setPeekOriginal(false);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [
    paletteOpen,
    updateCenterOpen,
    selectedAnnotationId,
    handleSaveImage,
    handleCopyPng,
    state.annotations.length,
    redoAnnotations.length,
    undoAnnotation,
    redoAnnotation,
    deleteSelectedAnnotation,
    showToast,
  ]);

  const exportDims = useMemo(() => computeExportDimensions(state, exportScale), [state, exportScale]);
  const activeBackdrop = useMemo(() => getBackdropPreset(state.backdropId), [state.backdropId]);

  const paletteActions = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = [
      { id: "exp-png", group: "常用动作", label: "保存高清成品图（弹出另存为）", hint: `${exportDims.width}×${exportDims.height}`, run: () => void handleSaveImage() },
      { id: "copy-png", group: "常用动作", label: "复制高清图到剪贴板", hint: "直接粘贴到小红书/微信", run: () => void handleCopyPng() },
      { id: "save-brand-preset", group: "品牌预设", label: "保存当前风格为我的品牌预设", hint: "背景/画框/字体/留白", run: () => setPresetComposerOpen(true) },
      { id: "smart-color", group: "精选背景", label: "按当前截图智能一键吸色配色", hint: "浅雾 / 暗调切换", run: handleSmartAutoColor },
      { id: "frame-iphone", group: "画框形态", label: "切换到「iPhone 灵动岛样机」画框", run: () => updateStateField("frame", "iphone") },
      { id: "mode-single", group: "创作场景", label: "切换到「光影画框」16:9 演示模式", run: () => switchMode("single") },
      { id: "mode-xhs", group: "创作场景", label: "切换到「小红书 3:4 爆款封面」模式", run: () => switchMode("xhs") },
      { id: "mode-compare", group: "创作场景", label: "切换到「Before / After 前后对比」模式", run: () => switchMode("compare") },
      { id: "mode-duo", group: "创作场景", label: "切换到「双图联动拼图」桌面+手机模式", run: () => switchMode("duo") },
      { id: "toggle-theme", group: "工作台", label: darkUi ? "切换到日间清雅主题" : "切换到暗夜极客主题", run: () => setDarkUi((d) => !d) },
      { id: "tool-blur", group: "标注工具", label: "启用「隐私马赛克」涂抹工具", run: () => setTool("blur") },
      { id: "tool-spot", group: "标注工具", label: "启用「聚光高亮框」标注工具", run: () => setTool("spotlight") },
      { id: "tool-arrow", group: "标注工具", label: "启用「贝塞尔箭头」标注工具", run: () => setTool("arrow") },
      { id: "tool-step", group: "标注工具", label: "启用「序号圆标 ①②③」标注工具", run: () => setTool("step") },
      { id: "tool-callout", group: "标注工具", label: "启用「文字气泡」标注工具", run: () => setTool("callout") },
      { id: "reset-all", group: "工作台", label: "重置所有工作室参数", run: handleReset },
    ];
    for (const preset of brandPresets) {
      list.push({
        id: `brand-${preset.id}`,
        group: "品牌预设",
        label: `应用品牌预设：${preset.name}`,
        hint: `${preset.style.aspect} · ${HEADLINE_FONTS[preset.style.headlineFont]?.shortLabel || "衬线"}`,
        run: () => handleApplyBrandPreset(preset),
      });
    }
    for (const bp of BACKDROPS) {
      list.push({
        id: `bp-${bp.id}`,
        group: "精选背景",
        label: `应用背景：${bp.name}`,
        hint: bp.isDark ? "深色" : "浅色",
        run: () => updateStateField("backdropId", bp.id),
      });
    }
    return list;
  }, [exportDims, handleSaveImage, handleCopyPng, handleSmartAutoColor, switchMode, darkUi, handleReset, brandPresets, handleApplyBrandPreset, updateStateField]);

  const filteredActions = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return paletteActions.slice(0, 12);
    return paletteActions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q) || (a.hint || "").toLowerCase().includes(q)
    );
  }, [paletteActions, paletteQuery]);

  const draftBoxStyle = useMemo(() => {
    if (!draftRect || (tool !== "blur" && tool !== "spotlight")) return null;
    const left = Math.min(draftRect.startX, draftRect.curX) * 100;
    const top = Math.min(draftRect.startY, draftRect.curY) * 100;
    const width = Math.abs(draftRect.curX - draftRect.startX) * 100;
    const height = Math.abs(draftRect.curY - draftRect.startY) * 100;
    return { left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` };
  }, [draftRect, tool]);

  const draftArrowSvg = useMemo(() => {
    if (!draftRect || tool !== "arrow") return null;
    const x1 = draftRect.startX * 100;
    const y1 = draftRect.startY * 100;
    const x2 = draftRect.curX * 100;
    const y2 = draftRect.curY * 100;
    const cp = computeBezierArrowControlPoint(x1, y1, x2, y2);
    return {
      d: `M ${x1} ${y1} Q ${cp.x} ${cp.y} ${x2} ${y2}`,
      stroke: ANNOTATION_COLORS[annotationColor].stroke,
    };
  }, [draftRect, tool, annotationColor]);

  return (
    <div
      className="h-screen h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#ECEFF4] dark:bg-[#0B0D12] text-slate-900 dark:text-slate-100 select-none transition-colors duration-200 safe-top"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void handleFileImport(file, "primary");
      }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={primaryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileImport(f, "primary");
          e.target.value = "";
        }}
      />
      <input
        ref={beforeInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileImport(f, "before");
          e.target.value = "";
        }}
      />
      <input
        ref={wallpaperInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileImport(f, "wallpaper");
          e.target.value = "";
        }}
      />

      {/* Top Airy Frame Strip (Tauri Frameless Drag Region + Quick Actions) */}
      <header
        data-tauri-drag-region
        className="h-11 shrink-0 px-3.5 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0" data-tauri-drag-region>
          <div className="h-6 w-6 rounded-lg bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950 flex items-center justify-center shadow-xs shrink-0">
            <Camera className="w-3.5 h-3.5" />
          </div>
          <span className="font-semibold text-[13.5px] tracking-tight text-slate-900 dark:text-white truncate">
            SnapStudio
          </span>
          <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10.5px] font-medium bg-white/80 dark:bg-white/10 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-white/10">
            光影画框 · v{appVersion}
          </span>
        </div>

        {/* Center Command Trigger Pill */}
        <button
          type="button"
          onClick={() => {
            setPaletteOpen(true);
            setPaletteQuery("");
            setPaletteIdx(0);
          }}
          className="hidden md:flex items-center gap-2 h-7 px-3 rounded-full bg-white/75 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 text-[12px] text-slate-500 dark:text-slate-400 transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <span>搜索预设、切换场景或导出...</span>
          <kbd className="ml-2 px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300">
            Ctrl K
          </kbd>
        </button>

        {/* Right Theme + DBX-style Cloud Update Center Icon + Frameless Window Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleOpenUpdateCenter}
            aria-label="打开更新中心"
            title={updateState === "available" ? `发现新版本 v${availableVersion}，点击打开更新中心` : `更新中心 (v${appVersion})`}
            className="relative h-7 px-2 rounded-full flex items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <CloudDownload className="w-4 h-4" />
            {updateState === "available" && (
              <>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  v{availableVersion}
                </span>
                <span
                  data-testid="update-available-dot"
                  className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-[#ECEFF4] dark:ring-[#0B0D12]"
                />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setDarkUi((d) => !d)}
            aria-label="切换明暗主题"
            className="h-7 w-7 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            {darkUi ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {isTauri && window.__TAURI__?.window?.getCurrentWindow && (
            <div className="flex items-center ml-1 pl-1.5 border-l border-slate-300/70 dark:border-white/10">
              <button
                type="button"
                aria-label="最小化"
                onClick={() => void window.__TAURI__?.window?.getCurrentWindow()?.minimize()}
                className="h-7 w-7 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-200/80 dark:hover:bg-white/10 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="最大化"
                onClick={() => void window.__TAURI__?.window?.getCurrentWindow()?.toggleMaximize()}
                className="h-7 w-7 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-200/80 dark:hover:bg-white/10 cursor-pointer"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                aria-label="关闭窗口"
                onClick={() => void window.__TAURI__?.window?.getCurrentWindow()?.close()}
                className="h-7 w-7 rounded-md flex items-center justify-center text-slate-500 hover:bg-rose-500 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main 3-Column OpenDesign Studio Shell */}
      <div className="flex-1 min-h-0 safe-shell-x safe-shell-bottom flex flex-col lg:flex-row gap-3 overflow-y-auto lg:overflow-hidden">
        {/* Left Navigation & Asset Rail */}
        <aside className="w-full lg:w-[224px] shrink-0 flex flex-col gap-3 lg:min-h-0 lg:overflow-hidden">
          {/* Upload / Paste Card */}
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => primaryInputRef.current?.click()}
              className="w-full h-10 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 text-[13px] font-medium flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{primaryName ? "更换当前截图" : "上传 / Ctrl+V 粘贴"}</span>
            </button>

            {(state.mode === "compare" || state.mode === "duo") && (
              <button
                type="button"
                onClick={() => beforeInputRef.current?.click()}
                className="w-full h-8 px-3 rounded-xl bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 text-[12px] font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                <span className="truncate">
                  {beforeName
                    ? `${state.mode === "duo" ? "副图" : "原图"}：${beforeName}`
                    : state.mode === "duo"
                      ? "上传右侧副图 / 手机图"
                      : "上传对比原图 (Before)"}
                </span>
              </button>
            )}
          </div>

          {/* Scene Mode Switcher (Compact 2x2 Grid) */}
          <div className="flex flex-col gap-1.5 shrink-0">
            <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              创作场景
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: "single", label: "光影画框", desc: "16:9 发布会", icon: Sparkles },
                  { id: "xhs", label: "小红书封面", desc: "3:4 套图连发", icon: LayoutGrid },
                  { id: "compare", label: "前后对比", desc: "左右拉链对比", icon: SplitSquareHorizontal },
                  { id: "duo", label: "双图拼图", desc: "桌面+手机联动", icon: Columns2 },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = state.mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchMode(item.id)}
                    className={`p-2 rounded-xl flex flex-col gap-1 text-left transition-all cursor-pointer ${
                      active
                        ? "bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-xs ring-1 ring-emerald-500/70"
                        : "bg-white/50 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-white/[0.07] ring-1 ring-slate-200/70 dark:ring-white/10"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-5 w-5 rounded-md flex items-center justify-center shrink-0 ${
                          active
                            ? "bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-200/60 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                      </span>
                      <span className="text-[12px] font-semibold leading-tight truncate">{item.label}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">{item.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* My Brand Presets Library */}
          <BrandPresetPanel
            presets={brandPresets}
            currentState={state}
            composerOpen={presetComposerOpen}
            onComposerOpenChange={setPresetComposerOpen}
            onSavePreset={handleSaveBrandPreset}
            onApplyPreset={handleApplyBrandPreset}
            onOverwritePreset={handleOverwriteBrandPreset}
            onDeletePreset={handleDeleteBrandPreset}
            onExportJson={() => void handleExportBrandPresets()}
            onImportFile={(file) => void handleImportBrandPresets(file)}
          />

          {/* Instant Built-in Showcase Samples */}
          <div className="hidden lg:flex flex-col gap-1.5 shrink-0">
            <div className="px-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                内置样片
              </span>
              {primaryImg && (
                <button
                  type="button"
                  onClick={() => {
                    setPrimaryImg(null);
                    setPrimaryName("");
                  }}
                  className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  切回样片
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SAMPLE_OPTIONS.map((smp) => {
                const active = !primaryImg && state.sampleId === smp.id;
                return (
                  <button
                    key={smp.id}
                    type="button"
                    onClick={() => {
                      setPrimaryImg(null);
                      setPrimaryName("");
                      updateStateField("sampleId", smp.id);
                    }}
                    className={`px-2.5 py-2 rounded-xl text-left border transition-all cursor-pointer ${
                      active
                        ? "bg-white dark:bg-white/10 border-emerald-500/70 text-slate-900 dark:text-white shadow-xs"
                        : "bg-white/50 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-white/[0.07]"
                    }`}
                  >
                    <span className="block text-[10px] font-mono text-slate-400">{smp.tag}</span>
                    <span className="block text-[12px] font-medium truncate mt-0.5">{smp.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Utility Footer */}
          <div className="hidden lg:flex mt-auto pt-2 border-t border-slate-200/80 dark:border-white/10 items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setPaletteOpen(true);
                setPaletteQuery("");
              }}
              className="flex-1 h-8 px-2.5 rounded-lg bg-white/70 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/10 text-[12px] text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1.5 border border-slate-200/70 dark:border-white/10 cursor-pointer"
            >
              <Command className="w-3.5 h-3.5" />
              <span>快捷命令</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="恢复默认"
              className="h-8 w-8 rounded-lg bg-white/70 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 flex items-center justify-center border border-slate-200/70 dark:border-white/10 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>

        {/* Center Floating Pure-White OpenDesign Studio Stage */}
        <main className="flex-1 min-w-0 min-h-[420px] lg:min-h-0 rounded-[20px] bg-white dark:bg-[#12151E] border border-slate-200/80 dark:border-white/[0.08] shadow-[0_8px_32px_rgba(15,23,42,0.05)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden relative">
          {/* Stage Top Action Bar */}
          <div className="min-h-12 px-2.5 py-1.5 border-b border-slate-100 dark:border-white/[0.07] flex flex-wrap lg:flex-nowrap items-center justify-between gap-1.5 shrink-0">
            {/* Aspect Ratio Segmented Control */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] shrink-0">
              {ASPECT_SPECS.map((spec) => {
                const active = state.aspect === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => updateStateField("aspect", spec.id)}
                    className={`px-2 py-1 rounded-lg text-[11.5px] font-medium transition-all cursor-pointer ${
                      active
                        ? "bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    {spec.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Canvas Interactive Tools (Select / Mosaic / Spotlight / Bezier Arrow / Step Badge / Callout Bubble) */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] shrink-0">
              {(
                [
                  { id: "pointer", label: state.mode === "compare" ? "对比" : "选择", title: "选择 / 拖动已添加标注（或拖动前后对比线）", icon: MousePointer2 },
                  { id: "blur", label: "马赛克", title: "隐私马赛克：拖动画框永久像素脱敏", icon: EyeOff },
                  { id: "spotlight", label: "高亮框", title: "聚光高亮框：框选重点区域", icon: Focus },
                  { id: "arrow", label: "箭头", title: "贝塞尔箭头：拖动起终点画出弧线箭头", icon: ArrowUpRight },
                  { id: "step", label: "序号", title: "序号圆标 ①②③：点击画布按序标号", icon: CircleDot },
                  { id: "callout", label: "气泡", title: "文字气泡：点击放置并直接编辑说明文案", icon: MessageSquareText },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = tool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    title={t.title}
                    aria-label={t.label}
                    onClick={() => setTool(t.id)}
                    className={`px-1.5 py-1 rounded-lg text-[11.5px] font-medium flex items-center gap-1 transition-all cursor-pointer ${
                      active
                        ? "bg-white dark:bg-white/15 text-emerald-700 dark:text-emerald-300 shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {active && <span className="hidden 2xl:inline whitespace-nowrap">{t.label}</span>}
                  </button>
                );
              })}

              {(tool === "spotlight" || tool === "arrow" || tool === "step" || tool === "callout") && (
                <div className="flex items-center gap-1 pl-1.5 ml-0.5 pr-1 border-l border-slate-200 dark:border-white/10">
                  {(Object.keys(ANNOTATION_COLORS) as AnnotationColorId[]).map((cid) => (
                    <button
                      key={cid}
                      type="button"
                      title={`标注颜色：${ANNOTATION_COLORS[cid].label}`}
                      aria-label={`标注颜色 ${ANNOTATION_COLORS[cid].label}`}
                      onClick={() => setAnnotationColor(cid)}
                      style={{ backgroundColor: ANNOTATION_COLORS[cid].fill }}
                      className={`h-3.5 w-3.5 rounded-full cursor-pointer transition-transform ${
                        annotationColor === cid
                          ? "ring-2 ring-slate-900 dark:ring-white ring-offset-1 ring-offset-slate-100 dark:ring-offset-[#12151E] scale-110"
                          : "opacity-70 hover:opacity-100"
                      }`}
                    />
                  ))}
                </div>
              )}

              {state.annotations.length > 0 && (
                <div className="flex items-center pl-1 ml-0.5 border-l border-slate-200 dark:border-white/10">
                  <button
                    type="button"
                    onClick={undoAnnotation}
                    title="撤销上一个标注"
                    aria-label="撤销上一个标注"
                    className="p-1 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={clearAnnotations}
                    title="清空全部标注"
                    aria-label="清空全部标注"
                    className="p-1 rounded-md text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Primary Copy & Save Image Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="hidden 2xl:inline-block text-[11.5px] font-mono tabular-nums text-slate-400 dark:text-slate-500 mr-1">
                {exportDims.width} × {exportDims.height}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyPng()}
                title="复制成品图片到剪贴板，可直接粘贴到微信或小红书"
                className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.08] hover:bg-slate-200/80 dark:hover:bg-white/15 text-slate-700 dark:text-slate-100 text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "已复制" : "复制图片"}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveImage()}
                title="将当前精修好的成品图保存到电脑文件夹"
                className="h-8 px-3 rounded-xl bg-slate-900 dark:bg-emerald-500 hover:bg-slate-800 dark:hover:bg-emerald-400 disabled:opacity-60 text-white dark:text-slate-950 text-[12px] font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {saving
                    ? "保存中..."
                    : (QUALITY_PRESETS.find((q) => q.scale === exportScale)?.buttonLabel || "保存高清图")}
                </span>
              </button>
            </div>
          </div>

          {/* Interactive HiDPI Canvas Viewport */}
          <div className="flex-1 min-h-0 p-4 sm:p-6 flex items-center justify-center bg-[radial-gradient(#CBD5E1_1px,transparent_1px)] dark:bg-[radial-gradient(rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:18px_18px] relative overflow-hidden">
            <div className="relative max-w-full max-h-full flex items-center justify-center">
              <canvas
                ref={canvasRef}
                onPointerDown={onCanvasPointerDown}
                onPointerMove={onCanvasPointerMove}
                onPointerUp={onCanvasPointerUp}
                onPointerCancel={onCanvasPointerUp}
                style={{
                  cursor:
                    tool !== "pointer"
                      ? "crosshair"
                      : state.mode === "compare"
                        ? "ew-resize"
                        : "default",
                }}
                className={`max-w-full w-auto h-auto rounded-xl shadow-[0_14px_48px_rgba(15,23,42,0.14)] dark:shadow-[0_18px_60px_rgba(0,0,0,0.65)] ring-1 ring-slate-900/5 dark:ring-white/10 block touch-none ${
                  isCarouselActive
                    ? "max-h-[320px] lg:max-h-[calc(100vh-268px)]"
                    : "max-h-[360px] lg:max-h-[calc(100vh-188px)]"
                }`}
              />
              {draftBoxStyle && (
                <div
                  style={draftBoxStyle}
                  className={`absolute pointer-events-none rounded-md border-2 ${
                    tool === "blur"
                      ? "border-slate-900/70 bg-slate-900/20 backdrop-blur-[2px]"
                      : annotationColor === "rose"
                        ? "border-rose-500 bg-rose-500/15"
                        : annotationColor === "slate"
                          ? "border-slate-900 bg-slate-900/15"
                          : "border-emerald-500 bg-emerald-500/15"
                  }`}
                />
              )}
              {draftArrowSvg && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <path
                    d={draftArrowSvg.d}
                    fill="none"
                    stroke={draftArrowSvg.stroke}
                    strokeWidth="0.9"
                    strokeDasharray="2 1.4"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              {peekOriginal && (
                <div
                  data-testid="peek-original-badge"
                  className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-slate-900/85 text-white text-[11px] font-medium shadow-md backdrop-blur-xs pointer-events-none"
                >
                  原图闪看 · 松开 Space 恢复
                </div>
              )}
            </div>

            {/* Drag-and-Drop Overlay */}
            {isDraggingFile && (
              <div className="absolute inset-3 rounded-2xl border-2 border-dashed border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/85 backdrop-blur-xs flex flex-col items-center justify-center gap-2 z-20">
                <Upload className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                <div className="text-[15px] font-semibold text-emerald-900 dark:text-emerald-100">
                  松开鼠标，立即将截图装入光影画框
                </div>
              </div>
            )}

            {/* Floating Selected Annotation Micro-Inspector (Edit Callout / Step / Color / Delete) */}
            {selectedAnnotation && (
              <div
                data-testid="selected-annotation-bar"
                className="absolute bottom-3.5 left-1/2 -translate-x-1/2 max-w-[92%] px-2.5 py-1.5 rounded-full bg-white/95 dark:bg-[#161B26]/95 border border-slate-200/90 dark:border-white/15 shadow-lg backdrop-blur-md flex items-center gap-2 z-30"
              >
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap pl-1">
                  {selectedAnnotation.kind === "blur"
                    ? "隐私马赛克"
                    : selectedAnnotation.kind === "spotlight"
                      ? "聚光高亮框"
                      : selectedAnnotation.kind === "arrow"
                        ? "贝塞尔箭头"
                        : selectedAnnotation.kind === "step"
                          ? "序号圆标"
                          : "文字气泡"}
                </span>

                {selectedAnnotation.kind === "callout" && (
                  <input
                    type="text"
                    maxLength={28}
                    aria-label="气泡文字内容"
                    value={selectedAnnotation.text ?? ""}
                    onChange={(e) => updateSelectedAnnotation({ text: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    }}
                    placeholder="输入气泡说明文字"
                    className="w-32 sm:w-44 h-6 px-2 rounded-full bg-slate-100 dark:bg-white/10 text-[12px] text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                )}

                {selectedAnnotation.kind === "step" && (
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-white/10 rounded-full px-1 py-0.5">
                    <button
                      type="button"
                      aria-label="减小序号"
                      onClick={() =>
                        updateSelectedAnnotation({
                          stepNumber: Math.max(1, (selectedAnnotation.stepNumber ?? 1) - 1),
                        })
                      }
                      className="h-5 w-5 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-white dark:hover:bg-white/15 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-4 text-center text-[11.5px] font-mono font-bold text-slate-800 dark:text-white">
                      {selectedAnnotation.stepNumber ?? 1}
                    </span>
                    <button
                      type="button"
                      aria-label="增大序号"
                      onClick={() =>
                        updateSelectedAnnotation({
                          stepNumber: Math.min(99, (selectedAnnotation.stepNumber ?? 1) + 1),
                        })
                      }
                      className="h-5 w-5 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-white dark:hover:bg-white/15 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {selectedAnnotation.kind !== "blur" && (
                  <div className="flex items-center gap-1 pl-1.5 border-l border-slate-200 dark:border-white/10">
                    {(Object.keys(ANNOTATION_COLORS) as AnnotationColorId[]).map((cid) => {
                      const activeColor = resolveAnnotationColor(selectedAnnotation) === cid;
                      return (
                        <button
                          key={cid}
                          type="button"
                          title={ANNOTATION_COLORS[cid].label}
                          aria-label={`改为${ANNOTATION_COLORS[cid].label}`}
                          onClick={() => {
                            updateSelectedAnnotation({ color: cid });
                            setAnnotationColor(cid);
                          }}
                          style={{ backgroundColor: ANNOTATION_COLORS[cid].fill }}
                          className={`h-4 w-4 rounded-full cursor-pointer transition-transform ${
                            activeColor
                              ? "ring-2 ring-slate-900 dark:ring-white ring-offset-1 ring-offset-white dark:ring-offset-[#161B26] scale-110"
                              : "opacity-75 hover:opacity-100"
                          }`}
                        />
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={deleteSelectedAnnotation}
                  title="删除当前选中标注 (Delete)"
                  aria-label="删除选中标注"
                  className="h-6 px-2 rounded-full bg-rose-50 dark:bg-rose-500/20 hover:bg-rose-500 hover:text-white text-rose-600 dark:text-rose-300 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>删除</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedAnnotationId(null)}
                  aria-label="取消选中标注"
                  className="h-6 w-6 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Floating Toast Pill */}
            {toast && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-slate-900/92 dark:bg-white text-white dark:text-slate-950 text-[12px] font-medium shadow-lg flex items-center gap-1.5 z-30 transition-all ${
                  selectedAnnotation ? "bottom-14" : "bottom-4"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
                <span>{toast}</span>
              </div>
            )}
          </div>

          {/* Xiaohongshu Multi-Slide Carousel Bar (shown in XHS 3:4 mode) */}
          {state.mode === "xhs" && (
            <XhsCarouselBar
              enabled={carouselEnabled}
              slides={carouselSlides}
              activeIndex={safeSlideIdx}
              exportingBatch={exportingBatch}
              onToggleEnabled={handleToggleCarousel}
              onSelectSlide={setActiveSlideIdx}
              onAddSlide={handleAddCarouselSlide}
              onRemoveSlide={handleRemoveCarouselSlide}
              onSliceLongImage={(file) => void handleSliceLongScreenshot(file)}
              onBatchExport={() => void handleBatchExportCarousel()}
            />
          )}

          {/* Stage Subtle Footer Info Bar */}
          <div className="h-8 px-4 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
            <div className="truncate">
              {tool === "blur"
                ? "马赛克模式：在画布上按住拖动，涂抹邮箱、Token 或敏感数据"
                : tool === "spotlight"
                  ? "聚光模式：在画布上框选要强调的功能区域"
                  : tool === "arrow"
                    ? "贝塞尔箭头：在画布上按住拖动起终点，松手生成弧线箭头"
                    : tool === "step"
                      ? "序号圆标：单击画布按 ① ② ③ 顺序放置步骤标记"
                      : tool === "callout"
                        ? "文字气泡：单击画布放置说明气泡，选中后可直接在下方改字"
                        : selectedAnnotation
                          ? "已选中标注：可按住拖动微调位置，或按 Delete 键删除"
                          : state.mode === "compare"
                            ? "前后对比模式：直接在画布上左右拖动即可调节对比分割线"
                            : "提示：Ctrl+V 粘贴 · Ctrl+S 保存 · Ctrl+C 复制 · 按住 Space 闪看原图"}
            </div>
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <span>
                背景：
                {state.backdropKind === "solid"
                  ? `纯色 ${state.customSolidColor}`
                  : state.backdropKind === "wallpaper" && wallpaperImg
                    ? wallpaperName || "自定义壁纸"
                    : activeBackdrop.name}
              </span>
              <span>·</span>
              <span>零上传纯本地渲染</span>
            </div>
          </div>
        </main>

        {/* Right Precision Inspector */}
        <aside className="w-full lg:w-[278px] shrink-0 rounded-[20px] bg-white/85 dark:bg-[#12151E]/95 border border-slate-200/80 dark:border-white/[0.08] flex flex-col overflow-hidden">
          {/* 3-Tab Segmented Switcher */}
          <div className="p-2.5 border-b border-slate-100 dark:border-white/[0.07] shrink-0">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-white/[0.06]">
              {(
                [
                  { id: "style", label: "画框背景", icon: Layers },
                  { id: "copy", label: "封面文案", icon: Type },
                  { id: "layout", label: "构图参数", icon: SlidersHorizontal },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`py-1.5 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      active
                        ? "bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Inspector Body */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {activeTab === "style" && (
              <>
                {state.mode === "duo" && (
                  <div>
                    <div className="text-[12px] font-semibold text-slate-700 dark:text-slate-200 mb-2">双图拼图排版</div>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-white/[0.06]">
                      {(
                        [
                          { id: "desktop-mobile", label: "桌面 + 手机" },
                          { id: "side-by-side", label: "左右双屏并排" },
                        ] as const
                      ).map((opt) => {
                        const active = (state.duoLayout || "desktop-mobile") === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateStateField("duoLayout", opt.id)}
                            className={`py-1.5 rounded-lg text-[11.5px] font-medium transition-all cursor-pointer ${
                              active
                                ? "bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-xs"
                                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Backdrop Source Switcher (Curated Gradients / Solid Color / Custom Wallpaper) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">背景底图</span>
                    <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100/90 dark:bg-white/[0.06] text-[10.5px]">
                      {(
                        [
                          { id: "preset", label: "精选" },
                          { id: "solid", label: "纯色" },
                          { id: "wallpaper", label: "壁纸" },
                        ] as const
                      ).map((src) => {
                        const active = state.backdropKind === src.id;
                        return (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() => updateStateField("backdropKind", src.id)}
                            className={`px-2 py-0.5 rounded-md font-medium transition-all cursor-pointer ${
                              active
                                ? "bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-2xs"
                                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                            }`}
                          >
                            {src.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {state.backdropKind === "preset" && (
                    <div className="grid grid-cols-4 gap-2">
                      {BACKDROPS.map((bp) => {
                        const active = state.backdropId === bp.id;
                        return (
                          <button
                            key={bp.id}
                            type="button"
                            title={bp.name}
                            onClick={() =>
                              setState((prev) => ({ ...prev, backdropKind: "preset", backdropId: bp.id }))
                            }
                            style={{ background: bp.cssPreview }}
                            className={`h-10 rounded-xl border transition-all cursor-pointer relative ${
                              active
                                ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-white dark:ring-offset-[#12151E] border-transparent scale-[1.03]"
                                : "border-slate-200/80 dark:border-white/15 hover:scale-[1.04]"
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}

                  {state.backdropKind === "solid" && (
                    <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="选择纯色背景"
                          value={state.customSolidColor}
                          onChange={(e) => updateStateField("customSolidColor", e.target.value)}
                          className="h-8 w-10 rounded-lg border border-slate-200 dark:border-white/15 bg-transparent cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={state.customSolidColor}
                          onChange={(e) => updateStateField("customSolidColor", e.target.value)}
                          className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[12px] font-mono uppercase outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-1.5">
                        {SOLID_COLOR_SWATCHES.map((sw) => (
                          <button
                            key={sw.hex}
                            type="button"
                            title={sw.label}
                            onClick={() => updateStateField("customSolidColor", sw.hex)}
                            style={{ backgroundColor: sw.hex }}
                            className={`flex-1 h-6 rounded-lg border cursor-pointer transition-transform ${
                              state.customSolidColor.toLowerCase() === sw.hex.toLowerCase()
                                ? "ring-2 ring-emerald-500 border-transparent scale-[1.04]"
                                : "border-slate-300/80 dark:border-white/20 hover:scale-[1.04]"
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {state.backdropKind === "wallpaper" && (
                    <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2">
                      <button
                        type="button"
                        onClick={() => wallpaperInputRef.current?.click()}
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/15 text-[12px] font-medium text-slate-700 dark:text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span className="truncate">{wallpaperImg ? `更换壁纸：${wallpaperName}` : "上传本地背景壁纸"}</span>
                      </button>
                      {wallpaperImg && (
                        <button
                          type="button"
                          onClick={() => {
                            setWallpaperImg(null);
                            setWallpaperName("");
                            updateStateField("backdropKind", "preset");
                          }}
                          className="w-full py-1 text-[11px] text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                        >
                          移除自定义壁纸，切回精选渐变
                        </button>
                      )}
                    </div>
                  )}

                  {/* Radial Glow Intensity & Subtle Film Grain Controls */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-white/[0.07] space-y-2.5">
                    <div>
                      <div className="flex items-center justify-between text-[11.5px] mb-1">
                        <span className="font-medium text-slate-600 dark:text-slate-300">径向光斑强度</span>
                        <span className="font-mono tabular-nums text-slate-400">{state.glowIntensity}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={160}
                        value={state.glowIntensity}
                        onChange={(e) => updateStateField("glowIntensity", Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                    <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 cursor-pointer">
                      <span className="text-[11.5px] font-medium text-slate-700 dark:text-slate-200">细微胶片颗粒质感</span>
                      <input
                        type="checkbox"
                        checked={state.filmGrain}
                        onChange={(e) => updateStateField("filmGrain", e.target.checked)}
                        className="h-4 w-4 accent-emerald-600 cursor-pointer"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleSmartAutoColor}
                      className="w-full h-8 px-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/15 hover:bg-emerald-100/90 dark:hover:bg-emerald-500/25 border border-emerald-500/35 text-[11.5px] font-semibold text-emerald-800 dark:text-emerald-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>按当前截图智能配色</span>
                    </button>
                  </div>
                </div>

                {/* Window Frame Picker */}
                <div>
                  <div className="text-[12px] font-semibold text-slate-700 dark:text-slate-200 mb-2">画框形态</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FRAME_OPTIONS.map((opt) => {
                      const active = state.frame === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateStateField("frame", opt.id)}
                          className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                            opt.id === "minimal" ? "col-span-2" : ""
                          } ${
                            active
                              ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15 text-slate-900 dark:text-white"
                              : "border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.06]"
                          }`}
                        >
                          <div className="text-[12px] font-semibold leading-tight">{opt.label}</div>
                          <div className="text-[10.5px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3D Perspective Tilt */}
                <div>
                  <div className="text-[12px] font-semibold text-slate-700 dark:text-slate-200 mb-2">空间倾角</div>
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-white/[0.06]">
                    {TILT_OPTIONS.map((t) => {
                      const active = state.tilt === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => updateStateField("tilt", t.id)}
                          className={`py-1.5 rounded-lg text-[11.5px] font-medium transition-all cursor-pointer ${
                            active
                              ? "bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-xs"
                              : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {state.frame === "browser" && (
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                      浏览器地址栏文案
                    </label>
                    <input
                      type="text"
                      value={state.browserUrl}
                      onChange={(e) => updateStateField("browserUrl", e.target.value)}
                      className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-[12.5px] font-mono outline-none focus:border-emerald-500"
                    />
                  </div>
                )}
              </>
            )}

            {activeTab === "copy" && (
              <>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 cursor-pointer">
                  <span className="text-[12.5px] font-medium text-slate-700 dark:text-slate-200">展示杂志标题头</span>
                  <input
                    type="checkbox"
                    checked={state.showHeader}
                    onChange={(e) => updateStateField("showHeader", e.target.checked)}
                    className="h-4 w-4 accent-emerald-600 cursor-pointer"
                  />
                </label>

                {state.showHeader && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11.5px] font-medium text-slate-500 mb-1">顶部徽标 (Eyebrow)</label>
                      <input
                        type="text"
                        value={activeStudioState.eyebrow}
                        onChange={(e) => updateStateField("eyebrow", e.target.value)}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-[12.5px] outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-slate-500 mb-1">主标题</label>
                      <input
                        type="text"
                        value={activeStudioState.headline}
                        onChange={(e) => updateStateField("headline", e.target.value)}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-[12.5px] outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-slate-500 mb-1">标题字体</label>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-white/[0.06]">
                        {(Object.keys(HEADLINE_FONTS) as HeadlineFontId[]).map((fid) => {
                          const font = HEADLINE_FONTS[fid];
                          const active = state.headlineFont === fid;
                          return (
                            <button
                              key={fid}
                              type="button"
                              onClick={() => updateStateField("headlineFont", fid)}
                              className={`py-1.5 rounded-lg text-[11.5px] font-medium transition-all cursor-pointer ${font.previewClass} ${
                                active
                                  ? "bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-xs"
                                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                              }`}
                            >
                              {font.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11.5px] font-medium text-slate-500">荧光标高亮词</label>
                        <div className="flex items-center gap-1.5">
                          {(Object.keys(HIGHLIGHT_COLORS) as HighlightColorId[]).map((cid) => (
                            <button
                              key={cid}
                              type="button"
                              title={HIGHLIGHT_COLORS[cid].label}
                              onClick={() => updateStateField("highlightColor", cid)}
                              style={{ backgroundColor: HIGHLIGHT_COLORS[cid].swatch }}
                              className={`h-4 w-4 rounded-full cursor-pointer transition-transform ${
                                state.highlightColor === cid ? "ring-2 ring-slate-900 dark:ring-white scale-110" : ""
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <input
                        type="text"
                        value={activeStudioState.highlightWord}
                        onChange={(e) => updateStateField("highlightWord", e.target.value)}
                        placeholder="输入主标题里的关键词"
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-[12.5px] outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-slate-500 mb-1">副标题说明</label>
                      <textarea
                        rows={2}
                        value={activeStudioState.subtitle}
                        onChange={(e) => updateStateField("subtitle", e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-[12px] outline-none focus:border-emerald-500 resize-none"
                      />
                    </div>
                  </div>
                )}

                {state.mode === "compare" && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.07]">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">左侧原图标注</label>
                      <input
                        type="text"
                        value={state.compareLeftLabel}
                        onChange={(e) => updateStateField("compareLeftLabel", e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-[12px] outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">右侧成品标注</label>
                      <input
                        type="text"
                        value={state.compareRightLabel}
                        onChange={(e) => updateStateField("compareRightLabel", e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-[12px] outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-white/[0.07] space-y-2">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-[12px] font-medium text-slate-700 dark:text-slate-200">底部极简角标</span>
                    <input
                      type="checkbox"
                      checked={state.showWatermark}
                      onChange={(e) => updateStateField("showWatermark", e.target.checked)}
                      className="h-4 w-4 accent-emerald-600 cursor-pointer"
                    />
                  </label>
                  {state.showWatermark && (
                    <input
                      type="text"
                      value={state.watermark}
                      onChange={(e) => updateStateField("watermark", e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-[12px] outline-none focus:border-emerald-500"
                    />
                  )}
                </div>
              </>
            )}

            {activeTab === "layout" && (
              <div className="space-y-4">
                {(
                  [
                    { key: "padding", label: "画布留白", min: 28, max: 140, unit: "px" },
                    { key: "radius", label: "窗口圆角", min: 0, max: 32, unit: "px" },
                    { key: "shadow", label: "环境阴影", min: 0, max: 100, unit: "%" },
                    { key: "scale", label: "画面缩放", min: 75, max: 108, unit: "%" },
                  ] as const
                ).map((item) => (
                  <div key={item.key}>
                    <div className="flex items-center justify-between text-[12px] mb-1.5">
                      <span className="font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {state[item.key]}
                        {item.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={item.min}
                      max={item.max}
                      value={state[item.key]}
                      onChange={(e) => updateStateField(item.key, Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                ))}

                {state.mode === "compare" && (
                  <div>
                    <div className="flex items-center justify-between text-[12px] mb-1.5">
                      <span className="font-medium text-slate-700 dark:text-slate-200">对比分割位置</span>
                      <span className="font-mono tabular-nums text-slate-400">{state.compareSplit}%</span>
                    </div>
                    <input
                      type="range"
                      min={12}
                      max={88}
                      value={state.compareSplit}
                      onChange={(e) => updateStateField("compareSplit", Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                )}

                {/* Non-Destructive 4-Edge Screenshot Crop */}
                <div className="pt-2 border-t border-slate-100 dark:border-white/[0.07] space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">截图无损精裁</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setState((prev) => ({ ...prev, cropTop: prev.cropTop === 10 ? 0 : 10 }))}
                        className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-[10.5px] text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        去顶栏
                      </button>
                      {(state.cropTop > 0 || state.cropBottom > 0 || state.cropLeft > 0 || state.cropRight > 0) && (
                        <button
                          type="button"
                          onClick={() =>
                            setState((prev) => ({ ...prev, cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0 }))
                          }
                          className="px-1.5 py-0.5 rounded-md text-[10.5px] text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          还原
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2.5 gap-y-2">
                    {(
                      [
                        { key: "cropTop", label: "上裁" },
                        { key: "cropBottom", label: "下裁" },
                        { key: "cropLeft", label: "左裁" },
                        { key: "cropRight", label: "右裁" },
                      ] as const
                    ).map((c) => (
                      <div key={c.key}>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-slate-500 dark:text-slate-400">{c.label}</span>
                          <span className="font-mono tabular-nums text-slate-400">{state[c.key]}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={35}
                          value={state[c.key]}
                          onChange={(e) => updateStateField(c.key, Number(e.target.value))}
                          className="w-full"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-white/[0.07]">
                  <div className="text-[12px] font-semibold text-slate-700 dark:text-slate-200 mb-2">保存画质</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {QUALITY_PRESETS.map((s) => (
                      <button
                        key={s.scale}
                        type="button"
                        onClick={() => setExportScale(s.scale)}
                        className={`py-1.5 rounded-xl text-[11.5px] font-medium border cursor-pointer transition-all ${
                          exportScale === s.scale
                            ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                            : "border-slate-200/80 dark:border-white/10 text-slate-500 hover:bg-slate-50 dark:hover:bg-white/5"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 text-[12px] font-semibold text-slate-700 dark:text-slate-200 mb-2">图片格式</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["png", "webp", "jpeg"] as const).map((val) => {
                      const f = EXPORT_FORMAT_META[val];
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setExportFormat(val)}
                          className={`py-1.5 rounded-xl text-[11px] font-medium border cursor-pointer transition-all ${
                            exportFormat === val
                              ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                              : "border-slate-200/80 dark:border-white/10 text-slate-500 hover:bg-slate-50 dark:hover:bg-white/5"
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                  {EXPORT_FORMAT_META[exportFormat].supportsQuality && (
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[11.5px] mb-1">
                        <span className="font-medium text-slate-600 dark:text-slate-300">压缩画质</span>
                        <span className="font-mono tabular-nums text-slate-400">{exportQuality}%</span>
                      </div>
                      <input
                        type="range"
                        min={60}
                        max={98}
                        value={exportQuality}
                        onChange={(e) => setExportQuality(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                  )}
                  <div className="mt-2.5 p-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span>分辨率</span>
                      <span className="text-slate-700 dark:text-slate-200">
                        {exportDims.width} × {exportDims.height} px
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span>预估体积</span>
                      <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                        {estimatedBytes ? `约 ${formatBytes(estimatedBytes)}` : "计算中..."}
                      </span>
                    </div>
                    {estimatedBytes && estimatedBytes > 4 * 1024 * 1024 && exportFormat === "png" && (
                      <div className="text-[10.5px] text-amber-600 dark:text-amber-400 pt-0.5">
                        提示：切 WebP 可节省约 65% 体积，更适配小红书/公众号直传
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* DBX-style Update Center Modal */}
      <UpdateCenterModal
        open={updateCenterOpen}
        onClose={() => setUpdateCenterOpen(false)}
        appVersion={appVersion}
        repoSlug={GITHUB_REPO}
        isTauri={isTauri}
        updateState={updateState}
        availableVersion={availableVersion}
        downloadPercent={downloadPercent}
        errorMsg={updateError}
        onCheckUpdate={() => void handleCheckUpdate()}
        onInstallUpdate={() => void handleInstallUpdate()}
        onOpenExternalUrl={(url) => void handleOpenExternalUrl(url)}
      />

      {/* Ctrl+K Command Palette Modal */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#141822] border border-slate-200/90 dark:border-white/10 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-12 px-4 border-b border-slate-100 dark:border-white/[0.08] flex items-center gap-2.5">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                ref={paletteInputRef}
                type="text"
                value={paletteQuery}
                onChange={(e) => {
                  setPaletteQuery(e.target.value);
                  setPaletteIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setPaletteIdx((i) => Math.min(filteredActions.length - 1, i + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setPaletteIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === "Enter" && filteredActions[paletteIdx]) {
                    e.preventDefault();
                    filteredActions[paletteIdx].run();
                    setPaletteOpen(false);
                  }
                }}
                placeholder="输入命令、场景或背景名称..."
                className="flex-1 bg-transparent text-[13.5px] outline-none text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-100 dark:bg-white/10 text-slate-400">
                ESC
              </kbd>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
              {filteredActions.length === 0 ? (
                <div className="py-8 text-center text-[12.5px] text-slate-400">没有匹配的快捷命令</div>
              ) : (
                filteredActions.map((act, idx) => (
                  <button
                    key={act.id}
                    type="button"
                    onMouseEnter={() => setPaletteIdx(idx)}
                    onClick={() => {
                      act.run();
                      setPaletteOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl flex items-center justify-between text-left transition-colors cursor-pointer ${
                      idx === paletteIdx
                        ? "bg-emerald-50 dark:bg-emerald-500/20 text-emerald-950 dark:text-emerald-100"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400 shrink-0">
                        {act.group}
                      </span>
                      <span className="text-[13px] font-medium truncate">{act.label}</span>
                    </div>
                    {act.hint && <span className="text-[11px] text-slate-400 ml-2 shrink-0">{act.hint}</span>}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
