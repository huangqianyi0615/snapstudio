import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Download,
  ExternalLink,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";

export interface ReleaseHistoryItem {
  tag: string;
  name: string;
  date: string;
  url: string;
  notes: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  highlights: string[];
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, "")
      .split("-")[0]
      .split(".")
      .map((part) => {
        const n = Number.parseInt(part, 10);
        return Number.isFinite(n) ? n : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export const BUILTIN_CHANGELOG: ChangelogEntry[] = [
  {
    version: "0.1.6",
    date: "2026-12-02",
    highlights: [
      "新增「小红书多图连发套图模式」：一键编排封面 + 多张统一样式详情页（自动页码角标），支持长截图智能等分切片与一键批量导出",
      "新增「iPhone 钛金属灵动岛样机框」+「双图联动拼图」场景（桌面+手机生态 / 左右并排）+ 截图四边无损精裁",
      "新增「按当前截图智能配色」+ 背景自定义微调（纯色取色器、自定义壁纸、径向光斑强度与细微胶片颗粒质感）",
      "导出新增 WebP 极省与 JPG 兼容压缩画质滑块及实时体积预估，并升级 Ctrl+S/C/Z 与按住 Space 闪看原图全景快捷键",
    ],
  },
  {
    version: "0.1.5",
    date: "2026-12-02",
    highlights: [
      "新增「品牌预设」模板库：一键保存当前背景、画框、字体与留白，支持 localStorage 持久化、JSON 导入导出及 Ctrl+K 秒切",
      "封面文案新增纯离线三字体切换（杂志衬线 / 现代无衬线 / 极客等宽），与多行安全折行和荧光标精准联动",
      "标注工具全面升级：新增红/翡翠/墨黑三色二次贝塞尔箭头、自动递增序号圆标 ①②③ 与实时可编辑文字气泡，支持点击选中、拖拽微调与 Delete 单选删除",
    ],
  },
  {
    version: "0.1.4",
    date: "2026-12-01",
    highlights: [
      "桌面端接入 Tauri v2 真自动更新命令与实时下载进度事件（updater://progress），外链跳转改走白名单安全通道",
      "隐私马赛克全面重构为真实像素下采样宏块算法，100% 不可逆抹除敏感文字并兼容 1×/2×/3× 导出分辨率",
      "封面主标题、眉标与副标题支持中英混排安全宽自动换行与弹性缩字，多行荧光标跨行依然精准贴合关键词",
    ],
  },
  {
    version: "0.1.3",
    date: "2026-12-01",
    highlights: [
      "正式上线免费 HTTPS 公网网页版（GitHub Pages），开箱即用零安装",
      "支持 iPhone / Android 零年费 PWA「添加到主屏幕」，全屏独立运行并适配刘海与底部安全区",
      "明暗双态自动同步手机状态栏主题色（theme-color），配套 180px iOS 与自适应 Maskable 图标",
    ],
  },
  {
    version: "0.1.2",
    date: "2026-12-01",
    highlights: [
      "新增 DBX 级「更新中心」弹窗：顶部云下载图标 + 新版绿点提示",
      "支持实时下载进度条、在线查看历史版本折叠清单与完整更新日志",
      "桌面端与网页版统一查看最新 Release 并一键直达下载页",
    ],
  },
  {
    version: "0.1.1",
    date: "2026-12-01",
    highlights: [
      "按钮全面说人话：「保存高清图」「复制图片」「标准/高清推荐/4K 超清」",
      "新增 Windows 原生「另存为」系统弹窗，自由选择桌面或任意文件夹",
      "新增 PNG 无损 / JPG 轻量格式切换与启动后自动后台静默检测新版",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-12-01",
    highlights: [
      "全新 React 19 + Tailwind v4 视觉工作台，吸魂 OpenDesign 极简悬浮质感",
      "三大创作场景：16:9 光影画框、小红书 3:4 荧光标封面、Before/After 对比拉链",
      "支持 Ctrl+V 粘贴即成片、画布直接涂抹隐私马赛克与聚光高亮框、Tauri 2 三端原生桌面壳",
    ],
  },
];

interface UpdateCenterModalProps {
  open: boolean;
  onClose: () => void;
  appVersion: string;
  repoSlug: string;
  isTauri: boolean;
  updateState: "idle" | "checking" | "available" | "downloading" | "latest" | "error";
  availableVersion: string;
  downloadPercent: number;
  errorMsg: string;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
  onOpenExternalUrl: (url: string) => void;
}

export const UpdateCenterModal: React.FC<UpdateCenterModalProps> = ({
  open,
  onClose,
  appVersion,
  repoSlug,
  isTauri,
  updateState,
  availableVersion,
  downloadPercent,
  errorMsg,
  onCheckUpdate,
  onInstallUpdate,
  onOpenExternalUrl,
}) => {
  const [tab, setTab] = useState<"app" | "changelog">("app");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<ReleaseHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const releasesUrl = `https://github.com/${repoSlug}/releases`;

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    if (isTauri) {
      e.preventDefault();
      onOpenExternalUrl(url);
    }
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setHistoryLoading(true);
    fetch(`https://api.github.com/repos/${repoSlug}/releases?per_page=10`, {
      headers: { Accept: "application/vnd.github+json" },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((items: unknown) => {
        if (cancelled || !Array.isArray(items)) return;
        const mapped: ReleaseHistoryItem[] = items
          .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === "object"))
          .map((it) => ({
            tag: String(it.tag_name || ""),
            name: String(it.name || it.tag_name || ""),
            date: String(it.published_at || "").slice(0, 10),
            url: String(it.html_url || releasesUrl),
            notes: String(it.body || "").trim(),
          }))
          .filter((x) => Boolean(x.tag));
        setHistory(mapped);
      })
      .catch(() => {
        // Offline or rate-limited: built-in changelog still renders cleanly
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, repoSlug, releasesUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="更新中心"
        className="w-full max-w-[540px] rounded-2xl bg-white dark:bg-[#141822] border border-slate-200/90 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CloudDownload className="w-4 h-4 text-slate-700 dark:text-slate-200" />
            <h2 className="text-[16px] font-semibold text-slate-900 dark:text-white tracking-tight">更新中心</h2>
          </div>
          <button
            type="button"
            aria-label="关闭更新中心"
            onClick={onClose}
            className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* DBX-style Minimal Underline Tabs */}
        <div className="px-6 border-b border-slate-100 dark:border-white/[0.08] flex items-center gap-6">
          {(
            [
              { id: "app", label: "SnapStudio" },
              { id: "changelog", label: "更新日志" },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`pb-2.5 text-[13.5px] font-medium relative transition-colors cursor-pointer ${
                  active
                    ? "text-slate-900 dark:text-white"
                    : "text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                }`}
              >
                {t.label}
                {active && (
                  <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-slate-900 dark:bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="px-6 py-5 max-h-[60vh] overflow-y-auto">
          {tab === "app" ? (
            <div className="space-y-4">
              {/* Primary Version Status Line */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 w-full">
                  {updateState === "checking" && (
                    <div className="flex items-center gap-2 text-[14px] text-slate-600 dark:text-slate-300">
                      <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
                      <span>
                        {isTauri ? "正在检查 SnapStudio 桌面最新版本…" : "正在查询 GitHub Releases 最新版本…"}
                      </span>
                    </div>
                  )}
                  {updateState === "available" && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[14px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>
                          {isTauri
                            ? `发现新版本 v${availableVersion}（当前版本 ${appVersion}）`
                            : `桌面端已有新版本 v${availableVersion}（当前网页版 ${appVersion}）`}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                        {isTauri
                          ? "支持签名增量热更新，点击下方按钮即可自动下载并原地重启升级。"
                          : "网页版无需手动安装，可点击右下角前往下载页获取最新桌面客户端。"}
                      </p>
                    </div>
                  )}
                  {updateState === "downloading" && (
                    <div className="space-y-2 w-full">
                      <div className="flex items-center justify-between text-[13px] font-medium text-slate-700 dark:text-slate-200">
                        <span>
                          {downloadPercent >= 100
                            ? `v${availableVersion} 下载完成，正在安装并重启…`
                            : `正在下载签名更新包 v${availableVersion}…`}
                        </span>
                        <span
                          data-testid="update-download-percent"
                          className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400"
                        >
                          {downloadPercent}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-200"
                          style={{ width: `${Math.max(6, Math.min(100, downloadPercent))}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {updateState === "latest" && (
                    <div className="flex items-center gap-2 text-[14px] text-slate-700 dark:text-slate-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        {isTauri
                          ? `SnapStudio 已是最新版本（${appVersion}）。`
                          : `当前为网页版（${appVersion}），已同步 GitHub 最新正式版本；也可前往下载桌面客户端。`}
                      </span>
                    </div>
                  )}
                  {updateState === "idle" && (
                    <div className="flex items-center gap-2 text-[14px] text-slate-700 dark:text-slate-200">
                      <CheckCircle2 className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                      <span>
                        {isTauri
                          ? `当前桌面版本 v${appVersion}，点击下方可检查可用更新。`
                          : `当前为网页版（${appVersion}），桌面自动更新仅在客户端内提供，可点击右下角下载桌面版。`}
                      </span>
                    </div>
                  )}
                  {updateState === "error" && (
                    <div className="text-[13.5px] text-rose-600 dark:text-rose-400">
                      {isTauri ? "检查或下载更新失败：" : "查询 GitHub 版本信息失败："}
                      {errorMsg || "网络异常，可直接打开下载页手动更新"}
                    </div>
                  )}
                </div>
              </div>

              {/* Collapsible History Versions Accordion (DBX signature UX) */}
              <div className="border-t border-slate-100 dark:border-white/[0.08] pt-3">
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  className="w-full py-1.5 flex items-center justify-between text-[13px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <span>历史版本{history.length > 0 ? `（${history.length}）` : ""}</span>
                  {historyOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {historyOpen && (
                  <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {historyLoading && history.length === 0 ? (
                      <div className="text-[12px] text-slate-400 py-2">正在拉取 GitHub Releases 历史版本…</div>
                    ) : history.length > 0 ? (
                      history.map((item) => (
                        <a
                          key={item.tag}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => handleLinkClick(e, item.url)}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors text-[12.5px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                              {item.tag}
                            </span>
                            {item.tag === `v${appVersion}` && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                当前
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-slate-400 shrink-0">
                            <span className="font-mono text-[11px]">{item.date}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </div>
                        </a>
                      ))
                    ) : (
                      BUILTIN_CHANGELOG.map((c) => {
                        const tagUrl = `${releasesUrl}/tag/v${c.version}`;
                        return (
                          <a
                            key={c.version}
                            href={tagUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => handleLinkClick(e, tagUrl)}
                            className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors text-[12.5px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                                v{c.version}
                              </span>
                              {c.version === appVersion && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                  当前
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-slate-400 shrink-0">
                              <span className="font-mono text-[11px]">{c.date}</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </div>
                          </a>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Changelog Tab */
            <div className="space-y-4">
              {BUILTIN_CHANGELOG.map((entry, idx) => (
                <div
                  key={entry.version}
                  className={idx > 0 ? "pt-4 border-t border-slate-100 dark:border-white/[0.08]" : ""}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[13.5px] font-bold text-slate-900 dark:text-white">
                        v{entry.version}
                      </span>
                      {entry.version === appVersion && (
                        <span className="px-1.5 py-0.5 rounded-md text-[10.5px] font-medium bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                          当前版本
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11.5px] text-slate-400">{entry.date}</span>
                  </div>
                  <ul className="space-y-1.5 text-[12.5px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {entry.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Action Strip (DBX crisp right-aligned buttons) */}
        <div className="px-6 py-4 bg-slate-50/70 dark:bg-white/[0.02] border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={updateState === "checking" || updateState === "downloading"}
            onClick={onCheckUpdate}
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 text-[12.5px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${updateState === "checking" ? "animate-spin" : ""}`} />
            <span>重新检查</span>
          </button>

          <div className="flex items-center gap-2">
            {updateState === "available" && isTauri ? (
              <button
                type="button"
                onClick={onInstallUpdate}
                className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>立即更新到 v{availableVersion}</span>
              </button>
            ) : (
              <a
                href={releasesUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => handleLinkClick(e, releasesUrl)}
                className="h-9 px-4 rounded-xl bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-950 text-[13px] font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <span>打开下载页</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
