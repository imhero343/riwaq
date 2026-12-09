import type { NodeTranslationMap } from "@/db/schema";

export interface FlatTreeNode {
  id: number;
  parentId: number | null;
  slug: string;
  name: string;
  nodeType: string;
  description: string | null;
  translations?: NodeTranslationMap | null;
  sortOrder: number;
}

export interface TreeNodeWithMeta<TExtra = Record<string, never>>
  extends FlatTreeNode {
  depth: number;
  children: Array<TreeNodeWithMeta<TExtra>>;
  directBookIds: number[];
  totalUniqueBookIds: number[];
  extra?: TExtra;
}

export const NODE_TYPE_PRESETS = [
  "حوزة / منهج",
  "مستوى",
  "مرحلة",
  "سنة دراسية",
  "فصل دراسي",
  "مسار تخصصي",
  "قسم",
] as const;

export function buildHierarchyTree(
  flatNodes: FlatTreeNode[],
  nodeBookLinks: Array<{ nodeId: number; bookId: number }>
): TreeNodeWithMeta[] {
  const directBooksByNode = new Map<number, number[]>();
  for (const link of nodeBookLinks) {
    const arr = directBooksByNode.get(link.nodeId) ?? [];
    arr.push(link.bookId);
    directBooksByNode.set(link.nodeId, arr);
  }

  const childrenMap = new Map<number | null, FlatTreeNode[]>();
  for (const n of flatNodes) {
    const key = n.parentId ?? null;
    const arr = childrenMap.get(key) ?? [];
    arr.push(n);
    childrenMap.set(key, arr);
  }

  for (const arr of childrenMap.values()) {
    arr.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  }

  function build(parentId: number | null, depth: number): TreeNodeWithMeta[] {
    const siblings = childrenMap.get(parentId) ?? [];
    return siblings.map((node) => {
      const children = build(node.id, depth + 1);
      const directBookIds = directBooksByNode.get(node.id) ?? [];
      const uniqueSet = new Set<number>(directBookIds);
      for (const child of children) {
        for (const bid of child.totalUniqueBookIds) {
          uniqueSet.add(bid);
        }
      }
      return {
        ...node,
        depth,
        children,
        directBookIds,
        totalUniqueBookIds: Array.from(uniqueSet),
      };
    });
  }

  return build(null, 0);
}

export function getNodeAncestors(
  flatNodes: FlatTreeNode[],
  targetNodeId: number
): FlatTreeNode[] {
  const byId = new Map(flatNodes.map((n) => [n.id, n]));
  const chain: FlatTreeNode[] = [];
  const visited = new Set<number>();
  let curr = byId.get(targetNodeId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    chain.unshift(curr);
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  return chain;
}

export function getDescendantNodeIds(
  flatNodes: FlatTreeNode[],
  rootNodeId: number
): number[] {
  const byParent = new Map<number, number[]>();
  for (const n of flatNodes) {
    if (n.parentId !== null) {
      const arr = byParent.get(n.parentId) ?? [];
      arr.push(n.id);
      byParent.set(n.parentId, arr);
    }
  }
  const result: number[] = [];
  const queue = [rootNodeId];
  const seen = new Set<number>();
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (seen.has(curr)) continue;
    seen.add(curr);
    result.push(curr);
    for (const childId of byParent.get(curr) ?? []) {
      queue.push(childId);
    }
  }
  return result;
}

export interface FlattenedSelectOption {
  id: number;
  slug: string;
  name: string;
  nodeType: string;
  depth: number;
  pathLabel: string;
  indentedLabel: string;
}

export function flattenTreeForSelect(
  tree: TreeNodeWithMeta[]
): FlattenedSelectOption[] {
  const out: FlattenedSelectOption[] = [];
  function walk(nodes: TreeNodeWithMeta[], ancestors: string[]) {
    for (const n of nodes) {
      const pathParts = [...ancestors, n.name];
      out.push({
        id: n.id,
        slug: n.slug,
        name: n.name,
        nodeType: n.nodeType,
        depth: n.depth,
        pathLabel: pathParts.join(" › "),
        indentedLabel: `${"— ".repeat(n.depth)}${n.name} (${n.nodeType})`,
      });
      walk(n.children, pathParts);
    }
  }
  walk(tree, []);
  return out;
}
