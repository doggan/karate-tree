import { lineageOf, type Link } from "./data";

export type Side = "teachers" | "students";

export interface TreeNode {
  /** The path from the central person, since one person can appear on several branches. */
  key: string;
  link: Link;
  /** How many teachers (or students) can be opened from here. */
  count: number;
  open: boolean;
  children: TreeNode[];
}

/** Adding a whole generation stops here: the largest full tree on the chart has over 6,000 entries. */
export const MAX_NODES = 400;

/** One side of the tree, with only the branches in `open` expanded. */
export function buildSide(id: string, side: Side, open: ReadonlySet<string>): TreeNode[] {
  const grow = (from: string, path: string[], parentKey: string): TreeNode[] =>
    lineageOf(from)[side].map((link) => {
      const key = `${parentKey}/${link.person.id}`;
      // The dataset has no loops today. This keeps a future one from recursing forever.
      const count = path.includes(link.person.id) ? 0 : lineageOf(link.person.id)[side].length;
      const isOpen = count > 0 && open.has(key);
      return {
        key,
        link,
        count,
        open: isOpen,
        children: isOpen ? grow(link.person.id, [...path, link.person.id], key) : [],
      };
    });
  return grow(id, [id], side);
}

export function flatten(nodes: TreeNode[]): TreeNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}

/** Closing a branch also closes everything beyond it. */
export function toggle(open: ReadonlySet<string>, key: string): Set<string> {
  if (!open.has(key)) return new Set([...open, key]);
  return new Set([...open].filter((k) => k !== key && !k.startsWith(`${key}/`)));
}

export type NextGeneration = { status: "ready"; open: Set<string> } | { status: "complete" } | { status: "too-many" };

/** Opens every closed branch on one side by one step. */
export function nextGeneration(nodes: TreeNode[], open: ReadonlySet<string>): NextGeneration {
  const visible = flatten(nodes);
  const closed = visible.filter((n) => n.count > 0 && !n.open);
  if (closed.length === 0) return { status: "complete" };
  if (visible.length + closed.reduce((sum, n) => sum + n.count, 0) > MAX_NODES) return { status: "too-many" };
  return { status: "ready", open: new Set([...open, ...closed.map((n) => n.key)]) };
}
