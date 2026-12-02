import React, { useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  Check,
  FileDown,
  FileUp,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import {
  BrandPreset,
  MAX_BRAND_PRESET_NAME_LEN,
  doesStateMatchBrandPreset,
} from "../data/brandPresets";
import { HEADLINE_FONTS, StudioState, getBackdropPreset } from "../data/presets";

interface BrandPresetPanelProps {
  presets: BrandPreset[];
  currentState: StudioState;
  composerOpen: boolean;
  onComposerOpenChange: (open: boolean) => void;
  onSavePreset: (name: string) => void;
  onApplyPreset: (preset: BrandPreset) => void;
  onOverwritePreset: (preset: BrandPreset) => void;
  onDeletePreset: (preset: BrandPreset) => void;
  onExportJson: () => void;
  onImportFile: (file: File) => void;
}

export const BrandPresetPanel: React.FC<BrandPresetPanelProps> = ({
  presets,
  currentState,
  composerOpen,
  onComposerOpenChange,
  onSavePreset,
  onApplyPreset,
  onOverwritePreset,
  onDeletePreset,
  onExportJson,
  onImportFile,
}) => {
  const [draftName, setDraftName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (composerOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setDraftName("");
    }
  }, [composerOpen]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = window.setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setDraftName("");
    onComposerOpenChange(false);
  };

  return (
    <section className="flex flex-col gap-1.5 min-h-0 lg:flex-1">
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportFile(f);
          e.target.value = "";
        }}
      />

      {/* Section Header + Compact Utility Actions */}
      <div className="px-1.5 flex items-center justify-between gap-1 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 whitespace-nowrap">
            品牌预设
          </span>
          {presets.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums bg-slate-200/80 dark:bg-white/10 text-slate-500 dark:text-slate-400">
              {presets.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onComposerOpenChange(!composerOpen)}
            title="将当前背景、画框、字体与留白存为品牌预设"
            aria-label="保存当前风格为品牌预设"
            className={`h-6 px-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
              composerOpen
                ? "bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950"
                : "text-emerald-700 dark:text-emerald-400 hover:bg-white/80 dark:hover:bg-white/10"
            }`}
          >
            <BookmarkPlus className="w-3 h-3" />
            <span>存当前</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            title="导入品牌预设 JSON 文件"
            aria-label="导入品牌预设 JSON"
            className="h-6 w-6 rounded-md flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-white/80 dark:hover:bg-white/10 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={presets.length === 0}
            onClick={onExportJson}
            title={presets.length === 0 ? "暂无可导出的品牌预设" : "导出全部品牌预设为 JSON"}
            aria-label="导出品牌预设 JSON"
            className="h-6 w-6 rounded-md flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-white/80 dark:hover:bg-white/10 hover:text-slate-800 dark:hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Save Composer */}
      {composerOpen && (
        <form
          onSubmit={handleSubmit}
          className="p-2 rounded-xl bg-white dark:bg-white/[0.07] border border-emerald-500/60 shadow-xs space-y-1.5 shrink-0"
        >
          <div className="flex items-center gap-1">
            <input
              ref={inputRef}
              type="text"
              maxLength={MAX_BRAND_PRESET_NAME_LEN}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  onComposerOpenChange(false);
                }
              }}
              placeholder="如：小红书暖光 / 官网风"
              className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-slate-50 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[12px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={() => onComposerOpenChange(false)}
              aria-label="取消保存预设"
              className="h-7 w-7 shrink-0 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
              含背景 · 画框 · 字体 · 留白
            </span>
            <button
              type="submit"
              disabled={!draftName.trim()}
              className="h-6 px-2.5 rounded-lg bg-slate-900 dark:bg-emerald-500 hover:bg-slate-800 dark:hover:bg-emerald-400 disabled:opacity-40 text-white dark:text-slate-950 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              保存
            </button>
          </div>
        </form>
      )}

      {/* Preset List or Compact Empty Prompt */}
      <div className="flex flex-col gap-1.5 min-h-0 max-h-[180px] lg:max-h-none lg:flex-1 overflow-y-auto studio-scroll pr-0.5">
        {presets.length === 0 ? (
          <button
            type="button"
            onClick={() => onComposerOpenChange(true)}
            className="w-full px-3 py-2.5 rounded-xl border border-dashed border-slate-300/90 dark:border-white/15 bg-white/40 dark:bg-white/[0.02] hover:bg-white/80 dark:hover:bg-white/[0.06] text-left transition-colors cursor-pointer"
          >
            <div className="text-[12px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <BookmarkPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>沉淀你的专属视觉规范</span>
            </div>
            <div className="text-[10.5px] text-slate-400 dark:text-slate-500 mt-0.5 leading-snug">
              一键存下当前背景、画框、字体与留白，支持 JSON 导入导出
            </div>
          </button>
        ) : (
          presets.map((preset) => {
            const bp = getBackdropPreset(preset.style.backdropId);
            const fontShort = HEADLINE_FONTS[preset.style.headlineFont]?.shortLabel || "衬线";
            const matched = doesStateMatchBrandPreset(currentState, preset);
            const confirmingDelete = confirmDeleteId === preset.id;

            return (
              <div
                key={preset.id}
                className={`group relative rounded-xl border transition-all ${
                  matched
                    ? "bg-white dark:bg-white/10 border-emerald-500/75 shadow-xs"
                    : "bg-white/55 dark:bg-white/[0.03] border-slate-200/75 dark:border-white/10 hover:bg-white dark:hover:bg-white/[0.07]"
                }`}
              >
                <div className="flex items-center gap-2 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                    title={`点击应用预设「${preset.name}」`}
                  >
                    <span
                      style={{ background: bp.cssPreview }}
                      className="h-7 w-7 rounded-lg border border-slate-200/80 dark:border-white/15 shrink-0 flex items-center justify-center shadow-2xs"
                    >
                      {matched && (
                        <Check className={`w-3.5 h-3.5 ${bp.isDark ? "text-emerald-300" : "text-slate-900"}`} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate leading-tight">
                        {preset.name}
                      </span>
                      <span className="block text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                        {preset.style.aspect} · {fontShort} · {preset.style.padding}px
                      </span>
                    </span>
                  </button>

                  {/* Compact Row Actions */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    {!confirmingDelete && (
                      <button
                        type="button"
                        onClick={() => onOverwritePreset(preset)}
                        title="用当前画布风格覆盖更新此预设"
                        aria-label={`更新预设 ${preset.name}`}
                        className="h-6 w-6 rounded-md flex items-center justify-center text-slate-400 opacity-70 lg:opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                    )}
                    {confirmingDelete ? (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDeletePreset(preset);
                        }}
                        className="h-6 px-1.5 rounded-md bg-rose-500 text-white text-[10px] font-semibold hover:bg-rose-600 transition-colors cursor-pointer"
                      >
                        删?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(preset.id)}
                        title="删除此预设"
                        aria-label={`删除预设 ${preset.name}`}
                        className="h-6 w-6 rounded-md flex items-center justify-center text-slate-400 opacity-70 lg:opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
