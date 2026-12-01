import {
  BACKDROPS,
  HIGHLIGHT_COLORS,
  SampleId,
  StudioState,
  getAspectSpec,
  getBackdropPreset,
} from "../data/presets";

export interface RenderDimensions {
  width: number;
  height: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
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
    ctx.fillText("• Windows x64    SnapStudio_0.1.0_x64-setup.exe    3.1 MB", 328, 536);
    ctx.fillText("• macOS arm64    SnapStudio_0.1.0_aarch64.dmg      4.3 MB", 328, 580);
    ctx.fillText("• Linux x64      SnapStudio_0.1.0_amd64.deb        4.7 MB", 328, 624);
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

function drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, backdropId: string) {
  const bp = getBackdropPreset(backdropId);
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

  if (bp.meshOrbs) {
    for (const orb of bp.meshOrbs) {
      const ox = orb.x * w;
      const oy = orb.y * h;
      const or = orb.r * Math.max(w, h);
      const rg = ctx.createRadialGradient(ox, oy, 0, ox, oy, or);
      rg.addColorStop(0, orb.color);
      rg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }
  }

  if (bp.pattern === "dots") {
    ctx.fillStyle = bp.isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.07)";
    const step = Math.round(Math.max(w, h) / 42);
    for (let y = step; y < h; y += step) {
      for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.2, step * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (bp.pattern === "grid") {
    ctx.strokeStyle = bp.isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.045)";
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

function drawHeadlineWithHighlight(
  ctx: CanvasRenderingContext2D,
  text: string,
  highlight: string,
  highlightFill: string,
  cx: number,
  y: number,
  fontSize: number,
  textColor: string
) {
  ctx.font = `700 ${fontSize}px Georgia, "Songti SC", "PingFang SC", serif`;
  ctx.textBaseline = "middle";
  const totalW = ctx.measureText(text).width;
  const startX = cx - totalW / 2;

  const cleanHl = highlight.trim();
  if (cleanHl && text.includes(cleanHl)) {
    const idx = text.indexOf(cleanHl);
    const before = text.slice(0, idx);
    const beforeW = ctx.measureText(before).width;
    const hlW = ctx.measureText(cleanHl).width;
    const padX = fontSize * 0.14;
    const padY = fontSize * 0.12;
    roundRectPath(ctx, startX + beforeW - padX, y - fontSize * 0.48 - padY * 0.2, hlW + padX * 2, fontSize * 0.96, fontSize * 0.14);
    ctx.fillStyle = highlightFill;
    ctx.fill();
  }

  ctx.textAlign = "left";
  ctx.fillStyle = textColor;
  ctx.fillText(text, startX, y);
}

export function renderStudioCanvas(
  canvas: HTMLCanvasElement,
  state: StudioState,
  primaryImage: CanvasImageSource | null,
  beforeImage: CanvasImageSource | null,
  exportScale = 1
): void {
  const spec = getAspectSpec(state.aspect);
  const w = Math.round(spec.width * exportScale);
  const h = Math.round(spec.height * exportScale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const bp = getBackdropPreset(state.backdropId);
  const k = w / 1600; // proportional scale factor
  const isPortrait = state.aspect === "3:4";
  const tk = isPortrait ? (w / 1200) * 1.0 : k; // bold magazine typography scale for 3:4 covers

  drawBackdrop(ctx, w, h, state.backdropId);

  const pad = state.padding * k * (isPortrait ? 0.95 : 0.9);
  const headerH = state.showHeader ? (isPortrait ? 310 * tk : 132 * k) : 0;
  const footerH = state.showWatermark ? 44 * k : 0;

  // Editorial Magazine Header (OpenDesign-inspired!)
  if (state.showHeader) {
    const textColor = bp.isDark ? "#F8FAFC" : "#0F172A";
    const subColor = bp.isDark ? "rgba(226,232,240,0.78)" : "rgba(51,65,85,0.82)";
    const hlFill = HIGHLIGHT_COLORS[state.highlightColor]?.fill || "#B7F7B0";

    const topY = isPortrait ? 72 * tk : pad * 0.42;
    if (state.eyebrow.trim()) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `700 ${Math.round((isPortrait ? 19 : 15) * tk)}px -apple-system, sans-serif`;
      const ew = ctx.measureText(state.eyebrow).width + (isPortrait ? 36 : 26) * tk;
      const eh = (isPortrait ? 38 : 28) * tk;
      roundRectPath(ctx, w / 2 - ew / 2, topY, ew, eh, 999);
      ctx.fillStyle = bp.isDark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.78)";
      ctx.fill();
      ctx.fillStyle = bp.isDark ? "#E2E8F0" : "#334155";
      ctx.fillText(state.eyebrow, w / 2, topY + eh / 2 + 0.5 * tk);
    }

    const titleSize = Math.round((isPortrait ? 64 : 44) * tk);
    const titleY = topY + (state.eyebrow.trim() ? (isPortrait ? 92 : 58) * tk : 34 * tk);
    drawHeadlineWithHighlight(
      ctx,
      state.headline || "SnapStudio",
      state.highlightWord,
      bp.isDark ? "rgba(134,239,172,0.28)" : hlFill,
      w / 2,
      titleY,
      titleSize,
      textColor
    );

    if (state.subtitle.trim()) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `500 ${Math.round((isPortrait ? 24 : 19) * tk)}px -apple-system, "PingFang SC", sans-serif`;
      ctx.fillStyle = subColor;
      ctx.fillText(state.subtitle, w / 2, titleY + titleSize * (isPortrait ? 1.05 : 0.92));
    }
  }

  // Compute source image dimensions
  const src = primaryImage || createProceduralSample(state.sampleId, "after");
  const imgW = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width || 1280;
  const imgH = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height || 800;

  const availW = Math.max(200, w - pad * 2) * (state.scale / 100);
  const availH = Math.max(200, h - pad * 1.6 - headerH - footerH) * (state.scale / 100);

  const chromeH = state.frame === "macos" ? 42 * k : state.frame === "browser" ? 50 * k : 0;
  const glassPad = state.frame === "glass" ? 14 * k : 0;

  const fitScale = Math.min((availW - glassPad * 2) / imgW, (availH - chromeH - glassPad * 2) / imgH);
  const drawW = imgW * fitScale;
  const drawH = imgH * fitScale;
  const boxW = drawW + glassPad * 2;
  const boxH = drawH + chromeH + glassPad * 2;

  const cx = w / 2;
  const cy = headerH + (h - headerH - footerH) / 2 + (state.showHeader ? 8 * k : 0);
  const bx = -boxW / 2;
  const by = -boxH / 2;
  const rad = state.radius * k;

  ctx.save();
  ctx.translate(cx, cy);

  // Subtle cinematic 3D tilt transform
  if (state.tilt === "left") {
    ctx.transform(0.96, 0.032, -0.028, 0.97, 0, 0);
  } else if (state.tilt === "right") {
    ctx.transform(0.96, -0.032, 0.028, 0.97, 0, 0);
  } else if (state.tilt === "hero") {
    ctx.transform(0.98, -0.018, 0.045, 0.94, 0, 6 * k);
  }

  // Multi-layer Apple ambient drop shadow
  if (state.shadow > 0) {
    const s = state.shadow / 100;
    ctx.save();
    roundRectPath(ctx, bx, by, boxW, boxH, rad);
    ctx.shadowColor = bp.isDark ? `rgba(0,0,0,${0.62 * s})` : `rgba(15,23,42,${0.26 * s})`;
    ctx.shadowBlur = 72 * k * s;
    ctx.shadowOffsetY = 30 * k * s;
    ctx.fillStyle = bp.isDark ? "#0F1117" : "#FFFFFF";
    ctx.fill();
    ctx.restore();
  }

  // Optional Glass Outer Frame
  if (state.frame === "glass") {
    roundRectPath(ctx, bx, by, boxW, boxH, rad + 6 * k);
    ctx.fillStyle = bp.isDark ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.52)";
    ctx.fill();
    ctx.strokeStyle = bp.isDark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2 * k;
    ctx.stroke();
  }

  // Clip inner content window
  ctx.save();
  roundRectPath(ctx, bx + glassPad, by + glassPad, drawW, drawH + chromeH, rad);
  ctx.clip();

  // Window Chrome Bar (macOS or Browser)
  if (chromeH > 0) {
    ctx.fillStyle = bp.isDark ? "#1C2029" : "#F8FAFC";
    ctx.fillRect(bx + glassPad, by + glassPad, drawW, chromeH);
    ctx.fillStyle = bp.isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)";
    ctx.fillRect(bx + glassPad, by + glassPad + chromeH - 1 * k, drawW, 1 * k);

    const dotY = by + glassPad + chromeH / 2;
    const dotColors = ["#FF5F56", "#FFBD2E", "#27C93F"];
    dotColors.forEach((col, i) => {
      ctx.beginPath();
      ctx.arc(bx + glassPad + (22 + i * 22) * k, dotY, 6.2 * k, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });

    if (state.frame === "browser") {
      const pillW = Math.min(drawW * 0.48, 420 * k);
      const pillH = 26 * k;
      roundRectPath(ctx, -pillW / 2, dotY - pillH / 2, pillW, pillH, 8 * k);
      ctx.fillStyle = bp.isDark ? "rgba(255,255,255,0.07)" : "#EEF2F6";
      ctx.fill();
      ctx.fillStyle = bp.isDark ? "#94A3B8" : "#64748B";
      ctx.font = `500 ${Math.round(13.5 * k)}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.browserUrl || "snapstudio.app", 0, dotY + 0.5 * k);
    }
  }

  // Draw Screenshot (Single or Before/After Split Compare!)
  const imgX = bx + glassPad;
  const imgY = by + glassPad + chromeH;

  if (state.mode === "compare") {
    const bSrc = beforeImage || createProceduralSample(state.sampleId, "before");
    const splitX = imgX + drawW * (clamp(state.compareSplit, 10, 90) / 100);

    // Right side (After / Upgraded)
    ctx.drawImage(src, imgX, imgY, drawW, drawH);

    // Left side clipped (Before)
    ctx.save();
    ctx.beginPath();
    ctx.rect(imgX, imgY, splitX - imgX, drawH);
    ctx.clip();
    ctx.drawImage(bSrc, imgX, imgY, drawW, drawH);
    ctx.restore();

    // Divider line + handle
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

    // Before / After bottom corner pills (never collide with app top header!)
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
    drawTag(state.compareLeftLabel || "Before", imgX + 16 * k, "rgba(15,23,42,0.78)");
    const rTxt = state.compareRightLabel || "After";
    ctx.font = `700 ${Math.round(14 * k)}px -apple-system, sans-serif`;
    const rTw = ctx.measureText(rTxt).width + 22 * k;
    drawTag(rTxt, imgX + drawW - rTw - 16 * k, "rgba(14,138,99,0.92)");
  } else {
    ctx.drawImage(src, imgX, imgY, drawW, drawH);
  }

  ctx.restore(); // end inner clip

  // Crisp 1px specular border around window frame
  roundRectPath(ctx, bx + glassPad, by + glassPad, drawW, drawH + chromeH, rad);
  ctx.strokeStyle = bp.isDark ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.10)";
  ctx.lineWidth = 1.5 * k;
  ctx.stroke();

  ctx.restore(); // end tilt transform

  // Annotations (Privacy Blur & Spotlight callout boxes in normalized canvas coords)
  for (const ann of state.annotations) {
    const ax = ann.x * w;
    const ay = ann.y * h;
    const aw = ann.w * w;
    const ah = ann.h * h;
    if (aw < 6 || ah < 6) continue;
    ctx.save();
    roundRectPath(ctx, ax, ay, aw, ah, 10 * k);
    if (ann.kind === "blur") {
      // Mosaic privacy redaction
      ctx.fillStyle = "rgba(15, 23, 42, 0.24)";
      ctx.fill();
      ctx.clip();
      const cell = Math.max(8, Math.round(14 * k));
      for (let yy = ay; yy < ay + ah; yy += cell) {
        for (let xx = ax; xx < ax + aw; xx += cell) {
          const shade = ((Math.floor(xx / cell) + Math.floor(yy / cell)) % 2 === 0) ? "rgba(255,255,255,0.34)" : "rgba(15,23,42,0.22)";
          ctx.fillStyle = shade;
          ctx.fillRect(xx, yy, cell, cell);
        }
      }
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 1.5 * k;
      ctx.stroke();
    } else {
      ctx.strokeStyle = "#10B981";
      ctx.lineWidth = 3.5 * k;
      ctx.stroke();
      ctx.fillStyle = "rgba(16, 185, 129, 0.10)";
      ctx.fill();
    }
    ctx.restore();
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

export function listBackdropIds(): string[] {
  return BACKDROPS.map((b) => b.id);
}
