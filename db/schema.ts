import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
};

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  domain: text("domain").notNull(),
  status: text("status").notNull().default("active"),
  researchQuestion: text("research_question").notNull().default(""),
  coreIdea: text("core_idea").notNull().default(""),
  currentConclusion: text("current_conclusion").notNull().default(""),
  metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>(),
  ...timestamps,
});

export const projectDocuments = sqliteTable("project_documents", {
  id: text("id").primaryKey(),
  content: text("content", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const projectDeletions = sqliteTable("project_deletions", {
  id: text("id").primaryKey(),
  deletedAt: text("deleted_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const researchTodos = sqliteTable("research_todos", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  text: text("text").notNull(),
  category: text("category").notNull().default("experiment"),
  status: text("status").notNull().default("todo"),
  owner: text("owner").notNull().default("You"),
  dueAt: text("due_at"),
  ...timestamps,
}, (table) => [index("idx_research_todos_project_status").on(table.projectId, table.status)]);

export const workstreams = sqliteTable("workstreams", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  name: text("name").notNull(),
  objective: text("objective").notNull().default(""),
  status: text("status").notNull().default("active"),
  ...timestamps,
});

export const researchClaims = sqliteTable("research_claims", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  workstreamId: text("workstream_id").references(() => workstreams.id),
  statement: text("statement").notNull(),
  claimType: text("claim_type").notNull().default("primary"),
  status: text("status").notNull().default("proposed"),
  scope: text("scope", { mode: "json" }).$type<Record<string, unknown>>(),
  ...timestamps,
});

export const methods = sqliteTable("methods", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  canonicalName: text("canonical_name").notNull(),
  aliases: text("aliases", { mode: "json" }).$type<string[]>().notNull().default([]),
  kind: text("kind").notNull().default("internal"),
  summary: text("summary").notNull().default(""),
  sourceUrl: text("source_url"),
  components: text("components", { mode: "json" }).$type<Record<string, unknown>>(),
  ...timestamps,
});

export const methodVariants = sqliteTable("method_variants", {
  id: text("id").primaryKey(),
  methodId: text("method_id").notNull().references(() => methods.id),
  parentVariantId: text("parent_variant_id"),
  name: text("name").notNull(),
  aliases: text("aliases", { mode: "json" }).$type<string[]>().notNull().default([]),
  resolvedConfig: text("resolved_config", { mode: "json" }).$type<Record<string, unknown>>(),
  ...timestamps,
});

export const datasets = sqliteTable("datasets", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  name: text("name").notNull(),
  version: text("version"),
  splitHashes: text("split_hashes", { mode: "json" }).$type<Record<string, string>>(),
  sampleCounts: text("sample_counts", { mode: "json" }).$type<Record<string, number>>(),
  lineage: text("lineage", { mode: "json" }).$type<unknown[]>(),
  leakageChecks: text("leakage_checks", { mode: "json" }).$type<unknown[]>(),
  ...timestamps,
});

export const benchmarks = sqliteTable("benchmarks", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  name: text("name").notNull(),
  protocol: text("protocol", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  evaluationSet: text("evaluation_set", { mode: "json" }).$type<string[]>(),
  protocolVersion: text("protocol_version").notNull().default("v1"),
  ...timestamps,
});

export const metricDefinitions = sqliteTable("metric_definitions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  label: text("label").notNull(),
  direction: text("direction").notNull(),
  unit: text("unit"),
  formula: text("formula"),
  aggregation: text("aggregation").notNull().default("project-defined"),
  missingValuePolicy: text("missing_value_policy"),
  protocolVersion: text("protocol_version").notNull().default("v1"),
  ...timestamps,
});

export const controlledContrasts = sqliteTable("controlled_contrasts", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  claimId: text("claim_id").references(() => researchClaims.id),
  treatmentVariantId: text("treatment_variant_id").references(() => methodVariants.id),
  controlVariantId: text("control_variant_id").references(() => methodVariants.id),
  question: text("question").notNull(),
  matchedFields: text("matched_fields", { mode: "json" }).$type<string[]>().notNull().default([]),
  intendedDifferences: text("intended_differences", { mode: "json" }).$type<string[]>().notNull().default([]),
  violations: text("violations", { mode: "json" }).$type<unknown[]>().notNull().default([]),
  validity: text("validity").notNull().default("pending"),
  ...timestamps,
});

export const experimentSpecs = sqliteTable("experiment_specs_v2", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  name: text("name").notNull(),
  claimIds: text("claim_ids", { mode: "json" }).$type<string[]>().notNull().default([]),
  contrastIds: text("contrast_ids", { mode: "json" }).$type<string[]>().notNull().default([]),
  stagePlan: text("stage_plan", { mode: "json" }).$type<string[]>().notNull().default([]),
  resolvedConfig: text("resolved_config", { mode: "json" }).$type<Record<string, unknown>>(),
  status: text("status").notNull().default("planned"),
  ...timestamps,
});

export const runAttempts = sqliteTable("run_attempts_v2", {
  id: text("id").primaryKey(),
  specId: text("spec_id").notNull().references(() => experimentSpecs.id),
  seed: integer("seed"),
  status: text("status").notNull().default("planned"),
  environment: text("environment", { mode: "json" }).$type<Record<string, unknown>>(),
  resolvedConfig: text("resolved_config", { mode: "json" }).$type<Record<string, unknown>>(),
  startedAt: text("started_at"),
  finishedAt: text("finished_at"),
  ...timestamps,
});

export const runStages = sqliteTable("run_stages", {
  id: text("id").primaryKey(),
  attemptId: text("attempt_id").notNull().references(() => runAttempts.id),
  name: text("name").notNull(),
  status: text("status").notNull().default("planned"),
  checkpoint: text("checkpoint"),
  resolvedConfig: text("resolved_config", { mode: "json" }).$type<Record<string, unknown>>(),
  startedAt: text("started_at"),
  finishedAt: text("finished_at"),
  ...timestamps,
});

export const metricObservations = sqliteTable("metric_observations", {
  id: text("id").primaryKey(),
  stageId: text("stage_id").notNull().references(() => runStages.id),
  metricId: text("metric_id").notNull().references(() => metricDefinitions.id),
  benchmarkId: text("benchmark_id").notNull().references(() => benchmarks.id),
  split: text("split").notNull(),
  value: real("value").notNull(),
  sampleCount: integer("sample_count"),
  checkpointStep: integer("checkpoint_step"),
  ci95: text("ci95", { mode: "json" }).$type<[number, number]>(),
  ...timestamps,
});

export const replicationPlans = sqliteTable("replication_plans", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  scope: text("scope").notNull(),
  requiredSeeds: text("required_seeds", { mode: "json" }).$type<number[]>().notNull().default([]),
  aggregation: text("aggregation").notNull().default("mean_std"),
  confidenceInterval: text("confidence_interval"),
  selectionRule: text("selection_rule"),
  ...timestamps,
});

export const validationIssues = sqliteTable("validation_issues", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  code: text("code").notNull(),
  severity: text("severity").notNull(),
  message: text("message").notNull(),
  status: text("status").notNull().default("open"),
  ...timestamps,
});

export const incidents = sqliteTable("incidents", {
  id: text("id").primaryKey(),
  attemptId: text("attempt_id").references(() => runAttempts.id),
  stageId: text("stage_id").references(() => runStages.id),
  category: text("category").notNull(),
  symptom: text("symptom").notNull(),
  rootCause: text("root_cause"),
  resolution: text("resolution"),
  scientificImpact: text("scientific_impact").notNull().default("none"),
  status: text("status").notNull().default("open"),
  ...timestamps,
});

export const protocolDeviations = sqliteTable("protocol_deviations", {
  id: text("id").primaryKey(),
  stageId: text("stage_id").notNull().references(() => runStages.id),
  field: text("field").notNull(),
  plannedValue: text("planned_value", { mode: "json" }).$type<unknown>(),
  actualValue: text("actual_value", { mode: "json" }).$type<unknown>(),
  scientificImpact: text("scientific_impact").notNull(),
  ...timestamps,
});

export const paperMappings = sqliteTable("paper_mappings", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  claimId: text("claim_id").notNull().references(() => researchClaims.id),
  target: text("target").notNull(),
  resultSet: text("result_set", { mode: "json" }).$type<string[]>().notNull().default([]),
  status: text("status").notNull().default("draft"),
  missingEvidence: text("missing_evidence", { mode: "json" }).$type<string[]>().notNull().default([]),
  ...timestamps,
});

export const experiments = sqliteTable("experiments", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  parentExperimentId: text("parent_experiment_id"),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  hypothesis: text("hypothesis").notNull().default(""),
  status: text("status").notNull().default("planned"),
  config: text("config", { mode: "json" }).$type<Record<string, unknown>>(),
  ...timestamps,
});

export const runs = sqliteTable("runs", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  experimentId: text("experiment_id").notNull().references(() => experiments.id),
  status: text("status").notNull(),
  seed: integer("seed"),
  gitCommit: text("git_commit"),
  datasetVersion: text("dataset_version"),
  command: text("command"),
  config: text("config", { mode: "json" }).$type<Record<string, unknown>>(),
  source: text("source").notNull().default("manual"),
  startedAt: text("started_at"),
  finishedAt: text("finished_at"),
  ...timestamps,
});

export const metrics = sqliteTable("metrics", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull().references(() => runs.id),
  name: text("name").notNull(),
  value: real("value").notNull(),
  split: text("split"),
  step: integer("step"),
  unit: text("unit"),
  direction: text("direction").notNull().default("maximize"),
  ...timestamps,
});

export const artifacts = sqliteTable("artifacts", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  runId: text("run_id").references(() => runs.id),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  objectKey: text("object_key").notNull(),
  contentHash: text("content_hash").notNull(),
  mimeType: text("mime_type"),
  sizeBytes: integer("size_bytes"),
  ...timestamps,
});

export const findings = sqliteTable("findings", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  statement: text("statement").notNull(),
  confidence: text("confidence").notNull().default("draft"),
  status: text("status").notNull().default("active"),
  createdBy: text("created_by").notNull().default("human"),
  supersedesId: text("supersedes_id"),
  ...timestamps,
});

export const evidenceLinks = sqliteTable("evidence_links", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  subjectType: text("subject_type").notNull(),
  subjectId: text("subject_id").notNull(),
  evidenceType: text("evidence_type").notNull(),
  evidenceId: text("evidence_id").notNull(),
  relation: text("relation").notNull().default("supports"),
  note: text("note"),
  ...timestamps,
});

export const insights = sqliteTable("insights", {
  id: text("id").primaryKey(),
  projectId: text("project_id").references(() => projects.id),
  statement: text("statement").notNull(),
  scope: text("scope").notNull().default("project"),
  confidence: text("confidence").notNull().default("draft"),
  status: text("status").notNull().default("draft"),
  ...timestamps,
});

export const decisions = sqliteTable("decisions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  statement: text("statement").notNull(),
  rationale: text("rationale").notNull().default(""),
  status: text("status").notNull().default("active"),
  decidedAt: text("decided_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  ...timestamps,
});

export const changeProposals = sqliteTable("change_proposals", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  sourceArtifactId: text("source_artifact_id").references(() => artifacts.id),
  status: text("status").notNull().default("draft"),
  parserVersion: text("parser_version"),
  model: text("model"),
  proposedChanges: text("proposed_changes", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  warnings: text("warnings", { mode: "json" }).$type<unknown[]>(),
  reviewedBy: text("reviewed_by"),
  reviewedAt: text("reviewed_at"),
  ...timestamps,
});

export const timelineEvents = sqliteTable("timeline_events", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id),
  actor: text("actor").notNull(),
  eventType: text("event_type").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  summary: text("summary").notNull(),
  before: text("before", { mode: "json" }).$type<Record<string, unknown>>(),
  after: text("after", { mode: "json" }).$type<Record<string, unknown>>(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});
