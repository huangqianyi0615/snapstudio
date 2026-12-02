import {
  ASPECT_SPECS,
  AspectRatioId,
  BACKDROPS,
  BackdropSourceMode,
  DEFAULT_STATE,
  FrameStyleId,
  HEADLINE_FONTS,
  HIGHLIGHT_COLORS,
  HeadlineFontId,
  HighlightColorId,
  SceneMode,
  StudioState,
  TiltPresetId,
} from "./presets";

export const BRAND_PRESETS_STORAGE_KEY = "snapstudio_brand_presets_v1";
export const BRAND_PRESETS_EXPORT_SCHEMA = "snapstudio.brand-presets.v1";
export const MAX_BRAND_PRESETS = 30;
export const MAX_BRAND_PRESET_NAME_LEN = 32;

export interface BrandPresetStyle {
  mode: SceneMode;
  aspect: AspectRatioId;
  backdropId: string;
  backdropKind?: BackdropSourceMode;
  customSolidColor?: string;
  glowIntensity?: number;
  filmGrain?: boolean;
  frame: FrameStyleId;
  tilt: TiltPresetId;
  headlineFont: HeadlineFontId;
  highlightColor: HighlightColorId;
  padding: number;
  radius: number;
  shadow: number;
  scale: number;
  showHeader: boolean;
  showWatermark: boolean;
  watermark: string;
  browserUrl: string;
}

export interface BrandPreset {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  style: BrandPresetStyle;
}

export interface BrandPresetExportBundle {
  schema: typeof BRAND_PRESETS_EXPORT_SCHEMA;
  exportedAt: string;
  presets: BrandPreset[];
}

export interface BrandPresetImportResult {
  merged: BrandPreset[];
  importedCount: number;
  replacedCount: number;
  skippedCount: number;
}

const VALID_MODES = new Set<SceneMode>(["single", "xhs", "compare", "duo"]);
const VALID_ASPECTS = new Set<AspectRatioId>(ASPECT_SPECS.map((s) => s.id));
const VALID_BACKDROPS = new Set<string>(BACKDROPS.map((b) => b.id));
const VALID_BACKDROP_KINDS = new Set<BackdropSourceMode>(["preset", "solid", "wallpaper"]);
const VALID_FRAMES = new Set<FrameStyleId>(["macos", "glass", "browser", "iphone", "minimal"]);
const VALID_TILTS = new Set<TiltPresetId>(["flat", "left", "right", "hero"]);
const VALID_FONTS = new Set<HeadlineFontId>(Object.keys(HEADLINE_FONTS) as HeadlineFontId[]);
const VALID_HIGHLIGHTS = new Set<HighlightColorId>(Object.keys(HIGHLIGHT_COLORS) as HighlightColorId[]);

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

function sanitizeShortText(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== "string") return fallback;
  return val.trim().slice(0, maxLen);
}

export function sanitizeBrandPresetName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, MAX_BRAND_PRESET_NAME_LEN);
}

export function sanitizeBrandStyle(raw: unknown): BrandPresetStyle {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof BrandPresetStyle, unknown>>;

  const mode = VALID_MODES.has(input.mode as SceneMode) ? (input.mode as SceneMode) : DEFAULT_STATE.mode;
  const aspect = VALID_ASPECTS.has(input.aspect as AspectRatioId) ? (input.aspect as AspectRatioId) : DEFAULT_STATE.aspect;
  const backdropId =
    typeof input.backdropId === "string" && VALID_BACKDROPS.has(input.backdropId)
      ? input.backdropId
      : DEFAULT_STATE.backdropId;
  const backdropKind: BackdropSourceMode =
    VALID_BACKDROP_KINDS.has(input.backdropKind as BackdropSourceMode) && input.backdropKind !== "wallpaper"
      ? (input.backdropKind as BackdropSourceMode)
      : "preset";
  const customSolidColor =
    typeof input.customSolidColor === "string" && /^#[0-9a-fA-F]{3,6}$/.test(input.customSolidColor.trim())
      ? input.customSolidColor.trim()
      : DEFAULT_STATE.customSolidColor;
  const glowIntensity = clampInt(input.glowIntensity, 0, 160, DEFAULT_STATE.glowIntensity);
  const filmGrain = typeof input.filmGrain === "boolean" ? input.filmGrain : DEFAULT_STATE.filmGrain;
  const frame = VALID_FRAMES.has(input.frame as FrameStyleId) ? (input.frame as FrameStyleId) : DEFAULT_STATE.frame;
  const tilt = VALID_TILTS.has(input.tilt as TiltPresetId) ? (input.tilt as TiltPresetId) : DEFAULT_STATE.tilt;
  const headlineFont = VALID_FONTS.has(input.headlineFont as HeadlineFontId)
    ? (input.headlineFont as HeadlineFontId)
    : DEFAULT_STATE.headlineFont;
  const highlightColor = VALID_HIGHLIGHTS.has(input.highlightColor as HighlightColorId)
    ? (input.highlightColor as HighlightColorId)
    : DEFAULT_STATE.highlightColor;

  return {
    mode,
    aspect,
    backdropId,
    backdropKind,
    customSolidColor,
    glowIntensity,
    filmGrain,
    frame,
    tilt,
    headlineFont,
    highlightColor,
    padding: clampInt(input.padding, 28, 140, DEFAULT_STATE.padding),
    radius: clampInt(input.radius, 0, 32, DEFAULT_STATE.radius),
    shadow: clampInt(input.shadow, 0, 100, DEFAULT_STATE.shadow),
    scale: clampInt(input.scale, 75, 108, DEFAULT_STATE.scale),
    showHeader: typeof input.showHeader === "boolean" ? input.showHeader : DEFAULT_STATE.showHeader,
    showWatermark: typeof input.showWatermark === "boolean" ? input.showWatermark : DEFAULT_STATE.showWatermark,
    watermark: sanitizeShortText(input.watermark, DEFAULT_STATE.watermark, 64),
    browserUrl: sanitizeShortText(input.browserUrl, DEFAULT_STATE.browserUrl, 80),
  };
}

export function extractBrandStyle(state: StudioState): BrandPresetStyle {
  return sanitizeBrandStyle({
    mode: state.mode,
    aspect: state.aspect,
    backdropId: state.backdropId,
    backdropKind: state.backdropKind,
    customSolidColor: state.customSolidColor,
    glowIntensity: state.glowIntensity,
    filmGrain: state.filmGrain,
    frame: state.frame,
    tilt: state.tilt,
    headlineFont: state.headlineFont,
    highlightColor: state.highlightColor,
    padding: state.padding,
    radius: state.radius,
    shadow: state.shadow,
    scale: state.scale,
    showHeader: state.showHeader,
    showWatermark: state.showWatermark,
    watermark: state.watermark,
    browserUrl: state.browserUrl,
  });
}

export function applyBrandPresetToState(state: StudioState, preset: BrandPreset): StudioState {
  const safeStyle = sanitizeBrandStyle(preset.style);
  return {
    ...state,
    ...safeStyle,
  };
}

export function doesStateMatchBrandPreset(state: StudioState, preset: BrandPreset): boolean {
  const cur = extractBrandStyle(state);
  const target = preset.style;
  return (
    cur.mode === target.mode &&
    cur.aspect === target.aspect &&
    cur.backdropId === target.backdropId &&
    (cur.backdropKind ?? "preset") === (target.backdropKind ?? "preset") &&
    (cur.customSolidColor ?? DEFAULT_STATE.customSolidColor) === (target.customSolidColor ?? DEFAULT_STATE.customSolidColor) &&
    (cur.glowIntensity ?? DEFAULT_STATE.glowIntensity) === (target.glowIntensity ?? DEFAULT_STATE.glowIntensity) &&
    Boolean(cur.filmGrain) === Boolean(target.filmGrain) &&
    cur.frame === target.frame &&
    cur.tilt === target.tilt &&
    cur.headlineFont === target.headlineFont &&
    cur.highlightColor === target.highlightColor &&
    cur.padding === target.padding &&
    cur.radius === target.radius &&
    cur.shadow === target.shadow &&
    cur.scale === target.scale &&
    cur.showHeader === target.showHeader &&
    cur.showWatermark === target.showWatermark &&
    cur.watermark === target.watermark &&
    cur.browserUrl === target.browserUrl
  );
}

function generatePresetId(now: Date): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `bp-${now.getTime().toString(36)}-${rand}`;
}

export function createBrandPreset(name: string, state: StudioState, now = new Date()): BrandPreset {
  const cleanName = sanitizeBrandPresetName(name);
  if (!cleanName) {
    throw new Error("预设名称不能为空");
  }
  const iso = now.toISOString();
  return {
    id: generatePresetId(now),
    name: cleanName,
    createdAt: iso,
    updatedAt: iso,
    style: extractBrandStyle(state),
  };
}

export function upsertBrandPreset(
  existing: BrandPreset[],
  name: string,
  state: StudioState,
  now = new Date()
): { presets: BrandPreset[]; saved: BrandPreset; updated: boolean } {
  const cleanName = sanitizeBrandPresetName(name);
  if (!cleanName) {
    throw new Error("预设名称不能为空");
  }
  const iso = now.toISOString();
  const nextStyle = extractBrandStyle(state);
  const existingIdx = existing.findIndex((p) => p.name.toLowerCase() === cleanName.toLowerCase());

  if (existingIdx >= 0) {
    const prev = existing[existingIdx];
    const updatedItem: BrandPreset = {
      ...prev,
      name: cleanName,
      updatedAt: iso,
      style: nextStyle,
    };
    const next = [updatedItem, ...existing.filter((_, idx) => idx !== existingIdx)].slice(0, MAX_BRAND_PRESETS);
    return { presets: next, saved: updatedItem, updated: true };
  }

  const created = createBrandPreset(cleanName, state, now);
  const next = [created, ...existing].slice(0, MAX_BRAND_PRESETS);
  return { presets: next, saved: created, updated: false };
}

function parseSinglePreset(raw: unknown, fallbackTime: string): BrandPreset | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== "string") return null;
  const name = sanitizeBrandPresetName(obj.name);
  if (!name) return null;
  if (!obj.style || typeof obj.style !== "object") return null;

  const id =
    typeof obj.id === "string" && obj.id.trim().length > 0
      ? obj.id.trim().slice(0, 64)
      : `bp-imp-${Math.random().toString(36).slice(2, 8)}`;
  const createdAt =
    typeof obj.createdAt === "string" && !Number.isNaN(Date.parse(obj.createdAt)) ? obj.createdAt : fallbackTime;
  const updatedAt =
    typeof obj.updatedAt === "string" && !Number.isNaN(Date.parse(obj.updatedAt)) ? obj.updatedAt : createdAt;

  return {
    id,
    name,
    createdAt,
    updatedAt,
    style: sanitizeBrandStyle(obj.style),
  };
}

export function loadBrandPresets(storage?: Pick<Storage, "getItem"> | null): BrandPreset[] {
  const target = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
  if (!target) return [];
  try {
    const raw = target.getItem(BRAND_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const nowIso = new Date().toISOString();
    const seen = new Set<string>();
    const out: BrandPreset[] = [];
    for (const item of parsed) {
      const clean = parseSinglePreset(item, nowIso);
      if (!clean) continue;
      const key = clean.id.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
      if (out.length >= MAX_BRAND_PRESETS) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function saveBrandPresets(presets: BrandPreset[], storage?: Pick<Storage, "setItem"> | null): void {
  const target = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
  if (!target) return;
  try {
    target.setItem(BRAND_PRESETS_STORAGE_KEY, JSON.stringify(presets.slice(0, MAX_BRAND_PRESETS)));
  } catch {
    // ignore storage quota errors
  }
}

export function serializeBrandPresets(presets: BrandPreset[], now = new Date()): string {
  const bundle: BrandPresetExportBundle = {
    schema: BRAND_PRESETS_EXPORT_SCHEMA,
    exportedAt: now.toISOString(),
    presets: presets.slice(0, MAX_BRAND_PRESETS),
  };
  return JSON.stringify(bundle, null, 2);
}

export function formatBrandPresetsExportFilename(dateStr: string): string {
  return `SnapStudio-BrandPresets-${dateStr}.json`;
}

export function parseAndMergeBrandPresets(
  rawJson: string,
  existing: BrandPreset[],
  now = new Date()
): BrandPresetImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("JSON 格式错误，无法解析预设文件");
  }

  let candidates: unknown[];
  if (Array.isArray(parsed)) {
    candidates = parsed;
  } else if (parsed && typeof parsed === "object" && Array.isArray((parsed as { presets?: unknown }).presets)) {
    candidates = (parsed as { presets: unknown[] }).presets;
  } else if (parsed && typeof parsed === "object" && "name" in parsed && "style" in parsed) {
    candidates = [parsed];
  } else {
    throw new Error("文件不包含有效的 SnapStudio 品牌预设结构");
  }

  const nowIso = now.toISOString();
  const next = [...existing];
  let importedCount = 0;
  let replacedCount = 0;
  let skippedCount = 0;

  for (const rawItem of candidates) {
    const clean = parseSinglePreset(rawItem, nowIso);
    if (!clean) {
      skippedCount += 1;
      continue;
    }

    const matchIdx = next.findIndex(
      (p) => p.id === clean.id || p.name.toLowerCase() === clean.name.toLowerCase()
    );
    if (matchIdx >= 0) {
      next[matchIdx] = {
        ...clean,
        id: next[matchIdx].id,
        updatedAt: nowIso,
      };
      replacedCount += 1;
    } else {
      next.unshift(clean);
      importedCount += 1;
    }
  }

  if (importedCount === 0 && replacedCount === 0) {
    throw new Error("未找到可导入的有效品牌预设条目");
  }

  return {
    merged: next.slice(0, MAX_BRAND_PRESETS),
    importedCount,
    replacedCount,
    skippedCount,
  };
}
