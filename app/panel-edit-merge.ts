import type { Project } from "./research";

const incrementalCollectionFields = new Set<keyof Project>([
  "claims", "metrics", "metricDefinitions", "metricObservations", "seeds", "ablations", "baselines", "benchmarks",
  "relatedWorks", "documents", "contrasts", "combinations", "experimentSpecs", "runAttempts", "runStages", "findings", "remarks", "actions",
]);

const identityFields = ["id", "name", "title", "label", "text"] as const;

function sameItem(current: unknown, incoming: unknown) {
  if (!current || !incoming || typeof current !== "object" || typeof incoming !== "object") return current === incoming;
  const left = current as Record<string, unknown>;
  const right = incoming as Record<string, unknown>;
  return identityFields.some((field) => {
    const a = typeof left[field] === "string" ? left[field].trim().toLowerCase() : "";
    const b = typeof right[field] === "string" ? right[field].trim().toLowerCase() : "";
    return Boolean(a && b && a === b);
  });
}

function mergeCollection(current: unknown[], incoming: unknown[]) {
  const merged = structuredClone(current);
  incoming.forEach((item) => {
    const index = merged.findIndex((existing) => sameItem(existing, item));
    if (index < 0) merged.push(structuredClone(item));
    else if (merged[index] && item && typeof merged[index] === "object" && typeof item === "object") merged[index] = { ...(merged[index] as object), ...(item as object) };
    else merged[index] = structuredClone(item);
  });
  return merged;
}

/** AI collection patches are additive: omitted records survive; matching records update in place. */
export function mergeAiPanelPatch(project: Project, patch: Partial<Project>) {
  const merged = { ...patch } as Record<string, unknown>;
  Object.entries(patch).forEach(([field, value]) => {
    const projectField = field as keyof Project;
    if (!incrementalCollectionFields.has(projectField) || !Array.isArray(value)) return;
    const current = project[projectField];
    merged[field] = mergeCollection(Array.isArray(current) ? current : [], value);
  });
  return merged as Partial<Project>;
}
