"use client";

import { useMemo, useRef, useState, type DragEvent as ReactDragEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ExperimentSubtable, ExperimentTableTabs, renameExperimentTableGroup } from "./experiment-subtable";
import { buildExperimentTableStacks, moveExperimentTable, sanitizeExperimentBelowMap, type ExperimentBelowMap, type ExperimentDropEdge } from "./experiment-layout";
import { sortExperimentRows } from "./experiment-sort";
import { ActionsView, BenchmarksView, ClaimsView, DocumentsView, FindingsView, MethodsView, RelatedWorksView, RemarksView, SnapshotView } from "./panel-views";
import { mergeAiPanelPatch } from "./panel-edit-merge";
import { allowedPanelFields, buildPanelSystemPrompt, type PanelKind } from "./panel-prompts";
import { ensureProjectV2, mergeExperimentTableGroups, type ExperimentTableGroup, type Project } from "./research";
import { requestResearchAssistant, type AiProvider } from "./research-assistant";

type Props = {
  panel: PanelKind;
  title: string;
  project: Project;
  language: "en" | "zh";
  provider: AiProvider;
  mode: "ai" | "manual";
  initialExperimentTableId?: string;
  experimentViewState?: {
    visibleTableIds: string[];
    tableWidths: Record<string, number>;
    tableOrder: string[];
    belowTableIds: ExperimentBelowMap;
    sorts: Record<string, { columnId: string; direction: "asc" | "desc" }>;
    collapsedColumns: Record<string, string[]>;
    collapsedRows: Record<string, string[]>;
    visibleRowIds: Record<string, string[]>;
  };
  onExperimentLayoutChange?: (layout: { tableOrder: string[]; belowTableIds: ExperimentBelowMap; tableWidths: Record<string, number> }) => void;
  onModeChange: (mode: "ai" | "manual") => void;
  onClose: () => void;
  onDraftChange: (project: Project) => void;
};

const panelFields: Record<PanelKind, (keyof Project)[]> = {
  snapshot: ["question", "hypothesis", "conclusion", "blocker", "nextAction"],
  claims: ["claims"], metrics: ["metrics", "metricDefinitions", "metricObservations"], matrix: ["seedColumns", "seeds"],
  ablations: ["ablations"], methods: ["baselines"], benchmarks: ["benchmarks"], relatedWorks: ["relatedWorks"], documents: ["documents"], contrasts: ["contrasts", "combinations"],
  pipeline: ["experimentSpecs", "runAttempts", "runStages"], findings: ["findings"], remarks: ["remarks"], actions: ["actions"],
  experiments: ["experimentTables", "experimentTable"], timeline: [],
};

const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function parseProposal(text: string) {
  return JSON.parse(text.replace(/^```json\s*/i, "").replace(/\s*```$/, "")) as { summary?: string; patch?: Partial<Project> };
}

export function PanelEditor({ panel, title, project, language, provider, mode, initialExperimentTableId, experimentViewState, onExperimentLayoutChange, onModeChange, onClose, onDraftChange }: Props) {
  const zh = language === "zh";
  const initialDraft = useMemo(() => ensureProjectV2(structuredClone(project)), [project]);
  const [draft, setDraftState] = useState(initialDraft);
  const [draftHistory, setDraftHistory] = useState<Project[]>(() => [structuredClone(initialDraft)]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [instruction, setInstruction] = useState("");
  const [aiResult, setAiResult] = useState("");
  const [aiSummary, setAiSummary] = useState("");
  const [aiError, setAiError] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiPosition, setAiPosition] = useState<{ left: number; top: number } | null>(null);
  const aiDragRef = useRef<{ pointerId: number; startX: number; startY: number; left: number; top: number } | null>(null);
  const [jsonDraft, setJsonDraft] = useState(() => JSON.stringify(Object.fromEntries(panelFields[panel].map((field) => [field, draft[field]])), null, 2));
  const systemPrompt = useMemo(() => buildPanelSystemPrompt(panel, draft), [draft, panel]);

  const setDraft = (next: Project) => {
    // `next` is already based on the normalized initial draft. Do not run the
    // migration/normalization layer for every keystroke: document fields must
    // retain an in-progress trailing space or newline until the next keypress.
    const snapshot = structuredClone(next);
    const history = [...draftHistory.slice(0, historyIndex + 1), structuredClone(snapshot)].slice(-200);
    setDraftHistory(history);
    setHistoryIndex(history.length - 1);
    setDraftState(snapshot);
    onDraftChange(snapshot);
  };

  const travelHistory = (offset: number) => {
    const nextIndex = Math.max(0, Math.min(draftHistory.length - 1, historyIndex + offset));
    if (nextIndex === historyIndex) return;
    const snapshot = structuredClone(draftHistory[nextIndex]);
    setHistoryIndex(nextIndex);
    setDraftState(snapshot);
    onDraftChange(snapshot);
    setJsonDraft(JSON.stringify(Object.fromEntries(panelFields[panel].map((field) => [field, snapshot[field]])), null, 2));
  };

  const runAi = async () => {
    setAiBusy(true); setAiError(""); setAiResult("");
    try {
      const response = await requestResearchAssistant(provider, { task: "panel-edit", prompt: `${systemPrompt}\n\nUSER REQUEST:\n${instruction}` });
      const proposal = parseProposal(response.text);
      setAiResult(JSON.stringify(proposal, null, 2));
      setAiSummary(proposal.summary ?? "Proposal ready");
    } catch (error) { setAiError(error instanceof Error ? error.message : "AI request failed"); }
    finally { setAiBusy(false); }
  };

  const applyAi = () => {
    try {
      const proposal = parseProposal(aiResult);
      const filteredPatch = Object.fromEntries(Object.entries(proposal.patch ?? {}).filter(([field]) => allowedPanelFields[panel].includes(field as keyof Project))) as Partial<Project>;
      const safePatch = mergeAiPanelPatch(draft, filteredPatch);
      if (panel === "experiments" && Array.isArray(safePatch.experimentTables)) {
        safePatch.experimentTables = mergeExperimentTableGroups(draft.experimentTables ?? [], safePatch.experimentTables);
        safePatch.experimentTable = safePatch.experimentTables[0] ? { columns: safePatch.experimentTables[0].columns, rows: safePatch.experimentTables[0].rows } : draft.experimentTable;
      }
      const next = ensureProjectV2({ ...draft, ...safePatch });
      setDraft(next); setJsonDraft(JSON.stringify(safePatch, null, 2)); onModeChange("manual"); setAiError("");
    } catch { setAiError(zh ? "AI 提案不是有效 JSON，无法应用。" : "The AI proposal is not valid JSON."); }
  };

  const structuredPanels: PanelKind[] = ["snapshot", "claims", "metrics", "matrix", "ablations", "methods", "benchmarks", "relatedWorks", "documents", "contrasts", "findings", "remarks", "actions", "experiments"];

  const beginAiDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (mode !== "ai" || (event.target as HTMLElement).closest("button, input, textarea, summary, details, a")) return;
    const windowElement = event.currentTarget.parentElement;
    if (!windowElement) return;
    const rect = windowElement.getBoundingClientRect();
    aiDragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const moveAiWindow = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = aiDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const width = event.currentTarget.parentElement?.getBoundingClientRect().width ?? 640;
    setAiPosition({
      left: Math.max(8, Math.min(window.innerWidth - Math.min(width, window.innerWidth - 16), drag.left + event.clientX - drag.startX)),
      top: Math.max(8, Math.min(window.innerHeight - 48, drag.top + event.clientY - drag.startY)),
    });
  };

  const endAiDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (aiDragRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    aiDragRef.current = null;
  };

  return (
    <div className={`inline-panel-editor ${mode}${mode === "ai" ? " ai-floating-window" : ""}`} style={mode === "ai" && aiPosition ? { left: aiPosition.left, top: aiPosition.top, right: "auto", transform: "none" } : undefined} aria-label={`${zh ? "编辑" : "Edit"} ${title}`} onKeyDownCapture={(event) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
      event.preventDefault();
      travelHistory(event.shiftKey ? 1 : -1);
    }}>
        <div className="inline-editor-banner" onPointerDown={beginAiDrag} onPointerMove={moveAiWindow} onPointerUp={endAiDrag} onPointerCancel={endAiDrag}><span>{mode === "ai" ? "⠿" : "⌁"}</span><strong>{mode === "ai" ? (zh ? "AI 辅助编辑" : "AI-assisted edit") : (zh ? "面板内直接编辑" : "Direct inline edit")}</strong><small>{project.name} · {panel} · {zh ? "拖动标题栏可移动" : "drag the title bar to move"}</small>{mode === "ai" && <button type="button" className="ai-window-close" onClick={onClose} aria-label={zh ? "关闭 AI 窗口" : "Close AI window"}>×</button>}</div>

        {mode === "ai" && <div className="ai-editor">
          <div className="ai-context-strip"><span>✦</span><div><b>{provider === "codex" ? "Codex CLI" : "DeepSeek API"} · {zh ? "专属 System Prompt 已加载" : "Panel System Prompt loaded"}</b><small>{zh ? "包含当前面板契约、完整项目上下文、可修改字段与证据规则。" : "Includes the panel contract, complete project context, allowed fields, and evidence rules."}</small></div><details><summary>{zh ? "查看 Prompt" : "View prompt"}</summary><pre>{systemPrompt}</pre></details></div>
          <label><span>{zh ? "告诉 AI 你希望如何调整这个面板" : "Tell AI how this panel should change"}</span><textarea value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder={zh ? "例如：根据现有实验，将主张拆成主要主张和诊断主张，并标记仍缺少的受控对比……" : "Example: split the current hypothesis into a primary and diagnostic claim, then flag missing controlled contrasts…"} /></label>
          <button className="ai-generate" disabled={!instruction.trim() || aiBusy} onClick={runAi}>{aiBusy ? (zh ? "正在生成提案…" : "Generating proposal…") : (zh ? "生成结构化修改提案" : "Generate structured proposal")} <span>→</span></button>
          {aiError && <div className="editor-error">! {aiError}</div>}
          {aiResult && <div className="ai-proposal"><header><div><span>{zh ? "AI 修改提案" : "AI CHANGE PROPOSAL"}</span><strong>{aiSummary}</strong></div><button onClick={applyAi}>{zh ? "载入直接编辑器" : "Load into direct editor"} →</button></header><textarea value={aiResult} onChange={(event) => setAiResult(event.target.value)} /></div>}
        </div>}

        {mode === "manual" && <div className="manual-editor">
          <div className="editor-history-actions inline-edit-dock" role="toolbar" aria-label={zh ? "编辑历史" : "Edit history"}>
            <button className="history-step-button undo" title={zh ? "撤回一步" : "Undo"} aria-label={zh ? "撤回一步" : "Undo"} disabled={historyIndex < 1} onClick={() => travelHistory(-1)}><span aria-hidden="true">↩️</span></button>
            <button className="history-step-button redo" title={zh ? "前进一步" : "Redo"} aria-label={zh ? "前进一步" : "Redo"} disabled={historyIndex >= draftHistory.length - 1} onClick={() => travelHistory(1)}><span aria-hidden="true">↪️</span></button>
          </div>
          {panel === "snapshot" && <SnapshotEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "claims" && <ClaimsEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "metrics" && <MetricsEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "matrix" && <MatrixEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "ablations" && <AblationsEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "methods" && <MethodsEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "benchmarks" && <BenchmarksEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "relatedWorks" && <RelatedWorksEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "documents" && <DocumentsEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "contrasts" && <ContrastsEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "findings" && <FindingsEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "remarks" && <RemarksView project={draft} language={zh ? "zh" : "en"} editable onChange={setDraft} />}
          {panel === "actions" && <ActionsEditor draft={draft} setDraft={setDraft} zh={zh} />}
          {panel === "experiments" && <ExperimentTableEditor draft={draft} setDraft={setDraft} zh={zh} initialTableId={initialExperimentTableId} viewState={experimentViewState} onLayoutChange={onExperimentLayoutChange} />}
          {!structuredPanels.includes(panel) && <label className="json-editor"><span>{zh ? "结构化面板数据（可直接修改）" : "Structured panel data (directly editable)"}</span><textarea value={jsonDraft} onChange={(event) => setJsonDraft(event.target.value)} spellCheck={false} /></label>}
          {aiError && <div className="editor-error">! {aiError}</div>}
        </div>}

    </div>
  );
}

type DraftProps = { draft: Project; setDraft: (project: Project) => void; zh: boolean };
const splitList = (value: string) => value.split(/[,，]/).map((item) => item.trim()).filter(Boolean);

function SnapshotEditor({ draft, setDraft, zh }: DraftProps) {
  return <SnapshotView project={draft} language={zh ? "zh" : "en"} editable onChange={setDraft} />;
}

function ClaimsEditor({ draft, setDraft, zh }: DraftProps) {
  return <ClaimsView project={draft} language={zh ? "zh" : "en"} editable onChange={setDraft} />;
}

function MetricsEditor({ draft, setDraft, zh }: DraftProps) {
  const update = (index: number, field: "label" | "value" | "baseline", value: string) => setDraft({ ...draft, metrics: draft.metrics.map((metric, row) => row === index ? { ...metric, [field]: field === "label" ? value : Number(value) } : metric) });
  return <div className="structured-editor"><header><div><h3>{zh ? "指标定义与方法对比" : "Metric definitions and comparison"}</h3><p>{zh ? "每一行代表一个指标；名称、本方法结果和参考结果均可编辑。" : "Each row is one metric. Names, method values, and reference values are editable."}</p></div><button onClick={() => setDraft({ ...draft, metrics: [...draft.metrics, { label: zh ? "新指标" : "New metric", value: 0, baseline: 0 }] })}>＋ {zh ? "新增指标" : "Add metric"}</button></header><div className="editor-table metric-edit-table"><div className="editor-table-head"><span>{zh ? "指标名称" : "Metric name"}</span><span>{zh ? "本方法" : "Our method"}</span><span>{zh ? "SOTA / 参考" : "SOTA / reference"}</span><span /></div>{draft.metrics.map((metric, index) => <div className="editor-table-row" key={index}><input value={metric.label} onChange={(event) => update(index, "label", event.target.value)} /><input type="number" value={metric.value} onChange={(event) => update(index, "value", event.target.value)} /><input type="number" value={metric.baseline} onChange={(event) => update(index, "baseline", event.target.value)} /><button className="delete-row" onClick={() => setDraft({ ...draft, metrics: draft.metrics.filter((_, row) => row !== index) })}>×</button></div>)}</div></div>;
}

function MatrixEditor({ draft, setDraft, zh }: DraftProps) {
  const columns = draft.seedColumns ?? [];
  const rows = draft.seeds;
  const updateColumn = (index: number, value: string) => setDraft({ ...draft, seedColumns: columns.map((column, col) => col === index ? value : column) });
  const addColumn = () => setDraft({ ...draft, seedColumns: [...columns, `${zh ? "种子" : "Seed"} ${columns.length + 1}`], seeds: rows.map((row) => ({ ...row, values: [...row.values, "missing"] })) });
  const removeColumn = (index: number) => setDraft({ ...draft, seedColumns: columns.filter((_, col) => col !== index), seeds: rows.map((row) => ({ ...row, values: row.values.filter((_, col) => col !== index) })) });
  return <div className="structured-editor"><header><div><h3>{zh ? "动态 Replication Matrix" : "Dynamic replication matrix"}</h3><p>{zh ? "列可以是随机种子、折次或重复实验；行可以是任意方法或消融变体。" : "Columns can be seeds, folds, or replications; rows can be any method or ablation variant."}</p></div><div><button onClick={() => setDraft({ ...draft, seeds: [...rows, { label: zh ? "新实验变体" : "New variant", values: columns.map(() => "missing") }] })}>＋ {zh ? "新增行" : "Add row"}</button><button onClick={addColumn}>＋ {zh ? "新增列" : "Add column"}</button></div></header><div className="matrix-editor-grid" style={{ gridTemplateColumns: `minmax(190px, 1.6fr) repeat(${columns.length}, minmax(100px, 1fr)) 38px` }}><div className="matrix-editor-corner">{zh ? "实验变体" : "Variant"}</div>{columns.map((column, index) => <div className="matrix-editor-column" key={index}><input value={column} onChange={(event) => updateColumn(index, event.target.value)} /><button onClick={() => removeColumn(index)}>×</button></div>)}<span />{rows.map((row, rowIndex) => <div className="matrix-editor-row-fragment" key={rowIndex} style={{ display: "contents" }}><input value={row.label} onChange={(event) => setDraft({ ...draft, seeds: rows.map((item, index) => index === rowIndex ? { ...item, label: event.target.value } : item) })} />{columns.map((_, colIndex) => <select key={colIndex} value={row.values[colIndex] ?? "missing"} onChange={(event) => setDraft({ ...draft, seeds: rows.map((item, index) => index === rowIndex ? { ...item, values: columns.map((__, col) => col === colIndex ? event.target.value as "done" | "running" | "missing" : item.values[col] ?? "missing") } : item) })}><option value="done">✓ {zh ? "是 / 已完成" : "Yes / done"}</option><option value="running">◌ {zh ? "运行中" : "Running"}</option><option value="missing">– {zh ? "否 / 缺失" : "No / missing"}</option></select>)}<button className="delete-row" onClick={() => setDraft({ ...draft, seeds: rows.filter((_, index) => index !== rowIndex) })}>×</button></div>)}</div></div>;
}

function AblationsEditor({ draft, setDraft, zh }: DraftProps) {
  const items = draft.ablations;
  const patch = (index: number, values: Partial<(typeof items)[number]>) => setDraft({ ...draft, ablations: items.map((item, row) => row === index ? { ...item, ...values } : item) });
  return <div className="structured-editor"><header><div><h3>{zh ? "消融模块与证据状态" : "Ablation modules and evidence state"}</h3><p>{zh ? "每行表示一个模块或干预；效果字段可写数值、方向或待验证说明。" : "Each row is one module or intervention. The effect may be numeric, directional, or pending."}</p></div><button onClick={() => setDraft({ ...draft, ablations: [...items, { name: zh ? "新模块" : "New module", state: "missing", effect: zh ? "待验证" : "pending" }] })}>＋ {zh ? "新增模块" : "Add module"}</button></header><div className="editor-table ablation-edit-table"><div className="editor-table-head"><span>{zh ? "模块" : "Module"}</span><span>{zh ? "覆盖状态" : "Coverage"}</span><span>{zh ? "观察到的效果" : "Observed effect"}</span><span /></div>{items.map((item, index) => <div className="editor-table-row" key={index}><input value={item.name} onChange={(event) => patch(index, { name: event.target.value })} /><select value={item.state} onChange={(event) => patch(index, { state: event.target.value as typeof item.state })}><option value="complete">complete</option><option value="partial">partial</option><option value="missing">missing</option></select><input value={item.effect} onChange={(event) => patch(index, { effect: event.target.value })} /><button className="delete-row" onClick={() => setDraft({ ...draft, ablations: items.filter((_, row) => row !== index) })}>×</button></div>)}</div></div>;
}

function MethodsEditor({ draft, setDraft, zh }: DraftProps) {
  return <MethodsView project={draft} language={zh ? "zh" : "en"} editable onChange={setDraft} />;
}

function BenchmarksEditor({ draft, setDraft, zh }: DraftProps) {
  return <BenchmarksView project={draft} language={zh ? "zh" : "en"} editable onChange={setDraft} />;
}

function RelatedWorksEditor({ draft, setDraft, zh }: DraftProps) {
  return <RelatedWorksView project={draft} language={zh ? "zh" : "en"} editable onChange={setDraft} />;
}

function DocumentsEditor({ draft, setDraft, zh }: DraftProps) {
  return <DocumentsView project={draft} language={zh ? "zh" : "en"} editable onChange={setDraft} />;
}

function ContrastsEditor({ draft, setDraft, zh }: DraftProps) {
  const items = draft.contrasts ?? [];
  const patch = (index: number, values: Partial<(typeof items)[number]>) => setDraft({ ...draft, contrasts: items.map((item, row) => row === index ? { ...item, ...values } : item) });
  return <div className="structured-editor"><header><div><h3>{zh ? "受控对比与公平性契约" : "Controlled contrasts and comparability contracts"}</h3><p>{zh ? "明确 treatment、control、匹配字段、唯一差异和协议违反，避免把不公平比较解释为方法收益。" : "Record treatment, control, matched fields, intended differences, and violations before attributing gains."}</p></div><button onClick={() => setDraft({ ...draft, contrasts: [...items, { id: uid("CTR"), treatment: "", control: "", question: "", matchedFields: [], intendedDifferences: [], violations: [], validity: "pending" }] })}>＋ {zh ? "新增对比" : "Add contrast"}</button></header><div className="record-edit-list">{items.map((item, index) => <article key={index}><div className="record-title-row"><input value={item.id} onChange={(event) => patch(index, { id: event.target.value })} /><input value={item.treatment} onChange={(event) => patch(index, { treatment: event.target.value })} placeholder="Treatment" /><input value={item.control} onChange={(event) => patch(index, { control: event.target.value })} placeholder="Control" /><select value={item.validity} onChange={(event) => patch(index, { validity: event.target.value as typeof item.validity })}><option value="valid">valid</option><option value="conditional">conditional</option><option value="invalid">invalid</option><option value="pending">pending</option></select><button className="delete-row" onClick={() => setDraft({ ...draft, contrasts: items.filter((_, row) => row !== index) })}>×</button></div><label><span>{zh ? "比较问题" : "Comparison question"}</span><textarea value={item.question} onChange={(event) => patch(index, { question: event.target.value })} /></label><div className="record-field-grid three"><label><span>{zh ? "匹配字段" : "Matched fields"}</span><input value={item.matchedFields.join(", ")} onChange={(event) => patch(index, { matchedFields: splitList(event.target.value) })} /></label><label><span>{zh ? "预期唯一差异" : "Intended differences"}</span><input value={item.intendedDifferences.join(", ")} onChange={(event) => patch(index, { intendedDifferences: splitList(event.target.value) })} /></label><label><span>{zh ? "协议违反" : "Violations"}</span><input value={item.violations.join(", ")} onChange={(event) => patch(index, { violations: splitList(event.target.value) })} /></label></div></article>)}</div></div>;
}

function FindingsEditor({ draft, setDraft, zh }: DraftProps) {
  return <FindingsView project={draft} language={zh ? "zh" : "en"} editable onChange={setDraft} />;
}

function ActionsEditor({ draft, setDraft, zh }: DraftProps) {
  return <ActionsView project={draft} language={zh ? "zh" : "en"} editable onChange={setDraft} />;
}

function ExperimentTableEditor({ draft, setDraft, zh, initialTableId, viewState, onLayoutChange }: DraftProps & { initialTableId?: string; viewState?: Props["experimentViewState"]; onLayoutChange?: Props["onExperimentLayoutChange"] }) {
  const tables = draft.experimentTables ?? [];
  const [activeId, setActiveId] = useState(() => tables.some((item) => item.id === initialTableId) ? initialTableId ?? "" : tables[0]?.id ?? "");
  const [visibleIds, setVisibleIds] = useState(() => (viewState?.visibleTableIds ?? [activeId]).filter((id) => tables.some((table) => table.id === id)));
  const [tableOrder, setTableOrder] = useState(() => {
    const supplied = (viewState?.tableOrder ?? []).filter((id) => tables.some((table) => table.id === id));
    return [...supplied, ...tables.map((table) => table.id).filter((id) => !supplied.includes(id))];
  });
  const [tableWidths, setTableWidths] = useState(() => ({ ...(viewState?.tableWidths ?? {}) }));
  const [tableBelow, setTableBelow] = useState<ExperimentBelowMap>(() => sanitizeExperimentBelowMap(viewState?.belowTableIds, tableOrder));
  const [sorts, setSorts] = useState(() => ({ ...(viewState?.sorts ?? {}) }));
  const [collapsedColumns, setCollapsedColumns] = useState(() => ({ ...(viewState?.collapsedColumns ?? {}) }));
  const [collapsedRows, setCollapsedRows] = useState(() => ({ ...(viewState?.collapsedRows ?? {}) }));
  const [draggedTableId, setDraggedTableId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ tableId: string; edge: ExperimentDropEdge } | null>(null);
  const table = tables.find((item) => item.id === activeId) ?? tables[0];
  const updateTables = (next: ExperimentTableGroup[]) => setDraft({ ...draft, experimentTables: next, experimentTable: next[0] ? { columns: next[0].columns, rows: next[0].rows } : { columns: [], rows: [] } });
  const updateTable = (next: ExperimentTableGroup) => updateTables(tables.map((item) => item.id === next.id ? next : item));
  const groupOptions = Array.from(new Set(tables.map((item) => (item.group ?? "").trim()).filter(Boolean)));
  const renameGroup = (currentGroup: string, nextGroup: string) => updateTables(renameExperimentTableGroup(tables, currentGroup, nextGroup));
  const addTable = () => {
    const id = uid("table");
    updateTables([...tables, { id, title: zh ? "新实验表" : "New experiment table", group: table?.group ?? "", description: "", kind: "custom", protocolId: "", comparable: false, columns: [{ id: "record", label: zh ? "记录 ID" : "Record ID" }, { id: "time", label: zh ? "时间" : "Time" }], rows: [] }]);
    setTableOrder((current) => [...current, id]);
    setVisibleIds((current) => [...current, id]);
    setActiveId(id);
  };
  const removeTable = (tableId: string) => {
    if (tables.length <= 1) return;
    const next = tables.filter((item) => item.id !== tableId);
    updateTables(next);
    setVisibleIds((current) => current.filter((id) => id !== tableId));
    setTableOrder((current) => current.filter((id) => id !== tableId));
    const removedIndex = tables.findIndex((item) => item.id === tableId);
    setActiveId(next[Math.min(Math.max(removedIndex, 0), next.length - 1)]?.id ?? "");
  };
  if (!table) return <div className="structured-editor experiment-edit"><button onClick={addTable}>＋ {zh ? "创建第一张实验表" : "Create first experiment table"}</button></div>;
  const toggleTable = (tableId: string) => {
    setActiveId(tableId);
    setVisibleIds((current) => current.includes(tableId) ? current.filter((id) => id !== tableId) : [...current, tableId]);
  };
  const addColumn = () => {
    const id = uid("column");
    updateTable({ ...table, columns: [...table.columns, { id, label: zh ? "新列" : "New column" }], rows: table.rows.map((row) => ({ ...row, cells: { ...row.cells, [id]: "" } })) });
  };
  const addRow = () => updateTable({ ...table, rows: [...table.rows, { id: uid("row"), cells: Object.fromEntries(table.columns.map((column) => [column.id, ""])) }] });
  const toggleSort = (tableId: string, columnId: string) => setSorts((current) => {
    const active = current[tableId];
    if (!active || active.columnId !== columnId) return { ...current, [tableId]: { columnId, direction: "asc" } };
    if (active.direction === "asc") return { ...current, [tableId]: { columnId, direction: "desc" } };
    const next = { ...current };
    delete next[tableId];
    return next;
  });
  const toggleAxis = (setter: typeof setCollapsedColumns, tableId: string, id: string) => setter((current) => {
    const values = current[tableId] ?? [];
    return { ...current, [tableId]: values.includes(id) ? values.filter((value) => value !== id) : [...values, id] };
  });
  const beginResize = (event: ReactPointerEvent<HTMLButtonElement>, tableId: string) => {
    event.preventDefault();
    const card = event.currentTarget.closest<HTMLElement>(".experiment-canvas-card");
    if (!card) return;
    const startX = event.clientX;
    const startWidth = card.getBoundingClientRect().width;
    const stackIds = buildExperimentTableStacks(tableOrder, tableOrder, tableBelow).find((stack) => stack.includes(tableId)) ?? [tableId];
    const move = (pointerEvent: PointerEvent) => setTableWidths((current) => {
      const width = Math.max(300, startWidth + pointerEvent.clientX - startX);
      const next = { ...current, ...Object.fromEntries(stackIds.map((id) => [id, width])) };
      onLayoutChange?.({ tableOrder, belowTableIds: tableBelow, tableWidths: next });
      return next;
    });
    const stop = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", stop); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop, { once: true });
  };
  const orderedTables = tableOrder.map((id) => tables.find((item) => item.id === id)).filter((item): item is ExperimentTableGroup => Boolean(item));
  const visibleStacks = buildExperimentTableStacks(tableOrder, visibleIds, tableBelow)
    .map((stack) => stack.map((id) => orderedTables.find((item) => item.id === id)).filter((item): item is ExperimentTableGroup => Boolean(item)))
    .filter((stack) => stack.length);
  const visibleTables = visibleStacks.flat();
  const updateDropTarget = (event: ReactDragEvent<HTMLElement>, targetId: string) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (!draggedTableId || draggedTableId === targetId) return setDropTarget(null);
    const rect = event.currentTarget.getBoundingClientRect();
    const distances: Record<ExperimentDropEdge, number> = {
      left: Math.max(0, event.clientX - rect.left) / Math.max(1, rect.width),
      right: Math.max(0, rect.right - event.clientX) / Math.max(1, rect.width),
      bottom: Math.max(0, rect.bottom - event.clientY) / Math.max(1, rect.height),
    };
    const edge = (Object.entries(distances) as [ExperimentDropEdge, number][]).sort((a, b) => a[1] - b[1])[0][0];
    setDropTarget({ tableId: targetId, edge });
  };
  const dropTable = (event: ReactDragEvent<HTMLElement>, targetId: string) => {
    event.preventDefault();
    if (!draggedTableId || draggedTableId === targetId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const fallbackDistances: Record<ExperimentDropEdge, number> = {
      left: Math.max(0, event.clientX - rect.left) / Math.max(1, rect.width),
      right: Math.max(0, rect.right - event.clientX) / Math.max(1, rect.width),
      bottom: Math.max(0, rect.bottom - event.clientY) / Math.max(1, rect.height),
    };
    const edge = dropTarget?.tableId === targetId ? dropTarget.edge : (Object.entries(fallbackDistances) as [ExperimentDropEdge, number][]).sort((a, b) => a[1] - b[1])[0][0];
    const moved = moveExperimentTable(tableOrder, tableBelow, draggedTableId, targetId, edge);
    let nextWidths = tableWidths;
    if (edge === "bottom") {
      const targetWidth = rect.width;
      const alignedStack = buildExperimentTableStacks(moved.order, moved.order, moved.below).find((stack) => stack.includes(targetId)) ?? [targetId, draggedTableId];
      nextWidths = { ...tableWidths, ...Object.fromEntries(alignedStack.map((id) => [id, targetWidth])) };
      setTableWidths(nextWidths);
    }
    setTableOrder(moved.order);
    setTableBelow(moved.below);
    onLayoutChange?.({ tableOrder: moved.order, belowTableIds: moved.below, tableWidths: nextWidths });
    setDropTarget(null);
    setDraggedTableId(null);
  };
  const recordCount = tables.reduce((total, item) => total + item.rows.length, 0);
  return <div className="experiment-edit experiment-shared-workspace">
    <ExperimentTableTabs tables={tables} activeId={table.id} visibleIds={visibleIds} language={zh ? "zh" : "en"} onToggle={toggleTable} onRenameGroup={renameGroup}>
      <div className="experiment-workspace-actions">
        <div className="table-tools"><div><button className="active" data-passive>{zh ? "全部记录" : "All records"} <b>{recordCount}</b></button><button onClick={() => setVisibleIds(tables.map((item) => item.id))}>{zh ? "全选" : "Show all"}</button><button onClick={() => setVisibleIds([])}>{zh ? "清空" : "Hide all"}</button><label className="table-filter">≡ <span>{zh ? "筛选" : "Filter"}</span><select aria-label={zh ? "实验状态筛选" : "Experiment status filter"} defaultValue="all"><option value="all">{zh ? "全部状态" : "All states"}</option></select></label><details className="experiment-add-dock"><summary>＋ {zh ? "子表 / 列 / 记录" : "Table / column / row"}</summary><div><button onClick={addTable}>＋ {zh ? "新增子表" : "Add table"}</button><button onClick={addRow}>＋ {zh ? "新增行" : "Add row"}</button><button onClick={addColumn}>＋ {zh ? "新增列" : "Add column"}</button></div></details></div></div>
      </div>
    </ExperimentTableTabs>
    <div className="experiment-canvas">
      {visibleStacks.map((stack) => {
        const stackWidth = tableWidths[stack[0].id];
        return <div className="experiment-canvas-stack" data-stack-root={stack[0].id} key={`experiment-stack-${stack[0].id}`} style={stackWidth ? { flex: `0 0 ${stackWidth}px`, width: `${stackWidth}px` } : undefined}>
          {stack.map((item) => {
            const visibleRowIds = viewState?.visibleRowIds[item.id];
            const baseRows = visibleRowIds ? visibleRowIds.map((id) => item.rows.find((row) => row.id === id)).filter((row): row is ExperimentTableGroup["rows"][number] => Boolean(row)) : item.rows;
            const sort = sorts[item.id];
            const rows = sort ? sortExperimentRows(baseRows, sort.columnId, sort.direction) : baseRows;
            const dropEdge = dropTarget?.tableId === item.id ? dropTarget.edge : undefined;
            return <article className={`experiment-canvas-card${draggedTableId === item.id ? " dragging" : ""}${dropEdge ? ` drop-${dropEdge}` : ""}`} key={`experiment-card-${item.id}`} onDragOver={(event) => updateDropTarget(event, item.id)} onDragLeave={(event) => { const next = event.relatedTarget; if (!(next instanceof Node) || !event.currentTarget.contains(next)) setDropTarget((current) => current?.tableId === item.id ? null : current); }} onDrop={(event) => dropTable(event, item.id)}>
              <ExperimentSubtable table={item} rows={rows} baselines={draft.baselines} language={zh ? "zh" : "en"} editable fill canDeleteTable={tables.length > 1} groupOptions={groupOptions} onChange={updateTable} onDeleteTable={() => removeTable(item.id)} sort={sort} onSort={(columnId) => toggleSort(item.id, columnId)} collapsedColumnIds={collapsedColumns[item.id]} collapsedRowIds={collapsedRows[item.id]} onToggleColumn={(columnId) => toggleAxis(setCollapsedColumns, item.id, columnId)} onToggleRow={(rowId) => toggleAxis(setCollapsedRows, item.id, rowId)} canvasControls={<><button className="experiment-drag-handle" draggable data-passive onDragStart={(event) => { event.dataTransfer.setData("text/research-table", item.id); event.dataTransfer.effectAllowed = "move"; setDropTarget(null); setDraggedTableId(item.id); }} onDragEnd={() => { setDropTarget(null); setDraggedTableId(null); }} aria-label={zh ? `拖拽 ${item.title}` : `Drag ${item.title}`}>⠿</button><button className="experiment-hide-table" onClick={() => toggleTable(item.id)} aria-label={zh ? `隐藏 ${item.title}` : `Hide ${item.title}`}>×</button></>} />
              <button className="experiment-card-resizer" data-passive onPointerDown={(event) => beginResize(event, item.id)} aria-label={zh ? `调整 ${item.title} 宽度` : `Resize ${item.title}`} />
            </article>;
          })}
        </div>;
      })}
      {!visibleTables.length && <div className="experiment-canvas-empty"><strong>{zh ? "从上方勾选需要显示的实验表" : "Select experiment tables above to place them on the canvas"}</strong></div>}
    </div>
  </div>;
}
