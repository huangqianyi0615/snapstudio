import { describe, expect, it } from "vitest";
import { CanvasAnnotation } from "../data/presets";
import {
  computeBezierArrowControlPoint,
  deleteAnnotationById,
  evalQuadraticBezier,
  findTopmostAnnotationAt,
  getNextStepNumber,
  hitTestAnnotation,
  moveAnnotationByDelta,
  resolveAnnotationColor,
} from "./annotations";

describe("Canvas annotations geometry, hit-testing, movement & deletion", () => {
  it("computes sequential step badge numbers cleanly", () => {
    const anns: CanvasAnnotation[] = [
      { id: "s1", kind: "step", x: 0.2, y: 0.3, w: 0, h: 0, stepNumber: 1, color: "rose" },
      { id: "a1", kind: "arrow", x: 0.1, y: 0.1, x2: 0.4, y2: 0.4, w: 0, h: 0, color: "emerald" },
      { id: "s2", kind: "step", x: 0.5, y: 0.5, w: 0, h: 0, stepNumber: 3, color: "rose" },
    ];
    expect(getNextStepNumber([])).toBe(1);
    expect(getNextStepNumber(anns)).toBe(4);
  });

  it("arches Bezier arrow control point smoothly and hits points along the curve", () => {
    const cp = computeBezierArrowControlPoint(200, 400, 800, 400);
    expect(cp.x).toBeCloseTo(500, 1);
    // Arch rises slightly upward (smaller Y) on horizontal arrow
    expect(cp.y).toBeLessThan(400);

    const arrow: CanvasAnnotation = {
      id: "arr-1",
      kind: "arrow",
      x: 0.2,
      y: 0.5,
      x2: 0.7,
      y2: 0.5,
      w: 0,
      h: 0,
      color: "rose",
    };

    const p0 = { x: arrow.x * 1600, y: arrow.y * 900 };
    const p2 = { x: (arrow.x2 ?? 0) * 1600, y: (arrow.y2 ?? 0) * 900 };
    const p1 = computeBezierArrowControlPoint(p0.x, p0.y, p2.x, p2.y);
    const mid = evalQuadraticBezier(p0, p1, p2, 0.5);

    expect(hitTestAnnotation(arrow, mid.x / 1600, mid.y / 900, 1600, 900)).toBe(true);
    expect(hitTestAnnotation(arrow, 0.05, 0.05, 1600, 900)).toBe(false);
  });

  it("finds topmost overlapping annotation for click selection and deletes accurately", () => {
    const box: CanvasAnnotation = { id: "box-1", kind: "spotlight", x: 0.3, y: 0.3, w: 0.3, h: 0.3 };
    const step: CanvasAnnotation = { id: "step-1", kind: "step", x: 0.45, y: 0.45, w: 0, h: 0, stepNumber: 1 };
    const callout: CanvasAnnotation = {
      id: "cal-1",
      kind: "callout",
      x: 0.75,
      y: 0.4,
      w: 0,
      h: 0,
      text: "一键导出 2× 高清",
      color: "emerald",
    };

    const list = [box, step, callout];
    // Step overlaps box at (0.45, 0.45) and sits above it
    expect(findTopmostAnnotationAt(list, 0.45, 0.45, 1600, 900)?.id).toBe("step-1");
    // Callout bubble body lies right above (0.75, 0.40)
    expect(findTopmostAnnotationAt(list, 0.75, 0.36, 1600, 900)?.id).toBe("cal-1");

    const afterDelete = deleteAnnotationById(list, "step-1");
    expect(afterDelete.map((a) => a.id)).toEqual(["box-1", "cal-1"]);
    expect(findTopmostAnnotationAt(afterDelete, 0.45, 0.45, 1600, 900)?.id).toBe("box-1");
  });

  it("moves arrows and boxes cleanly within 0..1 bounds and resolves default colors", () => {
    const arrow: CanvasAnnotation = { id: "arr", kind: "arrow", x: 0.7, y: 0.7, x2: 0.9, y2: 0.9, w: 0, h: 0 };
    const moved = moveAnnotationByDelta(arrow, 0.3, 0.3);
    expect(moved.x2).toBeCloseTo(1, 5);
    expect(moved.y2).toBeCloseTo(1, 5);
    expect(moved.x).toBeCloseTo(0.8, 5);
    expect(moved.y).toBeCloseTo(0.8, 5);

    expect(resolveAnnotationColor({ kind: "spotlight" })).toBe("emerald");
    expect(resolveAnnotationColor({ kind: "arrow" })).toBe("rose");
    expect(resolveAnnotationColor({ kind: "callout", color: "slate" })).toBe("slate");
  });
});
