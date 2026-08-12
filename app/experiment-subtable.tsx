"use client";

import { useState, type ReactNode } from "react";
import type { ExperimentTableGroup, FlexibleColumn, Project } from "./research";
import { RichText } from "./rich-text";

const textUnits = (value: string) => Array.from(value).reduce((total, character) => total + (/^[\x00-\xff]$/.test(character) ? 1 : 2), 0);
function ExperimentTextEditor({ value, editable, onChange, label, className = "", visual }: { value: string; editable: boolean; onChange: (value: string) => void; label: string; className?: string; visual?: ReactNode }) {
  return <span className={`experiment-stable-field ${editable ? "is-editable" : ""} ${className}`.trim()}>
    {editable
      ? <textarea rows={1} className="experiment-native-editor experiment-native-text" value={value} onChange={(event) => onChange(event.target.value)} aria-label={label} />
      : <span className="experiment-stable-visual">{(visual ?? value) || "—"}</span>}
  </span>;
}

function ExperimentMarkdownEditor({ value, editable, onChange, label, visual }: { value: string; editable: boolean; onChange: (value: string) => void; label: string; visual?: ReactNode }) {
  return <div className={`experiment-stable-field experiment-stable-markdown experiment-markdown-cell ${editable ? "is-editable" : ""}`}>
    {editable
      ? <textarea className="experiment-native-editor experiment-native-markdown markdown-source-field" value={value} onChange={(event) => onChange(event.target.value)} aria-label={label} />
      : <div className="experiment-stable-visual">{visual ?? <RichText value={value || "—"} />}</div>}
  </div>;
}

export const experimentColumnWidth = (table: ExperimentTableGroup, column: FlexibleColumn) => {
  const longest = Math.max(textUnits(column.label), ...table.rows.map((row) => textUnits(row.cells[column.id] ?? "")));
  const semanticMinimum = /method|model/i.test(column.id) ? 132 : /repeat|seed|scope|readout|status/i.test(column.id) ? 106 : 82;
  const semanticMaximum = /note|description|purpose|config/i.test(column.id) ? 310 : /method|model|repeat|scope/i.test(column.id) ? 245 : 196;
  return Math.max(semanticMinimum, Math.min(semanticMaximum, Math.ceil(longest * 6.2 + 28)));
};

type ExperimentRow = ExperimentTableGroup["rows"][number];
type ColumnSort = { columnId: string; direction: "asc" | "desc" };
type AxisDrag = { kind: "column" | "row"; id: string };
type AxisDrop = AxisDrag & { after: boolean };

export function moveExperimentItem<T extends { id: string }>(items: T[], sourceId: string, targetId: string, after: boolean) {
  if (sourceId === targetId) return items;
  const sourceIndex = items.findIndex((item) => item.id === sourceId);
  if (sourceIndex < 0 || !items.some((item) => item.id === targetId)) return items;
  const next = [...items];
  const [source] = next.splice(sourceIndex, 1);
  const targetIndex = next.findIndex((item) => item.id === targetId);
  next.splice(targetIndex + (after ? 1 : 0), 0, source);
  return next;
}

export function renameExperimentTableGroup(tables: ExperimentTableGroup[], currentGroup: string, nextGroup: string) {
  const source = currentGroup.trim();
  const target = nextGroup.trim();
  if (source === target) return tables;
  return tables.map((table) => (table.group ?? "").trim() === source ? { ...table, group: target } : table);
}

function ExperimentGroupNameEditor({ value, options, placeholder, label, listId, className = "", onCommit }: { value: string; options: string[]; placeholder: string; label: string; listId: string; className?: string; onCommit: (value: string) => void }) {
  const commit = (input: HTMLInputElement) => {
    const next = input.value.trim();
    if (next !== value.trim()) onCommit(next);
  };
  return <>
    <input className={className} list={listId} defaultValue={value} placeholder={placeholder} aria-label={label} title={label} onBlur={(event) => commit(event.currentTarget)} onKeyDown={(event) => {
      if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
      if (event.key === "Escape") { event.currentTarget.value = value; event.currentTarget.blur(); }
    }} />
    <datalist id={listId}>{options.map((option) => <option key={option} value={option} />)}</datalist>
  </>;
}

export function ExperimentTableTabs({ tables, activeId, visibleIds = [], language, onToggle, onRenameGroup, children }: { tables: ExperimentTableGroup[]; activeId?: string; visibleIds: string[]; language: "en" | "zh"; onToggle: (tableId: string) => void; onRenameGroup?: (currentGroup: string, nextGroup: string) => void; children?: ReactNode }) {
  const groups = Array.from(tables.reduce((result, table) => {
    const group = (table.group ?? "").trim();
    result.set(group, [...(result.get(group) ?? []), table]);
    return result;
  }, new Map<string, ExperimentTableGroup[]>()).entries());
  const groupOptions = groups.map(([group]) => group).filter(Boolean);
  return <div className="experiment-workspace-toolbar">
    <div className="experiment-table-tabs" role="group" aria-label={language === "zh" ? "选择需要显示的实验子表" : "Choose experiment tables to display"}>{groups.map(([group, groupedTables], groupIndex) => <div className="experiment-table-tab-group" key={group || "__ungrouped__"}><strong className={onRenameGroup ? "editable" : undefined}>{onRenameGroup ? <ExperimentGroupNameEditor value={group} options={groupOptions} placeholder={language === "zh" ? "未分组" : "Ungrouped"} label={language === "zh" ? `重命名分组 ${group || "未分组"}` : `Rename group ${group || "Ungrouped"}`} listId={`experiment-tab-groups-${groupIndex}`} className="experiment-group-name-input" onCommit={(nextGroup) => onRenameGroup(group, nextGroup)} /> : group || (language === "zh" ? "未分组" : "Ungrouped")}</strong><div>{groupedTables.map((table) => {
      const visible = visibleIds.includes(table.id);
      return <button aria-pressed={visible} className={`${visible ? "active" : ""}${table.id === activeId ? " focused" : ""}`} key={`experiment-tab-${table.id}`} onClick={() => onToggle(table.id)}><i aria-hidden="true">{visible ? "✓" : ""}</i><span>{table.title}</span><b>{table.rows.length}</b></button>;
    })}</div></div>)}</div>
    {children}
  </div>;
}

type Props = {
  table: ExperimentTableGroup;
  rows?: ExperimentRow[];
  baselines: Project["baselines"];
  language: "en" | "zh";
  emptyQuery?: string;
  editable?: boolean;
  canDeleteTable?: boolean;
  onChange?: (table: ExperimentTableGroup) => void;
  onDeleteTable?: () => void;
  onExport?: () => void;
  onMethodClick?: (method: Project["baselines"][number]) => void;
  onRecordClick?: (row: ExperimentRow) => void;
  sort?: ColumnSort;
  onSort?: (columnId: string) => void;
  collapsedColumnIds?: string[];
  collapsedRowIds?: string[];
  onToggleColumn?: (columnId: string) => void;
  onToggleRow?: (rowId: string) => void;
  fill?: boolean;
  canvasControls?: ReactNode;
  groupOptions?: string[];
};

export function ExperimentSubtable({ table, rows = table.rows, baselines, language, emptyQuery = "", editable = false, canDeleteTable = false, onChange, onDeleteTable, onExport, onMethodClick, onRecordClick, sort, onSort, collapsedColumnIds = [], collapsedRowIds = [], onToggleColumn, onToggleRow, fill = false, canvasControls, groupOptions = [] }: Props) {
  const zh = language === "zh";
  const [axisDrag, setAxisDrag] = useState<AxisDrag | null>(null);
  const [axisDrop, setAxisDrop] = useState<AxisDrop | null>(null);
  const columnWidths = table.columns.map((column) => experimentColumnWidth(table, column));
  const tableWidth = columnWidths.reduce((total, width) => total + width, 0);
  const collapsedColumns = new Set(collapsedColumnIds);
  const collapsedRows = new Set(collapsedRowIds);
  const openWidth = table.columns.reduce((total, column, index) => total + (collapsedColumns.has(column.id) ? 0 : columnWidths[index]), 0) || 1;
  const collapsedWidth = collapsedColumnIds.length * 12;
  const firstOpenColumnId = table.columns.find((column) => !collapsedColumns.has(column.id))?.id;
  const patch = (values: Partial<ExperimentTableGroup>) => onChange?.({ ...table, ...values });
  const removeColumn = (column: FlexibleColumn) => patch({
    columns: table.columns.filter((item) => item.id !== column.id),
    rows: table.rows.map((row) => ({ ...row, cells: Object.fromEntries(Object.entries(row.cells).filter(([key]) => key !== column.id)) })),
  });
  const patchRow = (rowId: string, columnId: string, value: string) => patch({
    rows: table.rows.map((row) => row.id === rowId ? { ...row, cells: { ...row.cells, [columnId]: value } } : row),
  });

  return <section className={`experiment-subtable${editable ? " editable" : ""}${fill ? " fill" : ""}`} aria-label={table.title} style={{ width: fill ? "100%" : `${tableWidth + 2}px`, maxWidth: "100%" }}>
    <header className="experiment-subtable-head">
      <div className="experiment-subtable-heading-copy">
        <span className={`experiment-subtable-group${editable ? " editable" : ""}`}>{editable ? <ExperimentGroupNameEditor value={table.group ?? ""} options={groupOptions} placeholder={zh ? "未分组" : "Ungrouped"} label={zh ? `设置 ${table.title} 的分组` : `Set group for ${table.title}`} listId={`experiment-table-groups-${table.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`} className="experiment-table-group-input" onCommit={(group) => patch({ group })} /> : (table.group ?? "").trim() || (zh ? "未分组" : "Ungrouped")}</span>
        <h3><ExperimentTextEditor value={table.title} editable={editable} onChange={(title) => patch({ title })} label={zh ? "子表名称" : "Table title"} /></h3>
        {(editable || table.description) && <div className="experiment-subtable-description"><ExperimentMarkdownEditor value={table.description} editable={editable} onChange={(description) => patch({ description })} label={zh ? "实验表简介" : "Experiment table description"} /></div>}
      </div>
      <div>
        {canvasControls}
        <b>{rows.length}/{table.rows.length}</b>
        <button onClick={onExport} disabled={editable} aria-hidden={editable ? "true" : undefined}>↓ CSV</button>
        {editable && <button className="experiment-delete-table" disabled={!canDeleteTable} onClick={onDeleteTable} title={canDeleteTable ? (zh ? "删除此子表" : "Delete table") : (zh ? "至少保留一张子表" : "Keep at least one table")}>×</button>}
      </div>
    </header>
    <div className="table-wrap">
      <table className="flexible-experiment-table compact-data-table" style={{ width: fill ? "100%" : `${tableWidth}px`, minWidth: fill ? 0 : `${tableWidth}px` }}>
        <colgroup>{table.columns.map((column, index) => <col className={collapsedColumns.has(column.id) ? "experiment-collapsed-col" : undefined} key={column.id} style={{ width: collapsedColumns.has(column.id) ? "12px" : fill ? `calc((100% - ${collapsedWidth}px) * ${columnWidths[index] / openWidth})` : `${columnWidths[index]}px` }} />)}</colgroup>
        <thead><tr>{table.columns.map((column, columnIndex) => {
          const direction = sort?.columnId === column.id ? sort.direction : undefined;
          const columnCollapsed = collapsedColumns.has(column.id);
          const drop = axisDrop?.kind === "column" && axisDrop.id === column.id ? ` experiment-axis-drop-${axisDrop.after ? "after" : "before"}` : "";
          return <th aria-sort={columnCollapsed ? undefined : direction ? (direction === "asc" ? "ascending" : "descending") : "none"} className={`${[editable ? "experiment-editable-heading" : "", columnCollapsed ? "experiment-column-collapsed" : ""].filter(Boolean).join(" ")}${drop}`} key={column.id} onDragOver={(event) => { if (!editable || axisDrag?.kind !== "column" || axisDrag.id === column.id) return; event.preventDefault(); setAxisDrop({ kind: "column", id: column.id, after: event.clientX > event.currentTarget.getBoundingClientRect().left + event.currentTarget.clientWidth / 2 }); }} onDrop={(event) => { if (!editable || axisDrag?.kind !== "column") return; event.preventDefault(); patch({ columns: moveExperimentItem(table.columns, axisDrag.id, column.id, axisDrop?.id === column.id ? axisDrop.after : false) }); setAxisDrag(null); setAxisDrop(null); }}>{columnCollapsed ? <button className="experiment-column-expand" onClick={() => onToggleColumn?.(column.id)} aria-label={`${zh ? "展开列" : "Expand column"} ${column.label}`} title={`${zh ? "展开列" : "Expand column"} ${column.label}`} /> : <div className="experiment-column-heading">{editable ? <textarea rows={1} className="experiment-column-label-editor" value={column.label} aria-label={`${zh ? "列名" : "Column"} ${columnIndex + 1}`} onChange={(event) => patch({ columns: table.columns.map((item) => item.id === column.id ? { ...item, label: event.target.value } : item) })} /> : <button className={`experiment-column-sort${direction ? " active" : ""}`} onClick={() => onSort?.(column.id)} aria-label={`${zh ? "排序" : "Sort by"} ${column.label}`}>{column.label}<span aria-hidden="true">{direction === "asc" ? "↑" : direction === "desc" ? "↓" : "↕"}</span></button>}{editable && <><button className="experiment-column-drag-handle" draggable data-passive onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; setAxisDrag({ kind: "column", id: column.id }); }} onDragEnd={() => { setAxisDrag(null); setAxisDrop(null); }} aria-label={`${zh ? "拖拽列" : "Drag column"} ${column.label}`}>⠿</button><button className="experiment-delete-column" onClick={() => removeColumn(column)} aria-label={`${zh ? "删除列" : "Delete column"} ${column.label}`}>×</button></>}<button className="experiment-column-collapse" onClick={() => onToggleColumn?.(column.id)} aria-label={`${zh ? "收起列" : "Collapse column"} ${column.label}`} title={zh ? "收起此列" : "Collapse column"}>−</button></div>}</th>;
        })}</tr></thead>
        <tbody>{rows.map((row) => collapsedRows.has(row.id) ? <tr className="experiment-row-collapsed" key={row.id}><td colSpan={table.columns.length}><button onClick={() => onToggleRow?.(row.id)} aria-label={`${zh ? "展开行" : "Expand row"} ${row.id}`} title={`${zh ? "展开行" : "Expand row"} ${row.id}`}><span>{row.id}</span></button></td></tr> : <tr className={axisDrop?.kind === "row" && axisDrop.id === row.id ? `experiment-axis-drop-${axisDrop.after ? "after" : "before"}` : undefined} key={row.id} onDragOver={(event) => { if (!editable || axisDrag?.kind !== "row" || axisDrag.id === row.id) return; event.preventDefault(); setAxisDrop({ kind: "row", id: row.id, after: event.clientY > event.currentTarget.getBoundingClientRect().top + event.currentTarget.clientHeight / 2 }); }} onDrop={(event) => { if (!editable || axisDrag?.kind !== "row") return; event.preventDefault(); patch({ rows: moveExperimentItem(table.rows, axisDrag.id, row.id, axisDrop?.id === row.id ? axisDrop.after : false) }); setAxisDrag(null); setAxisDrop(null); }}>{table.columns.map((column, columnIndex) => {
          const value = row.cells[column.id] ?? "";
          const columnCollapsed = collapsedColumns.has(column.id);
          const isMethod = /method|model/i.test(column.id);
          const method = isMethod ? baselines.find((item) => item.name === value) : undefined;
          const isRecordId = /(^|_)(run|attempt|record|id)($|_)/i.test(column.id);
          const isMetric = /bacc|mae|error|drop|auprc|auc|score|accuracy|epoch|metric|value/i.test(column.id);
          const isRepeat = /repeat|seed|scope|readout|target/i.test(column.id);
          const lastColumn = columnIndex === table.columns.length - 1;
          const methodContent = method && <><RichText value={value} inline /><span role="tooltip"><b>{method.summary}</b><small>{method.mechanism}</small><i>Comparison: {method.comparison}</i></span></>;
          const visual = method
            ? onMethodClick
              ? <button className="method-name" title={method.summary} aria-label={`${method.name}: ${method.summary}`} onClick={() => !editable && onMethodClick(method)}>{methodContent}</button>
              : <span className="method-name" title={method.summary} aria-label={`${method.name}: ${method.summary}`}>{methodContent}</span>
            : isRecordId && value ? <button className="run-id" onClick={() => !editable && onRecordClick?.(row)}><RichText value={value} inline /></button> : <RichText value={value} />;
          return columnCollapsed ? <td className="experiment-column-collapsed" key={column.id}><button className="experiment-column-expand" onClick={() => onToggleColumn?.(column.id)} aria-label={`${zh ? "展开列" : "Expand column"} ${column.label}`} /></td> : <td className={[method ? "method-cell" : "", isMetric ? "metric-cell" : "", isRepeat ? "protocol-cell" : "", editable ? "experiment-editable-cell" : "", editable && lastColumn ? "has-row-action" : "", column.id === firstOpenColumnId ? "has-row-collapse" : "", editable && column.id === firstOpenColumnId ? "has-row-drag" : ""].filter(Boolean).join(" ")} key={column.id}>{column.id === firstOpenColumnId && <>{editable && <button className="experiment-row-drag-handle" draggable data-passive onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; setAxisDrag({ kind: "row", id: row.id }); }} onDragEnd={() => { setAxisDrag(null); setAxisDrop(null); }} aria-label={`${zh ? "拖拽行" : "Drag row"} ${row.id}`}>⠿</button>}<button className="experiment-row-collapse" onClick={() => onToggleRow?.(row.id)} aria-label={`${zh ? "收起行" : "Collapse row"} ${row.id}`} title={zh ? "收起此行" : "Collapse row"}>−</button></>}<ExperimentMarkdownEditor value={value} editable={editable} onChange={(nextValue) => patchRow(row.id, column.id, nextValue)} label={`${column.label} · ${row.id}`} visual={visual} />{editable && lastColumn && <button className="experiment-delete-row" onClick={() => patch({ rows: table.rows.filter((item) => item.id !== row.id) })} aria-label={`${zh ? "删除记录" : "Delete record"} ${row.id}`}>×</button>}</td>;
        })}</tr>)}</tbody>
      </table>
      {rows.length === 0 && <div className="empty-table">{zh ? `“${emptyQuery}” 没有匹配记录` : `No records match “${emptyQuery}”`}</div>}
    </div>
  </section>;
}
