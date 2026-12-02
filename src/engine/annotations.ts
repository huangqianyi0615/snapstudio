import { ANNOTATION_COLORS, AnnotationColorId, CanvasAnnotation } from "../data/presets";

export interface Point2D {
  x: number;
  y: number;
}

export interface Rect2D {
  x: number;
  y: number;
  w: number;
  h: number;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function resolveAnnotationColor(ann: Pick<CanvasAnnotation, "kind" | "color">): AnnotationColorId {
  if (ann.color && ann.color in ANNOTATION_COLORS) {
    return ann.color;
  }
  return ann.kind === "spotlight" ? "emerald" : "rose";
}

export function getNextStepNumber(annotations: CanvasAnnotation[]): number {
  let maxNum = 0;
  for (const ann of annotations) {
    if (ann.kind === "step") {
      const n = typeof ann.stepNumber === "number" && Number.isFinite(ann.stepNumber) ? Math.floor(ann.stepNumber) : 0;
      if (n > maxNum) maxNum = n;
    }
  }
  return Math.min(99, maxNum + 1);
}

/**
 * Computes an organic quadratic Bezier control point slightly arched perpendicular to the arrow vector.
 */
export function computeBezierArrowControlPoint(x1: number, y1: number, x2: number, y2: number): Point2D {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) {
    return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  }
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  // Gentle 16% curve arch upward/outward for Apple Keynote aesthetic
  const arch = Math.min(len * 0.16, 120);
  const nx = -dy / len;
  const ny = dx / len;
  // Prefer arching slightly upward (negative y) when nearly horizontal
  const sign = ny <= 0 ? 1 : -1;
  return {
    x: midX + nx * arch * sign,
    y: midY + ny * arch * sign,
  };
}

export function evalQuadraticBezier(p0: Point2D, p1: Point2D, p2: Point2D, t: number): Point2D {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.min(1, Math.max(0, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function estimateCalloutBoxPx(
  text: string,
  canvasW: number,
  k: number,
  measureWidth?: (text: string) => number
): { boxW: number; boxH: number; fontSize: number; padX: number } {
  const clean = (text || "核心亮点").trim() || "核心亮点";
  const fontSize = Math.round(21 * k);
  const padX = 18 * k;
  const maxBoxW = Math.min(canvasW * 0.56, 460 * k);
  let textW = 0;
  if (measureWidth) {
    textW = measureWidth(clean);
  } else {
    for (const ch of Array.from(clean)) {
      textW += /^[\x20-\x7E]$/.test(ch) ? fontSize * 0.6 : fontSize * 1.02;
    }
  }
  const boxW = Math.min(maxBoxW, Math.max(96 * k, textW + padX * 2));
  const boxH = Math.round(44 * k);
  return { boxW, boxH, fontSize, padX };
}

export function getAnnotationBoundsPx(
  ann: CanvasAnnotation,
  canvasW: number,
  canvasH: number
): Rect2D {
  const k = canvasW / 1600;
  if (ann.kind === "blur" || ann.kind === "spotlight") {
    return {
      x: ann.x * canvasW,
      y: ann.y * canvasH,
      w: ann.w * canvasW,
      h: ann.h * canvasH,
    };
  }
  if (ann.kind === "arrow") {
    const x1 = ann.x * canvasW;
    const y1 = ann.y * canvasH;
    const x2 = (ann.x2 ?? ann.x) * canvasW;
    const y2 = (ann.y2 ?? ann.y) * canvasH;
    const cp = computeBezierArrowControlPoint(x1, y1, x2, y2);
    const minX = Math.min(x1, x2, cp.x) - 14 * k;
    const minY = Math.min(y1, y2, cp.y) - 14 * k;
    const maxX = Math.max(x1, x2, cp.x) + 14 * k;
    const maxY = Math.max(y1, y2, cp.y) + 14 * k;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  if (ann.kind === "step") {
    const r = 22 * k;
    return {
      x: ann.x * canvasW - r,
      y: ann.y * canvasH - r,
      w: r * 2,
      h: r * 2,
    };
  }
  // callout bubble centered horizontally at ann.x, bottom pointer tip at ann.y
  const { boxW, boxH } = estimateCalloutBoxPx(ann.text || "核心亮点", canvasW, k);
  const pointerH = 10 * k;
  const cx = Math.min(canvasW - boxW / 2 - 12 * k, Math.max(boxW / 2 + 12 * k, ann.x * canvasW));
  const topY = Math.max(12 * k, ann.y * canvasH - boxH - pointerH);
  return {
    x: cx - boxW / 2,
    y: topY,
    w: boxW,
    h: boxH + pointerH,
  };
}

export function hitTestAnnotation(
  ann: CanvasAnnotation,
  normX: number,
  normY: number,
  canvasW: number,
  canvasH: number
): boolean {
  const px = normX * canvasW;
  const py = normY * canvasH;
  const k = canvasW / 1600;

  if (ann.kind === "blur" || ann.kind === "spotlight") {
    const pad = 8 * k;
    const x = ann.x * canvasW;
    const y = ann.y * canvasH;
    const w = ann.w * canvasW;
    const h = ann.h * canvasH;
    return px >= x - pad && px <= x + w + pad && py >= y - pad && py <= y + h + pad;
  }

  if (ann.kind === "step") {
    const cx = ann.x * canvasW;
    const cy = ann.y * canvasH;
    const hitR = 30 * k;
    return Math.hypot(px - cx, py - cy) <= hitR;
  }

  if (ann.kind === "callout") {
    const b = getAnnotationBoundsPx(ann, canvasW, canvasH);
    const pad = 8 * k;
    return px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - pad && py <= b.y + b.h + pad;
  }

  if (ann.kind === "arrow") {
    const p0 = { x: ann.x * canvasW, y: ann.y * canvasH };
    const p2 = { x: (ann.x2 ?? ann.x) * canvasW, y: (ann.y2 ?? ann.y) * canvasH };
    const p1 = computeBezierArrowControlPoint(p0.x, p0.y, p2.x, p2.y);
    const threshold = 18 * k;
    const steps = 16;
    let prev = p0;
    for (let i = 1; i <= steps; i++) {
      const cur = evalQuadraticBezier(p0, p1, p2, i / steps);
      if (distToSegment(px, py, prev.x, prev.y, cur.x, cur.y) <= threshold) {
        return true;
      }
      prev = cur;
    }
    return false;
  }

  return false;
}

export function findTopmostAnnotationAt(
  annotations: CanvasAnnotation[],
  normX: number,
  normY: number,
  canvasW: number,
  canvasH: number
): CanvasAnnotation | null {
  for (let i = annotations.length - 1; i >= 0; i--) {
    if (hitTestAnnotation(annotations[i], normX, normY, canvasW, canvasH)) {
      return annotations[i];
    }
  }
  return null;
}

export function moveAnnotationByDelta(ann: CanvasAnnotation, dx: number, dy: number): CanvasAnnotation {
  if (ann.kind === "blur" || ann.kind === "spotlight") {
    const maxX = Math.max(0, 1 - ann.w);
    const maxY = Math.max(0, 1 - ann.h);
    return {
      ...ann,
      x: Math.min(maxX, Math.max(0, ann.x + dx)),
      y: Math.min(maxY, Math.max(0, ann.y + dy)),
    };
  }
  if (ann.kind === "arrow") {
    const x2 = ann.x2 ?? ann.x;
    const y2 = ann.y2 ?? ann.y;
    const minX = Math.min(ann.x, x2);
    const maxX = Math.max(ann.x, x2);
    const minY = Math.min(ann.y, y2);
    const maxY = Math.max(ann.y, y2);
    const clampedDx = Math.min(1 - maxX, Math.max(-minX, dx));
    const clampedDy = Math.min(1 - maxY, Math.max(-minY, dy));
    return {
      ...ann,
      x: clamp01(ann.x + clampedDx),
      y: clamp01(ann.y + clampedDy),
      x2: clamp01(x2 + clampedDx),
      y2: clamp01(y2 + clampedDy),
    };
  }
  return {
    ...ann,
    x: clamp01(ann.x + dx),
    y: clamp01(ann.y + dy),
  };
}

export function deleteAnnotationById(annotations: CanvasAnnotation[], id: string): CanvasAnnotation[] {
  return annotations.filter((ann) => ann.id !== id);
}
