import {
  ANNOTATION_COLORS,
  BACKDROPS,
  CanvasAnnotation,
  DuoLayoutId,
  FrameStyleId,
  HEADLINE_FONTS,
  HIGHLIGHT_COLORS,
  HeadlineFontId,
  SampleId,
  StudioState,
  getAspectSpec,
  getBackdropPreset,
  isHexColorDark,
} from "../data/presets";
import {
  computeBezierArrowControlPoint,
  estimateCalloutBoxPx,
  getAnnotationBoundsPx,
  resolveAnnotationColor,
} from "./annotations";

export interface RenderDimensions {
  width: number;
  height: number;
}

export interface WrappedLine {
  text: string;
  start: number;
  end: number;
}

export interface HighlightSegment {
  start: number;
  end: number;
}

export interface MosaicBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  g: number;
  b: number;
}

export interface FittedEyebrow {
  text: string;
  fontSize: number;
  pillW: number;
  pillH: number;
}

export interface FittedTextBlock {
  lines: WrappedLine[];
  fontSize: number;
  lineHeight: number;
  totalHeight: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function computeSourceCropRect(
  imgW: number,
  imgH: number,
  crop: Pick<StudioState, "cropTop" | "cropBottom" | "cropLeft" | "cropRight">
): { sx: number; sy: number; sw: number; sh: number } {
  const w = Math.max(1, Math.round(imgW));
  const h = Math.max(1, Math.round(imgH));
  const topPct = clamp(crop.cropTop ?? 0, 0, 40);
  const bottomPct = clamp(crop.cropBottom ?? 0, 0, 40);
  const leftPct = clamp(crop.cropLeft ?? 0, 0, 40);
  const rightPct = clamp(crop.cropRight ?? 0, 0, 40);

  // Guarantee at least 20% source width & height remain
  const totalV = topPct + bottomPct;
  const vScale = totalV > 80 ? 80 / totalV : 1;
  const totalH = leftPct + rightPct;
  const hScale = totalH > 80 ? 80 / totalH : 1;

  const sy = Math.round(h * ((topPct * vScale) / 100));
  const ey = Math.round(h * (1 - (bottomPct * vScale) / 100));
  const sx = Math.round(w * ((leftPct * hScale) / 100));
  const ex = Math.round(w * (1 - (rightPct * hScale) / 100));

  return {
    sx,
    sy,
    sw: Math.max(1, ex - sx),
    sh: Math.max(1, ey - sy),
  };
}

export interface DuoCardLayout {
  left: { cx: number; cy: number; maxW: number; maxH: number };
  right: { cx: number; cy: number; maxW: number; maxH: number };
}

/**
 * Pure 2-Up duo layout solver for Desktop+Mobile ecosystem showcase and Side-by-Side comparison.
 */
export function computeDuoCardLayout(
  stageCenterX: number,
  stageCenterY: number,
  availW: number,
  availH: number,
  layout: DuoLayoutId,
  gap: number
): DuoCardLayout {
  const safeGap = Math.max(8, gap);
  if (layout === "desktop-mobile") {
    const leftW = Math.max(120, (availW - safeGap) * 0.72);
    const rightW = Math.max(80, (availW - safeGap) * 0.28);
    const totalW = leftW + safeGap + rightW;
    const startX = stageCenterX - totalW / 2;
    return {
      left: {
        cx: startX + leftW / 2,
        cy: stageCenterY - availH * 0.02,
        maxW: leftW,
        maxH: availH * 0.94,
      },
      right: {
        cx: startX + leftW + safeGap + rightW / 2,
        cy: stageCenterY + availH * 0.03,
        maxW: rightW,
        maxH: availH * 0.92,
      },
    };
  }

  const colW = Math.max(100, (availW - safeGap) / 2);
  const startX = stageCenterX - availW / 2;
  return {
    left: {
      cx: startX + colW / 2,
      cy: stageCenterY,
      maxW: colW,
      maxH: availH,
    },
    right: {
      cx: startX + colW + safeGap + colW / 2,
      cy: stageCenterY,
      maxW: colW,
      maxH: availH,
    },
  };
}

export function computeExportDimensions(state: StudioState, multiplier = 2): RenderDimensions {
  const spec = getAspectSpec(state.aspect);
  const mult = clamp(Math.round(multiplier), 1, 3);
  return {
    width: spec.width * mult,
    height: spec.height * mult,
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

interface TextToken {
  text: string;
  start: number;
  end: number;
  isSpace: boolean;
  isNewline: boolean;
}

const TRAILING_PUNCT_RE = /^[，。！？、；：）》】”’,.!?;:·•%‰]$/;

function tokenizeMixedText(src: string): TextToken[] {
  const raw: TextToken[] = [];
  const re = /(\n)|([ \t]+)|([A-Za-z0-9]+(?:['’._:/+-][A-Za-z0-9]+)*)|([\s\S])/gu;
  let match: RegExpExecArray | null;
  while ((match = re.exec(src)) !== null) {
    const tokenText = match[0];
    const start = match.index;
    const end = start + tokenText.length;
    const isNewline = Boolean(match[1]);
    const isSpace = Boolean(match[2]);

    // Attach closing/trailing punctuation to previous non-space token so lines never start with orphan punctuation
    if (!isNewline && !isSpace && TRAILING_PUNCT_RE.test(tokenText) && raw.length > 0) {
      const prev = raw[raw.length - 1];
      if (!prev.isNewline && !prev.isSpace) {
        prev.text += tokenText;
        prev.end = end;
        continue;
      }
    }

    raw.push({ text: tokenText, start, end, isSpace, isNewline });
  }
  return raw;
}

function breakOversizedToken(
  src: string,
  start: number,
  end: number,
  maxWidth: number,
  measure: (text: string) => number
): WrappedLine[] {
  const lines: WrappedLine[] = [];
  const chars = Array.from(src.slice(start, end));
  let lineStart = start;
  let cursor = start;

  for (const ch of chars) {
    const nextCursor = cursor + ch.length;
    const candidate = src.slice(lineStart, nextCursor);
    if (cursor > lineStart && measure(candidate) > maxWidth) {
      lines.push({ text: src.slice(lineStart, cursor), start: lineStart, end: cursor });
      lineStart = cursor;
    }
    cursor = nextCursor;
  }

  if (cursor > lineStart) {
    lines.push({ text: src.slice(lineStart, cursor), start: lineStart, end: cursor });
  }
  return lines;
}

/**
 * Wrap mixed CJK & Latin text into lines strictly within `maxWidth`, preserving exact
 * `[start, end)` indices into the normalized source string for accurate highlight mapping.
 */
export function wrapTextWithRanges(
  text: string,
  maxWidth: number,
  measure: (str: string) => number
): WrappedLine[] {
  const src = text.replace(/\r\n?/g, "\n");
  if (!src.trim()) return [];
  const safeMaxW = Math.max(1, maxWidth);
  const tokens = tokenizeMixedText(src);
  const lines: WrappedLine[] = [];

  let lineStart = -1;
  let lineEnd = -1;

  const flush = () => {
    if (lineStart !== -1 && lineEnd > lineStart) {
      lines.push({ text: src.slice(lineStart, lineEnd), start: lineStart, end: lineEnd });
    }
    lineStart = -1;
    lineEnd = -1;
  };

  for (const tok of tokens) {
    if (tok.isNewline) {
      flush();
      continue;
    }
    if (tok.isSpace) {
      // Spaces only connect tokens on an active line; never start or end a wrapped line
      continue;
    }

    if (lineStart === -1) {
      if (measure(tok.text) <= safeMaxW) {
        lineStart = tok.start;
        lineEnd = tok.end;
      } else {
        const broken = breakOversizedToken(src, tok.start, tok.end, safeMaxW, measure);
        if (broken.length > 0) {
          for (let i = 0; i < broken.length - 1; i++) {
            lines.push(broken[i]);
          }
          const last = broken[broken.length - 1];
          lineStart = last.start;
          lineEnd = last.end;
        }
      }
      continue;
    }

    const candidate = src.slice(lineStart, tok.end);
    if (measure(candidate) <= safeMaxW) {
      lineEnd = tok.end;
    } else {
      flush();
      if (measure(tok.text) <= safeMaxW) {
        lineStart = tok.start;
        lineEnd = tok.end;
      } else {
        const broken = breakOversizedToken(src, tok.start, tok.end, safeMaxW, measure);
        if (broken.length > 0) {
          for (let i = 0; i < broken.length - 1; i++) {
            lines.push(broken[i]);
          }
          const last = broken[broken.length - 1];
          lineStart = last.start;
          lineEnd = last.end;
        }
      }
    }
  }

  flush();
  return lines;
}

/**
 * Wrap text into balanced editorial lines (minimizing awkward short orphan final lines
 * without ever increasing line count or exceeding `maxWidth`).
 */
export function wrapBalancedText(
  text: string,
  maxWidth: number,
  maxLinesToBalance: number,
  measure: (str: string) => number
): WrappedLine[] {
  const greedy = wrapTextWithRanges(text, maxWidth, measure);
  if (text.includes("\n") || greedy.length < 2 || greedy.length > maxLinesToBalance) {
    return greedy;
  }
  const targetLines = greedy.length;
  let lo = maxWidth * 0.52;
  let hi = maxWidth;
  let best = greedy;

  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2;
    const trial = wrapTextWithRanges(text, mid, measure);
    if (trial.length <= targetLines) {
      best = trial;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

export function truncateTextWithEllipsis(
  text: string,
  maxWidth: number,
  measure: (str: string) => number
): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (measure(trimmed) <= maxWidth) return trimmed;
  const ellipsis = "…";
  const chars = Array.from(trimmed);
  let lo = 0;
  let hi = chars.length;
  let best = ellipsis;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = chars.slice(0, mid).join("").trimEnd() + ellipsis;
    if (measure(candidate) <= maxWidth) {
      best = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

function truncateWrappedLineWithEllipsis(
  line: WrappedLine,
  maxWidth: number,
  measure: (str: string) => number
): WrappedLine {
  const ellipsis = "…";
  const chars = Array.from(line.text);
  let lo = 0;
  let hi = chars.length;
  let bestPrefix = "";
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const prefix = chars.slice(0, mid).join("").trimEnd();
    if (measure(prefix + ellipsis) <= maxWidth) {
      bestPrefix = prefix;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return {
    text: bestPrefix + ellipsis,
    start: line.start,
    end: line.start + bestPrefix.length,
  };
}

/**
 * Compute per-line highlight substring ranges for `highlightWord` against `src`.
 * Accurately highlights keywords even when they span across a line break.
 */
export function computeLineHighlightSegments(
  sourceText: string,
  lines: WrappedLine[],
  highlightWord: string
): HighlightSegment[][] {
  const src = sourceText.replace(/\r\n?/g, "\n");
  const cleanHl = highlightWord.trim();
  if (!cleanHl || lines.length === 0) {
    return lines.map(() => []);
  }

  const ranges: Array<{ start: number; end: number }> = [];
  let searchPos = 0;
  while (searchPos <= src.length - cleanHl.length) {
    const idx = src.indexOf(cleanHl, searchPos);
    if (idx === -1) break;
    ranges.push({ start: idx, end: idx + cleanHl.length });
    searchPos = idx + cleanHl.length;
  }

  // Case-insensitive fallback if exact case did not match and index mapping stays 1:1
  if (ranges.length === 0) {
    const lowerSrc = src.toLowerCase();
    const lowerHl = cleanHl.toLowerCase();
    if (lowerSrc.length === src.length && lowerHl.length === cleanHl.length) {
      let pos = 0;
      while (pos <= lowerSrc.length - lowerHl.length) {
        const idx = lowerSrc.indexOf(lowerHl, pos);
        if (idx === -1) break;
        ranges.push({ start: idx, end: idx + lowerHl.length });
        pos = idx + lowerHl.length;
      }
    }
  }

  if (ranges.length === 0) {
    return lines.map(() => []);
  }

  return lines.map((line) => {
    const segs: HighlightSegment[] = [];
    for (const r of ranges) {
      const segStart = Math.max(r.start, line.start);
      const segEnd = Math.min(r.end, line.end);
      if (segStart < segEnd) {
        const localStart = segStart - line.start;
        const localEnd = Math.min(line.text.length, segEnd - line.start);
        if (localStart < localEnd) {
          segs.push({ start: localStart, end: localEnd });
        }
      }
    }
    return segs;
  });
}

/**
 * Compute completely opaque mean-color mosaic macroblocks from raw RGBA pixel data.
 */
export function computeMosaicBlocks(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  blockSize: number
): MosaicBlock[] {
  const step = Math.max(1, Math.round(blockSize));
  const blocks: MosaicBlock[] = [];
  for (let by = 0; by < height; by += step) {
    const bh = Math.min(step, height - by);
    for (let bx = 0; bx < width; bx += step) {
      const bw = Math.min(step, width - bx);
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      const count = bw * bh;
      for (let py = by; py < by + bh; py++) {
        let idx = (py * width + bx) * 4;
        for (let px = 0; px < bw; px++) {
          rSum += pixels[idx];
          gSum += pixels[idx + 1];
          bSum += pixels[idx + 2];
          idx += 4;
        }
      }
      blocks.push({
        x: bx,
        y: by,
        w: bw,
        h: bh,
        r: Math.round(rSum / count),
        g: Math.round(gSum / count),
        b: Math.round(bSum / count),
      });
    }
  }
  return blocks;
}

function drawMosaicRedaction(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  dpr: number,
  k: number,
  isDark: boolean
) {
  const sx = clamp(Math.floor(ax), 0, Math.max(0, canvas.width - 1));
  const sy = clamp(Math.floor(ay), 0, Math.max(0, canvas.height - 1));
  const ex = clamp(Math.ceil(ax + aw), sx + 1, canvas.width);
  const ey = clamp(Math.ceil(ay + ah), sy + 1, canvas.height);
  const sw = ex - sx;
  const sh = ey - sy;
  if (sw < 2 || sh < 2) return;

  const safeDpr = Math.max(1, dpr);
  const block = Math.max(Math.ceil(12 * safeDpr), Math.round(14 * safeDpr));
  const cornerR = Math.min(6 * k, aw * 0.15, ah * 0.22);

  ctx.save();
  roundRectPath(ctx, ax, ay, aw, ah, cornerR);
  ctx.clip();

  try {
    const imgData = ctx.getImageData(sx, sy, sw, sh);
    const blocks = computeMosaicBlocks(imgData.data, sw, sh, block);
    for (const blk of blocks) {
      ctx.fillStyle = `rgb(${blk.r}, ${blk.g}, ${blk.b})`;
      ctx.fillRect(sx + blk.x, sy + blk.y, blk.w, blk.h);
    }
  } catch {
    // Fallback for cross-origin tainted canvases: true offscreen downscale + nearest-neighbor blit
    const smallW = Math.max(1, Math.floor(sw / block));
    const smallH = Math.max(1, Math.floor(sh / block));
    const off = document.createElement("canvas");
    off.width = smallW;
    off.height = smallH;
    const offCtx = off.getContext("2d");
    if (offCtx) {
      offCtx.imageSmoothingEnabled = true;
      offCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, smallW, smallH);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, smallW, smallH, sx, sy, sw, sh);
      ctx.imageSmoothingEnabled = true;
    } else {
      ctx.fillStyle = isDark ? "#1E293B" : "#CBD5E1";
      ctx.fillRect(sx, sy, sw, sh);
    }
  }

  ctx.restore();

  // Restraint hairline outline for refined visual framing without revealing underlying strokes
  ctx.save();
  roundRectPath(ctx, ax, ay, aw, ah, cornerR);
  ctx.strokeStyle = isDark ? "rgba(255, 255, 255, 0.22)" : "rgba(15, 23, 42, 0.14)";
  ctx.lineWidth = Math.max(1, 1.25 * k);
  ctx.stroke();
  ctx.restore();
}

/** Generate crisp procedural HiDPI product mockups so users see magazine-grade results on frame 1. */
export function createProceduralSample(sampleId: SampleId, variant: "after" | "before" = "after"): HTMLCanvasElement {
  const w = sampleId === "mobile" ? 760 : 1280;
  const h = sampleId === "mobile" ? 1120 : 800;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return c;

  if (variant === "before") {
    // Deliberate plain raw-HTML "before" look for dramatic Before/After comparisons
    ctx.fillStyle = "#F4F4F5";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#E4E4E7";
    ctx.fillRect(0, 0, w, 58);
    ctx.fillStyle = "#52525B";
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.fillText("MyApp v0.1 (Raw HTML Demo)", 28, 37);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#D4D4D8";
      ctx.lineWidth = 2;
      ctx.fillRect(36, 92 + i * 150, w - 72, 124);
      ctx.strokeRect(36, 92 + i * 150, w - 72, 124);
      ctx.fillStyle = "#71717A";
      ctx.font = "500 20px system-ui, sans-serif";
      ctx.fillText(`Plain form section #${i + 1} — unstyled default inputs`, 60, 145 + i * 150);
      ctx.fillStyle = "#E4E4E7";
      ctx.fillRect(60, 168 + i * 150, 320, 28);
    }
    return c;
  }

  if (sampleId === "terminal") {
    ctx.fillStyle = "#0F1117";
    ctx.fillRect(0, 0, w, h);
    // Sidebar
    ctx.fillStyle = "#151923";
    ctx.fillRect(0, 0, 260, h);
    ctx.fillStyle = "#242B3A";
    ctx.fillRect(260, 0, 1, h);
    ctx.fillStyle = "#94A3B8";
    ctx.font = "600 18px ui-monospace, monospace";
    ctx.fillText("EXPLORER", 28, 48);
    const files = ["src/App.tsx", "src/engine/renderer.ts", "src/data/presets.ts", "src-tauri/lib.rs", ".github/release.yml"];
    files.forEach((f, idx) => {
      if (idx === 1) {
        roundRectPath(ctx, 16, 74 + idx * 46, 228, 36, 8);
        ctx.fillStyle = "rgba(16, 185, 129, 0.16)";
        ctx.fill();
        ctx.fillStyle = "#34D399";
      } else {
        ctx.fillStyle = "#CBD5E1";
      }
      ctx.font = "500 17px ui-monospace, monospace";
      ctx.fillText(f, 30, 98 + idx * 46);
    });
    // Code editor lines
    const lines = [
      ["#7DD3FC", "export async function ", "#F8FAFC", "shipDesktopRelease(tag: string) {"],
      ["#94A3B8", "  // Automated 3-OS signed build + live Tauri updater", "", ""],
      ["#C084FC", "  const ", "#F8FAFC", "targets = ['windows-x64', 'macos-arm64', 'linux-x64'];"],
      ["#C084FC", "  const ", "#F8FAFC", "bundle = await buildSignedArtifacts({ targets, tag });"],
      ["#34D399", "  return ", "#FDE68A", "`Published ${tag} (${bundle.sizeMB} MB) -> latest.json`;"],
      ["#F8FAFC", "}", "", ""],
    ];
    lines.forEach((parts, i) => {
      const y = 110 + i * 44;
      ctx.fillStyle = "#475569";
      ctx.font = "500 18px ui-monospace, monospace";
      ctx.fillText(String(i + 1).padStart(2, " "), 296, y);
      let x = 342;
      for (let p = 0; p < parts.length; p += 2) {
        if (!parts[p + 1]) continue;
        ctx.fillStyle = parts[p];
        ctx.fillText(parts[p + 1], x, y);
        x += ctx.measureText(parts[p + 1]).width;
      }
    });
    // Bottom terminal success card
    roundRectPath(ctx, 296, 430, 930, 310, 14);
    ctx.fillStyle = "#161B26";
    ctx.fill();
    ctx.strokeStyle = "#263043";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#34D399";
    ctx.font = "700 20px ui-monospace, monospace";
    ctx.fillText("✓  ALL 3 TARGETS BUILT & SIGNED IN 2m 14s", 328, 482);
    ctx.fillStyle = "#E2E8F0";
    ctx.font = "500 18px ui-monospace, monospace";
    ctx.fillText("• Windows x64    SnapStudio_0.1.4_x64-setup.exe    3.1 MB", 328, 536);
    ctx.fillText("• macOS arm64    SnapStudio_0.1.4_aarch64.dmg      4.3 MB", 328, 580);
    ctx.fillText("• Linux x64      SnapStudio_0.1.4_amd64.deb        4.7 MB", 328, 624);
    ctx.fillStyle = "#38BDF8";
    ctx.fillText("→ Auto-updater manifest live at releases/latest/download/latest.json", 328, 682);
    return c;
  }

  if (sampleId === "analytics") {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, 240, h);
    ctx.fillStyle = "#E2E8F0";
    ctx.fillRect(240, 0, 1, h);
    ctx.fillStyle = "#0F172A";
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.fillText("Revenue Studio", 28, 52);
    const navs = ["Overview", "Channels", "Conversion", "Customers", "Payouts"];
    navs.forEach((n, i) => {
      if (i === 0) {
        roundRectPath(ctx, 18, 86, 204, 42, 10);
        ctx.fillStyle = "#E6F7F0";
        ctx.fill();
        ctx.fillStyle = "#0E7A56";
      } else {
        ctx.fillStyle = "#64748B";
      }
      ctx.font = "600 17px system-ui, sans-serif";
      ctx.fillText(n, 36, 113 + i * 50);
    });
    // 3 KPI cards
    const kpis = [
      ["Monthly Revenue", "$48,920", "+28.4%"],
      ["Active Pro Users", "1,842", "+19.2%"],
      ["Net Margin", "68.5%", "GO"],
    ];
    kpis.forEach(([lbl, val, badge], i) => {
      const kx = 280 + i * 320;
      roundRectPath(ctx, kx, 44, 296, 134, 14);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#64748B";
      ctx.font = "500 17px system-ui, sans-serif";
      ctx.fillText(lbl, kx + 22, 82);
      ctx.fillStyle = "#0F172A";
      ctx.font = "700 36px system-ui, sans-serif";
      ctx.fillText(val, kx + 22, 138);
      roundRectPath(ctx, kx + 204, 62, 72, 28, 999);
      ctx.fillStyle = "#E6F7F0";
      ctx.fill();
      ctx.fillStyle = "#0E7A56";
      ctx.font = "700 14px system-ui, sans-serif";
      ctx.fillText(badge, kx + 216, 81);
    });
    // Bar chart card
    roundRectPath(ctx, 280, 210, 936, 536, 16);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#E2E8F0";
    ctx.stroke();
    ctx.fillStyle = "#0F172A";
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.fillText("Growth Trajectory (2026)", 312, 258);
    const bars = [140, 190, 165, 240, 290, 265, 340, 390, 360, 420, 445, 480];
    bars.forEach((bh, i) => {
      const bx = 324 + i * 72;
      const by = 690 - bh * 0.78;
      roundRectPath(ctx, bx, by, 44, bh * 0.78, 8);
      ctx.fillStyle = i >= 10 ? "#0E8A63" : "#111827";
      ctx.fill();
    });
    return c;
  }

  if (sampleId === "mobile") {
    ctx.fillStyle = "#FAF7F0";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#111827";
    ctx.font = "700 26px system-ui, sans-serif";
    ctx.fillText("9:41", 44, 54);
    ctx.font = "700 42px Georgia, serif";
    ctx.fillText("Today's Craft", 44, 152);
    roundRectPath(ctx, 44, 196, w - 88, 340, 28);
    const g = ctx.createLinearGradient(44, 196, w - 44, 536);
    g.addColorStop(0, "#10B981");
    g.addColorStop(1, "#0F766E");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.fillText("FEATURED STORY", 78, 252);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 44px Georgia, serif";
    ctx.fillText("One-Person Studio", 78, 320);
    ctx.fillText("Ship Beautifully.", 78, 376);
    for (let i = 0; i < 3; i++) {
      roundRectPath(ctx, 44, 574 + i * 164, w - 88, 138, 22);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.strokeStyle = "#E5E7EB";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#111827";
      ctx.font = "700 26px system-ui, sans-serif";
      ctx.fillText(["Editorial Design Tokens", "Zero-Friction Export", "Daily Auto-Update"][i], 82, 636 + i * 164);
      ctx.fillStyle = "#6B7280";
      ctx.font = "500 20px system-ui, sans-serif";
      ctx.fillText("Crafted for creators who refuse demo UI.", 82, 678 + i * 164);
    }
    return c;
  }

  // Default: "workspace" — Apple / OpenDesign airy creative workspace mockup!
  ctx.fillStyle = "#EEF1F5";
  ctx.fillRect(0, 0, w, h);
  // Left mist rail
  ctx.fillStyle = "#111827";
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillText("Studio Space", 34, 62);
  const items = ["Home", "Templates", "Design Systems", "Brand Kit", "Exports"];
  items.forEach((label, idx) => {
    if (idx === 0) {
      roundRectPath(ctx, 20, 92, 204, 42, 10);
      ctx.fillStyle = "#E2E6EC";
      ctx.fill();
    }
    ctx.fillStyle = idx === 0 ? "#111827" : "#475569";
    ctx.font = idx === 0 ? "600 17px system-ui, sans-serif" : "500 17px system-ui, sans-serif";
    ctx.fillText(label, 42, 119 + idx * 48);
  });
  // Main floating pure-white rounded studio card
  roundRectPath(ctx, 244, 24, w - 268, h - 48, 22);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "rgba(15,23,42,0.06)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Editorial centered hero inside mockup
  ctx.textAlign = "center";
  const cx = 244 + (w - 268) / 2;
  ctx.fillStyle = "#B7F7B0";
  ctx.fillRect(cx + 12, 146, 228, 52);
  ctx.fillStyle = "#111827";
  ctx.font = "700 46px Georgia, serif";
  ctx.fillText("Let's create Showcase", cx, 188);
  ctx.fillStyle = "#64748B";
  ctx.font = "500 19px system-ui, sans-serif";
  ctx.fillText("Good craft starts with a clean stage", cx, 232);

  // Prompt composer box
  roundRectPath(ctx, cx - 350, 272, 700, 146, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 19px system-ui, sans-serif";
  ctx.fillText("Paste any screenshot or drop a UI capture to elevate it...", cx - 322, 322);
  roundRectPath(ctx, cx - 322, 356, 152, 38, 999);
  ctx.fillStyle = "#ECFDF5";
  ctx.fill();
  ctx.fillStyle = "#047857";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("✦ 2× Retina PNG", cx - 304, 381);
  // Send arrow pill
  ctx.beginPath();
  ctx.arc(cx + 306, 375, 22, 0, Math.PI * 2);
  ctx.fillStyle = "#111827";
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillText("↑", cx + 299, 382);

  // 3 clean starter template rows
  const rows = [
    ["Apple Keynote 16:9 Launch Deck", "Mesh aurora backdrop + 3D perspective + glass shadow"],
    ["Xiaohongshu 3:4 Viral Cover Card", "Editorial serif headline + fluorescent highlight marker"],
    ["Before / After Redesign Comparison", "Interactive split slider for side-by-side storytelling"],
  ];
  rows.forEach(([t, sub], i) => {
    const ry = 468 + i * 94;
    roundRectPath(ctx, cx - 350, ry, 108, 68, 12);
    ctx.fillStyle = ["#E0F2FE", "#ECFDF5", "#FEF3C7"][i];
    ctx.fill();
    ctx.fillStyle = "#0F172A";
    ctx.font = "600 19px system-ui, sans-serif";
    ctx.fillText("✦  " + t, cx - 220, ry + 28);
    ctx.fillStyle = "#64748B";
    ctx.font = "400 16px system-ui, sans-serif";
    ctx.fillText(sub, cx - 220, ry + 56);
  });

  return c;
}

let cachedGrainTile: HTMLCanvasElement | null = null;

function getFilmGrainTile(): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  if (cachedGrainTile) return cachedGrainTile;
  const size = 128;
  const tile = document.createElement("canvas");
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext("2d");
  if (!tctx) return null;
  const img = tctx.createImageData(size, size);
  const data = img.data;
  // Deterministic LCG PRNG for organic, flicker-free analog film grain
  let seed = 0x51a97f3b;
  for (let i = 0; i < data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const n = (seed >>> 24) & 0xff;
    data[i] = n;
    data[i + 1] = n;
    data[i + 2] = n;
    data[i + 3] = 22;
  }
  tctx.putImageData(img, 0, 0);
  cachedGrainTile = tile;
  return tile;
}

function scaleRgbaAlpha(color: string, factor: number): string {
  const m = color.match(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)/i);
  if (!m) return color;
  const a = clamp(Number.parseFloat(m[4]) * factor, 0, 0.85);
  return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${a.toFixed(3)})`;
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: StudioState,
  wallpaperImage: CanvasImageSource | null,
  isDarkBackdrop: boolean
) {
  const bp = getBackdropPreset(state.backdropId);
  const glowFactor = clamp(state.glowIntensity ?? 100, 0, 160) / 100;

  if (state.backdropKind === "wallpaper" && wallpaperImage) {
    const imgW = (wallpaperImage as HTMLImageElement).naturalWidth || (wallpaperImage as HTMLCanvasElement).width || w;
    const imgH = (wallpaperImage as HTMLImageElement).naturalHeight || (wallpaperImage as HTMLCanvasElement).height || h;
    const coverScale = Math.max(w / imgW, h / imgH);
    const dw = imgW * coverScale;
    const dh = imgH * coverScale;
    ctx.drawImage(wallpaperImage, (w - dw) / 2, (h - dh) / 2, dw, dh);

    // Subtle editorial scrim so headline & window frame always maintain crisp contrast
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, "rgba(15, 23, 42, 0.34)");
    scrim.addColorStop(0.45, "rgba(15, 23, 42, 0.16)");
    scrim.addColorStop(1, "rgba(15, 23, 42, 0.30)");
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);

    if (glowFactor > 0.02) {
      const rg = ctx.createRadialGradient(w * 0.5, h * 0.15, 0, w * 0.5, h * 0.15, Math.max(w, h) * 0.65);
      rg.addColorStop(0, `rgba(255, 255, 255, ${(0.16 * glowFactor).toFixed(3)})`);
      rg.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (state.backdropKind === "solid") {
    ctx.fillStyle = state.customSolidColor || "#E8F1F8";
    ctx.fillRect(0, 0, w, h);

    if (glowFactor > 0.02) {
      const rg1 = ctx.createRadialGradient(w * 0.2, h * 0.18, 0, w * 0.2, h * 0.18, Math.max(w, h) * 0.62);
      rg1.addColorStop(
        0,
        isDarkBackdrop
          ? `rgba(255, 255, 255, ${(0.14 * glowFactor).toFixed(3)})`
          : `rgba(255, 255, 255, ${(0.48 * glowFactor).toFixed(3)})`
      );
      rg1.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = rg1;
      ctx.fillRect(0, 0, w, h);

      const rg2 = ctx.createRadialGradient(w * 0.84, h * 0.82, 0, w * 0.84, h * 0.82, Math.max(w, h) * 0.54);
      rg2.addColorStop(
        0,
        isDarkBackdrop
          ? `rgba(16, 185, 129, ${(0.14 * glowFactor).toFixed(3)})`
          : `rgba(15, 23, 42, ${(0.07 * glowFactor).toFixed(3)})`
      );
      rg2.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = rg2;
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    const rad = (bp.angleDeg * Math.PI) / 180;
    const x0 = w / 2 - (Math.cos(rad) * w) / 2;
    const y0 = h / 2 - (Math.sin(rad) * h) / 2;
    const x1 = w / 2 + (Math.cos(rad) * w) / 2;
    const y1 = h / 2 + (Math.sin(rad) * h) / 2;

    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, bp.stops[0]);
    grad.addColorStop(0.5, bp.stops[1]);
    grad.addColorStop(1, bp.stops[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (bp.meshOrbs && glowFactor > 0.02) {
      for (const orb of bp.meshOrbs) {
        const ox = orb.x * w;
        const oy = orb.y * h;
        const or = orb.r * Math.max(w, h);
        const rg = ctx.createRadialGradient(ox, oy, 0, ox, oy, or);
        rg.addColorStop(0, scaleRgbaAlpha(orb.color, glowFactor));
        rg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
      }
    }

    if (bp.pattern === "dots") {
      ctx.fillStyle = isDarkBackdrop ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.07)";
      const step = Math.round(Math.max(w, h) / 42);
      for (let y = step; y < h; y += step) {
        for (let x = step; x < w; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, Math.max(1.2, step * 0.045), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (bp.pattern === "grid") {
      ctx.strokeStyle = isDarkBackdrop ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.045)";
      ctx.lineWidth = Math.max(1, w / 1200);
      const step = Math.round(Math.max(w, h) / 22);
      ctx.beginPath();
      for (let x = step; x < w; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = step; y < h; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
    }
  }

  // Optional subtle analog film grain texture across backdrop
  if (state.filmGrain) {
    const tile = getFilmGrainTile();
    if (tile) {
      const pattern = ctx.createPattern(tile, "repeat");
      if (pattern) {
        ctx.save();
        ctx.globalCompositeOperation = isDarkBackdrop ? "screen" : "multiply";
        ctx.globalAlpha = isDarkBackdrop ? 0.36 : 0.24;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }
  }
}

function makeEyebrowFont(size: number): string {
  return `700 ${Math.round(size)}px -apple-system, "PingFang SC", sans-serif`;
}

function makeHeadlineFont(size: number, headlineFont: HeadlineFontId = "editorial"): string {
  const fontSpec = HEADLINE_FONTS[headlineFont] || HEADLINE_FONTS.editorial;
  return `700 ${Math.round(size)}px ${fontSpec.canvasFamily}`;
}

function makeSubtitleFont(size: number): string {
  return `500 ${Math.round(size)}px -apple-system, "PingFang SC", sans-serif`;
}

function fitEyebrow(
  ctx: CanvasRenderingContext2D,
  eyebrow: string,
  baseSize: number,
  minSize: number,
  maxPillW: number,
  basePadX: number
): FittedEyebrow {
  const clean = eyebrow.trim();
  let fontSize = Math.max(10, Math.round(baseSize));
  const floorSize = Math.max(10, Math.round(minSize));

  while (fontSize > floorSize) {
    ctx.font = makeEyebrowFont(fontSize);
    const padX = basePadX * (fontSize / baseSize);
    if (ctx.measureText(clean).width + padX <= maxPillW) {
      break;
    }
    fontSize -= 1;
  }

  ctx.font = makeEyebrowFont(fontSize);
  const padX = basePadX * (fontSize / baseSize);
  const maxTextW = Math.max(24, maxPillW - padX);
  const fittedText = truncateTextWithEllipsis(clean, maxTextW, (s) => ctx.measureText(s).width);
  const pillW = Math.min(maxPillW, ctx.measureText(fittedText).width + padX);
  const pillH = Math.round(fontSize * 1.95);
  return { text: fittedText, fontSize, pillW, pillH };
}

function fitHeadlineBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  baseSize: number,
  minSize: number,
  hardMinSize: number,
  maxWidth: number,
  preferredMaxLines: number,
  hardMaxLines: number,
  maxHeight: number,
  lineHeightRatio: number,
  headlineFont: HeadlineFontId = "editorial"
): FittedTextBlock {
  const src = text.replace(/\r\n?/g, "\n").trim() || "SnapStudio";
  const measureAt = (size: number) => {
    ctx.font = makeHeadlineFont(size, headlineFont);
    return (s: string) => ctx.measureText(s).width;
  };

  const tryFit = (startSize: number, floorSize: number, maxLines: number): FittedTextBlock | null => {
    for (let size = Math.round(startSize); size >= Math.round(floorSize); size -= Math.max(1, Math.round(size * 0.045))) {
      const measure = measureAt(size);
      const usableW = Math.max(80, maxWidth - size * 0.36);
      const lines = wrapBalancedText(src, usableW, maxLines, measure);
      const lineHeight = size * lineHeightRatio;
      const totalHeight = lines.length * lineHeight;
      if (lines.length <= maxLines && totalHeight <= maxHeight) {
        return { lines, fontSize: size, lineHeight, totalHeight };
      }
    }
    // Check exact floorSize if step jumped past it
    const size = Math.round(floorSize);
    const measure = measureAt(size);
    const usableW = Math.max(80, maxWidth - size * 0.36);
    const lines = wrapBalancedText(src, usableW, maxLines, measure);
    const lineHeight = size * lineHeightRatio;
    const totalHeight = lines.length * lineHeight;
    if (lines.length <= maxLines && totalHeight <= maxHeight) {
      return { lines, fontSize: size, lineHeight, totalHeight };
    }
    return null;
  };

  // Pass 1: preferred line budget (e.g. 2 lines on landscape, 3 on 3:4 portrait) down to comfortable minSize
  const firstPass = tryFit(baseSize, minSize, preferredMaxLines);
  if (firstPass) return firstPass;

  // Pass 2: allow up to hardMaxLines (3) and shrink further down to hardMinSize
  const secondPass = tryFit(minSize, hardMinSize, hardMaxLines);
  if (secondPass) return secondPass;

  // Pass 3: extreme essay fallback — clamp to hardMaxLines with clean ellipsis truncation on the last line
  const size = Math.max(12, Math.round(hardMinSize));
  const measure = measureAt(size);
  const usableW = Math.max(80, maxWidth - size * 0.36);
  const rawLines = wrapTextWithRanges(src, usableW, measure);
  const lineHeight = size * lineHeightRatio;
  const maxFitLines = Math.max(1, Math.min(hardMaxLines, Math.floor(maxHeight / lineHeight)));
  const clamped = rawLines.slice(0, maxFitLines);
  if (rawLines.length > maxFitLines && clamped.length > 0) {
    clamped[clamped.length - 1] = truncateWrappedLineWithEllipsis(
      clamped[clamped.length - 1],
      usableW,
      measure
    );
  }
  return {
    lines: clamped,
    fontSize: size,
    lineHeight,
    totalHeight: clamped.length * lineHeight,
  };
}

function fitSubtitleBlock(
  ctx: CanvasRenderingContext2D,
  subtitle: string,
  baseSize: number,
  minSize: number,
  maxWidth: number,
  maxLines: number,
  maxHeight: number
): FittedTextBlock {
  const src = subtitle.replace(/\r\n?/g, "\n").trim();
  const lineHeightRatio = 1.38;

  for (let size = Math.round(baseSize); size >= Math.round(minSize); size -= 1) {
    ctx.font = makeSubtitleFont(size);
    const measure = (s: string) => ctx.measureText(s).width;
    const lines = wrapBalancedText(src, maxWidth, maxLines, measure);
    const lineHeight = size * lineHeightRatio;
    const totalHeight = lines.length * lineHeight;
    if (lines.length <= maxLines && totalHeight <= maxHeight) {
      return { lines, fontSize: size, lineHeight, totalHeight };
    }
  }

  const size = Math.max(11, Math.round(minSize));
  ctx.font = makeSubtitleFont(size);
  const measure = (s: string) => ctx.measureText(s).width;
  const rawLines = wrapTextWithRanges(src, maxWidth, measure);
  const lineHeight = size * lineHeightRatio;
  const clamped = rawLines.slice(0, maxLines);
  if (rawLines.length > maxLines && clamped.length > 0) {
    clamped[clamped.length - 1] = truncateWrappedLineWithEllipsis(
      clamped[clamped.length - 1],
      maxWidth,
      measure
    );
  }
  return {
    lines: clamped,
    fontSize: size,
    lineHeight,
    totalHeight: clamped.length * lineHeight,
  };
}

function drawHeadlineWithHighlight(
  ctx: CanvasRenderingContext2D,
  sourceText: string,
  highlight: string,
  highlightFill: string,
  cx: number,
  topY: number,
  layout: FittedTextBlock,
  textColor: string,
  headlineFont: HeadlineFontId = "editorial"
) {
  const { lines, fontSize, lineHeight } = layout;
  ctx.font = makeHeadlineFont(fontSize, headlineFont);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const segmentsByLine = computeLineHighlightSegments(sourceText, lines, highlight);
  const lineLayouts = lines.map((line, idx) => {
    const lineW = ctx.measureText(line.text).width;
    const startX = cx - lineW / 2;
    const centerY = topY + lineHeight * (idx + 0.5);
    return { line, startX, centerY, segments: segmentsByLine[idx] || [] };
  });

  // Pass 1: Draw all fluorescent highlight pills underneath glyphs so descenders are never obscured
  const padX = fontSize * 0.14;
  const pillH = fontSize * 0.94;
  const pillR = fontSize * 0.14;
  ctx.fillStyle = highlightFill;
  for (const item of lineLayouts) {
    for (const seg of item.segments) {
      const beforeW = ctx.measureText(item.line.text.slice(0, seg.start)).width;
      const hlW = ctx.measureText(item.line.text.slice(seg.start, seg.end)).width;
      if (hlW <= 0) continue;
      roundRectPath(
        ctx,
        item.startX + beforeW - padX,
        item.centerY - pillH * 0.5,
        hlW + padX * 2,
        pillH,
        pillR
      );
      ctx.fill();
    }
  }

  // Pass 2: Draw crisp editorial headline glyphs on top
  ctx.fillStyle = textColor;
  for (const item of lineLayouts) {
    ctx.fillText(item.line.text, item.startX, item.centerY);
  }
}

function renderFramedDeviceCard(
  ctx: CanvasRenderingContext2D,
  opts: {
    src: CanvasImageSource;
    cropRect: { sx: number; sy: number; sw: number; sh: number };
    frame: FrameStyleId;
    cx: number;
    cy: number;
    availW: number;
    availH: number;
    radius: number;
    shadow: number;
    tilt: StudioState["tilt"];
    browserUrl: string;
    isDarkBackdrop: boolean;
    k: number;
    compare?: {
      beforeSrc: CanvasImageSource;
      beforeCrop: { sx: number; sy: number; sw: number; sh: number };
      splitPct: number;
      leftLabel: string;
      rightLabel: string;
    };
  }
) {
  const { src, cropRect, frame, cx, cy, availW, availH, radius, shadow, tilt, browserUrl, isDarkBackdrop, k, compare } =
    opts;
  const isIphone = frame === "iphone";
  const chromeH = frame === "macos" ? 42 * k : frame === "browser" ? 50 * k : 0;
  const outerPad = frame === "glass" ? 14 * k : isIphone ? 14 * k : 0;

  const fitScale = Math.min(
    Math.max(20, availW - outerPad * 2) / cropRect.sw,
    Math.max(20, availH - chromeH - outerPad * 2) / cropRect.sh
  );
  const drawW = cropRect.sw * fitScale;
  const drawH = cropRect.sh * fitScale;
  const boxW = drawW + outerPad * 2;
  const boxH = drawH + chromeH + outerPad * 2;
  const bx = -boxW / 2;
  const by = -boxH / 2;
  const innerRad = isIphone ? Math.max(24 * k, Math.min(drawW * 0.14, Math.max(24 * k, radius * k))) : radius * k;
  const outerRad = isIphone ? innerRad + 10 * k : frame === "glass" ? innerRad + 6 * k : innerRad;

  ctx.save();
  ctx.translate(cx, cy);

  if (tilt === "left") {
    ctx.transform(0.96, 0.032, -0.028, 0.97, 0, 0);
  } else if (tilt === "right") {
    ctx.transform(0.96, -0.032, 0.028, 0.97, 0, 0);
  } else if (tilt === "hero") {
    ctx.transform(0.98, -0.018, 0.045, 0.94, 0, 6 * k);
  }

  if (shadow > 0) {
    const s = shadow / 100;
    ctx.save();
    roundRectPath(ctx, bx, by, boxW, boxH, outerRad);
    ctx.shadowColor = isDarkBackdrop ? `rgba(0,0,0,${0.62 * s})` : `rgba(15,23,42,${0.26 * s})`;
    ctx.shadowBlur = 72 * k * s;
    ctx.shadowOffsetY = 30 * k * s;
    ctx.fillStyle = isIphone ? "#0F1117" : isDarkBackdrop ? "#0F1117" : "#FFFFFF";
    ctx.fill();
    ctx.restore();
  }

  if (frame === "glass") {
    roundRectPath(ctx, bx, by, boxW, boxH, outerRad);
    ctx.fillStyle = isDarkBackdrop ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.52)";
    ctx.fill();
    ctx.strokeStyle = isDarkBackdrop ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2 * k;
    ctx.stroke();
  } else if (isIphone) {
    ctx.fillStyle = "#334155";
    roundRectPath(ctx, bx - 3 * k, by + boxH * 0.2, 3 * k, 36 * k, 1.8 * k);
    ctx.fill();
    roundRectPath(ctx, bx - 3 * k, by + boxH * 0.3, 3 * k, 36 * k, 1.8 * k);
    ctx.fill();
    roundRectPath(ctx, bx + boxW, by + boxH * 0.24, 3 * k, 52 * k, 1.8 * k);
    ctx.fill();

    roundRectPath(ctx, bx, by, boxW, boxH, outerRad);
    const tiGrad = ctx.createLinearGradient(bx, by, bx + boxW, by + boxH);
    tiGrad.addColorStop(0, "#2C313C");
    tiGrad.addColorStop(0.5, "#11141B");
    tiGrad.addColorStop(1, "#252B36");
    ctx.fillStyle = tiGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
    ctx.lineWidth = 2.2 * k;
    ctx.stroke();

    roundRectPath(ctx, bx + 3.5 * k, by + 3.5 * k, boxW - 7 * k, boxH - 7 * k, Math.max(10 * k, outerRad - 3.5 * k));
    ctx.fillStyle = "#080A0F";
    ctx.fill();
  }

  ctx.save();
  roundRectPath(ctx, bx + outerPad, by + outerPad, drawW, drawH + chromeH, innerRad);
  ctx.clip();

  if (chromeH > 0) {
    ctx.fillStyle = isDarkBackdrop ? "#1C2029" : "#F8FAFC";
    ctx.fillRect(bx + outerPad, by + outerPad, drawW, chromeH);
    ctx.fillStyle = isDarkBackdrop ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)";
    ctx.fillRect(bx + outerPad, by + outerPad + chromeH - 1 * k, drawW, 1 * k);

    const dotY = by + outerPad + chromeH / 2;
    const dotColors = ["#FF5F56", "#FFBD2E", "#27C93F"];
    dotColors.forEach((col, i) => {
      ctx.beginPath();
      ctx.arc(bx + outerPad + (22 + i * 22) * k, dotY, 6.2 * k, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });

    if (frame === "browser") {
      const pillW = Math.min(drawW * 0.48, 420 * k);
      const pillH = 26 * k;
      roundRectPath(ctx, -pillW / 2, dotY - pillH / 2, pillW, pillH, 8 * k);
      ctx.fillStyle = isDarkBackdrop ? "rgba(255,255,255,0.07)" : "#EEF2F6";
      ctx.fill();
      ctx.fillStyle = isDarkBackdrop ? "#94A3B8" : "#64748B";
      ctx.font = `500 ${Math.round(13.5 * k)}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(browserUrl || "snapstudio.app", 0, dotY + 0.5 * k);
    }
  }

  const imgX = bx + outerPad;
  const imgY = by + outerPad + chromeH;

  if (compare) {
    const splitX = imgX + drawW * (clamp(compare.splitPct, 10, 90) / 100);
    ctx.drawImage(src, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, imgX, imgY, drawW, drawH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(imgX, imgY, splitX - imgX, drawH);
    ctx.clip();
    ctx.drawImage(
      compare.beforeSrc,
      compare.beforeCrop.sx,
      compare.beforeCrop.sy,
      compare.beforeCrop.sw,
      compare.beforeCrop.sh,
      imgX,
      imgY,
      drawW,
      drawH
    );
    ctx.restore();

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(splitX - 1.5 * k, imgY, 3 * k, drawH);
    ctx.beginPath();
    ctx.arc(splitX, imgY + drawH / 2, 20 * k, 0, Math.PI * 2);
    ctx.fillStyle = "#111827";
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2.5 * k;
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 ${Math.round(16 * k)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("↔", splitX, imgY + drawH / 2);

    const pillY = imgY + drawH - 44 * k;
    const drawTag = (txt: string, tx: number, bg: string) => {
      ctx.font = `700 ${Math.round(14 * k)}px -apple-system, sans-serif`;
      const tw = ctx.measureText(txt).width + 22 * k;
      roundRectPath(ctx, tx, pillY, tw, 28 * k, 999);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "left";
      ctx.fillText(txt, tx + 11 * k, pillY + 14.5 * k);
    };
    drawTag(compare.leftLabel || "Before", imgX + 16 * k, "rgba(15,23,42,0.78)");
    const rTxt = compare.rightLabel || "After";
    ctx.font = `700 ${Math.round(14 * k)}px -apple-system, sans-serif`;
    const rTw = ctx.measureText(rTxt).width + 22 * k;
    drawTag(rTxt, imgX + drawW - rTw - 16 * k, "rgba(14,138,99,0.92)");
  } else {
    ctx.drawImage(src, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, imgX, imgY, drawW, drawH);
  }

  if (isIphone) {
    const islandW = Math.min(drawW * 0.3, 126 * k);
    const islandH = Math.max(12 * k, Math.min(24 * k, drawH * 0.036));
    const islandY = imgY + Math.max(7 * k, drawH * 0.014);
    roundRectPath(ctx, -islandW / 2, islandY, islandW, islandH, islandH / 2);
    ctx.fillStyle = "#080A0F";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(islandW * 0.28, islandY + islandH / 2, islandH * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "#1E293B";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(islandW * 0.28 - islandH * 0.06, islandY + islandH / 2 - islandH * 0.06, islandH * 0.08, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(56, 189, 248, 0.55)";
    ctx.fill();

    const homeW = Math.min(drawW * 0.34, 140 * k);
    const homeH = Math.max(3.5 * k, 4.5 * k);
    const homeY = imgY + drawH - Math.max(10 * k, drawH * 0.02);
    roundRectPath(ctx, -homeW / 2, homeY, homeW, homeH, homeH / 2);
    ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
    ctx.fill();
  }

  ctx.restore();

  roundRectPath(ctx, bx + outerPad, by + outerPad, drawW, drawH + chromeH, innerRad);
  ctx.strokeStyle = isIphone
    ? "rgba(255,255,255,0.12)"
    : isDarkBackdrop
      ? "rgba(255,255,255,0.16)"
      : "rgba(15,23,42,0.10)";
  ctx.lineWidth = 1.5 * k;
  ctx.stroke();

  ctx.restore();
}

export function renderStudioCanvas(
  canvas: HTMLCanvasElement,
  state: StudioState,
  primaryImage: CanvasImageSource | null,
  beforeImage: CanvasImageSource | null,
  exportScale = 1,
  selectedAnnotationId: string | null = null,
  wallpaperImage: CanvasImageSource | null = null
): void {
  const spec = getAspectSpec(state.aspect);
  const w = Math.round(spec.width * exportScale);
  const h = Math.round(spec.height * exportScale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  const rawBp = getBackdropPreset(state.backdropId);
  const isDarkBackdrop =
    state.backdropKind === "wallpaper" && wallpaperImage
      ? true
      : state.backdropKind === "solid"
        ? isHexColorDark(state.customSolidColor || "#E8F1F8")
        : rawBp.isDark;
  const bp = { ...rawBp, isDark: isDarkBackdrop };
  const k = w / 1600; // proportional scale factor
  const isPortrait = state.aspect === "3:4";
  const isSquare = state.aspect === "1:1";
  const tk = isPortrait ? w / 1200 : k; // bold magazine typography scale for 3:4 covers

  drawBackdrop(ctx, w, h, state, wallpaperImage, isDarkBackdrop);

  const pad = state.padding * k * (isPortrait ? 0.95 : 0.9);
  const footerH = state.showWatermark ? 44 * k : 0;

  let actualHeaderBottom = 0;

  // Editorial Magazine Header (OpenDesign-inspired, responsive safe wrap + adaptive font shrink)
  if (state.showHeader) {
    const textColor = bp.isDark ? "#F8FAFC" : "#0F172A";
    const subColor = bp.isDark ? "rgba(226,232,240,0.78)" : "rgba(51,65,85,0.82)";
    const hlFill = HIGHLIGHT_COLORS[state.highlightColor]?.fill || "#B7F7B0";

    const safePadX = Math.max(isPortrait ? 64 * tk : 72 * k, pad * 0.9);
    const maxHeaderW = Math.max(160, w - safePadX * 2);
    const topY = isPortrait ? 64 * tk : isSquare ? 42 * k : Math.max(20 * k, pad * 0.4);
    let curY = topY;

    if (state.eyebrow.trim()) {
      const fittedEyebrow = fitEyebrow(
        ctx,
        state.eyebrow,
        (isPortrait ? 19 : 15) * tk,
        (isPortrait ? 13 : 11) * tk,
        maxHeaderW,
        (isPortrait ? 36 : 26) * tk
      );
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = makeEyebrowFont(fittedEyebrow.fontSize);
      roundRectPath(ctx, w / 2 - fittedEyebrow.pillW / 2, curY, fittedEyebrow.pillW, fittedEyebrow.pillH, 999);
      ctx.fillStyle = bp.isDark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.78)";
      ctx.fill();
      ctx.fillStyle = bp.isDark ? "#E2E8F0" : "#334155";
      ctx.fillText(fittedEyebrow.text, w / 2, curY + fittedEyebrow.pillH / 2 + 0.5 * tk);
      curY += fittedEyebrow.pillH + (isPortrait ? 22 * tk : 14 * k);
    }

    const headlineSource = state.headline.replace(/\r\n?/g, "\n").trim() || "SnapStudio";
    const baseTitleSize = isPortrait ? 64 * tk : isSquare ? 48 * k : 44 * k;
    const minTitleSize = isPortrait ? 32 * tk : isSquare ? 26 * k : 24 * k;
    const hardMinTitleSize = isPortrait ? 22 * tk : 18 * k;
    const preferredMaxLines = isPortrait || isSquare ? 3 : 2;
    const maxHeadlineH = isPortrait ? 260 * tk : isSquare ? 190 * k : 136 * k;

    const headlineLayout = fitHeadlineBlock(
      ctx,
      headlineSource,
      baseTitleSize,
      minTitleSize,
      hardMinTitleSize,
      maxHeaderW,
      preferredMaxLines,
      3,
      maxHeadlineH,
      1.26,
      state.headlineFont
    );

    drawHeadlineWithHighlight(
      ctx,
      headlineSource,
      state.highlightWord,
      bp.isDark ? "rgba(134,239,172,0.28)" : hlFill,
      w / 2,
      curY,
      headlineLayout,
      textColor,
      state.headlineFont
    );
    curY += headlineLayout.totalHeight;

    if (state.subtitle.trim()) {
      curY += isPortrait ? 14 * tk : 8 * k;
      const subLayout = fitSubtitleBlock(
        ctx,
        state.subtitle,
        (isPortrait ? 24 : 19) * tk,
        (isPortrait ? 15 : 13) * tk,
        maxHeaderW,
        2,
        isPortrait ? 86 * tk : 56 * k
      );
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = makeSubtitleFont(subLayout.fontSize);
      ctx.fillStyle = subColor;
      subLayout.lines.forEach((line, idx) => {
        const ly = curY + subLayout.lineHeight * (idx + 0.5);
        ctx.fillText(line.text, w / 2, ly);
      });
      curY += subLayout.totalHeight;
    }

    actualHeaderBottom = curY;
  }

  // Compute source image dimensions (respecting non-destructive 4-edge crop)
  const src = primaryImage || createProceduralSample(state.sampleId, "after");
  const rawImgW = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width || 1280;
  const rawImgH = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height || 800;
  const cropRect = computeSourceCropRect(rawImgW, rawImgH, state);
  const imgW = cropRect.sw;
  const imgH = cropRect.sh;

  const headerGap = state.showHeader ? (isPortrait ? 34 * tk : 22 * k) : 0;
  const topSafe = state.showHeader ? actualHeaderBottom + headerGap : pad * 0.8;
  const bottomSafe = footerH + pad * 0.8;
  const stageH = Math.max(200, h - topSafe - bottomSafe);
  const availW = Math.max(200, w - pad * 2) * (state.scale / 100);
  const tiltVerticalMargin = state.tilt === "flat" ? 0 : Math.abs(0.034 * availW);
  const maxCardH = Math.max(160, h - topSafe - footerH - 14 * k - tiltVerticalMargin);

  const availH = Math.min(maxCardH, stageH * (state.scale / 100));
  const cx = w / 2;
  const centeredCy = topSafe + (h - topSafe - bottomSafe) / 2;

  if (state.mode === "duo") {
    const duoLayout = state.duoLayout || "desktop-mobile";
    const secondarySrc =
      beforeImage || createProceduralSample(duoLayout === "desktop-mobile" ? "mobile" : "terminal", "after");
    const secRawW = (secondarySrc as HTMLImageElement).naturalWidth || (secondarySrc as HTMLCanvasElement).width || 760;
    const secRawH = (secondarySrc as HTMLImageElement).naturalHeight || (secondarySrc as HTMLCanvasElement).height || 1120;
    const secCrop = computeSourceCropRect(secRawW, secRawH, { cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0 });

    const rects = computeDuoCardLayout(cx, centeredCy, availW, availH, duoLayout, 28 * k);
    const leftFrame: FrameStyleId = state.frame === "iphone" && duoLayout === "desktop-mobile" ? "macos" : state.frame;
    const rightFrame: FrameStyleId = duoLayout === "desktop-mobile" ? "iphone" : state.frame;

    renderFramedDeviceCard(ctx, {
      src,
      cropRect,
      frame: leftFrame,
      cx: rects.left.cx,
      cy: rects.left.cy,
      availW: rects.left.maxW,
      availH: rects.left.maxH,
      radius: state.radius,
      shadow: state.shadow,
      tilt: state.tilt,
      browserUrl: state.browserUrl,
      isDarkBackdrop: bp.isDark,
      k,
    });

    renderFramedDeviceCard(ctx, {
      src: secondarySrc,
      cropRect: secCrop,
      frame: rightFrame,
      cx: rects.right.cx,
      cy: rects.right.cy,
      availW: rects.right.maxW,
      availH: rects.right.maxH,
      radius: state.radius,
      shadow: state.shadow,
      tilt: state.tilt,
      browserUrl: state.browserUrl,
      isDarkBackdrop: bp.isDark,
      k,
    });
  } else {
    const isIphone = state.frame === "iphone";
    const chromeH = state.frame === "macos" ? 42 * k : state.frame === "browser" ? 50 * k : 0;
    const outerPad = state.frame === "glass" ? 14 * k : isIphone ? 14 * k : 0;
    const fitScale = Math.min((availW - outerPad * 2) / imgW, (availH - chromeH - outerPad * 2) / imgH);
    const boxW = imgW * fitScale + outerPad * 2;
    const boxH = imgH * fitScale + chromeH + outerPad * 2;
    const tiltAllowance = state.tilt === "flat" ? 0 : Math.abs(0.032 * boxW * 0.5);
    const cy = Math.max(topSafe + boxH / 2 + tiltAllowance, centeredCy);

    let compareCfg:
      | {
          beforeSrc: CanvasImageSource;
          beforeCrop: { sx: number; sy: number; sw: number; sh: number };
          splitPct: number;
          leftLabel: string;
          rightLabel: string;
        }
      | undefined;

    if (state.mode === "compare") {
      const bSrc = beforeImage || createProceduralSample(state.sampleId, "before");
      const bRawW = (bSrc as HTMLImageElement).naturalWidth || (bSrc as HTMLCanvasElement).width || rawImgW;
      const bRawH = (bSrc as HTMLImageElement).naturalHeight || (bSrc as HTMLCanvasElement).height || rawImgH;
      compareCfg = {
        beforeSrc: bSrc,
        beforeCrop: computeSourceCropRect(bRawW, bRawH, state),
        splitPct: state.compareSplit,
        leftLabel: state.compareLeftLabel,
        rightLabel: state.compareRightLabel,
      };
    }

    renderFramedDeviceCard(ctx, {
      src,
      cropRect,
      frame: state.frame,
      cx,
      cy,
      availW,
      availH,
      radius: state.radius,
      shadow: state.shadow,
      tilt: state.tilt,
      browserUrl: state.browserUrl,
      isDarkBackdrop: bp.isDark,
      k,
      compare: compareCfg,
    });
  }

  // Annotations (True Pixel Mosaic, Spotlight, Bezier Arrows, Step Badges ①②③ & Text Callout Bubbles)
  for (const ann of state.annotations) {
    drawCanvasAnnotation(ctx, canvas, ann, w, h, exportScale, k, bp.isDark, selectedAnnotationId === ann.id);
  }

  // Subtle Editorial Watermark Footer
  if (state.showWatermark && state.watermark.trim()) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.round(14.5 * k)}px -apple-system, sans-serif`;
    ctx.fillStyle = bp.isDark ? "rgba(226,232,240,0.48)" : "rgba(51,65,85,0.48)";
    ctx.fillText(state.watermark, w / 2, h - 22 * k);
  }
}

function drawSelectionOutline(ctx: CanvasRenderingContext2D, ann: CanvasAnnotation, w: number, h: number, k: number) {
  const b = getAnnotationBoundsPx(ann, w, h);
  const pad = 6 * k;
  const rx = b.x - pad;
  const ry = b.y - pad;
  const rw = b.w + pad * 2;
  const rh = b.h + pad * 2;

  ctx.save();
  roundRectPath(ctx, rx, ry, rw, rh, 10 * k);
  ctx.strokeStyle = "#10B981";
  ctx.lineWidth = 2 * k;
  ctx.setLineDash([7 * k, 5 * k]);
  ctx.stroke();
  ctx.setLineDash([]);

  const corners = [
    [rx, ry],
    [rx + rw, ry],
    [rx, ry + rh],
    [rx + rw, ry + rh],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2 * k, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#10B981";
    ctx.lineWidth = 1.8 * k;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCanvasAnnotation(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  ann: CanvasAnnotation,
  w: number,
  h: number,
  exportScale: number,
  k: number,
  isDarkBackdrop: boolean,
  isSelected: boolean
) {
  const colorSpec = ANNOTATION_COLORS[resolveAnnotationColor(ann)];

  if (ann.kind === "blur") {
    const ax = ann.x * w;
    const ay = ann.y * h;
    const aw = ann.w * w;
    const ah = ann.h * h;
    if (aw < 6 || ah < 6) return;
    drawMosaicRedaction(ctx, canvas, ax, ay, aw, ah, exportScale, k, isDarkBackdrop);
    if (isSelected) drawSelectionOutline(ctx, ann, w, h, k);
    return;
  }

  if (ann.kind === "spotlight") {
    const ax = ann.x * w;
    const ay = ann.y * h;
    const aw = ann.w * w;
    const ah = ann.h * h;
    if (aw < 6 || ah < 6) return;
    ctx.save();
    roundRectPath(ctx, ax, ay, aw, ah, 10 * k);
    ctx.strokeStyle = colorSpec.stroke;
    ctx.lineWidth = 3.5 * k;
    ctx.stroke();
    ctx.fillStyle = colorSpec.softFill;
    ctx.fill();
    ctx.restore();
    if (isSelected) drawSelectionOutline(ctx, ann, w, h, k);
    return;
  }

  if (ann.kind === "arrow") {
    const x1 = ann.x * w;
    const y1 = ann.y * h;
    const x2 = (ann.x2 ?? ann.x) * w;
    const y2 = (ann.y2 ?? ann.y) * h;
    if (Math.hypot(x2 - x1, y2 - y1) < 12 * k) return;

    const cp = computeBezierArrowControlPoint(x1, y1, x2, y2);
    const angle = Math.atan2(y2 - cp.y, x2 - cp.x);
    const headLen = 22 * k;
    const headSpread = Math.PI / 6.2;
    const lineEndX = x2 - Math.cos(angle) * (headLen * 0.65);
    const lineEndY = y2 - Math.sin(angle) * (headLen * 0.65);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Subtle elevation halo so arrows pop cleanly on both light and dark UI captures
    ctx.shadowColor = "rgba(15, 23, 42, 0.24)";
    ctx.shadowBlur = 10 * k;
    ctx.shadowOffsetY = 4 * k;

    // Outer crisp white contrast stroke
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cp.x, cp.y, lineEndX, lineEndY);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = 9.5 * k;
    ctx.stroke();

    // Inner saturated Bezier shaft
    ctx.shadowColor = "transparent";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cp.x, cp.y, lineEndX, lineEndY);
    ctx.strokeStyle = colorSpec.stroke;
    ctx.lineWidth = 5.5 * k;
    ctx.stroke();

    // Tail anchor dot
    ctx.beginPath();
    ctx.arc(x1, y1, 4.8 * k, 0, Math.PI * 2);
    ctx.fillStyle = colorSpec.fill;
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2 * k;
    ctx.stroke();

    // Sharp solid arrowhead aligned to final Bezier tangent
    const leftX = x2 - headLen * Math.cos(angle - headSpread);
    const leftY = y2 - headLen * Math.sin(angle - headSpread);
    const rightX = x2 - headLen * Math.cos(angle + headSpread);
    const rightY = y2 - headLen * Math.sin(angle + headSpread);
    const notchX = x2 - headLen * 0.72 * Math.cos(angle);
    const notchY = y2 - headLen * 0.72 * Math.sin(angle);

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(notchX, notchY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fillStyle = colorSpec.fill;
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2.2 * k;
    ctx.stroke();
    ctx.restore();

    if (isSelected) drawSelectionOutline(ctx, ann, w, h, k);
    return;
  }

  if (ann.kind === "step") {
    const cx = ann.x * w;
    const cy = ann.y * h;
    const r = 21 * k;
    const numStr = String(ann.stepNumber ?? 1);

    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.28)";
    ctx.shadowBlur = 14 * k;
    ctx.shadowOffsetY = 5 * k;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = colorSpec.fill;
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 3 * k;
    ctx.stroke();

    ctx.fillStyle = colorSpec.text;
    ctx.font = `700 ${Math.round((numStr.length > 1 ? 19 : 22) * k)}px -apple-system, "SF Pro Display", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(numStr, cx, cy + 1 * k);
    ctx.restore();

    if (isSelected) drawSelectionOutline(ctx, ann, w, h, k);
    return;
  }

  if (ann.kind === "callout") {
    const rawText = (ann.text || "核心亮点").trim() || "核心亮点";
    const fontSize = Math.round(21 * k);
    ctx.save();
    ctx.font = `600 ${fontSize}px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;
    const { boxW, boxH, padX } = estimateCalloutBoxPx(rawText, w, k, (s) => ctx.measureText(s).width);
    const pointerH = 10 * k;
    const pointerW = 14 * k;
    const anchorX = ann.x * w;
    const cx = Math.min(w - boxW / 2 - 12 * k, Math.max(boxW / 2 + 12 * k, anchorX));
    const bx = cx - boxW / 2;
    const by = Math.max(12 * k, ann.y * h - boxH - pointerH);
    const tipX = Math.min(bx + boxW - 18 * k, Math.max(bx + 18 * k, anchorX));
    const tipY = by + boxH + pointerH;

    // Elevated pill body + clean pointer tail
    ctx.shadowColor = "rgba(15, 23, 42, 0.25)";
    ctx.shadowBlur = 16 * k;
    ctx.shadowOffsetY = 6 * k;

    roundRectPath(ctx, bx, by, boxW, boxH, 12 * k);
    ctx.fillStyle = colorSpec.fill;
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.beginPath();
    ctx.moveTo(tipX - pointerW / 2, by + boxH - 1 * k);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX + pointerW / 2, by + boxH - 1 * k);
    ctx.closePath();
    ctx.fillStyle = colorSpec.fill;
    ctx.fill();

    // Crisp outer specular ring
    roundRectPath(ctx, bx, by, boxW, boxH, 12 * k);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
    ctx.lineWidth = 2.2 * k;
    ctx.stroke();

    const maxTextW = Math.max(40 * k, boxW - padX * 2);
    const fitted = truncateTextWithEllipsis(rawText, maxTextW, (s) => ctx.measureText(s).width);
    ctx.fillStyle = colorSpec.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fitted, cx, by + boxH / 2 + 0.5 * k);
    ctx.restore();

    if (isSelected) drawSelectionOutline(ctx, ann, w, h, k);
  }
}

export function renderOriginalPreviewCanvas(
  canvas: HTMLCanvasElement,
  state: StudioState,
  primaryImage: CanvasImageSource | null,
  beforeImage: CanvasImageSource | null
): void {
  const spec = getAspectSpec(state.aspect);
  const w = spec.width;
  const h = spec.height;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const k = w / 1600;
  ctx.fillStyle = "#F1F5F9";
  ctx.fillRect(0, 0, w, h);

  // Subtle neutral studio checkerboard so transparent/cropped captures stay crisp
  const cell = Math.max(16, Math.round(28 * k));
  ctx.fillStyle = "#E2E8F0";
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      if ((Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0) {
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }

  const src =
    state.mode === "compare" && beforeImage
      ? beforeImage
      : primaryImage || createProceduralSample(state.sampleId, state.mode === "compare" ? "before" : "after");
  const imgW = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width || 1280;
  const imgH = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height || 800;

  const margin = 40 * k;
  const fit = Math.min((w - margin * 2) / imgW, (h - margin * 2) / imgH);
  const dw = imgW * fit;
  const dh = imgH * fit;
  const dx = (w - dw) / 2;
  const dy = (h - dh) / 2;

  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.14)";
  ctx.shadowBlur = 24 * k;
  ctx.shadowOffsetY = 8 * k;
  ctx.drawImage(src, dx, dy, dw, dh);
  ctx.restore();
}

export function listBackdropIds(): string[] {
  return BACKDROPS.map((b) => b.id);
}
