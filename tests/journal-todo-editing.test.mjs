import assert from "node:assert/strict";
import test from "node:test";
import { ensureProjectV2 } from "../app/research.ts";

const projectWithTodoTitle = (title) => ({
  id: "journal-editing-repro",
  code: "JR",
  name: "Journal editing repro",
  domain: "",
  question: "",
  hypothesis: "",
  conclusion: "",
  blocker: "",
  nextAction: "",
  bestMetric: "",
  bestLabel: "",
  progress: 0,
  stats: { runs: 0, findings: 0, coverage: 0, debt: 0 },
  metrics: [],
  seeds: [],
  ablations: [],
  findings: [],
  remarks: [],
  actions: [{
    id: "TODO-001",
    title,
    text: title,
    detail: "",
    createdAt: "",
    owner: "You",
    due: "",
    status: "todo",
  }],
  baselines: [],
  combinations: [],
  runs: [],
});

test("keeps in-progress Todo spaces and line breaks during normalization", () => {
  for (const title of ["first line ", "first line\n", "first line\nsecond line"]) {
    const project = ensureProjectV2(projectWithTodoTitle(title));
    assert.equal(project.actions[0].title, title);
  }
});
