type ExperimentRowLike = { cells: Record<string, string> };

const missingValuePattern = /^(?:|—|–|-|n\/?a|na|null|none|pending|not applicable|不适用|未安排|缺失)$/i;

export function stripMarkdownForSort(value: string) {
  let text = String(value ?? "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\$\$([\s\S]*?)\$\$/g, "$1")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/\\(?:text|mathrm|mathbf|mathit)\{([^{}]*)\}/g, "$1")
    .replace(/\\([%#$&_{}])/g, "$1")
    .replace(/(\*\*|__|~~)(.*?)\1/g, "$2")
    .trim();

  if ((text.startsWith("*") && text.endsWith("*")) || (text.startsWith("_") && text.endsWith("_"))) {
    text = text.slice(1, -1).trim();
  }
  return text.replace(/<[^>]*>/g, "").trim();
}

export function numericExperimentValue(value: string) {
  const text = stripMarkdownForSort(value).replace(/,/g, "").replace(/−/g, "-").trim();
  if (missingValuePattern.test(text)) return null;
  const number = "([+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?)";
  const match = text.match(new RegExp(`^(?:seed\\s*|约\\s*|≈\\s*|~\\s*)?${number}(?:\\s*(?:%|×|x|倍))?(?:\\s*(?:±|\\\\pm)\\s*${number}(?:\\s*%)?)?$`, "i"));
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function sortExperimentRows<T extends ExperimentRowLike>(rows: T[], columnId: string, direction: "asc" | "desc") {
  const keyed = rows.map((row, index) => {
    const raw = row.cells[columnId] ?? "";
    const text = stripMarkdownForSort(raw);
    return { row, index, text, missing: missingValuePattern.test(text), number: numericExperimentValue(raw) };
  });
  const present = keyed.filter((item) => !item.missing);
  const numericColumn = present.length > 0 && present.every((item) => item.number !== null);

  keyed.sort((left, right) => {
    if (left.missing !== right.missing) return left.missing ? 1 : -1;
    let comparison = 0;
    if (numericColumn && left.number !== null && right.number !== null) comparison = left.number - right.number;
    else comparison = left.text.localeCompare(right.text, undefined, { numeric: true, sensitivity: "base" });
    if (comparison === 0) return left.index - right.index;
    return direction === "desc" ? -comparison : comparison;
  });

  return keyed.map((item) => item.row);
}
