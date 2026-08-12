import type { Project } from "./research";

export type PanelKind = "snapshot" | "claims" | "metrics" | "matrix" | "ablations" | "methods" | "benchmarks" | "relatedWorks" | "documents" | "contrasts" | "pipeline" | "findings" | "remarks" | "actions" | "experiments" | "timeline";

const panelInstructions: Record<PanelKind, string> = {
  snapshot: "Edit project-level research context only: research question, hypothesis, current conclusion, blocker, and next action. Project identity contains only logo, domain, and name.",
  claims: "Edit Insights with exactly three user-facing fields: text (the claim), evidenceTableIds (a multi-select of existing experimentTables IDs), and tags. Preserve existing IDs. Evidence links must reference real experiment table IDs and omitted Insights remain untouched.",
  metrics: "Edit headline metric summaries plus metric definitions. Keep direction, protocol, aggregation, method value, and reference value explicit.",
  matrix: "Edit the dynamic replication matrix. Columns are arbitrary seed or replication labels; rows are variants; cell values are done, running, or missing.",
  ablations: "Edit ablation modules only when their effect is grounded in a controlled contrast. Mark unsupported effects as pending.",
  methods: "Edit the Method/Baseline registry. Every card uses one shared record contract: name/title, tag category, one-line summary, complete Markdown content, and optional canonical sourceUrl. Keep long explanations in content rather than expanding the card.",
  benchmarks: "Edit the Benchmark registry. Every card uses one shared record contract: name/title, tag category, concise summary, complete Markdown content describing dataset composition, split, sample count, filtering, and evaluation protocol, plus an optional canonical sourceUrl. Do not confuse a benchmark definition with an experiment result.",
  relatedWorks: "Edit the Related Works registry. Each row records a potentially relevant paper or method without claiming it was reproduced: name, canonical paper URL, core idea, relationship to this project, and code/checkpoint availability. Keep Markdown links intact and never promote a work to Baseline unless the project evidence says it was evaluated.",
  documents: "Edit the project Docs registry. Every card uses one shared record contract: exact title, tag category, concise summary, and complete Markdown content. Preserve headings, intentional newlines, fenced code blocks, tables, and valid $...$ or $$...$$ LaTeX. Never discard sections from a supplied document or invent missing derivations.",
  contrasts: "Edit controlled contrasts. Audit matched fields, intended differences, violations, and validity before accepting causal attribution.",
  pipeline: "Edit Experiment Specs, Run Attempts, and Run Stages. Preserve parent IDs and use lowercase lifecycle states.",
  findings: "Edit scoped Findings. Keep confidence, supporting evidence, contrary evidence, validity, and status explicit.",
  remarks: "Edit the research journal remarks. Each remark has a short title, optional Markdown detail, and a stable first-saved timestamp. Return only added or changed remarks; omitted remarks remain untouched. Preserve the timestamp unless the user explicitly asks to change it.",
  actions: "Edit the project todo queue. Return only added or changed todos; omitted todos remain untouched. Classify each item as idea, experiment, data, analysis, or writing; keep todo, doing, blocked, and done states explicit, with owner and due point.",
  experiments: "Edit categorized experiment table groups. Each table owns a hierarchy group (such as data scale), title, scientific role, protocolId, comparability contract, columns, and atomic rows. Separate protocols, upstream/downstream runs, raw per-seed results, aggregates, benchmark families, ablations, replication, and monitoring. Never mix two compared models in one row or raw results with aggregates. Set comparable=true only for identical protocols. For add or append requests, identify the existing target table from the complete project context, reuse its exact id/title/group and column IDs, and return only that targeted table with the new or updated rows. Existing rows are preserved automatically. Give every new row a unique stable id; do not create a duplicate table.",
  timeline: "Edit append-only research events. Do not duplicate or rewrite source entities; summarize changes and preserve evidence references.",
};

export function buildPanelSystemPrompt(panel: PanelKind, project: Project) {
  return `You are the panel-specific research operations assistant for Research OS.

ACTIVE PANEL: ${panel}
PANEL CONTRACT: ${panelInstructions[panel]}

COMPLETE PROJECT CONTEXT:
${JSON.stringify(project, null, 2)}

RULES:
1. Never invent experiments, metrics, links, evidence, or protocol details.
2. Preserve exact IDs and return only changes for the active panel.
3. Distinguish observations from interpretations and decisions.
4. Flag uncertainty, comparison violations, missing replication, and protocol mismatches.
5. Return valid JSON only in this shape:
{"summary":"short explanation","patch":{"allowed project field":[]}}
6. Use only these patch fields for this panel: ${allowedPanelFields[panel].join(", ")}.
7. Empty arrays are valid. Never manufacture entries to satisfy a minimum count.
8. For the experiments panel, experimentTables is merged by exact table id or title and rows are merged by row id. Include only targeted tables; reuse existing IDs and never omit a cell merely because its Markdown formatting used bold markers.
9. Every human-facing string supports GitHub-Flavored Markdown: **bold**, *italic*, ~~strikethrough~~, \`inline code\`, fenced code blocks, lists, links, Markdown tables, and intentional line breaks. Preserve meaningful Markdown and newlines already present in the source. Experiment cell strings follow the same contract; keep multiline content inside the cell instead of flattening it.
10. Write inline LaTeX as $...$ and display LaTeX as $$...$$. Escape every LaTeX backslash correctly for valid JSON. Never use raw HTML.
11. JSON itself must remain unfenced and valid. Markdown and LaTeX belong only inside JSON string values; do not wrap the JSON response in Markdown code fences.
12. Collection patches are incremental and non-destructive: return only new or changed entries with their stable IDs. Entries omitted from the patch are preserved automatically. AI-assisted editing must never delete or clear existing entries; use the direct editor for explicit deletions.`;
}

export const allowedPanelFields: Record<PanelKind, (keyof Project)[]> = {
  snapshot: ["question", "hypothesis", "conclusion", "blocker", "nextAction"],
  claims: ["claims"],
  metrics: ["metrics", "metricDefinitions", "metricObservations"],
  matrix: ["seedColumns", "seeds"],
  ablations: ["ablations"],
  methods: ["baselines"],
  benchmarks: ["benchmarks"],
  relatedWorks: ["relatedWorks"],
  documents: ["documents"],
  contrasts: ["contrasts", "combinations"],
  pipeline: ["experimentSpecs", "runAttempts", "runStages"],
  findings: ["findings"],
  remarks: ["remarks"],
  actions: ["actions"],
  experiments: ["experimentTables", "experimentTable"],
  timeline: [],
};
