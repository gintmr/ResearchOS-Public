export type ExperimentDropEdge = "left" | "right" | "bottom";

export type ExperimentBelowMap = Record<string, string>;

const childrenFor = (order: string[], below: ExperimentBelowMap) => {
  const children = new Map<string, string>();
  order.forEach((id) => {
    const parent = below[id];
    if (parent && parent !== id && order.includes(parent) && !children.has(parent)) children.set(parent, id);
  });
  return children;
};

export const sanitizeExperimentBelowMap = (value: unknown, order: string[]): ExperimentBelowMap => {
  if (!value || typeof value !== "object") return {};
  const candidate = value as Record<string, unknown>;
  const valid = new Set(order);
  const next: ExperimentBelowMap = {};
  const occupiedParents = new Set<string>();

  order.forEach((id) => {
    const parent = candidate[id];
    if (typeof parent !== "string" || parent === id || !valid.has(parent) || occupiedParents.has(parent)) return;
    const visited = new Set([id]);
    let cursor: string | undefined = parent;
    while (cursor) {
      if (visited.has(cursor)) return;
      visited.add(cursor);
      cursor = next[cursor];
    }
    next[id] = parent;
    occupiedParents.add(parent);
  });
  return next;
};

export const buildExperimentTableStacks = (order: string[], visibleIds: string[], below: ExperimentBelowMap): string[][] => {
  const visible = new Set(visibleIds);
  const visibleOrder = order.filter((id) => visible.has(id));
  const normalizedBelow = sanitizeExperimentBelowMap(below, order);
  const children = childrenFor(order, normalizedBelow);
  const hasVisibleParent = new Set(
    visibleOrder.filter((id) => {
      const parent = normalizedBelow[id];
      return Boolean(parent && visible.has(parent));
    }),
  );
  const visited = new Set<string>();
  const stacks: string[][] = [];

  const appendStack = (root: string) => {
    const stack: string[] = [];
    let cursor: string | undefined = root;
    while (cursor && visible.has(cursor) && !visited.has(cursor)) {
      stack.push(cursor);
      visited.add(cursor);
      const child = children.get(cursor);
      cursor = child && visible.has(child) ? child : undefined;
    }
    if (stack.length) stacks.push(stack);
  };

  visibleOrder.filter((id) => !hasVisibleParent.has(id)).forEach(appendStack);
  visibleOrder.filter((id) => !visited.has(id)).forEach(appendStack);
  return stacks;
};

const chainFrom = (order: string[], below: ExperimentBelowMap, root: string) => {
  const children = childrenFor(order, below);
  const chain: string[] = [];
  const visited = new Set<string>();
  let cursor: string | undefined = root;
  while (cursor && !visited.has(cursor)) {
    chain.push(cursor);
    visited.add(cursor);
    cursor = children.get(cursor);
  }
  return chain;
};

export const moveExperimentTable = (
  order: string[],
  belowValue: ExperimentBelowMap,
  sourceId: string,
  targetId: string,
  edge: ExperimentDropEdge,
) => {
  const below = sanitizeExperimentBelowMap(belowValue, order);
  if (sourceId === targetId || !order.includes(sourceId) || !order.includes(targetId)) return { order, below };

  const sourceChain = chainFrom(order, below, sourceId);
  if (sourceChain.includes(targetId)) return { order, below };
  const sourceSet = new Set(sourceChain);
  const oldTargetChild = chainFrom(order, below, targetId)[1];
  delete below[sourceId];

  const remaining = order.filter((id) => !sourceSet.has(id));
  if (edge === "bottom") {
    if (oldTargetChild && !sourceSet.has(oldTargetChild)) below[oldTargetChild] = sourceChain[sourceChain.length - 1];
    below[sourceId] = targetId;
    const targetIndex = remaining.indexOf(targetId);
    remaining.splice(targetIndex + 1, 0, ...sourceChain);
    return { order: remaining, below: sanitizeExperimentBelowMap(below, remaining) };
  }

  let targetRoot = targetId;
  while (below[targetRoot]) targetRoot = below[targetRoot];
  const targetChain = chainFrom(remaining, below, targetRoot);
  const insertionAnchor = edge === "left" ? targetRoot : targetChain[targetChain.length - 1];
  const insertionIndex = remaining.indexOf(insertionAnchor) + (edge === "right" ? 1 : 0);
  remaining.splice(insertionIndex, 0, ...sourceChain);
  return { order: remaining, below: sanitizeExperimentBelowMap(below, remaining) };
};
