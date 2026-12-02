export interface SmartPaletteResult {
  airyLightHex: string;
  deepStudioHex: string;
  accentHex: string;
}

function clampByte(n: number): number {
  return Math.min(255, Math.max(0, Math.round(n)));
}

export function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function mixRgb(a: [number, number, number], b: [number, number, number], ratioB: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, ratioB));
  return [
    a[0] * (1 - t) + b[0] * t,
    a[1] * (1 - t) + b[1] * t,
    a[2] * (1 - t) + b[2] * t,
  ];
}

/**
 * Pure pixel-buffer palette extractor: finds the dominant chromatic accent color
 * and synthesizes both an airy Apple-style light backdrop and a deep studio dark backdrop.
 */
export function extractPaletteFromPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): SmartPaletteResult {
  const total = Math.min(width * height, Math.floor(rgba.length / 4));
  if (total <= 0) {
    return { airyLightHex: "#E8F1F8", deepStudioHex: "#0F172A", accentHex: "#10B981" };
  }

  // Quantize into 12x4x4 RGB buckets, weighting moderately saturated pixels higher than pure white/black backgrounds
  const buckets = new Map<number, { weight: number; r: number; g: number; b: number }>();
  let fallbackR = 0;
  let fallbackG = 0;
  let fallbackB = 0;
  let fallbackW = 0;

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const a = rgba[idx + 3];
    if (a < 128) continue;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];

    fallbackR += r;
    fallbackG += g;
    fallbackB += b;
    fallbackW += 1;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    // Skip near-neutral grays/whites/blacks when looking for brand accent hue
    if (chroma < 24 || max < 32 || min > 240) continue;

    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const w = 1 + chroma / 90;
    const cur = buckets.get(key);
    if (cur) {
      cur.weight += w;
      cur.r += r * w;
      cur.g += g * w;
      cur.b += b * w;
    } else {
      buckets.set(key, { weight: w, r: r * w, g: g * w, b: b * w });
    }
  }

  let dominant: [number, number, number];
  if (buckets.size > 0) {
    let best = { weight: -1, r: 16, g: 185, b: 129 };
    for (const entry of buckets.values()) {
      if (entry.weight > best.weight) best = entry;
    }
    dominant = [best.r / best.weight, best.g / best.weight, best.b / best.weight];
  } else if (fallbackW > 0) {
    dominant = [fallbackR / fallbackW, fallbackG / fallbackW, fallbackB / fallbackW];
  } else {
    dominant = [16, 185, 129];
  }

  // Airy editorial light tint (84% warm cloud white + 16% dominant brand hue)
  const airy = mixRgb(dominant, [246, 248, 252], 0.84);
  // Deep titanium studio shade (78% obsidian slate + 22% dominant brand hue)
  const deep = mixRgb(dominant, [13, 18, 28], 0.78);

  return {
    airyLightHex: rgbToHex(airy[0], airy[1], airy[2]),
    deepStudioHex: rgbToHex(deep[0], deep[1], deep[2]),
    accentHex: rgbToHex(dominant[0], dominant[1], dominant[2]),
  };
}

export function extractSmartPaletteFromImage(source: CanvasImageSource): SmartPaletteResult {
  if (typeof document === "undefined") {
    return { airyLightHex: "#E8F1F8", deepStudioHex: "#0F172A", accentHex: "#10B981" };
  }
  const sampleSize = 48;
  const c = document.createElement("canvas");
  c.width = sampleSize;
  c.height = sampleSize;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return { airyLightHex: "#E8F1F8", deepStudioHex: "#0F172A", accentHex: "#10B981" };
  }
  try {
    ctx.drawImage(source, 0, 0, sampleSize, sampleSize);
    const imgData = ctx.getImageData(0, 0, sampleSize, sampleSize);
    return extractPaletteFromPixels(imgData.data, sampleSize, sampleSize);
  } catch {
    return { airyLightHex: "#E8F1F8", deepStudioHex: "#0F172A", accentHex: "#10B981" };
  }
}
