"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent as ReactWheelEvent } from "react";
import { createPortal } from "react-dom";
import type { Project } from "./research";
import { RichText } from "./rich-text";
import { EmojiPicker } from "./emoji-picker";

type Language = "en" | "zh";
type EditableProjectProps = {
  project: Project;
  language: Language;
  editable?: boolean;
  onChange?: (project: Project) => void;
};

const makeId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const splitIds = (value: string) => value.split(/[,，]/).map((item) => item.trim()).filter(Boolean);
function InlineTextField({ value, fallback, editable, onChange, label, className = "", visual, multiline = false }: { value: string; fallback?: string; editable: boolean; onChange: (value: string) => void; label: string; className?: string; visual?: ReactNode; multiline?: boolean }) {
  return <span className={`inline-edit-field inline-text-field ${multiline ? "preserve-newlines" : ""} ${editable ? "is-editable" : ""} ${className}`.trim()}>
    {editable
      ? multiline
        ? <textarea rows={1} wrap="soft" className="inline-native-editor inline-native-multiline" value={value} placeholder={fallback} onKeyDown={(event) => event.stopPropagation()} onChange={(event) => onChange(event.target.value)} aria-label={label} />
        : <input className="inline-native-editor" value={value} placeholder={fallback} onChange={(event) => onChange(event.target.value)} aria-label={label} />
      : <span className="inline-edit-visual">{(visual ?? value) || fallback || "—"}</span>}
  </span>;
}

function InlineMarkdownField({ value, fallback, editable, onChange, label, className = "" }: { value: string; fallback?: string; editable: boolean; onChange: (value: string) => void; label: string; className?: string }) {
  return <div className={`inline-edit-field inline-markdown-field ${editable ? "is-editable" : ""} ${className}`.trim()}>
    {editable
      ? <textarea className="inline-native-editor inline-native-markdown markdown-source-field" value={value} placeholder={fallback} onChange={(event) => onChange(event.target.value)} aria-label={label} />
      : <div className="inline-edit-visual"><RichText value={value || fallback || "—"} /></div>}
  </div>;
}

function InlineDateTimeField({ value, editable, onChange, language, label }: { value?: string; editable: boolean; onChange: (value: string) => void; language: Language; label: string }) {
  return <span className={`inline-edit-field inline-date-field ${editable ? "is-editable" : ""}`}>
    {editable
      ? <input className="inline-native-editor journal-time-input" type="datetime-local" value={toDateTimeInput(value)} onChange={(event) => onChange(event.target.value ? new Date(event.target.value).toISOString() : "")} aria-label={label} />
      : <time className="inline-edit-visual">{formatJournalTime(value, language)}</time>}
  </span>;
}

function InlineSelectField({ value, editable, onChange, label, options, className = "", visual }: { value: string; editable: boolean; onChange: (value: string) => void; label: string; options: readonly string[]; className?: string; visual?: ReactNode }) {
  return <span className={`inline-edit-field inline-select-field ${editable ? "is-editable" : ""} ${className}`.trim()}>
    {editable
      ? <select className="inline-native-editor" value={value} onChange={(event) => onChange(event.target.value)} aria-label={label}>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select>
      : <span className="inline-edit-visual">{visual ?? value}</span>}
  </span>;
}

function InlineMetaEditor({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 360 });
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(420, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
      const below = window.innerHeight - rect.bottom;
      const top = below >= 300 ? rect.bottom + 4 : Math.max(12, rect.top - 304);
      setPosition({ top, left, width });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  return <span className={`inline-meta-control${open ? " open" : ""}`}>
    <button ref={triggerRef} className="inline-meta-trigger" type="button" onClick={() => setOpen((current) => !current)}>{label}</button>
    {open && createPortal(<span className="inline-meta-popover" style={position}>
      <button className="inline-meta-close" type="button" onClick={() => setOpen(false)} aria-label="Save and close">×</button>
      {children}
    </span>, document.body)}
  </span>;
}

type MarkdownRecordDraft = { title: string; tag: string; summary: string; content: string; sourceUrl?: string };

function MarkdownRecordDialog({ kind, record, language, onCommit, onDelete, onClose }: { kind: "DOC" | "BENCH" | "METHOD"; record: MarkdownRecordDraft; language: Language; onCommit: (record: MarkdownRecordDraft) => void; onDelete?: () => void; onClose: () => void }) {
  const [mode, setMode] = useState<"preview" | "markdown">("preview");
  const [draft, setDraft] = useState(record);
  const close = () => { onCommit(draft); onClose(); };
  const preview = () => { onCommit(draft); setMode("preview"); };
  const field = (key: keyof MarkdownRecordDraft, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  return createPortal(<div className="modal-backdrop record-markdown-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section className={`record-detail-modal unified-record-modal ${mode}`} role="dialog" aria-modal="true">
      <header>
        <div className="record-heading"><span className="baseline-kind document-kind">{mode === "markdown" ? <input value={draft.tag} onChange={(event) => field("tag", event.target.value)} aria-label="Tag" /> : draft.tag || kind}</span>{mode === "markdown" ? <textarea rows={1} className="record-title-source" value={draft.title} onChange={(event) => field("title", event.target.value)} aria-label="Title" /> : <h2>{draft.title}</h2>}</div>
        <div className="record-header-actions"><div className="preview-markdown-switch" role="group" aria-label="Document mode"><button type="button" className={mode === "preview" ? "active" : ""} onClick={preview}>Preview</button><button type="button" className={mode === "markdown" ? "active" : ""} onClick={() => setMode("markdown")}>Markdown</button></div><button type="button" className="record-close" onClick={close} aria-label={language === "zh" ? "保存并关闭" : "Save and close"}>×</button></div>
      </header>
      <dl>
        <div><dt>{language === "zh" ? "简介" : "Summary"}</dt><dd>{mode === "markdown" ? <textarea className="record-summary-source" value={draft.summary} onChange={(event) => field("summary", event.target.value)} /> : <RichText value={draft.summary || "—"} />}</dd></div>
        <div className="document-detail-content"><dt>{language === "zh" ? "正文" : "Content"}</dt><dd>{mode === "markdown" ? <textarea className="record-body-source markdown-source-field" value={draft.content} onChange={(event) => field("content", event.target.value)} aria-label={language === "zh" ? "Markdown 正文" : "Markdown content"} spellCheck={false} /> : <RichText value={draft.content || "—"} />}</dd></div>
        {(mode === "markdown" || draft.sourceUrl) && <div><dt>Link</dt><dd>{mode === "markdown" ? <input value={draft.sourceUrl ?? ""} onChange={(event) => field("sourceUrl", event.target.value)} placeholder="https://…" /> : <a href={draft.sourceUrl} target="_blank" rel="noreferrer">{draft.sourceUrl}</a>}</dd></div>}
      </dl>
      <footer><span>{language === "zh" ? "关闭时自动保存 · Markdown / LaTeX / Code" : "Auto-save on close · Markdown / LaTeX / Code"}</span>{onDelete && <button type="button" className="record-delete" onClick={() => { onDelete(); onClose(); }}>{language === "zh" ? "删除卡片" : "Delete card"}</button>}</footer>
    </section>
  </div>, document.body);
}

export function ProjectLogo({ project, className = "project-code" }: { project: Project; className?: string }) {
  const emoji = project.logoMode === "emoji";
  return <span className={`${className} project-logo${emoji ? " emoji-logo" : ""}`} aria-hidden="true">{emoji ? project.logoEmoji || "🧪" : project.code}</span>;
}

export function ProjectHeaderView({ project, language, editable = false, onChange, onStartEdit, onSave, onCancel }: EditableProjectProps & { onStartEdit?: () => void; onSave?: () => void; onCancel?: () => void }) {
  const zh = language === "zh";
  const patch = (values: Partial<Project>) => onChange?.({ ...project, ...values });
  const emojiLogo = project.logoMode === "emoji";
  return <div className={`project-header${editable ? " is-editing" : ""}`}>
    <div className="project-title-row">
      {editable
        ? <div className="project-logo-editor"><select value={project.logoMode ?? "text"} onChange={(event) => patch({ logoMode: event.target.value as Project["logoMode"] })} aria-label={zh ? "Logo 类型" : "Logo type"}><option value="text">{zh ? "文字" : "Text"}</option><option value="emoji">Emoji</option></select>{emojiLogo ? <EmojiPicker value={project.logoEmoji} onChange={(logoEmoji) => patch({ logoEmoji })} label={zh ? "选择项目 Emoji" : "Choose project emoji"} /> : <input className="large-code project-code-input project-logo-input" value={project.code} maxLength={3} onChange={(event) => patch({ code: event.target.value.toUpperCase() })} aria-label={zh ? "项目简称" : "Project code"} />}</div>
        : <ProjectLogo project={project} className="large-code" />}
      <div>
        <div className="crumb">{editable ? <input value={project.domain} onChange={(event) => patch({ domain: event.target.value })} aria-label={zh ? "项目领域" : "Project domain"} /> : project.domain}</div>
        {editable ? <input className="project-name-input" value={project.name} onChange={(event) => patch({ name: event.target.value })} aria-label={zh ? "项目名称" : "Project name"} /> : <h1>{project.name}</h1>}
      </div>
    </div>
    <div className="project-header-actions">
      {editable
        ? <><button onClick={onCancel}>{zh ? "取消" : "Cancel"}</button><button className="primary" onClick={onSave}>{zh ? "保存" : "Save"}</button></>
        : onStartEdit && <button className="project-header-edit" onClick={onStartEdit}>{zh ? "编辑项目信息" : "Edit project"}</button>}
    </div>
  </div>;
}

export function SnapshotView({ project, language, editable = false, onChange }: EditableProjectProps) {
  const zh = language === "zh";
  const patch = (values: Partial<Project>) => onChange?.({ ...project, ...values });
  const field = (key: "question" | "hypothesis" | "conclusion") => <InlineMarkdownField value={project[key]} editable={editable} onChange={(value) => patch({ [key]: value })} label={key} />;
  return <div className={`shared-panel-view snapshot-view${editable ? " editable" : ""}`}>
    <div className="snapshot-brief-table">
      <div className="snapshot-brief-head" aria-hidden="true">
        <span>{zh ? "方法定位 / 论文故事" : "Method positioning / paper story"}</span>
        <span>{zh ? "评测任务" : "Evaluation tasks"}</span>
        <span>{zh ? "最佳预期" : "Best expectation"}</span>
      </div>
      <div className="snapshot-brief-body">
        <div>{field("hypothesis")}</div>
        <div>{field("question")}</div>
        <div>{field("conclusion")}</div>
      </div>
    </div>
  </div>;
}

export function ClaimsView({ project, language, editable = false, onChange, onExperimentSourceClick }: EditableProjectProps & { onExperimentSourceClick?: (tableId: string) => void }) {
  const zh = language === "zh";
  const claims = project.claims ?? [];
  const tables = project.experimentTables ?? [];
  const patch = (index: number, values: Partial<(typeof claims)[number]>) => onChange?.({ ...project, claims: claims.map((claim, row) => row === index ? { ...claim, ...values } : claim) });
  const remove = (index: number) => onChange?.({ ...project, claims: claims.filter((_, row) => row !== index) });
  const add = () => onChange?.({ ...project, claims: [...claims, { id: makeId("C"), text: "", evidenceTableIds: [], tags: [], type: "primary", status: "proposed", scope: "", requiredContrastIds: [], supportingFindingIds: [], contraryFindingIds: [] }] });
  return <div className={`shared-panel-view claims-view${editable ? " editable" : ""}`}>
    {editable && <div className="shared-panel-toolbar"><span>{zh ? "Markdown 模式 · 修改即时保留在草稿" : "Markdown mode · changes stay in the draft"}</span><button onClick={add}>＋ {zh ? "新增 Insight" : "Add insight"}</button></div>}
    <div className="claim-matrix">
      <div className="claim-matrix-head"><span>{zh ? "主张" : "Claim"}</span><span>{zh ? "证据来源" : "Evidence sources"}</span><span>Tag</span></div>
      {claims.map((claim, index) => <div className={`claim-matrix-row${editable ? " is-inline-editing" : ""}`} key={`claim-${index}`}>
        <span><InlineMarkdownField value={claim.text} editable={editable} onChange={(text) => patch(index, { text })} label={zh ? "主张内容" : "Claim text"} />{editable && <button className="inline-delete row-delete" onClick={() => remove(index)}>×</button>}</span>
        <span className="claim-source-cell"><div className="claim-source-chips">{(claim.evidenceTableIds ?? []).map((tableId) => { const table = tables.find((item) => item.id === tableId); return <button type="button" key={tableId} title={table?.title ?? tableId} onClick={() => onExperimentSourceClick?.(tableId)}>{table?.title ?? tableId}</button>; })}{!(claim.evidenceTableIds ?? []).length && <small>—</small>}</div>{editable && <InlineMetaEditor label={zh ? "选择实验表" : "Choose tables"}><strong>{zh ? "证据来源" : "Evidence sources"}</strong><div className="experiment-source-options">{tables.map((table) => <label key={table.id}><input type="checkbox" checked={(claim.evidenceTableIds ?? []).includes(table.id)} onChange={() => patch(index, { evidenceTableIds: (claim.evidenceTableIds ?? []).includes(table.id) ? (claim.evidenceTableIds ?? []).filter((id) => id !== table.id) : [...(claim.evidenceTableIds ?? []), table.id] })} /><span>{table.title}</span></label>)}</div></InlineMetaEditor>}</span>
        <span className="claim-tag-cell"><div className="claim-tag-chips">{(claim.tags ?? []).map((tag) => <i key={tag}>{tag}</i>)}{!(claim.tags ?? []).length && <small>—</small>}</div>{editable && <input className="claim-tags-source" value={(claim.tags ?? []).join(", ")} onChange={(event) => patch(index, { tags: splitIds(event.target.value) })} placeholder={zh ? "逗号分隔 Tag" : "Comma-separated tags"} />}</span>
      </div>)}
      {!claims.length && <div className="claim-empty">{zh ? "暂无研究主张。可直接编辑或让 AI 从项目证据中提取。" : "No claims yet. Add them directly or ask AI to extract them from project evidence."}</div>}
    </div>
  </div>;
}

export function MethodsView({ project, language, editable = false, onChange, onExport }: EditableProjectProps & { onExport?: () => void }) {
  const zh = language === "zh";
  const methods = project.baselines;
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const patch = (index: number, values: Partial<(typeof methods)[number]>) => onChange?.({ ...project, baselines: methods.map((method, row) => row === index ? { ...method, ...values } : method) });
  const remove = (index: number) => onChange?.({ ...project, baselines: methods.filter((_, row) => row !== index) });
  const add = () => { const next = [...methods, { name: zh ? "新方法" : "New method", kind: "internal" as const, tag: "internal", summary: "", content: "", mechanism: "", comparison: "" }]; onChange?.({ ...project, baselines: next }); setSelectedIndex(next.length - 1); };
  const selected = selectedIndex === null ? null : methods[selectedIndex];
  return <div className={`shared-panel-view methods-view${editable ? " editable" : ""}`}>
    {editable && <div className="shared-panel-toolbar"><span>Preview / Markdown</span><button onClick={add}>＋ {zh ? "新增方法" : "Add method"}</button></div>}
    <div className="method-registry-list">
      {methods.map((method, index) => <article className={editable ? "is-inline-editing" : ""} key={`method-${index}`}>
        <header><span className={`baseline-kind ${method.kind}`}>{method.tag || method.kind}</span><button className="baseline-detail-trigger" title={method.summary} onClick={() => setSelectedIndex(index)}>{method.name}</button>{editable ? <button className="inline-delete card-delete" onClick={() => remove(index)}>×</button> : method.sourceUrl && <a href={method.sourceUrl} target="_blank" rel="noreferrer" aria-label={`Open ${method.name} public source`}>↗</a>}</header>
        <RichText value={method.summary || (zh ? "暂无方法介绍" : "No method summary yet")} />
      </article>)}
      {onChange && <button type="button" className="registry-add-card" onClick={add}>＋ <span>{zh ? "新增方法" : "Add method"}</span></button>}
      {!methods.length && <div className="baseline-empty">{zh ? "暂无 Baseline。可直接编辑或让 AI 从项目材料中提取。" : "No baselines yet. Add them directly or ask AI to extract them from project material."}</div>}
    </div>
    {(onExport || editable) && <button className="panel-footer-button" onClick={onExport} disabled={editable} aria-hidden={editable ? "true" : undefined}>↓ {zh ? "导出 Baseline 与证据包" : "Export baseline + evidence pack"} <span>Markdown</span></button>}
    {selected && <MarkdownRecordDialog kind="METHOD" language={language} record={{ title: selected.name, tag: selected.tag || selected.kind, summary: selected.summary, content: selected.content || [`## ${zh ? "方法原理" : "Mechanism"}`, selected.mechanism, `## ${zh ? "对比作用" : "Comparison role"}`, selected.comparison].filter(Boolean).join("\n\n"), sourceUrl: selected.sourceUrl }} onClose={() => setSelectedIndex(null)} onDelete={() => remove(selectedIndex!)} onCommit={(record) => patch(selectedIndex!, { name: record.title, tag: record.tag, kind: record.tag === "ours" || record.tag === "public" ? record.tag : "internal", summary: record.summary, content: record.content, mechanism: record.content, comparison: "", sourceUrl: record.sourceUrl || undefined })} />}
  </div>;
}

export function BenchmarksView({ project, language, editable = false, onChange }: EditableProjectProps) {
  const zh = language === "zh";
  const benchmarks = project.benchmarks ?? [];
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const patch = (index: number, values: Partial<(typeof benchmarks)[number]>) => onChange?.({ ...project, benchmarks: benchmarks.map((benchmark, row) => row === index ? { ...benchmark, ...values } : benchmark) });
  const remove = (index: number) => onChange?.({ ...project, benchmarks: benchmarks.filter((_, row) => row !== index) });
  const add = () => { const next = [...benchmarks, { name: zh ? "新 Benchmark" : "New benchmark", tag: "benchmark", summary: "", content: "" }]; onChange?.({ ...project, benchmarks: next }); setSelectedIndex(next.length - 1); };
  const selected = selectedIndex === null ? null : benchmarks[selectedIndex];
  return <div className={`shared-panel-view benchmarks-view${editable ? " editable" : ""}`}>
    {editable && <div className="shared-panel-toolbar"><span>Preview / Markdown</span><button onClick={add}>＋ {zh ? "新增 Benchmark" : "Add benchmark"}</button></div>}
    <div className="method-registry-list benchmark-registry-list">
      {benchmarks.map((benchmark, index) => <article className={editable ? "is-inline-editing" : ""} key={`benchmark-${index}`}>
        <header><span className="baseline-kind public">{benchmark.tag || "BENCH"}</span><button className="baseline-detail-trigger" title={benchmark.summary} onClick={() => setSelectedIndex(index)}>{benchmark.name}</button>{editable ? <button className="inline-delete card-delete" onClick={() => remove(index)} aria-label={zh ? `删除 ${benchmark.name}` : `Delete ${benchmark.name}`}>×</button> : benchmark.sourceUrl && <a href={benchmark.sourceUrl} target="_blank" rel="noreferrer" aria-label={`Open ${benchmark.name} source`}>↗</a>}</header>
        <RichText value={benchmark.summary || (zh ? "暂无 Benchmark 说明" : "No benchmark description yet")} />
      </article>)}
      {onChange && <button type="button" className="registry-add-card" onClick={add}>＋ <span>{zh ? "新增 Benchmark" : "Add benchmark"}</span></button>}
      {!benchmarks.length && <div className="baseline-empty">{zh ? "暂无 Benchmark。可直接编辑或让 AI 从项目材料中提取。" : "No benchmarks yet. Add one directly or ask AI to extract it from project material."}</div>}
    </div>
    {selected && <MarkdownRecordDialog kind="BENCH" language={language} record={{ title: selected.name, tag: selected.tag || "benchmark", summary: selected.summary, content: selected.content || "", sourceUrl: selected.sourceUrl }} onClose={() => setSelectedIndex(null)} onDelete={() => remove(selectedIndex!)} onCommit={(record) => patch(selectedIndex!, { name: record.title, tag: record.tag, summary: record.summary, content: record.content, sourceUrl: record.sourceUrl || undefined })} />}
  </div>;
}

export function DocumentsView({ project, language, editable = false, onChange }: EditableProjectProps) {
  const zh = language === "zh";
  const documents = project.documents ?? [];
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const patch = (index: number, values: Partial<(typeof documents)[number]>) => onChange?.({ ...project, documents: documents.map((document, row) => row === index ? { ...document, ...values } : document) });
  const remove = (index: number) => onChange?.({ ...project, documents: documents.filter((_, row) => row !== index) });
  const add = () => { const next = [...documents, { title: zh ? "新文档" : "New document", tag: "doc", summary: "", content: "" }]; onChange?.({ ...project, documents: next }); setSelectedIndex(next.length - 1); };
  const selected = selectedIndex === null ? null : documents[selectedIndex];
  return <div className={`shared-panel-view documents-view${editable ? " editable" : ""}`}>
    {editable && <div className="shared-panel-toolbar"><span>Preview / Markdown</span><button onClick={add}>＋ {zh ? "新增文档" : "Add document"}</button></div>}
    <div className="method-registry-list document-registry-list">
      {documents.map((document, index) => <article className={editable ? "is-inline-editing" : ""} key={`document-${index}`}>
        <header><span className="baseline-kind document-kind">{document.tag || "DOC"}</span><button className="baseline-detail-trigger document-detail-trigger" onClick={() => setSelectedIndex(index)}>{document.title}</button>{editable && <button className="inline-delete card-delete" onClick={() => remove(index)} aria-label={zh ? `删除 ${document.title}` : `Delete ${document.title}`}>×</button>}</header>
        <RichText value={document.summary || (zh ? "暂无文档摘要" : "No document summary yet")} />
      </article>)}
      {onChange && <button type="button" className="registry-add-card" onClick={add}>＋ <span>{zh ? "新增文档" : "Add document"}</span></button>}
      {!documents.length && <div className="baseline-empty">{zh ? "暂无 Docs。可直接新增文档，或让 AI 从项目材料中整理。" : "No documents yet. Add one directly or ask AI to organize project material."}</div>}
    </div>
    {selected && <MarkdownRecordDialog kind="DOC" language={language} record={{ title: selected.title, tag: selected.tag || "doc", summary: selected.summary, content: selected.content }} onClose={() => setSelectedIndex(null)} onDelete={() => remove(selectedIndex!)} onCommit={(record) => patch(selectedIndex!, { title: record.title, tag: record.tag, summary: record.summary, content: record.content })} />}
  </div>;
}

export function RelatedWorksView({ project, language, editable = false, onChange }: EditableProjectProps) {
  const zh = language === "zh";
  const works = project.relatedWorks ?? [];
  const patch = (index: number, values: Partial<(typeof works)[number]>) => onChange?.({ ...project, relatedWorks: works.map((work, row) => row === index ? { ...work, ...values } : work) });
  const remove = (index: number) => onChange?.({ ...project, relatedWorks: works.filter((_, row) => row !== index) });
  const add = () => onChange?.({ ...project, relatedWorks: [...works, { name: zh ? "新工作" : "New work", coreIdea: "", relationship: "", resources: "" }] });
  return <div className={`shared-panel-view related-works-view${editable ? " editable" : ""}`}>
    {editable && <div className="shared-panel-toolbar"><span>{zh ? "直接在文献表中修改" : "Edit directly in the literature table"}</span><button onClick={add}>＋ {zh ? "新增工作" : "Add work"}</button></div>}
    <div className="related-works-table">
      <div className="related-works-head"><span>{zh ? "工作" : "Work"}</span><span>{zh ? "核心思路" : "Core idea"}</span><span>{zh ? "与当前项目的关系" : "Relationship"}</span><span>{zh ? "代码 / 权重" : "Code / weights"}</span></div>
      {works.map((work, index) => <div className={`related-works-row${editable ? " is-inline-editing" : ""}`} key={`related-work-${index}`}>
        <div className="related-work-name"><InlineTextField value={work.name} editable={editable} onChange={(name) => patch(index, { name })} label={zh ? "工作名称" : "Work name"} multiline visual={work.sourceUrl ? <a href={work.sourceUrl} target="_blank" rel="noreferrer">{work.name}<span aria-hidden="true">↗</span></a> : <strong>{work.name}</strong>} />{editable && <InlineMetaEditor label={zh ? "编辑链接" : "Edit link"}><label><span>Link</span><input value={work.sourceUrl ?? ""} onChange={(event) => patch(index, { sourceUrl: event.target.value || undefined })} placeholder="https://…" /></label></InlineMetaEditor>}</div>
        <div><InlineMarkdownField value={work.coreIdea} editable={editable} onChange={(coreIdea) => patch(index, { coreIdea })} label={zh ? "核心思路" : "Core idea"} /></div>
        <div><InlineMarkdownField value={work.relationship} editable={editable} onChange={(relationship) => patch(index, { relationship })} label={zh ? "与项目的关系" : "Relationship"} /></div>
        <div><InlineMarkdownField value={work.resources} editable={editable} onChange={(resources) => patch(index, { resources })} label={zh ? "代码或权重" : "Code or weights"} /></div>
        {editable && <button className="inline-delete row-delete" onClick={() => remove(index)} aria-label={zh ? `删除 ${work.name}` : `Delete ${work.name}`}>×</button>}
      </div>)}
      {!works.length && <div className="related-works-empty">{zh ? "暂无 Related Work。这里用于记录值得讨论、但尚未承诺复现的方法。" : "No related work yet. Record relevant methods here without implying reproduction."}</div>}
    </div>
  </div>;
}

export function FindingsView({ project, language, editable = false, onChange, onEvidenceClick, onAsk }: EditableProjectProps & { onEvidenceClick?: (id: string) => void; onAsk?: () => void }) {
  const zh = language === "zh";
  const findings = project.findings;
  const patch = (index: number, values: Partial<(typeof findings)[number]>) => onChange?.({ ...project, findings: findings.map((finding, row) => row === index ? { ...finding, ...values } : finding) });
  const add = () => onChange?.({ ...project, findings: [...findings, { id: makeId("F"), text: "", confidence: "Low", evidence: "" }] });
  return <div className={`shared-panel-view findings-view${editable ? " editable" : ""}`}>
    {editable && <div className="shared-panel-toolbar"><span>{zh ? "在结论卡片原位修改" : "Edit in the original finding cards"}</span><button onClick={add}>＋ {zh ? "新增结论" : "Add finding"}</button></div>}
    <div className="finding-list">{findings.map((finding, index) => <article className={editable ? "is-inline-editing" : ""} key={`finding-${index}`}>
      <div className="finding-id"><InlineTextField value={finding.id} editable={editable} onChange={(id) => patch(index, { id })} label="Finding ID" visual={<span>{finding.id}</span>} /><InlineSelectField value={finding.confidence} editable={editable} onChange={(confidence) => patch(index, { confidence: confidence as typeof finding.confidence })} label={zh ? "置信度" : "Confidence"} options={["High", "Medium", "Low"]} className={finding.confidence.toLowerCase()} />{editable && <button className="inline-delete card-delete" onClick={() => onChange?.({ ...project, findings: findings.filter((_, row) => row !== index) })}>×</button>}</div>
      <InlineMarkdownField value={finding.text} editable={editable} onChange={(text) => patch(index, { text })} label={zh ? "结论内容" : "Finding text"} />
      <InlineTextField className="finding-evidence-slot" value={finding.evidence} editable={editable} onChange={(evidence) => patch(index, { evidence })} label={zh ? "证据 ID" : "Evidence IDs"} visual={<button onClick={() => !editable && onEvidenceClick?.(finding.evidence.split(" ")[0])}><span>↳</span>{finding.evidence}</button>} />
    </article>)}</div>
    {(onAsk || editable) && <button className="panel-footer-button" onClick={onAsk} disabled={editable} aria-hidden={editable ? "true" : undefined}>{zh ? "向全部结论提问" : "Ask across all findings"} · {project.stats.findings} <span>→</span></button>}
  </div>;
}

const toDateTimeInput = (value = "") => {
  if (!value || Number.isNaN(Date.parse(value))) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

const formatJournalTime = (value: string | undefined, language: Language) => value && !Number.isNaN(Date.parse(value))
  ? new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : undefined, { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value))
  : language === "zh" ? "未设置时间" : "No timestamp";

type JournalCardItem = {
  id?: string;
  title: string;
  detail: string;
  createdAt: string;
  done?: boolean;
};

type JournalCardListProps = {
  kind: "remark" | "todo";
  items: JournalCardItem[];
  language: Language;
  editable: boolean;
  onAdd: () => void;
  onDelete: (index: number) => void;
  onTitleChange: (index: number, value: string) => void;
  onDetailChange: (index: number, value: string) => void;
  onCreatedAtChange: (index: number, value: string) => void;
  onToggleDone?: (index: number) => void;
};

/** One renderer for both halves of Journal. Remark and Todo differ only in
 * their marker/completion action; their text fields and event path are shared. */
function JournalCardList({ kind, items, language, editable, onAdd, onDelete, onTitleChange, onDetailChange, onCreatedAtChange, onToggleDone }: JournalCardListProps) {
  const zh = language === "zh";
  const isTodo = kind === "todo";
  const noun = isTodo ? "Todo" : "Remark";
  return <div className={`shared-panel-view ${isTodo ? "actions-view" : "remarks-view"}${editable ? " editable" : ""}`}>
    {editable && <div className="shared-panel-toolbar"><span>{zh ? "首次保存时间会保持不变" : "The first-saved timestamp remains stable"}</span><button onClick={onAdd}>＋ {zh ? `新增 ${noun}` : `Add ${noun.toLowerCase()}`}</button></div>}
    <div className={`journal-card-grid ${isTodo ? "todo-card-grid" : "remark-card-grid"}`}>
      {items.map((item, index) => <article className={`journal-card ${isTodo ? "todo-card" : "remark-card"}${item.done ? " is-done" : ""}${editable ? " editable" : ""}`} key={item.id || `${kind}-${index}`}>
        <header>
          <InlineDateTimeField value={item.createdAt} editable={editable} onChange={(createdAt) => onCreatedAtChange(index, createdAt)} language={language} label={`${noun} ${zh ? "时间" : "time"}`} />
          {isTodo
            ? <button className={`todo-check ${item.done ? "checked" : ""}`} onClick={() => onToggleDone?.(index)} aria-label={item.done ? (zh ? "标记为未完成" : "Mark incomplete") : (zh ? "标记为完成" : "Mark complete")}>{item.done ? "✓" : ""}</button>
            : <span>REM</span>}
          {editable && <button className="inline-delete journal-delete" onClick={() => onDelete(index)} aria-label={`${zh ? "删除" : "Delete"} ${noun}`}>×</button>}
        </header>
        <strong><InlineTextField value={item.title} fallback={zh ? `未命名 ${noun}` : `Untitled ${noun.toLowerCase()}`} editable={editable} onChange={(title) => onTitleChange(index, title)} label={`${noun} ${zh ? "标题" : "title"}`} multiline /></strong>
        {item.detail
          ? <details><summary>{zh ? "展开详情" : "Show detail"}</summary><InlineMarkdownField value={item.detail} editable={editable} onChange={(detail) => onDetailChange(index, detail)} label={`${noun} ${zh ? "详情" : "detail"}`} /></details>
          : editable && <details className="journal-detail-editor"><summary>{zh ? "＋ 详情" : "+ Detail"}</summary><InlineMarkdownField value="" fallback={zh ? "详细解释（可选）" : "Detail (optional)"} editable onChange={(detail) => onDetailChange(index, detail)} label={`${noun} ${zh ? "详情" : "detail"}`} /></details>}
      </article>)}
      {!items.length && <div className="journal-empty">{isTodo
        ? (zh ? "暂无 Todo。记录下一步需要验证的任务。" : "No todo yet. Record the next task to validate.")
        : (zh ? "暂无 Remark。记录一个观察、判断或科研决定。" : "No remarks yet. Record an observation, judgment, or research decision.")}</div>}
    </div>
  </div>;
}

export function RemarksView({ project, language, editable = false, onChange }: EditableProjectProps) {
  const remarks = project.remarks ?? [];
  const patch = (index: number, values: Partial<(typeof remarks)[number]>) => onChange?.({ ...project, remarks: remarks.map((remark, row) => row === index ? { ...remark, ...values } : remark) });
  const add = () => onChange?.({ ...project, remarks: [...remarks, { id: makeId("REM"), title: "", detail: "", createdAt: "" }] });
  return <JournalCardList kind="remark" items={remarks.map((remark) => ({ ...remark }))} language={language} editable={editable} onAdd={add} onDelete={(index) => onChange?.({ ...project, remarks: remarks.filter((_, row) => row !== index) })} onTitleChange={(index, title) => patch(index, { title })} onDetailChange={(index, detail) => patch(index, { detail })} onCreatedAtChange={(index, createdAt) => patch(index, { createdAt })} />;
}

export function ActionsView({ project, language, editable = false, onChange }: EditableProjectProps) {
  const zh = language === "zh";
  const actions = project.actions;
  const patch = (index: number, values: Partial<(typeof actions)[number]>) => onChange?.({ ...project, actions: actions.map((action, row) => row === index ? { ...action, ...values } : action) });
  const add = () => onChange?.({ ...project, actions: [...actions, { id: makeId("TODO"), title: "", detail: "", createdAt: "", text: "", owner: zh ? "我" : "You", due: "", category: "experiment", status: "todo" }] });
  return <JournalCardList kind="todo" items={actions.map((action) => ({ id: action.id, title: action.title ?? action.text, detail: action.detail ?? "", createdAt: action.createdAt ?? "", done: action.status === "done" }))} language={language} editable={editable} onAdd={add} onDelete={(index) => onChange?.({ ...project, actions: actions.filter((_, row) => row !== index) })} onTitleChange={(index, title) => patch(index, { title, text: title })} onDetailChange={(index, detail) => patch(index, { detail })} onCreatedAtChange={(index, createdAt) => patch(index, { createdAt })} onToggleDone={(index) => patch(index, { status: actions[index].status === "done" ? "todo" : "done" })} />;
}

export function JournalWorkspace({ project, language, clock, remarkEditor, todoEditor, editingPanel, editingMode, onProjectChange, onPreview, onEditRemark, onEditTodo }: {
  project: Project;
  language: Language;
  clock: string;
  remarkEditor?: ReactNode;
  todoEditor?: ReactNode;
  editingPanel?: "remarks" | "actions";
  editingMode?: "ai" | "manual";
  onProjectChange: (project: Project) => void;
  onPreview: () => void;
  onEditRemark: (mode: "ai" | "manual") => void;
  onEditTodo: (mode: "ai" | "manual") => void;
}) {
  const zh = language === "zh";
  const [view, setView] = useState<"cards" | "timeline">("cards");
  const [openId, setOpenId] = useState<string | null>(null);
  const [timelineTransform, setTimelineTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [timelinePanning, setTimelinePanning] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);
  const timelineViewportRef = useRef<HTMLDivElement>(null);
  const timelinePanRef = useRef<{ pointerId: number; x: number; y: number; originX: number; originY: number } | null>(null);
  useEffect(() => {
    const close = (event: PointerEvent) => { if (detailRef.current && !detailRef.current.contains(event.target as Node)) setOpenId(null); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  const events = [
    ...(project.remarks ?? []).map((item) => ({ id: item.id, uid: `remark:${item.id}`, kind: "remark" as const, title: item.title, detail: item.detail, createdAt: item.createdAt })),
    ...project.actions.map((item, index) => ({ id: item.id ?? `TODO-${index}`, uid: `todo:${item.id ?? index}`, kind: "todo" as const, title: item.title ?? item.text, detail: item.detail ?? "", createdAt: item.createdAt ?? "", done: item.status === "done" })),
  ].sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0));
  useLayoutEffect(() => {
    window.dispatchEvent(new Event("research-layout-change"));
  }, [openId, project.actions, project.remarks, timelineTransform, view]);
  const active = events.find((event) => event.uid === openId);
  const resetTimelineView = () => setTimelineTransform({ x: 0, y: 0, scale: 1 });
  const setTimelineZoom = (scale: number) => {
    const nextScale = Math.min(2.5, Math.max(.45, scale));
    const viewport = timelineViewportRef.current;
    setTimelineTransform((current) => {
      const ratio = nextScale / current.scale;
      const centerX = (viewport?.clientWidth ?? 0) / 2;
      const centerY = (viewport?.clientHeight ?? 0) / 2;
      return { scale: nextScale, x: centerX - (centerX - current.x) * ratio, y: centerY - (centerY - current.y) * ratio };
    });
  };
  const beginTimelinePan = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button, .journal-timeline-detail")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    timelinePanRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, originX: timelineTransform.x, originY: timelineTransform.y };
    setTimelinePanning(true);
  };
  const moveTimeline = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = timelinePanRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    setTimelineTransform((current) => ({ ...current, x: pan.originX + event.clientX - pan.x, y: pan.originY + event.clientY - pan.y }));
  };
  const endTimelinePan = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (timelinePanRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    timelinePanRef.current = null;
    setTimelinePanning(false);
  };
  const zoomTimelineAtPointer = (event: ReactWheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const anchorX = event.clientX - rect.left;
    const anchorY = event.clientY - rect.top;
    setTimelineTransform((current) => {
      const nextScale = Math.min(2.5, Math.max(.45, current.scale * (event.deltaY < 0 ? 1.1 : .9)));
      const ratio = nextScale / current.scale;
      return { scale: nextScale, x: anchorX - (anchorX - current.x) * ratio, y: anchorY - (anchorY - current.y) * ratio };
    });
  };
  const controls = (panel: "remarks" | "actions", edit: (mode: "ai" | "manual") => void) => <div className="journal-edit-actions"><div className="preview-markdown-switch panel-mode-switch three-mode-switch" role="group" aria-label={`${panel} mode`}><button className={editingPanel === panel && editingMode === "ai" ? "active" : ""} onClick={() => edit("ai")}>✦ AI</button><button className={editingPanel !== panel ? "active" : ""} onClick={onPreview}>Preview</button><button className={editingPanel === panel && editingMode === "manual" ? "active" : ""} onClick={() => edit("manual")}>Markdown</button></div></div>;
  return <div className="journal-workspace">
    <div className="journal-clock"><span>{clock || "--:--:--"}</span><div><button className={view === "cards" ? "active" : ""} onClick={() => setView("cards")}>{zh ? "卡片" : "Cards"}</button><button className={view === "timeline" ? "active" : ""} onClick={() => setView("timeline")}>{zh ? "时间轴" : "Timeline"}</button></div></div>
    {view === "cards" ? <div className="journal-columns">
      <section><header><h3>Remark</h3>{controls("remarks", onEditRemark)}</header>{editingPanel === "remarks" && editingMode === "ai" ? <><RemarksView project={project} language={language} />{remarkEditor}</> : (remarkEditor ?? <RemarksView project={project} language={language} />)}</section>
      <section><header><h3>Todo</h3>{controls("actions", onEditTodo)}</header>{editingPanel === "actions" && editingMode === "ai" ? <><ActionsView project={project} language={language} onChange={onProjectChange} />{todoEditor}</> : (todoEditor ?? <ActionsView project={project} language={language} onChange={onProjectChange} />)}</section>
    </div> : <div className="journal-timeline-shell">
      <div className="journal-timeline-tools"><span>{zh ? "拖动画布 · 滚轮缩放" : "Drag canvas · wheel to zoom"}</span><button onClick={() => setTimelineZoom(timelineTransform.scale / 1.15)} aria-label={zh ? "缩小时间轴" : "Zoom out timeline"}>−</button><output>{Math.round(timelineTransform.scale * 100)}%</output><button onClick={() => setTimelineZoom(timelineTransform.scale * 1.15)} aria-label={zh ? "放大时间轴" : "Zoom in timeline"}>＋</button><button onClick={resetTimelineView}>{zh ? "复位" : "Reset"}</button></div>
      <div ref={timelineViewportRef} className={`journal-timeline${timelinePanning ? " is-panning" : ""}`} onPointerDown={beginTimelinePan} onPointerMove={moveTimeline} onPointerUp={endTimelinePan} onPointerCancel={endTimelinePan} onWheel={zoomTimelineAtPointer}>
        <div className="journal-timeline-stage" style={{ width: `${Math.max(720, events.length * 190)}px`, gridTemplateColumns: `repeat(${Math.max(1, events.length)}, minmax(140px, 1fr))`, transform: `translate(${timelineTransform.x}px, ${timelineTransform.y}px) scale(${timelineTransform.scale})` }}>
          <div className="journal-axis" />
          {events.map((event, index) => <button className={`journal-timeline-node ${event.kind}${"done" in event && event.done ? " is-done" : ""}`} style={{ gridColumn: index + 1, gridRow: event.kind === "remark" ? 1 : 3 }} key={event.uid} onClick={(clickEvent) => { clickEvent.stopPropagation(); setOpenId(event.uid); }}><time>{formatJournalTime(event.createdAt, language)}</time><strong>{event.title}</strong></button>)}
          {!events.length && <span className="journal-timeline-empty">{zh ? "暂无时间记录" : "No journal events yet"}</span>}
          {active && <div className="journal-timeline-detail" ref={detailRef}><button onClick={() => setOpenId(null)} aria-label={zh ? "关闭详情" : "Close detail"}>×</button><span>{active.kind.toUpperCase()} · {formatJournalTime(active.createdAt, language)}</span><h4>{active.title}</h4>{active.detail ? <RichText value={active.detail} /> : <p>{zh ? "没有补充说明。" : "No additional detail."}</p>}</div>}
        </div>
      </div>
    </div>}
  </div>;
}
