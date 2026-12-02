import React, { useRef } from "react";
import { Download, Images, Plus, Scissors, Trash2 } from "lucide-react";
import { CarouselSlide, MAX_CAROUSEL_SLIDES } from "../engine/carousel";

interface XhsCarouselBarProps {
  enabled: boolean;
  slides: CarouselSlide[];
  activeIndex: number;
  exportingBatch: boolean;
  onToggleEnabled: (next: boolean) => void;
  onSelectSlide: (index: number) => void;
  onAddSlide: () => void;
  onRemoveSlide: (index: number) => void;
  onSliceLongImage: (file: File) => void;
  onBatchExport: () => void;
}

export const XhsCarouselBar: React.FC<XhsCarouselBarProps> = ({
  enabled,
  slides,
  activeIndex,
  exportingBatch,
  onToggleEnabled,
  onSelectSlide,
  onAddSlide,
  onRemoveSlide,
  onSliceLongImage,
  onBatchExport,
}) => {
  const longInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      data-testid="xhs-carousel-bar"
      className="px-3 py-2 border-t border-slate-100 dark:border-white/[0.07] bg-slate-50/75 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 shrink-0"
    >
      <input
        ref={longInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onSliceLongImage(f);
          e.target.value = "";
        }}
      />

      {!enabled ? (
        <div className="w-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 text-[11.5px] text-slate-500 dark:text-slate-400">
            <Images className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">小红书多图套图：一键编排「封面 + 3 张统一样式详情页」或自动切分长截图</span>
          </div>
          <button
            type="button"
            onClick={() => onToggleEnabled(true)}
            className="h-7 px-2.5 rounded-lg bg-slate-900 dark:bg-emerald-500 hover:bg-slate-800 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-[11.5px] font-semibold shrink-0 cursor-pointer transition-colors"
          >
            开启 4 连发套图
          </button>
        </div>
      ) : (
        <>
          {/* Slide Filmstrip Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
            {slides.map((slide, idx) => {
              const active = idx === activeIndex;
              return (
                <div
                  key={slide.id}
                  className={`group flex items-center rounded-lg border text-[11.5px] transition-all shrink-0 ${
                    active
                      ? "bg-white dark:bg-white/15 border-emerald-500 text-slate-900 dark:text-white shadow-2xs"
                      : "bg-white/60 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-white/10"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSlide(idx)}
                    className="px-2 py-1 flex items-center gap-1.5 cursor-pointer"
                  >
                    <span
                      className={`font-mono text-[10px] font-bold px-1 rounded ${
                        active
                          ? "bg-emerald-100 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                          : "bg-slate-200/70 dark:bg-white/10 text-slate-500"
                      }`}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="font-medium whitespace-nowrap">
                      {slide.role === "cover" ? "封面" : `详情${idx}`}
                    </span>
                  </button>
                  {slide.role === "detail" && slides.length > 2 && (
                    <button
                      type="button"
                      onClick={() => onRemoveSlide(idx)}
                      title="移除此详情页"
                      aria-label={`移除详情${idx}`}
                      className="pr-1.5 pl-0.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}

            {slides.length < MAX_CAROUSEL_SLIDES && (
              <button
                type="button"
                onClick={onAddSlide}
                title="新增一张统一样式详情页"
                aria-label="新增详情页"
                className="h-7 w-7 rounded-lg border border-dashed border-slate-300 dark:border-white/20 text-slate-500 hover:text-emerald-600 hover:border-emerald-500 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right Batch Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => longInputRef.current?.click()}
              title="导入一张长截图，自动等分切入全部详情页"
              className="h-7 px-2.5 rounded-lg bg-white dark:bg-white/[0.08] hover:bg-slate-100 dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/10 text-[11.5px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Scissors className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>长图切片</span>
            </button>
            <button
              type="button"
              disabled={exportingBatch}
              onClick={onBatchExport}
              className="h-7 px-2.5 rounded-lg bg-slate-900 dark:bg-emerald-500 hover:bg-slate-800 dark:hover:bg-emerald-400 disabled:opacity-60 text-white dark:text-slate-950 text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Download className="w-3 h-3" />
              <span>{exportingBatch ? "导出中..." : `批量导出 ${slides.length} 张`}</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleEnabled(false)}
              className="h-7 px-2 rounded-lg text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              退出套图
            </button>
          </div>
        </>
      )}
    </div>
  );
};
