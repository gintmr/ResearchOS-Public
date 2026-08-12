"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type PointerEvent as ReactPointerEvent } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { buildAiProjectImportPrompt, buildEvidencePack, buildExperimentTableCsv, buildInitializationTemplate, buildProjectProgress, buildRunsCsv, ensureProjectV2, normalizeAiProjectImport, parseProjectExport, type CommentImage, type ExperimentTableGroup, type FlexibleColumn, type Project } from "./research";
import { ExperimentSubtable, ExperimentTableTabs } from "./experiment-subtable";
import { buildExperimentTableStacks, moveExperimentTable, sanitizeExperimentBelowMap, type ExperimentBelowMap, type ExperimentDropEdge } from "./experiment-layout";
import { sortExperimentRows } from "./experiment-sort";
import { PanelEditor } from "./editors";
import { BenchmarksView, ClaimsView, DocumentsView, JournalWorkspace, MethodsView, ProjectHeaderView, ProjectLogo, RelatedWorksView, SnapshotView } from "./panel-views";
import type { PanelKind } from "./panel-prompts";
import { requestResearchAssistant, type AiProvider } from "./research-assistant";
import { RichText } from "./rich-text";
import { EmojiPicker } from "./emoji-picker";
import publicBackup from "../data/public/state/backup.json";

gsap.registerPlugin(useGSAP);

type ExperimentWorkspaceState = {
  activeId?: string;
  visibleIds?: string[];
  order?: string[];
  below?: ExperimentBelowMap;
  runFilter?: "all" | "done" | "running" | "missing";
  widths?: Record<string, number>;
  sorts?: Record<string, { columnId: string; direction: "asc" | "desc" }>;
  collapsedColumns?: Record<string, string[]>;
  collapsedRows?: Record<string, string[]>;
  panelCollapsed?: boolean;
};

const maxCommentImages = 4;
const experimentWorkspaceStorageKey = "research-os-experiment-workspace-v1";
const commentImageUrl = (image: CommentImage) => `/api/comment-images?key=${encodeURIComponent(image.key)}`;

const nearestExperimentDropEdge = (clientX: number, clientY: number, rect: DOMRect): ExperimentDropEdge => {
  const distances: Record<ExperimentDropEdge, number> = {
    left: Math.max(0, clientX - rect.left) / Math.max(1, rect.width),
    right: Math.max(0, rect.right - clientX) / Math.max(1, rect.width),
    bottom: Math.max(0, rect.bottom - clientY) / Math.max(1, rect.height),
  };
  return (Object.entries(distances) as [ExperimentDropEdge, number][]).sort((a, b) => a[1] - b[1])[0][0];
};


type Theme = "light" | "dark";
type Language = "en" | "zh";
type UiFont = "gill" | "system" | "helvetica" | "avenir" | "futura" | "times" | "monaco" | "pt-serif" | "songti";
type SidebarMode = "full" | "compact" | "floating";

const nextSidebarMode = (mode: SidebarMode): SidebarMode => mode === "full" ? "compact" : mode === "compact" ? "floating" : "full";
type RunFilter = "all" | "done" | "running" | "missing";
type ImportMode = "paste" | "file" | "prompt";
type ImportStrategy = "auto" | "ai-project";
type ReviewDetail = "records" | "finding" | "conflict" | "insight";
type AskHistoryEntry = {
  id: string;
  projectId: string;
  projectName: string;
  provider: AiProvider;
  question: string;
  answer: string;
  citations: string[];
  caveat: string;
  createdAt: string;
};

const askHistoryStorageKey = "research-os-ask-history-v1";

const fontOptions: { value: UiFont; label: string }[] = [
  { value: "gill", label: "Gill Sans" },
  { value: "system", label: "System Sans" },
  { value: "helvetica", label: "Helvetica Neue" },
  { value: "avenir", label: "Avenir Next" },
  { value: "futura", label: "Futura" },
  { value: "times", label: "New Times" },
  { value: "monaco", label: "Monaco" },
  { value: "pt-serif", label: "PT Serif" },
  { value: "songti", label: "宋体" },
];

const zhCopy: Record<string, string> = {
  "Edit": "编辑",
  "New project": "新建项目",
  "Active projects": "活跃项目",
  "Research inbox": "科研收件箱",
  "Import proposals": "导入提案",
  "Contradictions": "矛盾项",
  "Missing evidence": "缺失证据",
  "Review queue": "审核队列",
  "Local workspace synced": "本地工作区已同步",
  "Local workspace active": "本地工作区已启用",
  "now": "刚刚",
  "Research workspace": "科研工作区",
  "Personal · Local-first": "个人 · 本地优先",
  "Search runs, findings, configs…": "搜索实验、结论、配置…",
  "Search research": "搜索科研内容",
  "Display preferences": "显示偏好",
  "Light": "浅色",
  "Dark": "深色",
  "Switch to light mode": "切换为浅色模式",
  "Switch to dark mode": "切换为深色模式",
  "Language": "语言",
  "Font": "字体",
  "Ask research": "询问研究",
  "Export": "导出",
  "EXPORT CENTER": "导出中心",
  "Portable · machine-readable": "可移植 · 机器可读",
  "Initialization template": "初始化模板",
  "Prompt + every panel schema · MD": "提示词与全部面板格式 · MD",
  "Project context": "项目上下文",
  "Complete Codex handoff · MD": "完整 Codex 交接 · MD",
  "Evidence pack": "证据包",
  "Claims, baselines, findings, gaps · MD": "主张、基线、结论与缺口 · MD",
  "Experiment ledger": "实验账本",
  "One row per run · CSV": "每次实验一行 · CSV",
  "Project backup": "项目备份",
  "Lossless raw record · JSON": "无损原始记录 · JSON",
  "Import data": "导入数据",
  "Notifications": "通知",
  "Projects": "项目",
  "Updated": "更新于",
  "Command center": "控制中心",
  "Experiments": "实验",
  "Baselines": "基线",
  "Evidence": "证据",
  "Timeline": "时间线",
  "Artifacts": "产物",
  "Customize view": "自定义视图",
  "01 · One-minute context recovery": "01 · 一分钟恢复项目上下文",
  "Project snapshot": "项目快照",
  "Synced": "已同步",
  "In session": "当前会话",
  "Edit snapshot": "编辑快照",
  "Research question": "研究问题",
  "HYPOTHESIS": "研究假设",
  "Best result": "最佳结果",
  "Paper readiness": "论文就绪度",
  "evidence gaps remain": "个证据缺口待补",
  "Current conclusion": "当前结论",
  "Main blocker": "主要阻碍",
  "Next action": "下一步行动",
  "Total runs": "实验总数",
  "this week": "本周新增",
  "Verified findings": "已验证结论",
  "high confidence": "高置信度",
  "Ablation coverage": "消融覆盖率",
  "missing": "缺失",
  "Research debt": "科研债务",
  "Performance frontier": "性能前沿",
  "02 · PRIMARY METRICS": "02 · 核心指标",
  "Ours": "本方法",
  "Best baseline": "最佳基线",
  "normalized per metric": "按指标归一化",
  "Seed matrix": "随机种子矩阵",
  "03 · REPRODUCIBILITY": "03 · 可复现性",
  "Variant": "实验变体",
  "runs missing": "次实验缺失",
  "Coverage blocks claim verification": "覆盖不足，暂无法验证相关主张",
  "Queue all": "全部加入队列",
  "04 · MODULE EVIDENCE": "04 · 模块证据",
  "Coverage": "覆盖率",
  "Baseline & comparison registry": "Baseline 与对比方法库",
  "05 · METHOD KNOWLEDGE": "05 · 方法知识",
  "Source": "源码",
  "HOW IT WORKS": "方法原理",
  "COMPARISON ROLE": "对比作用",
  "EXPERIMENT COMBINATIONS": "实验组合",
  "Configuration intent, not just a run label": "记录配置目的，而不仅是实验标签",
  "Export baseline + evidence pack": "导出 Baseline 与证据包",
  "Findings & insights": "结论与洞察",
  "06 · EVIDENCE LAYER": "06 · 证据层",
  "Ask across all findings": "向全部结论提问",
  "Next actions": "下一步行动",
  "07 · EXECUTION QUEUE": "07 · 执行队列",
  "Add action": "添加行动",
  "08 · SOURCE OF TRUTH": "08 · 唯一事实来源",
  "All runs": "全部实验",
  "Completed": "已完成",
  "Running": "运行中",
  "Missing": "缺失",
  "Filter": "筛选",
  "Sort": "排序",
  "Columns": "列设置",
  "Export CSV": "导出 CSV",
  "Run ID": "实验 ID",
  "Method / Baseline": "方法 / Baseline",
  "Dataset": "数据集",
  "Seed": "种子",
  "Primary ↑": "主指标 ↑",
  "Secondary ↑": "次指标 ↑",
  "Status": "状态",
  "BEST": "最佳",
  "Showing": "显示",
  "recent runs": "条近期实验",
  "total": "总计",
  "Research timeline": "科研时间线",
  "09 · APPEND-ONLY MEMORY": "09 · 只追加记忆",
  "Finding added": "新增结论",
  "Run completed": "实验完成",
  "Decision recorded": "记录决策",
  "Open complete history": "打开完整历史",
  "Scope": "范围",
  "Include raw artifacts": "包含原始产物",
  "EVIDENCE-GROUNDED Q&A": "基于证据的科研问答",
  "Ask my research": "询问我的研究",
  "Interrogate the evidence, not your memory.": "查询证据，而不是依赖记忆。",
  "Every answer cites the run, finding, configuration, or artifact it came from.": "每个回答都会引用对应实验、结论、配置或产物。",
  "Which conclusions rely on one seed?": "哪些结论只依赖一个随机种子？",
  "What best supports the core idea?": "什么证据最能支持核心 Idea？",
  "What is still missing for the paper?": "论文目前还缺少哪些实验？",
  "Ask about results, baselines, decisions, or gaps…": "询问结果、Baseline、决策或证据缺口…",
  "Answers are grounded in linked evidence. Verify before citing in a paper.": "回答基于已关联证据；写入论文前请再次核验。",
  "MANUAL EDIT · VERSIONED": "手动编辑 · 保留版本",
  "PROJECT": "项目",
  "Every save creates a timeline event. Previous versions remain recoverable.": "每次保存都会生成时间线事件，历史版本可随时恢复。",
  "Content": "内容",
  "Reason for change": "修改原因",
  "What changed, and why?": "修改了什么，为什么？",
  "Evidence links": "证据链接",
  "This update will not erase the previous research state.": "此次更新不会覆盖此前的科研状态。",
  "Cancel": "取消",
  "Save version": "保存版本",
  "CODEX-ASSISTED INGESTION": "CODEX 辅助导入",
  "Import research evidence": "导入科研证据",
  "Raw inputs become reviewable change proposals — never silent database edits.": "原始输入会转为可审核的变更提案，不会静默修改数据库。",
  "Parse": "解析",
  "Reason": "推理",
  "Review": "审核",
  "Commit": "提交",
  "Paste output": "粘贴输出",
  "Upload files": "上传文件",
  "Prompt only": "仅输入 Prompt",
  "Paste a Codex project export, CSV, JSON, YAML, logs, LaTeX table, or experiment notes": "粘贴 Codex 项目导出、CSV、JSON、YAML、日志、LaTeX 表格或实验笔记",
  "Detect duplicate runs": "检测重复实验",
  "Propose findings": "生成结论提案",
  "Flag schema conflicts": "标记格式冲突",
  "Analyze evidence": "分析证据",
  "Building a structured proposal…": "正在构建结构化提案…",
  "Detecting schema · matching experiments · checking duplicates · extracting findings": "识别格式 · 匹配实验 · 检查重复 · 提取结论",
  "Nothing writes to the ledger until you commit.": "确认提交前，不会写入实验账本。",
  "Back": "返回",
  "Create project": "创建项目",
  "Project created safely": "项目已安全创建",
  "Evidence committed safely": "证据已安全提交",
  "Close": "关闭",
  "View project": "查看项目",
  "View imported runs": "查看导入实验",
  "ANSWER · 6 SOURCES": "回答 · 6 个来源",
  "Evidence caveat": "证据限制",
  "Copy answer with provenance": "复制回答及证据来源",
};

function Panel({
  id,
  title,
  eyebrow,
  className = "",
  children,
  editor,
  editingMode,
  onAiEdit,
  onManualEdit,
  onPreview,
  collapsed = false,
  onToggleCollapse,
  collapseLabel = "Collapse panel",
}: {
  id?: string;
  title: string;
  eyebrow?: string;
  className?: string;
  children: React.ReactNode;
  editor?: React.ReactNode;
  editingMode?: "ai" | "manual";
  onAiEdit?: () => void;
  onManualEdit?: () => void;
  onPreview?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  collapseLabel?: string;
}) {
  return (
    <section className={`panel ${className}${collapsed ? " panel-collapsed" : ""}`} id={id}>
      <header className="panel-head">
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h2>{title}</h2>
        </div>
        {(onToggleCollapse || onAiEdit || onManualEdit) && <div className="panel-head-actions">{onToggleCollapse && <button className="panel-collapse-button" onClick={onToggleCollapse} aria-expanded={!collapsed} aria-label={collapseLabel} title={collapseLabel}>{collapsed ? "+" : "−"}</button>}{(onAiEdit || onManualEdit) && <div className="panel-edit-actions"><div className="preview-markdown-switch panel-mode-switch three-mode-switch" role="group" aria-label={`${title} mode`}>{onAiEdit && <button className={editingMode === "ai" ? "active" : ""} onClick={onAiEdit} aria-label={`AI edit ${title}`}>✦ <span>AI</span></button>}<button className={!editingMode ? "active" : ""} onClick={onPreview}>Preview</button>{onManualEdit && <button className={editingMode === "manual" ? "active" : ""} onClick={onManualEdit}>Markdown</button>}</div></div>}</div>}
      </header>
      {!collapsed && <>{editingMode === "ai" ? children : (editor ?? children)}{editingMode === "ai" && editor}</>}
    </section>
  );
}

type ExportKind = "template" | "progress" | "evidence" | "csv" | "json";
type NewProjectDraft = { name: string; code: string; logoMode: "text" | "emoji"; logoEmoji: string; domain: string };
const localProjectDeletionsKey = "research-os-project-deletions";
const localProjectTrashKey = "research-os-project-trash-v1";

const emptyProjectDraft: NewProjectDraft = {
  name: "",
  code: "",
  logoMode: "text",
  logoEmoji: "🧪",
  domain: "AI Research",
};

function downloadFile(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function readLocalProjectDeletions() {
  try {
    const value = JSON.parse(window.localStorage.getItem(localProjectDeletionsKey) ?? "[]");
    return new Set<string>(Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  } catch { return new Set<string>(); }
}

function markProjectDeletedLocally(id: string) {
  const ids = readLocalProjectDeletions();
  ids.add(id);
  window.localStorage.setItem(localProjectDeletionsKey, JSON.stringify([...ids]));
}

function readLocalProjectTrash() {
  try {
    const value = JSON.parse(window.localStorage.getItem(localProjectTrashKey) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is Project => Boolean(item && typeof item === "object" && typeof item.id === "string" && typeof item.name === "string")).map(ensureProjectV2) : [];
  } catch { return []; }
}

function markProjectTrashedLocally(project: Project) {
  const current = readLocalProjectTrash();
  const next = [...current.filter((item) => item.id !== project.id), project];
  window.localStorage.setItem(localProjectTrashKey, JSON.stringify(next));
  markProjectDeletedLocally(project.id);
}

function removeLocalTrashDocument(id: string) {
  const next = readLocalProjectTrash().filter((item) => item.id !== id);
  window.localStorage.setItem(localProjectTrashKey, JSON.stringify(next));
}

function clearLocalProjectDeletion(id: string) {
  const ids = readLocalProjectDeletions();
  ids.delete(id);
  window.localStorage.setItem(localProjectDeletionsKey, JSON.stringify([...ids]));
  removeLocalTrashDocument(id);
}

type CommentAnchor = { start: number; end: number };
type SelectionPrompt = { quote: string; panelId: string; left: number; top: number; anchor?: CommentAnchor };
type CommentRange = { ids: string[]; range: Range };
type CommentHighlightRect = { id: string; left: number; top: number; width: number; height: number; draft: boolean };
type HighlightRegistry = { set: (name: string, highlight: unknown) => void; delete: (name: string) => boolean };
type HighlightConstructor = new (...ranges: Range[]) => unknown;

function collectTextNodes(root: HTMLElement) {
  const nodes: Text[] = [];
  let text = "";
  const visit = (node: Node) => {
    if (node.nodeType === 3) {
      nodes.push(node as Text);
      text += node.textContent ?? "";
      return;
    }
    node.childNodes.forEach(visit);
  };
  visit(root);
  return { nodes, text };
}

function rangeFromOffsets(nodes: Text[], start: number, end: number) {
  if (start < 0 || end <= start) return null;
  let cursor = 0;
  let startNode: Text | null = null;
  let endNode: Text | null = null;
  let startOffset = 0;
  let endOffset = 0;
  for (const textNode of nodes) {
    const next = cursor + (textNode.textContent?.length ?? 0);
    if (!startNode && start >= cursor && start < next) {
      startNode = textNode;
      startOffset = start - cursor;
    }
    if (!endNode && end > cursor && end <= next) {
      endNode = textNode;
      endOffset = end - cursor;
      break;
    }
    cursor = next;
  }
  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

function findQuoteRange(root: HTMLElement, quote: string, anchor?: CommentAnchor) {
  const { nodes, text } = collectTextNodes(root);
  const anchored = anchor && text.slice(anchor.start, anchor.end) === quote ? anchor : undefined;
  const start = anchored?.start ?? text.indexOf(quote);
  if (start < 0) return null;
  return rangeFromOffsets(nodes, start, anchored?.end ?? start + quote.length);
}

function resolveCommentRange(root: HTMLElement, quote: string, anchor?: CommentAnchor) {
  const { nodes, text } = collectTextNodes(root);
  const anchored = anchor && text.slice(anchor.start, anchor.end) === quote ? anchor : undefined;
  const start = anchored?.start ?? text.indexOf(quote);
  if (start < 0) return null;
  const end = anchored?.end ?? start + quote.length;
  const range = rangeFromOffsets(nodes, start, end);
  return range ? { range, anchor: { start, end } } : null;
}

function getRangeAnchor(root: HTMLElement, range: Range, quote: string) {
  if (!(range.startContainer instanceof Text) || !(range.endContainer instanceof Text)) return undefined;
  const { nodes, text } = collectTextNodes(root);
  let cursor = 0;
  let start = -1;
  let end = -1;
  for (const textNode of nodes) {
    if (textNode === range.startContainer) start = cursor + range.startOffset;
    if (textNode === range.endContainer) end = cursor + range.endOffset;
    cursor += textNode.textContent?.length ?? 0;
  }
  if (start < 0 || end <= start) return undefined;
  const selected = text.slice(start, end);
  const leading = selected.length - selected.trimStart().length;
  const anchoredStart = start + leading;
  return text.slice(anchoredStart, anchoredStart + quote.length) === quote ? { start: anchoredStart, end: anchoredStart + quote.length } : undefined;
}

function parseAssistantJson<T>(text: string) {
  return JSON.parse(text.replace(/^```json\s*/i, "").replace(/\s*```$/, "")) as T;
}

const recordingMode = process.env.NEXT_PUBLIC_RESEARCH_OS_RECORDING === "1";
const readOnlyMode = process.env.NEXT_PUBLIC_RESEARCH_OS_READ_ONLY === "1";
const staticWorkspaceMode = recordingMode || readOnlyMode;
const assetBasePath = process.env.NEXT_PUBLIC_RESEARCH_OS_BASE_PATH ?? "";
const assetUrl = (value: string) => `${assetBasePath}${value}`;
const publicDemoProjects = (publicBackup.projects ?? []).map((entry) => ensureProjectV2(entry.document as unknown as Project));
const recordingPlaceholder = ensureProjectV2({
  id: "recording-workspace",
  code: "DEMO",
  logoMode: "emoji",
  logoEmoji: "🧪",
  name: "Recording workspace",
  domain: "Fictional demonstration data",
  question: "",
  hypothesis: "",
  conclusion: "",
  blocker: "",
  nextAction: "",
  bestMetric: "—",
  bestLabel: "No result recorded",
  progress: 0,
  stats: { runs: 0, findings: 0, coverage: 0, debt: 0 },
  metrics: [],
  seedColumns: [],
  seeds: [],
  ablations: [],
  findings: [],
  actions: [],
  baselines: [],
  benchmarks: [],
  relatedWorks: [],
  documents: [],
  combinations: [],
  runs: [],
});

export default function Home() {
  const [projectList, setProjectList] = useState<Project[]>(() => readOnlyMode ? publicDemoProjects : []);
  const [activeId, setActiveId] = useState(() => readOnlyMode ? publicDemoProjects[0]?.id ?? "" : "");
  const [projectsReady, setProjectsReady] = useState(staticWorkspaceMode);
  const [query, setQuery] = useState("");
  const [editTarget, setEditTarget] = useState<{ panel: PanelKind; title: string; mode: "ai" | "manual" } | null>(null);
  const [headerDraft, setHeaderDraft] = useState<Project | null>(null);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectDraft, setNewProjectDraft] = useState<NewProjectDraft>(emptyProjectDraft);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [trashProjects, setTrashProjects] = useState<Project[]>([]);
  const [trashOpen, setTrashOpen] = useState(false);
  const [purgeTarget, setPurgeTarget] = useState<Project | null>(null);
  const [purgePassword, setPurgePassword] = useState("");
  const [trashBusy, setTrashBusy] = useState(false);
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>("full");
  const [importOpen, setImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>("paste");
  const [importStrategy, setImportStrategy] = useState<ImportStrategy>("auto");
  const [importFileName, setImportFileName] = useState("");
  const [importSummary, setImportSummary] = useState("");
  const [reviewDetail, setReviewDetail] = useState<ReviewDetail | null>(null);
  const [importStage, setImportStage] = useState<"input" | "analyzing" | "review" | "committed">("input");
  const [importText, setImportText] = useState("");
  const [importCandidate, setImportCandidate] = useState<Project | null>(null);
  const [lastImportCreated, setLastImportCreated] = useState(false);
  const [lastImportStats, setLastImportStats] = useState({ rows: 0, findings: 0, baselines: 0, benchmarks: 0, relatedWorks: 0, documents: 0, actions: 0 });
  const [askOpen, setAskOpen] = useState(false);
  const [askView, setAskView] = useState<"chat" | "history">("chat");
  const [askQuestion, setAskQuestion] = useState("");
  const [askAnswer, setAskAnswer] = useState(false);
  const [askBusy, setAskBusy] = useState(false);
  const [askError, setAskError] = useState("");
  const [askResult, setAskResult] = useState<{ answer: string; citations: string[]; caveat: string } | null>(null);
  const [askHistory, setAskHistory] = useState<AskHistoryEntry[]>([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("snapshot-panel");
  const [runFilter, setRunFilter] = useState<RunFilter>("all");
  const [activeExperimentTableId, setActiveExperimentTableId] = useState("");
  const [visibleExperimentTableIds, setVisibleExperimentTableIds] = useState<string[]>([]);
  const [experimentTableOrder, setExperimentTableOrder] = useState<string[]>([]);
  const [experimentTableBelow, setExperimentTableBelow] = useState<ExperimentBelowMap>({});
  const [experimentTableWidths, setExperimentTableWidths] = useState<Record<string, number>>({});
  const [experimentSorts, setExperimentSorts] = useState<Record<string, { columnId: string; direction: "asc" | "desc" }>>({});
  const [draggedExperimentTableId, setDraggedExperimentTableId] = useState<string | null>(null);
  const [experimentDropTarget, setExperimentDropTarget] = useState<{ tableId: string; edge: ExperimentDropEdge } | null>(null);
  const [collapsedExperimentColumns, setCollapsedExperimentColumns] = useState<Record<string, string[]>>({});
  const [collapsedExperimentRows, setCollapsedExperimentRows] = useState<Record<string, string[]>>({});
  const [collapsedPanels, setCollapsedPanels] = useState<Record<string, boolean>>({});
  const [selectedRun, setSelectedRun] = useState<{ id: string; cells: Record<string, string>; columns: FlexibleColumn[]; tableTitle: string } | null>(null);
  const [toast, setToast] = useState("");
  const [theme, setTheme] = useState<Theme>("light");
  const [language, setLanguage] = useState<Language>("en");
  const [uiFont, setUiFont] = useState<UiFont>("gill");
  const [aiProvider, setAiProvider] = useState<AiProvider>("codex");
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [experimentWorkspaceReadyId, setExperimentWorkspaceReadyId] = useState("");
  const [clockNow, setClockNow] = useState<Date | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [selectionPrompt, setSelectionPrompt] = useState<SelectionPrompt | null>(null);
  const [pendingComment, setPendingComment] = useState<SelectionPrompt | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentImages, setCommentImages] = useState<CommentImage[]>([]);
  const [commentImageError, setCommentImageError] = useState("");
  const [commentImagesBusy, setCommentImagesBusy] = useState(false);
  const [viewedCommentImage, setViewedCommentImage] = useState<CommentImage | null>(null);
  const [commentHighlightRects, setCommentHighlightRects] = useState<CommentHighlightRect[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);
  const appShellRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const dashboardRef = useRef<HTMLDivElement>(null);
  const commentRangesRef = useRef<CommentRange[]>([]);
  const selectionRangeRef = useRef<Range | null>(null);
  const project = projectList.find((item) => item.id === activeId) ?? projectList[0] ?? recordingPlaceholder;
  const claims = project.claims ?? [];
  const experimentTables = useMemo(() => project.experimentTables ?? [], [project.experimentTables]);
  const experimentTableIdsKey = experimentTables.map((table) => table.id).join("\u0000");
  const experimentRecordCount = experimentTables.reduce((sum, table) => sum + table.rows.length, 0);
  const activeExperimentTable = experimentTables.find((table) => table.id === activeExperimentTableId) ?? experimentTables[0];
  const visibleExperimentTableStacks = buildExperimentTableStacks(experimentTableOrder, visibleExperimentTableIds, experimentTableBelow)
    .map((stack) => stack.map((id) => experimentTables.find((table) => table.id === id)).filter((table): table is ExperimentTableGroup => Boolean(table)))
    .filter((stack) => stack.length);
  const visibleExperimentTables = visibleExperimentTableStacks.flat();
  const projectAskHistory = askHistory.filter((entry) => entry.projectId === project.id);
  const importKind = importText.includes("RESEARCH_OS_PROJECT_EXPORT_V2") || importText.includes("RESEARCH_OS_PROJECT_EXPORT_V1") ? "project" : importText.includes("RESEARCH_OS_INITIALIZATION_TEMPLATE_V2") || importText.includes("RESEARCH_OS_INITIALIZATION_TEMPLATE_V1") ? "template" : "evidence";
  const importStats = (() => {
    if (!importCandidate) return { rows: 0, findings: 0, baselines: 0, benchmarks: 0, relatedWorks: 0, documents: 0, actions: 0 };
    const candidateRecords = (importCandidate.experimentTables ?? []).flatMap((table) => table.rows.map((row) => ({ ...row, comparisonId: `${table.id}:${row.id}` })));
    const projectRecords = (project.experimentTables ?? []).flatMap((table) => table.rows.map((row) => ({ ...row, comparisonId: `${table.id}:${row.id}` })));
    if (importCandidate.id !== project.id) return { rows: candidateRecords.length, findings: importCandidate.findings.length, baselines: importCandidate.baselines.length, benchmarks: (importCandidate.benchmarks ?? []).length, relatedWorks: (importCandidate.relatedWorks ?? []).length, documents: (importCandidate.documents ?? []).length, actions: importCandidate.actions.length };
    const changed = <T,>(next: T[], current: T[], key: (item: T) => string) => {
      const existing = new Map(current.map((item) => [key(item), JSON.stringify(item)]));
      return next.filter((item) => existing.get(key(item)) !== JSON.stringify(item)).length;
    };
    return {
      rows: changed(candidateRecords, projectRecords, (row) => row.comparisonId),
      findings: changed(importCandidate.findings, project.findings, (item) => item.id),
      baselines: changed(importCandidate.baselines, project.baselines, (item) => item.name),
      benchmarks: changed(importCandidate.benchmarks ?? [], project.benchmarks ?? [], (item) => item.name),
      relatedWorks: changed(importCandidate.relatedWorks ?? [], project.relatedWorks ?? [], (item) => item.name),
      documents: changed(importCandidate.documents ?? [], project.documents ?? [], (item) => item.title),
      actions: changed(importCandidate.actions, project.actions, (item) => item.text),
    };
  })();
  const t = (label: string) => language === "zh" ? zhCopy[label] ?? label : label;
  const clockText = clockNow ? new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : undefined, {
    weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short",
  }).format(clockNow) : "";

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setClockNow(new Date()));
    const timer = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => { window.cancelAnimationFrame(frame); window.clearInterval(timer); };
  }, []);

  useGSAP(() => {
    if (!preferencesReady || !projectList.length) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const select = gsap.utils.selector(mainRef);
      const header = select(".project-header");
      const tabs = select(".view-tabs");
      const panels = select(".dashboard > .panel");
      const timeline = gsap.timeline({ defaults: { ease: "power2.out" } });

      if (header.length) timeline.fromTo(header, { autoAlpha: 0, x: 10 }, { autoAlpha: 1, x: 0, duration: 0.28, clearProps: "transform,opacity,visibility" });
      if (tabs.length) timeline.fromTo(tabs, { autoAlpha: 0, y: -5 }, { autoAlpha: 1, y: 0, duration: 0.22, clearProps: "transform,opacity,visibility" }, "<0.05");
      if (panels.length) timeline.fromTo(panels, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.34, stagger: 0.024, clearProps: "transform,opacity,visibility" }, "<0.02");
    });
    return () => media.revert();
  }, { scope: mainRef, dependencies: [project.id, preferencesReady], revertOnUpdate: true });

  useGSAP(() => {
    if (!preferencesReady || !projectList.length) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const select = gsap.utils.selector(sidebarRef);
      const activeProject = select(".project-item.active, .sidebar-float-current, .sidebar-float-project.active");
      if (!activeProject.length) return;
      gsap.fromTo(activeProject, { scale: 0.96 }, {
        scale: 1,
        duration: 0.3,
        ease: "back.out(1.55)",
        transformOrigin: "center left",
        clearProps: "transform",
      });
    });
    return () => media.revert();
  }, { scope: sidebarRef, dependencies: [project.id, sidebarMode, preferencesReady], revertOnUpdate: true });

  useGSAP(() => {
    if (!commentsOpen) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const select = gsap.utils.selector(appShellRef);
      const content = select(".comment-sidebar > header, .comment-composer, .comment-list > *");
      gsap.fromTo(content, { autoAlpha: 0, x: 12 }, {
        autoAlpha: 1,
        x: 0,
        duration: 0.26,
        stagger: 0.03,
        ease: "power2.out",
        clearProps: "transform,opacity,visibility",
      });
    });
    return () => media.revert();
  }, { scope: appShellRef, dependencies: [commentsOpen], revertOnUpdate: true });

  useGSAP(() => {
    if (!toast && !selectionPrompt) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const select = gsap.utils.selector(appShellRef);
      const feedback = select(".toast, .selection-comment-prompt");
      gsap.fromTo(feedback, { autoAlpha: 0, y: 5, scale: 0.97 }, {
        autoAlpha: 1,
        y: 0,
        scale: 1,
        duration: 0.22,
        ease: "back.out(1.45)",
        clearProps: "transform,opacity,visibility",
      });
    });
    return () => media.revert();
  }, { scope: appShellRef, dependencies: [toast, selectionPrompt?.quote], revertOnUpdate: true });

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const savedTheme = window.localStorage.getItem("research-os-theme") as Theme | null;
      const savedLanguage = window.localStorage.getItem("research-os-language") as Language | null;
      const savedFont = window.localStorage.getItem("research-os-font") as UiFont | null;
      const savedProvider = window.localStorage.getItem("research-os-ai-provider") as AiProvider | null;
      const savedSidebarMode = window.localStorage.getItem("research-os-sidebar-mode");
      const savedSidebarCollapsed = window.localStorage.getItem("research-os-sidebar-collapsed");
      setTheme(savedTheme === "light" || savedTheme === "dark" ? savedTheme : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      setLanguage(savedLanguage === "en" || savedLanguage === "zh" ? savedLanguage : window.navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en");
      setUiFont(fontOptions.some((option) => option.value === savedFont) ? savedFont! : "gill");
      setAiProvider(savedProvider === "deepseek" ? "deepseek" : "codex");
      setSidebarMode(savedSidebarMode === "full" || savedSidebarMode === "compact" || savedSidebarMode === "floating" ? savedSidebarMode : savedSidebarCollapsed === "true" ? "compact" : "full");
      try {
        const savedAskHistory = JSON.parse(window.localStorage.getItem(askHistoryStorageKey) ?? "[]") as AskHistoryEntry[];
        setAskHistory(Array.isArray(savedAskHistory) ? savedAskHistory.filter((entry) => entry && typeof entry.id === "string" && typeof entry.projectId === "string" && typeof entry.question === "string" && typeof entry.answer === "string" && Array.isArray(entry.citations) && typeof entry.caveat === "string" && (entry.provider === "codex" || entry.provider === "deepseek") && typeof entry.createdAt === "string" && !Number.isNaN(Date.parse(entry.createdAt))).slice(0, 100) : []);
      } catch { setAskHistory([]); }
      setPreferencesReady(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (staticWorkspaceMode) return;
    let ignored = false;
    const localDeletedIds = readLocalProjectDeletions();
    const localTrash = readLocalProjectTrash();
    const applyLocalFallback = () => {
      if (ignored) return;
      setTrashProjects(localTrash);
      setProjectList((current) => current.filter((item) => !localDeletedIds.has(item.id)));
      setActiveId((selected) => localDeletedIds.has(selected) ? "" : selected);
      setProjectsReady(true);
    };
    void fetch("/api/projects").then(async (response) => {
      if (!response.ok) return applyLocalFallback();
      const payload = await response.json() as { projects?: Project[]; trashedProjects?: Project[]; deletedIds?: string[] };
      if (ignored) return;
      const deletedIds = new Set([...(payload.deletedIds ?? []), ...readLocalProjectDeletions()]);
      const stored = (payload.projects ?? []).map(ensureProjectV2).filter((item) => !deletedIds.has(item.id));
      const remoteTrash = (payload.trashedProjects ?? []).map(ensureProjectV2);
      const remoteTrashIds = new Set(remoteTrash.map((item) => item.id));
      setTrashProjects([...remoteTrash, ...readLocalProjectTrash().filter((item) => !remoteTrashIds.has(item.id))]);
      setProjectList(stored);
      setActiveId((selected) => stored.some((item) => item.id === selected) ? selected : stored[0]?.id ?? "");
      setProjectsReady(true);
    }).catch(applyLocalFallback);
    return () => { ignored = true; };
  }, []);

  useEffect(() => {
    if (!preferencesReady) return;
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.font = uiFont;
    root.lang = language === "zh" ? "zh-CN" : "en";
    window.localStorage.setItem("research-os-theme", theme);
    window.localStorage.setItem("research-os-language", language);
    window.localStorage.setItem("research-os-font", uiFont);
    window.localStorage.setItem("research-os-ai-provider", aiProvider);
    window.localStorage.setItem("research-os-sidebar-mode", sidebarMode);
  }, [aiProvider, language, preferencesReady, sidebarMode, theme, uiFont]);

  useEffect(() => {
    const currentTables = experimentTables;
    const ids = currentTables.map((table) => table.id);
    const validIds = new Set(ids);
    const experimentWorkspaceKey = `${experimentWorkspaceStorageKey}:${project.id}`;
    let saved: ExperimentWorkspaceState = {};
    try { saved = JSON.parse(window.localStorage.getItem(experimentWorkspaceKey) ?? "{}") as ExperimentWorkspaceState; } catch { saved = {}; }
    const savedOrder = Array.isArray(saved.order) ? saved.order.filter((id) => validIds.has(id)) : [];
    const order = [...savedOrder, ...ids.filter((id) => !savedOrder.includes(id))];
    const visibleIds = Array.isArray(saved.visibleIds) ? saved.visibleIds.filter((id) => validIds.has(id)) : ids.slice(0, 2);
    const validRecord = <T,>(record: Record<string, T> | undefined, accept: (value: T, table: ExperimentTableGroup) => boolean) => Object.fromEntries(Object.entries(record ?? {}).filter(([id, value]) => {
      const table = currentTables.find((item) => item.id === id);
      return Boolean(table && accept(value, table));
    }));
    const frame = window.requestAnimationFrame(() => {
      setExperimentTableOrder(order);
      setExperimentTableBelow(sanitizeExperimentBelowMap(saved.below, order));
      setVisibleExperimentTableIds(visibleIds);
      setActiveExperimentTableId(saved.activeId && visibleIds.includes(saved.activeId) ? saved.activeId : visibleIds[0] ?? order[0] ?? "");
      setRunFilter(saved.runFilter === "done" || saved.runFilter === "running" || saved.runFilter === "missing" ? saved.runFilter : "all");
      setExperimentTableWidths(validRecord(saved.widths, (value) => typeof value === "number" && Number.isFinite(value) && value >= 260));
      setExperimentSorts(validRecord(saved.sorts, (value, table) => Boolean(value && (value.direction === "asc" || value.direction === "desc") && table.columns.some((column) => column.id === value.columnId))));
      setCollapsedExperimentColumns(validRecord(saved.collapsedColumns, (value, table) => Array.isArray(value) && value.every((id) => table.columns.some((column) => column.id === id))));
      setCollapsedExperimentRows(validRecord(saved.collapsedRows, (value, table) => Array.isArray(value) && value.every((id) => table.rows.some((row) => row.id === id))));
      setDraggedExperimentTableId(null);
      setExperimentDropTarget(null);
      setCollapsedPanels((current) => ({ ...current, "experiments-panel": Boolean(saved.panelCollapsed) }));
      setExperimentWorkspaceReadyId(project.id);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [experimentTableIdsKey, experimentTables, project.id]);

  useEffect(() => {
    if (experimentWorkspaceReadyId !== project.id) return;
    const experimentWorkspaceKey = `${experimentWorkspaceStorageKey}:${project.id}`;
    const state: ExperimentWorkspaceState = {
      activeId: activeExperimentTableId,
      visibleIds: visibleExperimentTableIds,
      order: experimentTableOrder,
      below: experimentTableBelow,
      runFilter,
      widths: experimentTableWidths,
      sorts: experimentSorts,
      collapsedColumns: collapsedExperimentColumns,
      collapsedRows: collapsedExperimentRows,
      panelCollapsed: Boolean(collapsedPanels["experiments-panel"]),
    };
    window.localStorage.setItem(experimentWorkspaceKey, JSON.stringify(state));
  }, [activeExperimentTableId, collapsedExperimentColumns, collapsedExperimentRows, collapsedPanels, experimentSorts, experimentTableBelow, experimentTableOrder, experimentTableWidths, experimentWorkspaceReadyId, project.id, runFilter, visibleExperimentTableIds]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setSelectionPrompt(null);
      setPendingComment(null);
      setCommentDraft("");
      setCommentImages([]);
      setCommentImageError("");
      setViewedCommentImage(null);
      setActiveCommentId(null);
      setCommentHighlightRects([]);
      selectionRangeRef.current = null;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [project.id]);

  useEffect(() => {
    const root = dashboardRef.current;
    if (!root) return;
    const registry = (CSS as unknown as { highlights?: HighlightRegistry }).highlights;
    const Highlight = (window as unknown as { Highlight?: HighlightConstructor }).Highlight;
    const resolveSavedRanges = () => {
      const grouped = new Map<string, CommentRange>();
      for (const comment of project.comments ?? []) {
        const panelRoot = document.getElementById(comment.panelId) ?? root;
        const resolvedComment = resolveCommentRange(panelRoot, comment.quote, comment.anchor);
        if (!resolvedComment) continue;
        const key = `${comment.panelId}\u0000${resolvedComment.anchor.start}:${resolvedComment.anchor.end}`;
        const existing = grouped.get(key);
        if (existing) existing.ids.push(comment.id);
        else grouped.set(key, { ids: [comment.id], range: resolvedComment.range });
      }
      return [...grouped.values()];
    };
    const resolveDraftRange = () => {
      const draftComment = pendingComment ?? selectionPrompt;
      if (!draftComment) return null;
      const preserved = selectionRangeRef.current;
      if (preserved?.commonAncestorContainer.isConnected && preserved.toString().trim() === draftComment.quote) return preserved;
      return findQuoteRange(document.getElementById(draftComment.panelId) ?? root, draftComment.quote, draftComment.anchor);
    };
    const paintHighlights = () => {
      const resolved = resolveSavedRanges();
      const draftRange = resolveDraftRange();
      const painted = draftRange ? [...resolved, { ids: ["__draft__"], range: draftRange }] : resolved;
      commentRangesRef.current = resolved;
      if (registry && Highlight) {
        registry.set("research-comments", new Highlight(...resolved.map((item) => item.range)));
        if (draftRange) registry.set("research-comment-draft", new Highlight(draftRange));
        else registry.delete("research-comment-draft");
        setCommentHighlightRects((current) => current.length ? [] : current);
        return;
      }
      const rootRect = root.getBoundingClientRect();
      const originLeft = rootRect.left + root.clientLeft - root.scrollLeft;
      const originTop = rootRect.top + root.clientTop - root.scrollTop;
      const next = painted.flatMap((item) => Array.from(item.range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0).map((rect, index) => ({
        id: `${item.ids.join("-")}-${index}`,
        left: rect.left - originLeft,
        top: rect.top - originTop,
        width: rect.width,
        height: rect.height,
        draft: item.ids[0] === "__draft__",
      })));
      setCommentHighlightRects((current) => current.length === next.length && current.every((rect, index) => {
        const candidate = next[index];
        return rect.id === candidate.id && rect.left === candidate.left && rect.top === candidate.top && rect.width === candidate.width && rect.height === candidate.height && rect.draft === candidate.draft;
      }) ? current : next);
    };
    paintHighlights();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(paintHighlights);
    let mutationFrame = 0;
    const scheduleHighlightPaint = () => {
      window.cancelAnimationFrame(mutationFrame);
      mutationFrame = window.requestAnimationFrame(paintHighlights);
    };
    const mutationObserver = typeof MutationObserver === "undefined" ? null : new MutationObserver(scheduleHighlightPaint);
    observer?.observe(root);
    mutationObserver?.observe(root, { subtree: true, childList: true, characterData: true });
    document.addEventListener("scroll", paintHighlights, true);
    window.addEventListener("resize", paintHighlights);
    window.addEventListener("research-layout-change", paintHighlights);
    return () => {
      registry?.delete("research-comments");
      registry?.delete("research-comment-draft");
      observer?.disconnect();
      mutationObserver?.disconnect();
      window.cancelAnimationFrame(mutationFrame);
      document.removeEventListener("scroll", paintHighlights, true);
      window.removeEventListener("resize", paintHighlights);
      window.removeEventListener("research-layout-change", paintHighlights);
      commentRangesRef.current = [];
    };
  }, [collapsedPanels, commentsOpen, editTarget, pendingComment, project.comments, project.id, selectionPrompt, visibleExperimentTableIds]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const isTyping = document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "TEXTAREA" || document.activeElement?.tagName === "SELECT";
      if (event.key === "/" && !isTyping) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key.toLowerCase() === "n" && !isTyping && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (readOnlyMode) return;
        event.preventDefault();
        setNewProjectOpen(true);
      }
      if (event.key === "Escape") {
        setEditTarget(null);
        setImportOpen(false);
        setAskOpen(false);
        setExportOpen(false);
        setNewProjectOpen(false);
        setDeleteTarget(null);
        setTrashOpen(false);
        setPurgeTarget(null);
        setPurgePassword("");
        setSelectedRun(null);
        setSelectionPrompt(null);
        setPendingComment(null);
        setCommentDraft("");
        setCommentImages([]);
        setCommentImageError("");
        setViewedCommentImage(null);
        setCommentsOpen(false);
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const filteredRowsFor = (table: ExperimentTableGroup) => {
    const needle = query.toLowerCase().trim();
    const rows = table.rows.filter((row) => {
      const matchesQuery = !needle || Object.values(row.cells).join(" ").toLowerCase().includes(needle);
      const status = (row.cells.status ?? "").toLowerCase();
      const matchesStatus = runFilter === "all" || status === runFilter;
      return matchesQuery && matchesStatus;
    });
    const sort = experimentSorts[table.id];
    if (!sort) return rows;
    return sortExperimentRows(rows, sort.columnId, sort.direction);
  };

  const scrollToPanel = (id: string) => {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
  };

  const startEdit = (label: string, value = "", mode: "ai" | "manual" = "manual") => {
    if (readOnlyMode) return;
    void value;
    const panelMap: Record<string, PanelKind> = {
      "Project settings": "snapshot", "Project snapshot": "snapshot", "Dashboard layout": "snapshot",
      "Performance metrics": "metrics", "Seed matrix": "matrix", "Ablation modules": "ablations",
      "Baseline registry": "methods", "Benchmark registry": "benchmarks", "Related works registry": "relatedWorks", "Docs registry": "documents", "Findings": "findings", "Remarks": "remarks", "Next actions": "actions", "New action": "actions",
      "Experiment schema": "experiments", "Research claims": "claims",
      "Controlled contrasts": "contrasts", "Live pipeline": "pipeline",
    };
    setEditTarget({ panel: panelMap[label] ?? "snapshot", title: label, mode });
  };

  const persistProject = async (nextProject: Project) => {
    if (staticWorkspaceMode) return false;
    clearLocalProjectDeletion(nextProject.id);
    try {
      const response = await fetch("/api/projects", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(nextProject) });
      return response.ok;
    } catch { return false; }
  };

  const deleteProject = async () => {
    if (!deleteTarget || projectList.length <= 1) return;
    setDeleteBusy(true);
    let persisted = false;
    try {
      if (recordingMode) throw new Error("Recording mode keeps projects in memory");
      const response = await fetch("/api/projects", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deleteTarget.id, project: deleteTarget }),
      });
      persisted = response.ok;
    } catch {
      persisted = false;
    }
    try {
      markProjectTrashedLocally(deleteTarget);
      const remaining = projectList.filter((item) => item.id !== deleteTarget.id);
      setTrashProjects((items) => [...items.filter((item) => item.id !== deleteTarget.id), deleteTarget]);
      setProjectList(remaining);
      if (activeId === deleteTarget.id) setActiveId(remaining[0].id);
      setEditTarget(null);
      setDeleteTarget(null);
      setToast(persisted ? (language === "zh" ? "项目已移入回收站" : "Project moved to trash") : (language === "zh" ? "项目已移入本机回收站 · 持久化存储当前不可用" : "Project moved to local trash · persistent storage is unavailable"));
    } catch {
      setToast(language === "zh" ? "删除失败 · 项目未发生变化" : "Delete failed · no project was changed");
    } finally {
      setDeleteBusy(false);
    }
  };

  const restoreProject = async (target: Project) => {
    setTrashBusy(true);
    const restored = await persistProject(target);
    setTrashProjects((items) => items.filter((item) => item.id !== target.id));
    setProjectList((items) => items.some((item) => item.id === target.id) ? items.map((item) => item.id === target.id ? target : item) : [...items, target]);
    setActiveId(target.id);
    setToast(restored ? (language === "zh" ? `${target.name} 已恢复` : `${target.name} restored`) : (language === "zh" ? `${target.name} 已恢复到当前会话 · 持久化存储当前不可用` : `${target.name} restored for this session · persistent storage is unavailable`));
    setTrashBusy(false);
  };

  const permanentlyDeleteProject = async () => {
    if (!purgeTarget || purgePassword !== "114514") return;
    setTrashBusy(true);
    try {
      if (recordingMode) {
        removeLocalTrashDocument(purgeTarget.id);
        setTrashProjects((items) => items.filter((item) => item.id !== purgeTarget.id));
        setToast(language === "zh" ? `${purgeTarget.name} 已从录屏会话清理` : `${purgeTarget.name} removed from the recording session`);
        setPurgeTarget(null);
        setPurgePassword("");
        return;
      }
      const response = await fetch("/api/projects", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: purgeTarget.id, permanent: true, password: purgePassword }) });
      if (!response.ok) throw new Error("Permanent deletion failed");
      removeLocalTrashDocument(purgeTarget.id);
      markProjectDeletedLocally(purgeTarget.id);
      setTrashProjects((items) => items.filter((item) => item.id !== purgeTarget.id));
      setToast(language === "zh" ? `${purgeTarget.name} 已永久清理` : `${purgeTarget.name} permanently deleted`);
      setPurgeTarget(null);
      setPurgePassword("");
    } catch {
      setToast(language === "zh" ? "永久清理失败 · 回收站数据保持不变" : "Permanent deletion failed · trash data was not changed");
    } finally {
      setTrashBusy(false);
    }
  };

  const createProject = () => {
    const name = newProjectDraft.name.trim();
    if (!name) return setToast(language === "zh" ? "请先填写项目名称" : "Project name is required");
    const baseId = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `project-${Date.now()}`;
    const id = [...projectList, ...trashProjects].some((item) => item.id === baseId) ? `${baseId}-${Date.now().toString(36)}` : baseId;
    const nextProject = ensureProjectV2({
      id,
      code: (newProjectDraft.code.trim() || name.slice(0, 2)).toUpperCase().slice(0, 3),
      logoMode: newProjectDraft.logoMode,
      logoEmoji: newProjectDraft.logoEmoji.trim() || "🧪",
      name,
      domain: newProjectDraft.domain.trim() || "AI Research",
      question: "",
      hypothesis: "",
      conclusion: "",
      blocker: "",
      nextAction: "",
      bestMetric: "—",
      bestLabel: "No result recorded",
      progress: 0,
      stats: { runs: 0, findings: 0, coverage: 0, debt: 0 },
      metrics: [],
      seedColumns: ["42", "123", "3407"],
      seeds: [],
      ablations: [],
      findings: [],
      actions: [],
      baselines: [],
      benchmarks: [],
      relatedWorks: [],
      documents: [],
      combinations: [],
      runs: [],
    });
    setProjectList((items) => [...items, nextProject]);
    setActiveId(nextProject.id);
    setNewProjectOpen(false);
    setNewProjectDraft(emptyProjectDraft);
    setToast(language === "zh" ? "项目已创建 · 正在同步" : "Project created · syncing");
    void persistProject(nextProject).then((saved) => setToast(saved ? (language === "zh" ? "新项目已保存" : "New project saved") : (language === "zh" ? "项目已保留在当前会话" : "Project kept in this session")));
  };

  const analyzeImport = async () => {
    if (!importText.trim()) return setToast(language === "zh" ? "请先输入内容或选择文件" : "Add a source or choose a file first");
    if (importKind === "template") return setToast(language === "zh" ? "这是初始化模板；请先交给 Codex，再粘贴它输出的项目文件" : "This is an initialization template. Send it to Codex, then paste the returned project export.");
    setReviewDetail(null);
    setImportSummary("");
    setImportStage("analyzing");
    if (importStrategy === "ai-project") {
      try {
        const result = await requestResearchAssistant(aiProvider, { task: "research-import", prompt: buildAiProjectImportPrompt(importText) });
        const proposal = normalizeAiProjectImport(parseAssistantJson<unknown>(result.text));
        setImportCandidate(proposal.project);
        setImportSummary(proposal.summary);
        setImportStage("review");
      } catch (error) {
        setImportStage("input");
        setToast(error instanceof Error ? error.message : "AI full-project import failed");
      }
      return;
    }
    if (importKind === "project") {
      try {
        const candidate = parseProjectExport(importText);
        setImportCandidate(candidate);
        setImportSummary(language === "zh" ? `已验证完整项目导出：${candidate.name}` : `Validated complete project export: ${candidate.name}`);
        setImportStage("review");
      } catch (error) {
        setImportStage("input");
        return setToast(error instanceof Error ? error.message : "Invalid project export");
      }
      return;
    }
    try {
      const prompt = `You are the Research OS ingestion assistant. Convert the supplied research notes into a conservative patch for the CURRENT PROJECT. Never invent runs, findings, metrics, links, or IDs. Return valid JSON only in this shape: {"summary":"what was extracted","patch":{"findings":[],"remarks":[],"actions":[],"baselines":[],"benchmarks":[],"relatedWorks":[],"documents":[],"experimentTables":[]}}. Remarks are time-aware research observations or decisions with id, short title, optional Markdown detail, and createdAt; preserve an existing first-saved timestamp unless the source explicitly changes it. Actions use the same title/detail/createdAt structure plus status, and completed tasks use status=done. Keep Benchmark definitions separate from Baseline methods and experiment results; each Benchmark has a name, a precise Markdown summary of dataset composition, split, sample count, filtering, and evaluation protocol, plus an optional sourceUrl. Keep Related Works separate from evaluated Baselines: each literature row has name, optional canonical paper sourceUrl, coreIdea, relationship to the current project, and Markdown resources for code or checkpoints. Documents are long-form project knowledge cards with title, one-line summary, and complete Markdown content; preserve every supplied section, intentional newline, fenced code block, table, and valid $...$ / $$...$$ LaTeX. Never imply that a Related Work was reproduced unless the source explicitly says so. Experiment tables must keep protocols, upstream/downstream runs, raw per-seed values, aggregates, ablations, replication, and monitoring separate; one row is one atomic fact and comparable is true only for identical protocols. Omit any patch field not supported by the source. Preserve meaningful GitHub-Flavored Markdown and intentional line breaks in every human-facing string, including experiment cells. Supported syntax includes **bold**, *italic*, ~~strikethrough~~, inline code, fenced code blocks, lists, links, and tables. Never flatten multiline content into one paragraph. Store inline LaTeX as $...$ and display LaTeX as $$...$$; escape LaTeX backslashes for valid JSON. Never store raw HTML, and never wrap the JSON response in Markdown fences.\n\nCURRENT PROJECT:\n${JSON.stringify(project, null, 2)}\n\nSOURCE MODE: ${importMode}\nSOURCE:\n${importText}`;
      const result = await requestResearchAssistant(aiProvider, { task: "research-import", prompt });
      const proposal = parseAssistantJson<{ summary?: string; patch?: Partial<Project> }>(result.text);
      const allowed = new Set<keyof Project>(["findings", "remarks", "actions", "baselines", "benchmarks", "relatedWorks", "documents", "experimentTables", "experimentTable"]);
      const safePatch = Object.fromEntries(Object.entries(proposal.patch ?? {}).filter(([key]) => allowed.has(key as keyof Project)));
      setImportCandidate(ensureProjectV2({ ...project, ...safePatch }));
      setImportSummary(proposal.summary ?? (language === "zh" ? "AI 已生成可审核变更" : "AI generated a reviewable change proposal"));
      setImportStage("review");
    } catch (error) {
      setImportStage("input");
      setToast(error instanceof Error ? error.message : "AI import failed");
    }
  };

  const handleImportFile = (file?: File) => {
    if (!file) return;
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setImportText(typeof reader.result === "string" ? reader.result : "");
      setToast(language === "zh" ? `已读取 ${file.name}` : `${file.name} loaded`);
    };
    reader.onerror = () => setToast(language === "zh" ? "文件读取失败" : "Could not read the file");
    reader.readAsText(file);
  };

  const commitImport = () => {
    if (importCandidate) {
      setLastImportCreated(!projectList.some((item) => item.id === importCandidate.id));
      setLastImportStats(importStats);
      setProjectList((items) => items.some((item) => item.id === importCandidate.id) ? items.map((item) => item.id === importCandidate.id ? importCandidate : item) : [...items, importCandidate]);
      setActiveId(importCandidate.id);
      void persistProject(importCandidate);
    }
    setImportStage("committed");
    setReviewDetail(null);
    setToast(importCandidate ? `${importCandidate.name} ${importCandidate.id === project.id ? "updated" : "created"}` : "Proposal committed · timeline event created");
  };

  const runAsk = async () => {
    if (!askQuestion.trim()) return;
    setAskBusy(true); setAskError(""); setAskAnswer(false); setAskResult(null);
    try {
      const prompt = `You are an evidence-grounded research Q&A assistant. Answer only from the project JSON below. Never invent measurements or evidence. Return JSON only: {"answer":"concise answer","citations":["exact run or finding IDs"],"caveat":"missing evidence or uncertainty"}.\n\nPROJECT:\n${JSON.stringify(project, null, 2)}\n\nQUESTION:\n${askQuestion}`;
      const response = await requestResearchAssistant(aiProvider, { task: "research-qa", prompt });
      const answer = parseAssistantJson<{ answer: string; citations?: string[]; caveat?: string }>(response.text);
      const result = { answer: answer.answer, citations: answer.citations ?? [], caveat: answer.caveat ?? "" };
      setAskResult(result);
      const historyEntry: AskHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        projectId: project.id,
        projectName: project.name,
        provider: aiProvider,
        question: askQuestion.trim(),
        ...result,
        createdAt: new Date().toISOString(),
      };
      setAskHistory((current) => {
        const next = [historyEntry, ...current].slice(0, 100);
        try { window.localStorage.setItem(askHistoryStorageKey, JSON.stringify(next)); } catch { /* History remains available for this session. */ }
        return next;
      });
      setAskAnswer(true);
    } catch (error) {
      setAskError(error instanceof Error ? error.message : "Research assistant failed");
    } finally { setAskBusy(false); }
  };

  const restoreAskHistory = (entry: AskHistoryEntry) => {
    setAskQuestion(entry.question);
    setAskResult({ answer: entry.answer, citations: entry.citations, caveat: entry.caveat });
    setAskAnswer(true);
    setAskError("");
    setAskView("chat");
  };

  const removeAskHistory = (id: string) => {
    const next = askHistory.filter((entry) => entry.id !== id);
    setAskHistory(next);
    try { window.localStorage.setItem(askHistoryStorageKey, JSON.stringify(next)); } catch { /* Session state is still updated. */ }
  };

  const clearProjectAskHistory = () => {
    if (!window.confirm(language === "zh" ? `确认清空 ${project.name} 的全部问答历史？此操作无法撤销。` : `Clear all Q&A history for ${project.name}? This cannot be undone.`)) return;
    const next = askHistory.filter((entry) => entry.projectId !== project.id);
    setAskHistory(next);
    try { window.localStorage.setItem(askHistoryStorageKey, JSON.stringify(next)); } catch { /* Session state is still updated. */ }
    setToast(language === "zh" ? `${project.name} 的问答历史已清空` : `${project.name} Q&A history cleared`);
  };

  const openEvidence = (id: string) => {
    setQuery(id);
    setAskOpen(false);
    scrollToPanel("experiments-panel");
    setToast(language === "zh" ? `正在实验表中定位 ${id}` : `Filtering the experiment ledger for ${id}`);
  };

  const copyAnswer = async () => {
    if (!askResult) return;
    const content = `${askResult.answer}\n\nEvidence: ${askResult.citations.join(", ") || "none"}\nCaveat: ${askResult.caveat || "none"}`;
    try {
      await navigator.clipboard.writeText(content);
      setToast(language === "zh" ? "回答与证据来源已复制" : "Answer and provenance copied");
    } catch { setToast(language === "zh" ? "复制失败，请手动选择文本" : "Copy failed; select the text manually"); }
  };

  const exportProject = (kind: ExportKind) => {
    const files = {
      template: ["research-os-initialization-template.md", buildInitializationTemplate(), "text/markdown;charset=utf-8"],
      progress: [`${project.id}-research-context.md`, buildProjectProgress(project), "text/markdown;charset=utf-8"],
      evidence: [`${project.id}-evidence-pack.md`, buildEvidencePack(project), "text/markdown;charset=utf-8"],
      csv: [`${project.id}-experiment-runs.csv`, buildRunsCsv(project), "text/csv;charset=utf-8"],
      json: [`${project.id}-project-backup.json`, JSON.stringify(project, null, 2), "application/json;charset=utf-8"],
    } satisfies Record<ExportKind, [string, string, string]>;
    downloadFile(...files[kind]);
    setExportOpen(false);
    setToast(`${files[kind][0]} exported`);
  };

  const savePanelEdits = (nextProject: Project) => {
    const now = new Date().toISOString();
    const timestampedProject = editTarget?.panel === "remarks"
      ? { ...nextProject, remarks: (nextProject.remarks ?? []).map((remark, index) => ({ ...remark, createdAt: remark.createdAt || project.remarks?.find((item) => item.id === remark.id)?.createdAt || project.remarks?.[index]?.createdAt || now })) }
      : editTarget?.panel === "actions"
        ? { ...nextProject, actions: nextProject.actions.map((action, index) => ({ ...action, createdAt: action.createdAt || project.actions.find((item) => item.id && item.id === action.id)?.createdAt || project.actions[index]?.createdAt || now })) }
        : nextProject;
    const normalized = ensureProjectV2(timestampedProject);
    setProjectList((items) => items.map((item) => item.id === normalized.id ? normalized : item));
    setEditTarget(null);
    setToast(language === "zh" ? "面板已更新 · 正在同步" : "Panel updated · syncing");
    void persistProject(normalized).then((saved) => setToast(saved ? (language === "zh" ? "面板已保存到数据库" : "Panel saved to the database") : (language === "zh" ? "面板已保留在当前会话 · 本地 SQLite 不可用" : "Panel kept in this session · local SQLite is unavailable")));
  };

  const stagePanelEdits = (nextProject: Project) => {
    // Keep the controlled editor value byte-for-byte while typing. Full
    // normalization still happens at the explicit Preview/save boundary.
    const snapshot = structuredClone(nextProject);
    setProjectList((items) => items.map((item) => item.id === snapshot.id ? snapshot : item));
  };

  const previewPanel = () => savePanelEdits(project);

  const commitProjectInline = (nextProject: Project, label: string) => {
    const normalized = ensureProjectV2(nextProject);
    setProjectList((items) => items.map((item) => item.id === normalized.id ? normalized : item));
    void persistProject(normalized).then((saved) => setToast(saved ? label : (language === "zh" ? "修改已保留在当前会话" : "Change kept in this session")));
  };

  const handleDashboardPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (readOnlyMode) return;
    const target = event.target as HTMLElement;
    if (target.closest("button, input, textarea, select, .panel-editor, .comment-sidebar, .selection-comment-prompt")) return;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.rangeCount) {
      const range = selection.getRangeAt(0);
      const root = dashboardRef.current;
      if (!root || !root.contains(range.commonAncestorContainer)) return;
      const quote = selection.toString().trim();
      if (quote.length < 2) return;
      const rect = range.getBoundingClientRect();
      const panel = (range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement)?.closest<HTMLElement>(".panel[id]");
      const panelRoot = panel ?? root;
      selectionRangeRef.current = range.cloneRange();
      setSelectionPrompt({ quote, panelId: panel?.id ?? "command", anchor: getRangeAnchor(panelRoot, range, quote), left: Math.min(window.innerWidth - 150, Math.max(8, rect.left)), top: Math.min(window.innerHeight - 42, Math.max(8, rect.bottom + 6)) });
      return;
    }
    setSelectionPrompt(null);
    const documentWithCaret = document as unknown as {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };
    const caretPosition = documentWithCaret.caretPositionFromPoint?.(event.clientX, event.clientY);
    const fallbackRange = caretPosition ? null : documentWithCaret.caretRangeFromPoint?.(event.clientX, event.clientY);
    const node = caretPosition?.offsetNode ?? fallbackRange?.startContainer;
    const offset = caretPosition?.offset ?? fallbackRange?.startOffset;
    if (!node || offset === undefined) return;
    const hit = commentRangesRef.current.find((item) => {
      try { return item.range.isPointInRange(node, offset); } catch { return false; }
    });
    if (hit) {
      setActiveCommentId(hit.ids.at(-1) ?? null);
      setCommentsOpen(true);
    }
  };

  const deleteStoredCommentImage = async (image: CommentImage) => {
    try {
      await fetch("/api/comment-images", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: image.key }) });
    } catch {
      // Image cleanup is best-effort; the comment record remains authoritative.
    }
  };

  const discardCommentDraft = () => {
    const unusedImages = commentImages;
    setPendingComment(null);
    setCommentDraft("");
    setCommentImages([]);
    setCommentImageError("");
    selectionRangeRef.current = null;
    window.getSelection()?.removeAllRanges();
    void Promise.all(unusedImages.map(deleteStoredCommentImage));
  };

  const uploadCommentImages = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!imageFiles.length) {
      setCommentImageError(language === "zh" ? "剪贴板或文件中没有可用图片。" : "No supported image was found in the clipboard or files.");
      return;
    }
    const remaining = maxCommentImages - commentImages.length;
    if (remaining <= 0) {
      setCommentImageError(language === "zh" ? `每条评论最多 ${maxCommentImages} 张图片。` : `A comment can contain up to ${maxCommentImages} images.`);
      return;
    }
    const selected = imageFiles.slice(0, remaining);
    if (imageFiles.length > remaining) setCommentImageError(language === "zh" ? `只添加了前 ${remaining} 张图片。` : `Only the first ${remaining} images were added.`);
    else setCommentImageError("");
    setCommentImagesBusy(true);
    const uploaded: CommentImage[] = [];
    try {
      for (const file of selected) {
        const formData = new FormData();
        formData.append("image", file);
        const response = await fetch("/api/comment-images", { method: "POST", body: formData });
        const payload = await response.json() as { image?: CommentImage; error?: string };
        if (!response.ok || !payload.image) throw new Error(payload.error || (language === "zh" ? "图片上传失败" : "Image upload failed"));
        uploaded.push(payload.image);
      }
      if (uploaded.length) setCommentImages((current) => [...current, ...uploaded].slice(0, maxCommentImages));
    } catch (error) {
      if (uploaded.length) setCommentImages((current) => [...current, ...uploaded].slice(0, maxCommentImages));
      setCommentImageError(error instanceof Error ? error.message : (language === "zh" ? "图片上传失败" : "Image upload failed"));
    } finally {
      setCommentImagesBusy(false);
    }
  };

  const removeCommentDraftImage = (image: CommentImage) => {
    setCommentImages((current) => current.filter((item) => item.key !== image.key));
    void deleteStoredCommentImage(image);
  };

  const saveComment = () => {
    if (!pendingComment || (!commentDraft.trim() && !commentImages.length) || commentImagesBusy) return;
    const nextProject = ensureProjectV2({
      ...project,
      comments: [...(project.comments ?? []), {
        id: `COM-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`,
        quote: pendingComment.quote,
        body: commentDraft.trim(),
        panelId: pendingComment.panelId,
        anchor: pendingComment.anchor,
        createdAt: new Date().toISOString(),
        images: commentImages,
      }],
    });
    const nextId = nextProject.comments?.at(-1)?.id ?? null;
    commitProjectInline(nextProject, language === "zh" ? "评论已保存" : "Comment saved");
    setActiveCommentId(nextId);
    setPendingComment(null);
    setCommentDraft("");
    setCommentImages([]);
    setCommentImageError("");
    selectionRangeRef.current = null;
    window.getSelection()?.removeAllRanges();
  };

  const deleteComment = (id: string) => {
    const images = project.comments?.find((comment) => comment.id === id)?.images ?? [];
    commitProjectInline({ ...project, comments: (project.comments ?? []).filter((comment) => comment.id !== id) }, language === "zh" ? "评论已删除" : "Comment deleted");
    void Promise.all(images.map(deleteStoredCommentImage));
    if (activeCommentId === id) setActiveCommentId(null);
  };

  const startCommentOnSavedAnchor = (comment: NonNullable<Project["comments"]>[number]) => {
    const root = dashboardRef.current;
    if (!root) return;
    const panelRoot = document.getElementById(comment.panelId) ?? root;
    const resolved = resolveCommentRange(panelRoot, comment.quote, comment.anchor);
    selectionRangeRef.current = resolved?.range.cloneRange() ?? null;
    setPendingComment({ quote: comment.quote, panelId: comment.panelId, anchor: resolved?.anchor ?? comment.anchor, left: 0, top: 0 });
    setCommentDraft("");
    setCommentImages([]);
    setCommentImageError("");
    setActiveCommentId(comment.id);
    setCommentsOpen(true);
  };

  const saveHeaderEdits = () => {
    if (!headerDraft) return;
    const nextProject = ensureProjectV2(headerDraft);
    setProjectList((items) => items.map((item) => item.id === nextProject.id ? nextProject : item));
    setHeaderDraft(null);
    setToast(language === "zh" ? "项目信息已更新 · 正在同步" : "Project identity updated · syncing");
    void persistProject(nextProject).then((saved) => setToast(saved ? (language === "zh" ? "项目信息已保存到数据库" : "Project identity saved to the database") : (language === "zh" ? "修改已保留在当前会话" : "Changes kept in the current session")));
  };

  const inlineEditor = (panel: PanelKind, title: string) => editTarget?.panel === panel ? <PanelEditor
    key={`${project.id}-${panel}`}
    panel={panel}
    title={title}
    project={project}
    language={language}
    provider={aiProvider}
    mode={editTarget.mode}
    initialExperimentTableId={panel === "experiments" ? activeExperimentTable?.id : undefined}
    experimentViewState={panel === "experiments" ? {
      visibleTableIds: visibleExperimentTableIds,
      tableWidths: experimentTableWidths,
      tableOrder: experimentTableOrder,
      belowTableIds: experimentTableBelow,
      sorts: experimentSorts,
      collapsedColumns: collapsedExperimentColumns,
      collapsedRows: collapsedExperimentRows,
      visibleRowIds: Object.fromEntries(experimentTables.map((table) => [table.id, filteredRowsFor(table).map((row) => row.id)])),
    } : undefined}
    onExperimentLayoutChange={panel === "experiments" ? (layout) => {
      setExperimentTableOrder(layout.tableOrder);
      setExperimentTableBelow(layout.belowTableIds);
      setExperimentTableWidths(layout.tableWidths);
    } : undefined}
    onModeChange={(mode) => setEditTarget({ panel, title, mode })}
    onClose={() => setEditTarget(null)}
    onDraftChange={stagePanelEdits}
  /> : undefined;

  const exportExperimentTable = (table: ExperimentTableGroup) => {
    const safeName = table.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || table.id;
    downloadFile(`${project.id}-${safeName}.csv`, buildExperimentTableCsv(table), "text/csv;charset=utf-8");
    setToast(language === "zh" ? `${table.title} 已导出` : `${table.title} exported`);
  };

  const toggleExperimentTable = (tableId: string) => {
    const visible = visibleExperimentTableIds.includes(tableId);
    const nextIds = visible ? visibleExperimentTableIds.filter((id) => id !== tableId) : [...visibleExperimentTableIds, tableId];
    setVisibleExperimentTableIds(nextIds);
    setActiveExperimentTableId(visible && activeExperimentTableId === tableId ? nextIds[0] ?? "" : tableId);
  };

  const revealExperimentSource = (tableId: string) => {
    setVisibleExperimentTableIds((current) => current.includes(tableId) ? current : [...current, tableId]);
    setActiveExperimentTableId(tableId);
    setCollapsedPanels((current) => ({ ...current, "experiments-panel": false }));
    window.requestAnimationFrame(() => document.getElementById(`experiment-table-${tableId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }) ?? document.getElementById("experiments-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const toggleExperimentSort = (tableId: string, columnId: string) => setExperimentSorts((current) => {
    const active = current[tableId];
    if (!active || active.columnId !== columnId) return { ...current, [tableId]: { columnId, direction: "asc" } };
    if (active.direction === "asc") return { ...current, [tableId]: { columnId, direction: "desc" } };
    const next = { ...current };
    delete next[tableId];
    return next;
  });

  const updateExperimentDropTarget = (event: ReactDragEvent<HTMLElement>, targetId: string) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const sourceId = event.dataTransfer.getData("text/research-table") || draggedExperimentTableId;
    if (!sourceId || sourceId === targetId) {
      setExperimentDropTarget(null);
      return;
    }
    const edge = nearestExperimentDropEdge(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
    setExperimentDropTarget((current) => current?.tableId === targetId && current.edge === edge ? current : { tableId: targetId, edge });
  };

  const dropExperimentTable = (event: ReactDragEvent<HTMLElement>, targetId: string) => {
    event.preventDefault();
    const sourceId = event.dataTransfer.getData("text/research-table") || draggedExperimentTableId;
    const edge = experimentDropTarget?.tableId === targetId ? experimentDropTarget.edge : nearestExperimentDropEdge(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
    if (!sourceId || sourceId === targetId) {
      setExperimentDropTarget(null);
      setDraggedExperimentTableId(null);
      return;
    }
    const moved = moveExperimentTable(experimentTableOrder, experimentTableBelow, sourceId, targetId, edge);
    setExperimentTableOrder(moved.order);
    setExperimentTableBelow(moved.below);
    if (edge === "bottom") {
      const targetWidth = event.currentTarget.getBoundingClientRect().width;
      const alignedStack = buildExperimentTableStacks(moved.order, moved.order, moved.below).find((stack) => stack.includes(targetId)) ?? [targetId, sourceId];
      setExperimentTableWidths((current) => ({ ...current, ...Object.fromEntries(alignedStack.map((id) => [id, targetWidth])) }));
    }
    setExperimentDropTarget(null);
    setDraggedExperimentTableId(null);
  };

  const beginExperimentResize = (event: ReactPointerEvent<HTMLButtonElement>, tableId: string) => {
    event.preventDefault();
    const card = event.currentTarget.closest<HTMLElement>(".experiment-canvas-card");
    if (!card) return;
    const startX = event.clientX;
    const startWidth = card.getBoundingClientRect().width;
    const stackIds = buildExperimentTableStacks(experimentTableOrder, experimentTableOrder, experimentTableBelow).find((stack) => stack.includes(tableId)) ?? [tableId];
    const move = (pointerEvent: PointerEvent) => {
      const available = Math.max(300, document.querySelector<HTMLElement>(".experiment-canvas")?.clientWidth ?? window.innerWidth);
      const width = Math.min(available, Math.max(300, startWidth + pointerEvent.clientX - startX));
      setExperimentTableWidths((current) => ({ ...current, ...Object.fromEntries(stackIds.map((id) => [id, width])) }));
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop, { once: true });
  };

  const collapseProps = (panelId: string) => ({
    collapsed: Boolean(collapsedPanels[panelId]),
    onToggleCollapse: () => setCollapsedPanels((current) => ({ ...current, [panelId]: !current[panelId] })),
    collapseLabel: collapsedPanels[panelId] ? (language === "zh" ? "展开面板" : "Expand panel") : (language === "zh" ? "收起面板" : "Collapse panel"),
  });

  const toggleExperimentColumn = (tableId: string, columnId: string) => setCollapsedExperimentColumns((current) => {
    const columns = current[tableId] ?? [];
    return { ...current, [tableId]: columns.includes(columnId) ? columns.filter((id) => id !== columnId) : [...columns, columnId] };
  });

  const toggleExperimentRow = (tableId: string, rowId: string) => setCollapsedExperimentRows((current) => {
    const rows = current[tableId] ?? [];
    return { ...current, [tableId]: rows.includes(rowId) ? rows.filter((id) => id !== rowId) : [...rows, rowId] };
  });

  const renderExperimentTable = (table: ExperimentTableGroup, canvas = false) => {
    const rows = filteredRowsFor(table);
    return <ExperimentSubtable key={table.id} table={table} rows={rows} baselines={project.baselines} language={language} emptyQuery={query} sort={experimentSorts[table.id]} onSort={(columnId) => toggleExperimentSort(table.id, columnId)} collapsedColumnIds={collapsedExperimentColumns[table.id]} collapsedRowIds={collapsedExperimentRows[table.id]} onToggleColumn={(columnId) => toggleExperimentColumn(table.id, columnId)} onToggleRow={(rowId) => toggleExperimentRow(table.id, rowId)} fill={canvas} canvasControls={canvas ? <><button className="experiment-drag-handle" draggable data-passive onDragStart={(event) => { event.dataTransfer.setData("text/research-table", table.id); event.dataTransfer.effectAllowed = "move"; setExperimentDropTarget(null); setDraggedExperimentTableId(table.id); }} onDragEnd={() => { setExperimentDropTarget(null); setDraggedExperimentTableId(null); }} aria-label={language === "zh" ? `拖拽 ${table.title}` : `Drag ${table.title}`}>⠿</button><button className="experiment-hide-table" onClick={() => toggleExperimentTable(table.id)} aria-label={language === "zh" ? `隐藏 ${table.title}` : `Hide ${table.title}`}>×</button></> : undefined} onExport={() => exportExperimentTable(table)} onRecordClick={(row) => setSelectedRun({ ...row, columns: table.columns, tableTitle: table.title })} />;
  };

  if (!projectsReady) {
    return <main className="research-os-boot" role="status" aria-live="polite">
      <span className="research-os-boot-brand"><img src={assetUrl("/research-os-logo.svg")} alt="" /><strong>esearchOS</strong></span>
      <small>{language === "zh" ? "正在读取本地工作区…" : "Loading local workspace…"}</small>
    </main>;
  }

  return (
    <div ref={appShellRef} className={`app-shell${sidebarMode === "compact" ? " sidebar-collapsed" : ""}${sidebarMode === "floating" ? " sidebar-floating" : ""}${commentsOpen ? " comments-open" : ""}${readOnlyMode ? " read-only-demo" : ""}`}>
      <aside ref={sidebarRef} className="sidebar">
        {sidebarMode === "floating" ? (
          <div className="sidebar-float-switcher">
            <button className="sidebar-float-current" onClick={() => setSidebarMode("full")} aria-label={language === "zh" ? `展开项目栏，当前项目 ${project.name}` : `Expand sidebar, current project ${project.name}`} title={language === "zh" ? "展开完整项目栏" : "Expand full sidebar"}>
              <ProjectLogo project={project} />
            </button>
            <nav className="sidebar-float-projects" aria-label={language === "zh" ? "切换项目" : "Switch project"}>
              {projectList.map((item) => (
                <button key={item.id} className={item.id === project.id ? "sidebar-float-project active" : "sidebar-float-project"} aria-current={item.id === project.id ? "page" : undefined} aria-label={item.name} title={item.name} onClick={() => { setActiveId(item.id); setEditTarget(null); setHeaderDraft(null); }}>
                  <ProjectLogo project={item} />
                </button>
              ))}
            </nav>
          </div>
        ) : <>
        <div className="brand">
          <span className="brand-signature" aria-label="ResearchOS">
            <span className="brand-mark" aria-hidden="true"><img src={assetUrl("/research-os-logo.svg")} alt="" /></span>
            <strong className="brand-word" aria-hidden="true">esearchOS</strong>
          </span>
          <button className="sidebar-toggle" onClick={() => setSidebarMode((mode) => nextSidebarMode(mode))} aria-label={sidebarMode === "full" ? (language === "zh" ? "收窄项目栏" : "Narrow project sidebar") : (language === "zh" ? "切换为悬浮项目切换器" : "Use floating project switcher")} title={sidebarMode === "full" ? (language === "zh" ? "收窄项目栏" : "Narrow sidebar") : (language === "zh" ? "悬浮项目切换器" : "Floating project switcher")}>{sidebarMode === "full" ? "‹" : "◫"}</button>
        </div>

        {!readOnlyMode && <button className="new-project" onClick={() => setNewProjectOpen(true)} aria-label={t("New project")} title={t("New project")}><span>＋</span><span className="new-project-label">{t("New project")}</span><kbd>N</kbd></button>}

        <div className="side-label"><span>{language === "zh" ? "项目" : "Projects"}</span><span>{projectList.length}</span></div>
        <nav className="project-list" aria-label="Projects">
          {projectList.map((item) => (
            <div className="project-entry" key={item.id}>
              <button className={item.id === project.id ? "project-item active" : "project-item"} aria-current={item.id === project.id ? "page" : undefined} aria-label={item.name} title={sidebarMode === "compact" ? item.name : undefined} onClick={() => { setActiveId(item.id); setEditTarget(null); setHeaderDraft(null); }}>
                <ProjectLogo project={item} />
                <span className="project-copy"><strong>{item.name}</strong></span>
              </button>
              {!readOnlyMode && <button className="project-delete" disabled={projectList.length <= 1} onClick={() => setDeleteTarget(item)} aria-label={`${language === "zh" ? "移入回收站" : "Move to trash"} ${item.name}`} title={projectList.length <= 1 ? (language === "zh" ? "至少保留一个活跃项目" : "Keep at least one active project") : (language === "zh" ? `将 ${item.name} 移入回收站` : `Move ${item.name} to trash`)}>⌫</button>}
            </div>
          ))}
        </nav>

        {!readOnlyMode && <div className="trash-sidebar-section"><button className={trashOpen ? "active" : ""} onClick={() => setTrashOpen(true)} aria-label={language === "zh" ? `打开回收站，共 ${trashProjects.length} 个项目` : `Open trash, ${trashProjects.length} projects`}><span aria-hidden="true">⌫</span><span className="trash-label">{language === "zh" ? "回收站" : "Trash"}</span><b>{trashProjects.length}</b></button></div>}
        </>}
      </aside>

      <main ref={mainRef} className="main">
        <header className="topbar">
          <div className="command-search">
            <span>⌕</span>
            <input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search runs, findings, configs…")} aria-label={t("Search research")} />
            <kbd>/</kbd>
          </div>
          <div className="top-actions">
            <div className="preference-controls" role="group" aria-label={t("Display preferences")}>
              <button className="preference-button" onClick={() => setTheme((value) => value === "light" ? "dark" : "light")} aria-label={t(theme === "light" ? "Switch to dark mode" : "Switch to light mode")} title={t(theme === "light" ? "Switch to dark mode" : "Switch to light mode")}>
                <span aria-hidden="true">{theme === "light" ? "☼" : "☾"}</span><b className="preference-label">{t(theme === "light" ? "Light" : "Dark")}</b>
              </button>
              <button className="preference-button language-switch" onClick={() => setLanguage((value) => value === "en" ? "zh" : "en")} aria-label={t("Language")} title={t("Language")}>
                <span aria-hidden="true">文</span><b>{language === "zh" ? "中" : "EN"}</b>
              </button>
              <label className="font-switch" title={t("Font")}><span aria-hidden="true">Aa</span><select value={uiFont} onChange={(event) => setUiFont(event.target.value as UiFont)} aria-label={t("Font")}>{fontOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              {!readOnlyMode && <label className="agent-switch" title={language === "zh" ? "AI 提供方" : "AI provider"}><span aria-hidden="true">✦</span><select value={aiProvider} onChange={(event) => setAiProvider(event.target.value as AiProvider)} aria-label={language === "zh" ? "AI 提供方" : "AI provider"}><option value="codex">Codex CLI</option><option value="deepseek">DeepSeek API</option></select></label>}
            </div>
            {projectList.length > 0 && <>
            {!readOnlyMode && <button className="ghost-button ask-button" onClick={() => { setAskOpen(true); setAskView("chat"); }}><span>✦</span> {t("Ask research")}</button>}
            <div className="export-wrap">
              <button className="ghost-button" aria-expanded={exportOpen} aria-haspopup="menu" onClick={() => setExportOpen((open) => !open)}><span>↓</span> {t("Export")}</button>
              {exportOpen && (
                <div className="export-menu" role="menu">
                  <header><span>{t("EXPORT CENTER")}</span><small>{t("Portable · machine-readable")}</small></header>
                  <button role="menuitem" onClick={() => exportProject("template")}><b>{t("Initialization template")}</b><small>{t("Prompt + every panel schema · MD")}</small></button>
                  <button role="menuitem" onClick={() => exportProject("progress")}><b>{t("Project context")}</b><small>{t("Complete Codex handoff · MD")}</small></button>
                  <button role="menuitem" onClick={() => exportProject("evidence")}><b>{t("Evidence pack")}</b><small>{t("Claims, baselines, findings, gaps · MD")}</small></button>
                  <button role="menuitem" onClick={() => exportProject("csv")}><b>{t("Experiment ledger")}</b><small>{t("One row per run · CSV")}</small></button>
                  <button role="menuitem" onClick={() => exportProject("json")}><b>{t("Project backup")}</b><small>{t("Lossless raw record · JSON")}</small></button>
                </div>
              )}
            </div>
            </>}
            {!readOnlyMode && <button className="primary-button" onClick={() => { setImportOpen(true); setImportStage("input"); setImportCandidate(null); }}><span>⇧</span> {t("Import data")}</button>}
          </div>
        </header>

        {projectList.length > 0 ? <>
        <ProjectHeaderView project={headerDraft ?? project} language={language} editable={Boolean(headerDraft)} onChange={setHeaderDraft} onStartEdit={readOnlyMode ? undefined : () => setHeaderDraft(structuredClone(project))} onCancel={() => setHeaderDraft(null)} onSave={saveHeaderEdits} />

        <nav className="view-tabs" aria-label={language === "zh" ? "真实面板导航" : "Panel navigation"}>
          {[
            ["snapshot-panel", "01", "Overview", ""],
            ["related-works-panel", "02", "Related Work", String((project.relatedWorks ?? []).length)],
            ["docs-panel", "03", "Docs", String((project.documents ?? []).length)],
            ["benchmarks-panel", "04", "Benchmark", String((project.benchmarks ?? []).length)],
            ["baselines-panel", "05", "Baseline", String(project.baselines.length)],
            ["claims-panel", "06", "Insight", String(claims.length)],
            ["journal-panel", "07", "Journal", String((project.remarks ?? []).length + project.actions.length)],
            ["experiments-panel", "08", "Experiment", String(experimentTables.length)],
          ].map(([id, code, label, count]) => <button key={id} className={`view-tab ${activeSection === id ? "active" : ""}`} onClick={() => scrollToPanel(id)}><span>{code}</span>{label}{count && <b>{count}</b>}</button>)}
        </nav>

        <div className="dashboard" id="command" ref={dashboardRef} onPointerUp={handleDashboardPointerUp}>
          <section className={`snapshot panel wide-panel${collapsedPanels["snapshot-panel"] ? " panel-collapsed" : ""}`} id="snapshot-panel">
            <header className="panel-head snapshot-head">
              <div><h2>Overview</h2></div>
              <div className="panel-head-actions"><button className="panel-collapse-button" onClick={() => setCollapsedPanels((current) => ({ ...current, "snapshot-panel": !current["snapshot-panel"] }))} aria-expanded={!collapsedPanels["snapshot-panel"]} aria-label={collapsedPanels["snapshot-panel"] ? (language === "zh" ? "展开面板" : "Expand panel") : (language === "zh" ? "收起面板" : "Collapse panel")}>{collapsedPanels["snapshot-panel"] ? "+" : "−"}</button><div className="panel-edit-actions"><div className="preview-markdown-switch panel-mode-switch three-mode-switch" role="group" aria-label="Overview mode"><button className={editTarget?.panel === "snapshot" && editTarget.mode === "ai" ? "active" : ""} onClick={() => startEdit("Project snapshot", "", "ai")}>✦ <span>AI</span></button><button className={editTarget?.panel !== "snapshot" ? "active" : ""} onClick={previewPanel}>Preview</button><button className={editTarget?.panel === "snapshot" && editTarget.mode === "manual" ? "active" : ""} onClick={() => startEdit("Project snapshot", "", "manual")}>Markdown</button></div></div></div>
            </header>
            {!collapsedPanels["snapshot-panel"] && <>{editTarget?.panel === "snapshot" && editTarget.mode === "manual" ? inlineEditor("snapshot", t("Project snapshot")) : <SnapshotView project={project} language={language} />}{editTarget?.panel === "snapshot" && editTarget.mode === "ai" && inlineEditor("snapshot", t("Project snapshot"))}</>}
          </section>

          <Panel {...collapseProps("related-works-panel")} id="related-works-panel" title="Related Work" className="related-works-panel wide-panel" editingMode={editTarget?.panel === "relatedWorks" ? editTarget.mode : undefined} onAiEdit={() => startEdit("Related works registry", "", "ai")} onManualEdit={() => startEdit("Related works registry", "", "manual")} onPreview={previewPanel} editor={inlineEditor("relatedWorks", "Related Work")}>
            <RelatedWorksView project={project} language={language} />
          </Panel>

          <Panel {...collapseProps("docs-panel")} id="docs-panel" title="Docs" className="docs-panel wide-panel" editingMode={editTarget?.panel === "documents" ? editTarget.mode : undefined} onAiEdit={() => startEdit("Docs registry", "", "ai")} onManualEdit={() => startEdit("Docs registry", "", "manual")} onPreview={previewPanel} editor={inlineEditor("documents", "Docs")}>
            <DocumentsView project={project} language={language} onChange={(next) => commitProjectInline(next, language === "zh" ? "文档已保存" : "Document saved")} />
          </Panel>

          <Panel {...collapseProps("benchmarks-panel")} id="benchmarks-panel" title="Benchmark" className="benchmark-panel wide-panel" editingMode={editTarget?.panel === "benchmarks" ? editTarget.mode : undefined} onAiEdit={() => startEdit("Benchmark registry", "", "ai")} onManualEdit={() => startEdit("Benchmark registry", "", "manual")} onPreview={previewPanel} editor={inlineEditor("benchmarks", "Benchmark")}>
            <BenchmarksView project={project} language={language} onChange={(next) => commitProjectInline(next, language === "zh" ? "Benchmark 已保存" : "Benchmark saved")} />
          </Panel>

          <Panel {...collapseProps("baselines-panel")} id="baselines-panel" title="Baseline" className="baseline-panel wide-panel" editingMode={editTarget?.panel === "methods" ? editTarget.mode : undefined} onAiEdit={() => startEdit("Baseline registry", "", "ai")} onManualEdit={() => startEdit("Baseline registry", "", "manual")} onPreview={previewPanel} editor={inlineEditor("methods", "Baseline")}>
            <MethodsView project={project} language={language} onChange={(next) => commitProjectInline(next, language === "zh" ? "Baseline 已保存" : "Baseline saved")} onExport={() => exportProject("evidence")} />
          </Panel>

          <Panel {...collapseProps("claims-panel")} id="claims-panel" title="Insight" className="claims-panel wide-panel" editingMode={editTarget?.panel === "claims" ? editTarget.mode : undefined} onAiEdit={() => startEdit("Research claims", "", "ai")} onManualEdit={() => startEdit("Research claims", "", "manual")} onPreview={previewPanel} editor={inlineEditor("claims", "Insight")}>
            <ClaimsView project={project} language={language} onExperimentSourceClick={revealExperimentSource} />
          </Panel>

          <Panel {...collapseProps("journal-panel")} id="journal-panel" title="Journal" className="journal-panel wide-panel">
            <JournalWorkspace project={project} language={language} clock={clockText} editingPanel={editTarget?.panel === "remarks" || editTarget?.panel === "actions" ? editTarget.panel : undefined} editingMode={editTarget?.panel === "remarks" || editTarget?.panel === "actions" ? editTarget.mode : undefined} remarkEditor={editTarget?.panel === "remarks" ? inlineEditor("remarks", "Remark") : undefined} todoEditor={editTarget?.panel === "actions" ? inlineEditor("actions", "Todo") : undefined} onProjectChange={(nextProject) => commitProjectInline(nextProject, language === "zh" ? "科研日志已保存" : "Journal saved")} onPreview={previewPanel} onEditRemark={(mode) => startEdit("Remarks", "", mode)} onEditTodo={(mode) => startEdit("Next actions", "", mode)} />
          </Panel>

          <Panel {...collapseProps("experiments-panel")} id="experiments-panel" title="Experiment" className="experiment-panel wide-panel" editingMode={editTarget?.panel === "experiments" ? editTarget.mode : undefined} onAiEdit={() => startEdit("Experiment schema", "", "ai")} onManualEdit={() => startEdit("Experiment schema", "", "manual")} onPreview={previewPanel} editor={inlineEditor("experiments", "Experiment")}>
            <ExperimentTableTabs tables={experimentTables} activeId={activeExperimentTable?.id} visibleIds={visibleExperimentTableIds} language={language} onToggle={toggleExperimentTable}>
              <div className="experiment-workspace-actions">
                <div className="table-tools"><div><button className={runFilter === "all" ? "active" : ""} onClick={() => setRunFilter("all")}>{language === "zh" ? "全部记录" : "All records"} <b>{experimentRecordCount}</b></button><button onClick={() => setVisibleExperimentTableIds(experimentTables.map((table) => table.id))}>{language === "zh" ? "全选" : "Show all"}</button><button onClick={() => setVisibleExperimentTableIds([])}>{language === "zh" ? "清空" : "Hide all"}</button><label className="table-filter">≡ <span>{t("Filter")}</span><select value={runFilter} onChange={(event) => setRunFilter(event.target.value as RunFilter)}><option value="all">{language === "zh" ? "全部状态" : "All states"}</option><option value="done">{t("Completed")}</option><option value="running">{t("Running")}</option><option value="missing">{t("Missing")}</option></select></label><button onClick={() => startEdit("Experiment schema")}>＋ {language === "zh" ? "子表 / 列 / 记录" : "Table / column / row"}</button></div></div>
              </div>
            </ExperimentTableTabs>
            <div className="experiment-canvas" onDragOver={(event) => event.preventDefault()}>
              {visibleExperimentTableStacks.map((stack) => {
                const stackWidth = experimentTableWidths[stack[0].id];
                return <div className="experiment-canvas-stack" data-stack-root={stack[0].id} key={`experiment-stack-${stack[0].id}`} style={stackWidth ? { flex: `0 0 ${stackWidth}px`, width: `${stackWidth}px` } : undefined}>
                  {stack.map((table) => {
                    const dropEdge = experimentDropTarget?.tableId === table.id ? experimentDropTarget.edge : undefined;
                    return <article id={`experiment-table-${table.id}`} className={`experiment-canvas-card${draggedExperimentTableId === table.id ? " dragging" : ""}${dropEdge ? ` drop-${dropEdge}` : ""}`} key={table.id} onDragOver={(event) => updateExperimentDropTarget(event, table.id)} onDragLeave={(event) => { const next = event.relatedTarget; if (!(next instanceof Node) || !event.currentTarget.contains(next)) setExperimentDropTarget((current) => current?.tableId === table.id ? null : current); }} onDrop={(event) => dropExperimentTable(event, table.id)}>{renderExperimentTable(table, true)}<button className="experiment-card-resizer" data-passive onPointerDown={(event) => beginExperimentResize(event, table.id)} aria-label={language === "zh" ? `调整 ${table.title} 宽度` : `Resize ${table.title}`} /></article>;
                  })}
                </div>;
              })}
              {!visibleExperimentTables.length && <div className="experiment-canvas-empty"><strong>{language === "zh" ? "从上方勾选需要显示的实验表" : "Select experiment tables above to place them on the canvas"}</strong>{!experimentTables.length && <button onClick={() => startEdit("Experiment schema")}>＋ {language === "zh" ? "创建第一张子表" : "Create first table"}</button>}</div>}
            </div>
          </Panel>

          <div className="comment-highlight-layer" data-count={commentHighlightRects.length} aria-hidden="true">{commentHighlightRects.map((rect) => <span key={rect.id} className={`comment-highlight-rect${rect.draft ? " draft" : ""}`} style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }} />)}</div>
        </div>
        </> : <section className="recording-empty-state">
          <img src={assetUrl("/research-os-logo.svg")} alt="" />
          <span>{recordingMode ? (language === "zh" ? "隔离录屏工作区" : "ISOLATED RECORDING WORKSPACE") : (language === "zh" ? "本地工作区" : "LOCAL WORKSPACE")}</span>
          <h1>{recordingMode ? (language === "zh" ? "从一份 Markdown 开始" : "Start with one Markdown file") : (language === "zh" ? "还没有项目" : "No projects yet")}</h1>
          <p>{recordingMode ? (language === "zh" ? "当前页面不会读取或写入正式项目数据库。导入虚构案例，完整演示 ResearchOS 的项目初始化流程。" : "This page neither reads nor writes the production project database. Import a fictional case to demonstrate the complete ResearchOS initialization flow.") : (language === "zh" ? "新建项目，或导入已有的 ResearchOS Markdown 文件。" : "Create a project or import an existing ResearchOS Markdown file.")}</p>
          <div><button className="primary-button" onClick={() => { setImportOpen(true); setImportStage("input"); setImportCandidate(null); }}>⇧ {language === "zh" ? "导入 Markdown" : "Import Markdown"}</button><button className="ghost-button" onClick={() => setNewProjectOpen(true)}>＋ {language === "zh" ? "手动新建" : "Create manually"}</button></div>
          {recordingMode && <small>{language === "zh" ? "仅保存在当前浏览器内存 · 刷新页面即可清空" : "Browser memory only · refresh to clear"}</small>}
        </section>}
      </main>

      {selectionPrompt && <button className="selection-comment-prompt" style={{ left: selectionPrompt.left, top: selectionPrompt.top }} onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()} onClick={() => { if (commentImages.length) void Promise.all(commentImages.map(deleteStoredCommentImage)); setPendingComment(selectionPrompt); setCommentDraft(""); setCommentImages([]); setCommentImageError(""); setCommentsOpen(true); setSelectionPrompt(null); }}>＋ {language === "zh" ? "添加评论" : "Add comment"}</button>}

      {projectList.length > 0 && <aside className={`comment-sidebar${commentsOpen ? " open" : ""}`} aria-label={language === "zh" ? "评论" : "Comments"}>
        <button className="comment-sidebar-toggle" onClick={() => setCommentsOpen((value) => !value)} aria-expanded={commentsOpen}><span>◫</span><b>{(project.comments ?? []).length}</b></button>
        <header><div><strong>{language === "zh" ? "评论" : "Comments"}</strong><small>{project.name}</small></div><button onClick={() => setCommentsOpen(false)} aria-label={language === "zh" ? "收起评论" : "Collapse comments"}>×</button></header>
        {pendingComment && <div className="comment-composer">
          <blockquote>{pendingComment.quote}</blockquote>
          <textarea autoFocus value={commentDraft} onChange={(event) => setCommentDraft(event.target.value)} onPaste={(event) => { const images = Array.from(event.clipboardData.items).filter((item) => item.kind === "file" && item.type.startsWith("image/")).map((item) => item.getAsFile()).filter((file): file is File => Boolean(file)); if (!images.length) return; event.preventDefault(); void uploadCommentImages(images); }} placeholder={language === "zh" ? "写下评论…（可直接粘贴截图）" : "Write a comment… (paste screenshots directly)"} />
          <div className="comment-image-tools">
            <label className={commentImagesBusy || commentImages.length >= maxCommentImages ? "disabled" : ""}>＋ {commentImagesBusy ? (language === "zh" ? "上传中…" : "Uploading…") : (language === "zh" ? "添加图片" : "Add image")}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple disabled={commentImagesBusy || commentImages.length >= maxCommentImages} onChange={(event) => { void uploadCommentImages(event.currentTarget.files); event.currentTarget.value = ""; }} /></label>
            <small>{language === "zh" ? "支持 Ctrl/⌘V 粘贴" : "Ctrl/⌘V to paste"} · {commentImages.length}/{maxCommentImages}</small>
          </div>
          {commentImageError && <p className="comment-image-error" role="alert">{commentImageError}</p>}
          {!!commentImages.length && <div className="comment-image-drafts">{commentImages.map((image) => <figure key={image.key}><button className="comment-image-open" onClick={() => setViewedCommentImage(image)} aria-label={language === "zh" ? `放大 ${image.name}` : `Enlarge ${image.name}`}><img src={commentImageUrl(image)} alt={image.name} /></button><figcaption><span>{image.name}</span><button onClick={() => removeCommentDraftImage(image)} aria-label={language === "zh" ? `移除 ${image.name}` : `Remove ${image.name}`}>×</button></figcaption></figure>)}</div>}
          <div className="comment-composer-actions"><button onClick={discardCommentDraft}>{language === "zh" ? "取消" : "Cancel"}</button><button className="primary-button" disabled={(!commentDraft.trim() && !commentImages.length) || commentImagesBusy} onClick={saveComment}>{language === "zh" ? "保存" : "Save"}</button></div>
        </div>}
        <div className="comment-list">{(project.comments ?? []).map((comment) => <article className={activeCommentId === comment.id ? "active" : ""} key={comment.id} onClick={() => setActiveCommentId(comment.id)}><blockquote>{comment.quote}</blockquote>{comment.body && <RichText value={comment.body} />}{!!comment.images?.length && <div className="comment-images">{comment.images.map((image) => <button className="comment-image-open" key={image.key} onClick={(event) => { event.stopPropagation(); setViewedCommentImage(image); }} aria-label={language === "zh" ? `放大 ${image.name}` : `Enlarge ${image.name}`}><img src={commentImageUrl(image)} alt={image.name} /></button>)}</div>}<footer><time>{!Number.isNaN(Date.parse(comment.createdAt)) ? new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : undefined, { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(comment.createdAt)) : (language === "zh" ? "时间未知" : "Unknown time")}</time><span><button aria-label={language === "zh" ? `在评论“${comment.body || comment.quote}”后追加` : `Add another comment after: ${comment.body || comment.quote}`} onClick={(event) => { event.stopPropagation(); startCommentOnSavedAnchor(comment); }}>{language === "zh" ? "追加评论" : "Add another"}</button><button aria-label={language === "zh" ? `删除评论：${comment.body || comment.quote}` : `Delete comment: ${comment.body || comment.quote}`} onClick={(event) => { event.stopPropagation(); deleteComment(comment.id); }}>{language === "zh" ? "删除" : "Delete"}</button></span></footer></article>)}{!(project.comments ?? []).length && !pendingComment && <p className="comment-empty">{language === "zh" ? "框选任意面板中的文字即可添加评论。" : "Select text in any panel to add a comment."}</p>}</div>
      </aside>}

      {viewedCommentImage && <div className="comment-image-viewer" role="dialog" aria-modal="true" aria-label={language === "zh" ? "图片查看器" : "Image viewer"} onMouseDown={(event) => { if (event.target === event.currentTarget) setViewedCommentImage(null); }}><button className="comment-image-viewer-close" onClick={() => setViewedCommentImage(null)} aria-label={language === "zh" ? "关闭图片" : "Close image"}>×</button><figure><img src={commentImageUrl(viewedCommentImage)} alt={viewedCommentImage.name} /><figcaption>{viewedCommentImage.name}</figcaption></figure></div>}

      {newProjectOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setNewProjectOpen(false); }}>
          <form className="project-create-modal" onSubmit={(event) => { event.preventDefault(); createProject(); }}>
            <header><div><span className="eyebrow">NEW RESEARCH DOSSIER</span><h2>{language === "zh" ? "新建科研项目" : "Create research project"}</h2><p>{language === "zh" ? "只创建项目身份；研究内容随后在对应面板中填写。" : "Create the project identity only; add research content in its panels afterward."}</p></div><button type="button" onClick={() => setNewProjectOpen(false)} aria-label={t("Close")}>×</button></header>
            <div className="project-create-grid">
              <label className="project-name-field"><span>{language === "zh" ? "项目名称 *" : "Project name *"}</span><input autoFocus value={newProjectDraft.name} onChange={(event) => setNewProjectDraft({ ...newProjectDraft, name: event.target.value })} placeholder="e.g. MedReason-R1" required /></label>
              <label><span>{language === "zh" ? "Logo 类型" : "Logo type"}</span><select value={newProjectDraft.logoMode} onChange={(event) => setNewProjectDraft({ ...newProjectDraft, logoMode: event.target.value as NewProjectDraft["logoMode"] })}><option value="text">{language === "zh" ? "文字简称" : "Text code"}</option><option value="emoji">Emoji</option></select></label>
              <label><span>{newProjectDraft.logoMode === "emoji" ? "Emoji" : language === "zh" ? "项目代号" : "Project code"}</span>{newProjectDraft.logoMode === "emoji" ? <EmojiPicker value={newProjectDraft.logoEmoji} onChange={(logoEmoji) => setNewProjectDraft({ ...newProjectDraft, logoEmoji })} label={language === "zh" ? "选择项目 Emoji" : "Choose project emoji"} /> : <input value={newProjectDraft.code} onChange={(event) => setNewProjectDraft({ ...newProjectDraft, code: event.target.value.toUpperCase() })} placeholder="MR" maxLength={3} />}</label>
              <label><span>{language === "zh" ? "研究领域" : "Research domain"}</span><input value={newProjectDraft.domain} onChange={(event) => setNewProjectDraft({ ...newProjectDraft, domain: event.target.value })} placeholder="AI for Medical Reasoning" /></label>
            </div>
            <footer><button type="button" className="text-action" onClick={() => { setNewProjectOpen(false); setImportOpen(true); setImportStage("input"); }}>{language === "zh" ? "已有 Codex Markdown？改为导入" : "Already have a Codex Markdown? Import it"}</button><div><button type="button" className="ghost-button" onClick={() => setNewProjectOpen(false)}>{t("Cancel")}</button><button className="primary-button" type="submit">{language === "zh" ? "创建项目" : "Create project"} →</button></div></footer>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleteBusy) setDeleteTarget(null); }}>
          <section className="delete-project-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-project-title">
            <header><span className="delete-project-mark">♲</span><div><span className="eyebrow">RECOVERABLE ACTION</span><h2 id="delete-project-title">{language === "zh" ? "移入回收站？" : "Move project to trash?"}</h2></div></header>
            <div><p>{language === "zh" ? "即将移动" : "You are about to move"} <strong>{deleteTarget.code} · {deleteTarget.name}</strong>.</p><small>{language === "zh" ? "项目及其全部面板数据会保留在回收站中，可随时恢复。只有在回收站中输入清理密码后，数据才会被永久删除。" : "The project and all panel data remain recoverable in Trash. Data is only permanently removed after entering the cleanup password in Trash."}</small></div>
            <footer><button className="ghost-button" disabled={deleteBusy} onClick={() => setDeleteTarget(null)}>{t("Cancel")}</button><button className="danger-button" disabled={deleteBusy || projectList.length <= 1} onClick={deleteProject}>{deleteBusy ? (language === "zh" ? "正在移动…" : "Moving…") : (language === "zh" ? `移入回收站` : `Move to trash`)}</button></footer>
          </section>
        </div>
      )}

      {trashOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !trashBusy) { setTrashOpen(false); setPurgeTarget(null); setPurgePassword(""); } }}>
          <section className="trash-modal" role="dialog" aria-modal="true" aria-labelledby="trash-title">
            <header><div><span className="eyebrow">RECOVERABLE PROJECT ARCHIVE</span><h2 id="trash-title">{language === "zh" ? "项目回收站" : "Project trash"}</h2><p>{language === "zh" ? `${trashProjects.length} 个项目等待恢复或清理` : `${trashProjects.length} projects available to restore or purge`}</p></div><button onClick={() => { setTrashOpen(false); setPurgeTarget(null); setPurgePassword(""); }} aria-label={t("Close")}>×</button></header>
            <div className="trash-project-list">
              {trashProjects.map((item) => <article key={`trash-${item.id}`}><ProjectLogo project={item} /><div><strong>{item.name}</strong><small>{item.domain}</small><p>{item.question || item.conclusion}</p></div><div><button className="restore-project" disabled={trashBusy} onClick={() => void restoreProject(item)}>↟ {language === "zh" ? "恢复" : "Restore"}</button><button className="purge-project" disabled={trashBusy} onClick={() => { setPurgeTarget(item); setPurgePassword(""); }}>× {language === "zh" ? "永久清理" : "Delete forever"}</button></div></article>)}
              {!trashProjects.length && <div className="trash-empty"><span>♲</span><strong>{language === "zh" ? "回收站为空" : "Trash is empty"}</strong><p>{language === "zh" ? "移除的项目会先保存在这里。" : "Removed projects will be kept here first."}</p></div>}
            </div>
            {purgeTarget && <form className="purge-confirmation" onSubmit={(event) => { event.preventDefault(); void permanentlyDeleteProject(); }}><div><span>{language === "zh" ? "永久清理确认" : "PERMANENT DELETION"}</span><strong>{purgeTarget.code} · {purgeTarget.name}</strong><small>{language === "zh" ? "此操作不可恢复。请输入清理密码。" : "This cannot be undone. Enter the cleanup password."}</small></div><label><span>{language === "zh" ? "清理密码" : "Cleanup password"}</span><input autoFocus type="password" value={purgePassword} onChange={(event) => setPurgePassword(event.target.value)} autoComplete="off" /></label><button type="button" className="ghost-button" disabled={trashBusy} onClick={() => { setPurgeTarget(null); setPurgePassword(""); }}>{t("Cancel")}</button><button type="submit" className="danger-button" disabled={trashBusy || purgePassword !== "114514"}>{trashBusy ? (language === "zh" ? "正在清理…" : "Deleting…") : (language === "zh" ? "永久删除数据" : "Delete permanently")}</button></form>}
            <footer><small>{language === "zh" ? "普通删除不会永久清除任何项目数据。" : "Regular deletion never permanently erases project data."}</small><button className="ghost-button" onClick={() => { setTrashOpen(false); setPurgeTarget(null); setPurgePassword(""); }}>{t("Close")}</button></footer>
          </section>
        </div>
      )}

      {selectedRun && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRun(null); }}>
          <section className="record-detail-modal run-detail-modal" role="dialog" aria-modal="true" aria-labelledby="run-detail-title">
            <header><div><span className="eyebrow">EXPERIMENT RECORD · {selectedRun.tableTitle}</span><h2 id="run-detail-title">{selectedRun.cells.run || selectedRun.cells.record || selectedRun.id}</h2></div><button onClick={() => setSelectedRun(null)} aria-label={t("Close")}>×</button></header>
            <dl>{selectedRun.columns.map((column) => <div key={column.id}><dt>{column.label}</dt><dd><RichText value={selectedRun.cells[column.id]} /></dd></div>)}</dl>
            <footer><button className="ghost-button" onClick={() => { setQuery(selectedRun.cells.run || selectedRun.cells.record || selectedRun.id); setSelectedRun(null); }}>{language === "zh" ? "在表格中筛选" : "Filter in ledger"}</button><button className="primary-button" onClick={() => setSelectedRun(null)}>{t("Close")}</button></footer>
          </section>
        </div>
      )}

      {importOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setImportOpen(false); }}>
          <section className="import-modal">
            <header><div><span className="eyebrow">{t("CODEX-ASSISTED INGESTION")}</span><h2>{t("Import research evidence")}</h2><p>{t("Raw inputs become reviewable change proposals — never silent database edits.")}</p></div><button onClick={() => setImportOpen(false)} aria-label={t("Close")}>×</button></header>
            <div className="pipeline">
              {[["1", "Source"], ["2", "Parse"], ["3", "Reason"], ["4", "Review"], ["5", "Commit"]].map(([n, label], index) => {
                const activeIndex = importStage === "input" ? 0 : importStage === "analyzing" ? 2 : importStage === "review" ? 3 : 4;
                return <div key={n} className={index <= activeIndex ? "active" : ""}><i>{index < activeIndex ? "✓" : n}</i><span>{t(label)}</span></div>;
              })}
            </div>
            {importStage === "input" && (
              <div className="import-input-view">
                <div className="import-tabs"><button className={importMode === "paste" ? "active" : ""} onClick={() => setImportMode("paste")}>{t("Paste output")}</button><button className={importMode === "file" ? "active" : ""} onClick={() => setImportMode("file")}>{t("Upload files")}</button><button className={importMode === "prompt" ? "active" : ""} onClick={() => setImportMode("prompt")}>{t("Prompt only")}</button></div>
                <div className="import-strategy" role="group" aria-label={language === "zh" ? "导入解析方式" : "Import parsing strategy"}>
                  <button className={importStrategy === "auto" ? "active" : ""} onClick={() => { setImportStrategy("auto"); setImportCandidate(null); }}><span>⌁</span><b>{language === "zh" ? "自动识别" : "Automatic routing"}</b><small>{language === "zh" ? "标准项目文件直接解析；普通材料生成当前项目补丁" : "Parse standard exports directly; turn other material into a current-project patch"}</small></button>
                  <button className={importStrategy === "ai-project" ? "active" : ""} onClick={() => { setImportStrategy("ai-project"); setImportCandidate(null); }}><span>✦</span><b>{language === "zh" ? "Codex 全项目解析" : "Codex full-project parse"}</b><small>{language === "zh" ? "从长篇描述、实验记录和 Insight 中构建完整项目" : "Build a complete project from long descriptions, results, and insights"}</small></button>
                </div>
                {importMode === "file" ? <div className="file-import-zone"><input ref={importFileRef} type="file" accept=".md,.txt,.csv,.json,.yaml,.yml,.log" onChange={(event) => handleImportFile(event.target.files?.[0])} /><button onClick={() => importFileRef.current?.click()}>＋ {language === "zh" ? "选择研究文件" : "Choose research file"}</button><strong>{importFileName || (language === "zh" ? "尚未选择文件" : "No file selected")}</strong><small>{language === "zh" ? "文件会先在浏览器中读取，确认提交前不会写入项目。" : "The file is read locally first and is not written to the project before review."}</small></div> : <label className="paste-area"><span>{importStrategy === "ai-project" ? (language === "zh" ? "粘贴该项目的完整描述、Insight、实验结果、Baseline 与后续计划" : "Paste the project description, insights, experiment results, baselines, and next steps") : importMode === "prompt" ? (language === "zh" ? "描述希望 AI 为当前项目补充或调整的内容" : "Describe what AI should add or change in the current project") : t("Paste a Codex project export, CSV, JSON, YAML, logs, LaTeX table, or experiment notes")}</span><textarea value={importText} onChange={(event) => { setImportText(event.target.value); setImportCandidate(null); }} placeholder={importStrategy === "ai-project" ? (language === "zh" ? "可以直接粘贴一整段非结构化项目材料。Codex 会提取可验证事实并映射到全部项目面板……" : "Paste one long unstructured project description. Codex will extract supported facts into every project panel…") : importMode === "prompt" ? (language === "zh" ? "例如：从下面的实验笔记中提取 Findings，并为每条结论保留实验 ID……" : "Example: extract findings from these notes and preserve the experiment IDs…") : 'RESEARCH_OS_PROJECT_EXPORT_V2\n\n## Project snapshot\n```json\n{ "name": "My Project", ... }\n```'} /></label>}
                <div className="accepted-types"><span>MD</span><span>TXT</span><span>CSV</span><span>JSON</span><span>YAML</span><span>LOG</span><small>{importStrategy === "ai-project" ? (language === "zh" ? "Codex 会将非结构化内容映射到所有项目面板。" : "Codex maps unstructured content into every project panel.") : (language === "zh" ? "完整项目导出可新建项目；普通材料会生成当前项目的可审核提案。" : "Complete exports can create a project; other sources become reviewable patches for the current project.")}</small></div>
                <div className="import-options"><span>✓ {language === "zh" ? "重复实验、结构冲突与来源完整性会始终检查" : "Duplicate, schema, and provenance checks always run"}</span></div>
                <footer><span><i className="status-dot" /> {importStrategy === "ai-project" ? `${aiProvider === "codex" ? "Codex CLI · local bridge" : "DeepSeek API"} · ${language === "zh" ? "生成完整项目候选" : "complete project candidate"}` : importKind === "project" ? (language === "zh" ? "已识别完整项目导出 · 本地解析，不经 AI 重写" : "Complete project export recognized · local parse, no AI rewrite") : importKind === "template" ? (language === "zh" ? "已识别空白初始化模板 · 请先交给 Codex 填写" : "Blank initialization template detected · fill it with Codex first") : `${aiProvider === "codex" ? "Codex CLI · local bridge" : "DeepSeek API"} · ${language === "zh" ? "生成当前项目的审核提案" : "reviewable patch for the current project"}`}</span><button className="primary-button" disabled={!importText.trim()} onClick={analyzeImport}>{importStrategy === "ai-project" ? (language === "zh" ? "AI 解析并生成项目" : "AI parse into project") : importKind === "project" ? (language === "zh" ? "解析项目文件" : "Parse project file") : importKind === "template" ? (language === "zh" ? "需先由 Codex 填写" : "Fill with Codex first") : t("Analyze evidence")} <b>→</b></button></footer>
              </div>
            )}
            {importStage === "analyzing" && (
              <div className="analyzing-view"><div className="scanner"><i /></div><h3>{importStrategy === "ai-project" ? (language === "zh" ? "Codex 正在构建完整项目…" : "Codex is building the complete project…") : t("Building a structured proposal…")}</h3><p>{importStrategy === "ai-project" ? (language === "zh" ? "提取项目目标 · 主张 · Baseline · Insight · Todo · 实验记录" : "Extracting goals · claims · baselines · insights · todo · experiment records") : t("Detecting schema · matching experiments · checking duplicates · extracting findings")}</p><div className="analysis-log"><span>✓ {importStrategy === "ai-project" ? (language === "zh" ? "已将输入限定为唯一事实来源" : "Input isolated as the only factual source") : "Source type detected"}</span><span>✓ {importStrategy === "ai-project" ? (language === "zh" ? "正在映射所有面板字段" : "Mapping all panel fields") : `Matched project: ${project.name}`}</span><span className="working">◌ Validating provenance and required panel schemas</span></div></div>
            )}
            {importStage === "review" && (
              <div className="review-view">
                <div className="proposal-summary"><div><strong>{importStats.rows}</strong><span>run changes</span></div><div><strong>{importStats.findings}</strong><span>finding changes</span></div><div><strong>{importStats.baselines}</strong><span>baseline changes</span></div><div><strong>{importStats.benchmarks}</strong><span>benchmark changes</span></div><div><strong>{importStats.relatedWorks}</strong><span>related-work changes</span></div><div><strong>{importStats.documents}</strong><span>document changes</span></div><div className="warning"><strong>{importCandidate?.validationIssues?.length ?? 0}</strong><span>warnings</span></div></div>
                {importSummary && <p className="import-summary">{importSummary}</p>}
                <div className="proposal-grid">
                  <article><header><span>＋ RECORDS</span><b>{importStats.rows} changed</b></header><p>{importCandidate?.name ?? project.name}</p><small>{importCandidate ? `${importCandidate.experimentTables?.length ?? 0} tables · ${(importCandidate.experimentTables ?? []).reduce((sum, table) => sum + table.rows.length, 0)} atomic rows · ${importCandidate.metrics.length} metrics` : "No normalized records"}</small><button onClick={() => setReviewDetail("records")}>Inspect normalized records →</button></article>
                  <article><header><span>✦ FINDINGS</span><b>{importCandidate?.findings.length ?? 0} proposed</b></header><RichText value={importCandidate?.findings[0]?.text ?? (language === "zh" ? "本次材料没有提取到新结论" : "No new finding was extracted from this source")} /><small>{importCandidate?.findings[0] ? `Evidence: ${importCandidate.findings[0].evidence || "not linked"}` : "—"}</small><button onClick={() => setReviewDetail("finding")}>{language === "zh" ? "审核结论" : "Review findings"} →</button></article>
                  <article className={(importCandidate?.validationIssues?.length ?? 0) ? "proposal-warning" : ""}><header><span>! WARNINGS</span><b>{importCandidate?.validationIssues?.length ?? 0}</b></header><p>{importCandidate?.validationIssues?.[0]?.message ?? (language === "zh" ? "未发现结构化验证问题" : "No structured validation issue detected")}</p><small>{language === "zh" ? "提交前仍建议核对原始材料" : "Original source should still be checked before commit"}</small><button onClick={() => setReviewDetail("conflict")}>{language === "zh" ? "检查警告" : "Inspect warnings"} →</button></article>
                  <article><header><span>◇ TODO</span><b>{importStats.actions} changed</b></header><RichText value={importCandidate?.actions[0]?.text ?? (language === "zh" ? "没有提取到新的后续任务" : "No next task was extracted")} /><small>{importCandidate?.actions[0]?.owner ?? "—"}</small><button onClick={() => setReviewDetail("insight")}>{language === "zh" ? "审核 Todo" : "Review todo"} →</button></article>
                </div>
                {reviewDetail && <div className="proposal-inspector"><header><strong>{reviewDetail === "records" ? "Normalized table groups" : reviewDetail === "finding" ? "Findings" : reviewDetail === "conflict" ? "Validation warnings" : "Project todo"}</strong><button onClick={() => setReviewDetail(null)} aria-label={t("Close")}>×</button></header><pre>{JSON.stringify(reviewDetail === "records" ? importCandidate?.experimentTables : reviewDetail === "finding" ? importCandidate?.findings : reviewDetail === "conflict" ? importCandidate?.validationIssues : importCandidate?.actions, null, 2)}</pre></div>}
                <footer><span>{t("Nothing writes to the ledger until you commit.")}</span><div><button className="ghost-button" onClick={() => { setImportStage("input"); setReviewDetail(null); }}>{t("Back")}</button><button className="primary-button" disabled={!importCandidate} onClick={commitImport}>{importCandidate?.id === project.id ? (language === "zh" ? "提交到当前项目" : "Commit to current project") : t("Create project")}</button></div></footer>
              </div>
            )}
            {importStage === "committed" && (
              <div className="committed-view"><span>✓</span><h3>{language === "zh" ? (lastImportCreated ? "项目已安全创建" : "变更已安全提交") : (lastImportCreated ? "Project created safely" : "Changes committed safely")}</h3><p>{importCandidate ? (language === "zh" ? `${importCandidate.name} 已${lastImportCreated ? "加入项目列表" : "更新"}；本次提交包含 ${lastImportStats.rows} 项实验、${lastImportStats.findings} 项结论、${lastImportStats.baselines} 项 Baseline、${lastImportStats.benchmarks} 项 Benchmark、${lastImportStats.relatedWorks} 项 Related Work 和 ${lastImportStats.documents} 项 Docs 变更。` : `${importCandidate.name} was ${lastImportCreated ? "added to the project switcher" : "updated"}; this commit contains ${lastImportStats.rows} run, ${lastImportStats.findings} finding, ${lastImportStats.baselines} baseline, ${lastImportStats.benchmarks} benchmark, ${lastImportStats.relatedWorks} related-work, and ${lastImportStats.documents} document changes.`) : (language === "zh" ? "没有可提交的候选变更。" : "There was no candidate change to commit.")}</p><div><button className="ghost-button" onClick={() => setImportOpen(false)}>{t("Close")}</button><button className="primary-button" onClick={() => { setImportOpen(false); scrollToPanel("snapshot-panel"); }}>{language === "zh" ? "查看项目" : "View project"}</button></div></div>
            )}
          </section>
        </div>
      )}

      {askOpen && (
        <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAskOpen(false); }}>
          <aside className="ask-drawer">
            <header><div><span className="eyebrow">{t("EVIDENCE-GROUNDED Q&A")}</span><h2>{askView === "history" ? (language === "zh" ? "科研问答历史" : "Research Q&A history") : t("Ask my research")}</h2></div><div className="ask-header-actions"><button className={askView === "history" ? "active" : ""} onClick={() => setAskView((view) => view === "chat" ? "history" : "chat")} aria-label={language === "zh" ? "切换问答历史" : "Toggle Q&A history"}>↶ <span>{language === "zh" ? "历史" : "History"}</span><b>{projectAskHistory.length}</b></button><button className="ask-close" onClick={() => setAskOpen(false)} aria-label={t("Close")}>×</button></div></header>
            <div className="ask-scope"><span>{t("Scope")}</span><select value={activeId} onChange={(event) => setActiveId(event.target.value)} aria-label={language === "zh" ? "问答项目范围" : "Q&A project scope"}>{projectList.map((item) => <option value={item.id} key={item.id}>{item.code} · {item.name}</option>)}</select><i>{aiProvider === "codex" ? "Codex CLI · project data only" : "DeepSeek API · project data only"}</i></div>
            {askView === "history" ? (
              <div className="ask-history-view">
                <header><div><strong>{project.name}</strong><small>{language === "zh" ? `共 ${projectAskHistory.length} 条已完成问答 · 仅保存在当前设备` : `${projectAskHistory.length} completed answers · stored on this device`}</small></div><div><button onClick={() => { setAskQuestion(""); setAskResult(null); setAskAnswer(false); setAskError(""); setAskView("chat"); }}>＋ {language === "zh" ? "新问题" : "New question"}</button>{projectAskHistory.length > 0 && <button className="history-clear" onClick={clearProjectAskHistory}>{language === "zh" ? "清空" : "Clear"}</button>}</div></header>
                {projectAskHistory.length ? <div className="ask-history-list">{projectAskHistory.map((entry) => <article key={entry.id}><button className="ask-history-main" onClick={() => restoreAskHistory(entry)}><span><b>{entry.provider === "codex" ? "Codex CLI" : "DeepSeek"}</b><time>{new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en", { dateStyle: "short", timeStyle: "short" }).format(new Date(entry.createdAt))}</time></span><strong>{entry.question}</strong><p>{entry.answer}</p><small>{entry.citations.length ? `${entry.citations.length} ${language === "zh" ? "个证据来源" : "evidence sources"}` : (language === "zh" ? "无引用来源" : "No cited source")}</small></button><button className="ask-history-delete" onClick={() => removeAskHistory(entry.id)} aria-label={`${language === "zh" ? "删除历史" : "Delete history"}: ${entry.question}`}>×</button></article>)}</div> : <div className="ask-history-empty"><span>↶</span><h3>{language === "zh" ? "还没有问答历史" : "No Q&A history yet"}</h3><p>{language === "zh" ? "成功完成的科研问答会按项目保存在当前设备，点击历史记录可以恢复完整回答与证据。" : "Completed research answers are saved per project on this device. Select an entry to restore its answer and evidence."}</p></div>}
              </div>
            ) : (
              <>
                {!askAnswer ? <><div className="ask-empty"><span>✦</span><h3>{t("Interrogate the evidence, not your memory.")}</h3><p>{t("Every answer cites the run, finding, configuration, or artifact it came from.")}</p></div><div className="suggestions">
                  <button onClick={() => setAskQuestion(t("Which conclusions rely on one seed?"))}>{t("Which conclusions rely on one seed?")}<span>→</span></button>
                  <button onClick={() => setAskQuestion(t("What best supports the core idea?"))}>{t("What best supports the core idea?")}<span>→</span></button>
                  <button onClick={() => setAskQuestion(t("What is still missing for the paper?"))}>{t("What is still missing for the paper?")}<span>→</span></button>
                </div>
                </> : askResult && <div className="answer-card"><span className="answer-label">{language === "zh" ? `回答 · ${askResult.citations.length} 个来源` : `ANSWER · ${askResult.citations.length} SOURCES`}</span><h3>{askQuestion}</h3><RichText value={askResult.answer} /><div className="answer-evidence">{askResult.citations.map((citation) => <button key={citation} onClick={() => openEvidence(citation)}>{citation}</button>)}</div><div className="answer-caveat"><b>{t("Evidence caveat")}</b><RichText value={askResult.caveat || (language === "zh" ? "未报告额外限制" : "No additional caveat was reported")} /></div><button className="copy-answer" onClick={copyAnswer}>{t("Copy answer with provenance")}</button></div>}
                {askError && <div className="ask-error">! {askError}</div>}
                <footer className="ask-input"><textarea value={askQuestion} onChange={(event) => { setAskQuestion(event.target.value); setAskAnswer(false); setAskResult(null); setAskError(""); }} placeholder={t("Ask about results, baselines, decisions, or gaps…")} /><button disabled={!askQuestion.trim() || askBusy} onClick={runAsk}>{askBusy ? "◌" : "↑"}</button><small>{aiProvider === "codex" ? (language === "zh" ? "默认通过本机 Codex CLI；回答必须引用项目证据。" : "Uses the local Codex CLI by default; answers must cite project evidence.") : t("Answers are grounded in linked evidence. Verify before citing in a paper.")}</small></footer>
              </>
            )}
          </aside>
        </div>
      )}

      {toast && <div className="toast"><span>✓</span>{toast}</div>}
    </div>
  );
}
