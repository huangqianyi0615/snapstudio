import { describe, expect, it } from "vitest";
import {
  BRAND_PRESETS_EXPORT_SCHEMA,
  BRAND_PRESETS_STORAGE_KEY,
  applyBrandPresetToState,
  createBrandPreset,
  doesStateMatchBrandPreset,
  formatBrandPresetsExportFilename,
  loadBrandPresets,
  parseAndMergeBrandPresets,
  saveBrandPresets,
  serializeBrandPresets,
  upsertBrandPreset,
} from "./brandPresets";
import { DEFAULT_STATE, StudioState } from "./presets";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("Brand presets store & JSON import/export", () => {
  it("extracts visual brand style and preserves user copy & annotations on apply", () => {
    const brandState: StudioState = {
      ...DEFAULT_STATE,
      mode: "xhs",
      aspect: "3:4",
      backdropId: "kyoto-moss",
      frame: "glass",
      tilt: "hero",
      headlineFont: "modern",
      highlightColor: "lemon",
      padding: 80,
      radius: 24,
      shadow: 88,
      scale: 94,
      showHeader: true,
      showWatermark: true,
      watermark: "@BrandKit",
      browserUrl: "studio.example.com",
    };

    const preset = createBrandPreset("小红书深林品牌", brandState, new Date("2026-12-02T10:00:00.000Z"));
    expect(preset.name).toBe("小红书深林品牌");
    expect(preset.style.backdropId).toBe("kyoto-moss");
    expect(preset.style.headlineFont).toBe("modern");

    const userEditingState: StudioState = {
      ...DEFAULT_STATE,
      headline: "我刚写好的封面标题",
      highlightWord: "封面标题",
      subtitle: "用户自定义副标题",
      annotations: [{ id: "a1", x: 0.1, y: 0.2, w: 0.2, h: 0.1, kind: "blur" }],
    };

    const applied = applyBrandPresetToState(userEditingState, preset);
    expect(applied.backdropId).toBe("kyoto-moss");
    expect(applied.frame).toBe("glass");
    expect(applied.headlineFont).toBe("modern");
    expect(applied.padding).toBe(80);
    expect(applied.watermark).toBe("@BrandKit");
    // Must preserve current user content and annotations
    expect(applied.headline).toBe("我刚写好的封面标题");
    expect(applied.subtitle).toBe("用户自定义副标题");
    expect(applied.annotations).toHaveLength(1);
    expect(doesStateMatchBrandPreset(applied, preset)).toBe(true);
  });

  it("upserts by case-insensitive name and persists cleanly via localStorage", () => {
    const storage = createMemoryStorage();
    const first = upsertBrandPreset([], "Apple Keynote", { ...DEFAULT_STATE, backdropId: "obsidian-titanium" });
    expect(first.updated).toBe(false);
    expect(first.presets).toHaveLength(1);

    const second = upsertBrandPreset(first.presets, "apple keynote", {
      ...DEFAULT_STATE,
      backdropId: "cobalt-air",
      padding: 96,
    });
    expect(second.updated).toBe(true);
    expect(second.presets).toHaveLength(1);
    expect(second.presets[0].style.backdropId).toBe("cobalt-air");
    expect(second.presets[0].style.padding).toBe(96);

    saveBrandPresets(second.presets, storage);
    expect(storage.getItem(BRAND_PRESETS_STORAGE_KEY)).toBeTruthy();

    const reloaded = loadBrandPresets(storage);
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].name).toBe("apple keynote");
    expect(reloaded[0].style.padding).toBe(96);
  });

  it("recovers safely from corrupted localStorage data", () => {
    const storage = createMemoryStorage();
    storage.setItem(BRAND_PRESETS_STORAGE_KEY, "{not-valid-json");
    expect(loadBrandPresets(storage)).toEqual([]);
  });

  it("exports versioned JSON bundle and merges imported presets with strict sanitization", () => {
    const p1 = createBrandPreset("默认品牌A", { ...DEFAULT_STATE, backdropId: "apple-dawn", padding: 60 });
    const p2 = createBrandPreset("暗夜极客B", {
      ...DEFAULT_STATE,
      backdropId: "midnight-studio",
      headlineFont: "mono",
      padding: 44,
    });

    const json = serializeBrandPresets([p1, p2], new Date("2026-12-02T12:00:00.000Z"));
    const parsedBundle = JSON.parse(json);
    expect(parsedBundle.schema).toBe(BRAND_PRESETS_EXPORT_SCHEMA);
    expect(parsedBundle.presets).toHaveLength(2);
    expect(formatBrandPresetsExportFilename("2026-12-02")).toBe("SnapStudio-BrandPresets-2026-12-02.json");

    const maliciousPayload = JSON.stringify({
      schema: BRAND_PRESETS_EXPORT_SCHEMA,
      presets: [
        {
          id: "ext-1",
          name: "默认品牌A",
          style: {
            backdropId: "non-existent-backdrop",
            frame: "invalid-frame",
            headlineFont: "mono",
            padding: 999,
            radius: -20,
            shadow: 150,
            scale: 12,
          },
        },
        {
          id: "ext-2",
          name: "新导入模板C",
          style: {
            backdropId: "rose-quartz",
            frame: "browser",
            headlineFont: "modern",
            padding: 72,
          },
        },
        { badEntry: true },
      ],
    });

    const result = parseAndMergeBrandPresets(maliciousPayload, [p1]);
    expect(result.replacedCount).toBe(1);
    expect(result.importedCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(result.merged).toHaveLength(2);

    const updatedA = result.merged.find((p) => p.name === "默认品牌A")!;
    expect(updatedA.style.backdropId).toBe(DEFAULT_STATE.backdropId);
    expect(updatedA.style.frame).toBe(DEFAULT_STATE.frame);
    expect(updatedA.style.headlineFont).toBe("mono");
    expect(updatedA.style.padding).toBe(140);
    expect(updatedA.style.radius).toBe(0);
    expect(updatedA.style.shadow).toBe(100);
    expect(updatedA.style.scale).toBe(75);
  });

  it("rejects empty preset names and malformed JSON imports", () => {
    expect(() => createBrandPreset("   ", DEFAULT_STATE)).toThrow();
    expect(() => parseAndMergeBrandPresets("not-json", [])).toThrow("JSON 格式错误");
    expect(() => parseAndMergeBrandPresets(JSON.stringify({ hello: "world" }), [])).toThrow("有效");
  });
});
