import { TagNode } from './article-meta-types';

/** Build a tree from a flat list of TagNode by attaching children to parents */
export function buildTree(nodes: TagNode[]): TagNode[] {
  const nodeMap = new Map<string, TagNode & { children: TagNode[] }>();
  const roots: (TagNode & { children: TagNode[] })[] = [];

  // First pass: create all nodes with empty children arrays
  nodes.forEach(node => {
    nodeMap.set(node.id, { ...node, children: [] });
  });

  // Second pass: attach children to parents
  nodes.forEach(node => {
    const nodeWithChildren = nodeMap.get(node.id)!;
    if (node.parentId === null) {
      roots.push(nodeWithChildren);
    } else {
      const parent = nodeMap.get(node.parentId);
      if (parent) {
        parent.children.push(nodeWithChildren);
      }
    }
  });

  return roots;
}

/** Get all direct children of a node */
export function getChildren(nodes: TagNode[], parentId: string | null): TagNode[] {
  return nodes.filter(node => node.parentId === parentId);
}

/** Get all leaf nodes (nodes with no children) */
export function getLeafNodes(nodes: TagNode[]): TagNode[] {
  const parentIds = new Set(nodes.map(n => n.id));
  return nodes.filter(node => !nodes.some(n => n.parentId === node.id));
}

/** Get all ancestor IDs of a node (from root to parent) */
export function getAncestors(nodes: TagNode[], nodeId: string): TagNode[] {
  const ancestors: TagNode[] = [];
  const node = nodes.find(n => n.id === nodeId);
  if (!node) return ancestors;

  let current = node;
  while (current.parentId !== null) {
    const parent = nodes.find(n => n.id === current.parentId);
    if (!parent) break;
    ancestors.unshift(parent);
    current = parent;
  }

  return ancestors;
}

/** Get all descendant IDs of a node (recursively) */
export function getDescendantIds(nodes: TagNode[], nodeId: string): string[] {
  const descendants: string[] = [];
  const children = getChildren(nodes, nodeId);
  children.forEach(child => {
    descendants.push(child.id);
    descendants.push(...getDescendantIds(nodes, child.id));
  });
  return descendants;
}

/** Get all descendant nodes of a node (recursively) */
export function getDescendants(nodes: TagNode[], nodeId: string): TagNode[] {
  const descendantIds = getDescendantIds(nodes, nodeId);
  return nodes.filter(n => descendantIds.includes(n.id));
}

/** Check if a node is a leaf node (has no children) */
export function isLeafNode(nodes: TagNode[], nodeId: string): boolean {
  return !nodes.some(n => n.parentId === nodeId);
}

/** Get the depth of a node in the tree (root = 0) */
export function getNodeDepth(nodes: TagNode[], nodeId: string): number {
  let depth = 0;
  const node = nodes.find(n => n.id === nodeId);
  if (!node) return 0;

  let current = node;
  while (current.parentId !== null) {
    depth++;
    const parent = nodes.find(n => n.id === current.parentId);
    if (!parent) break;
    current = parent;
  }

  return depth;
}

/** Get all leaf node IDs that are descendants of the given node IDs (or the node itself if it's a leaf) */
export function getLeafDescendantIds(nodes: TagNode[], nodeIds: string[]): string[] {
  const result = new Set<string>();
  nodeIds.forEach(id => {
    if (isLeafNode(nodes, id)) {
      result.add(id);
    } else {
      const descendants = getDescendantIds(nodes, id);
      descendants.forEach(d => {
        if (isLeafNode(nodes, d)) {
          result.add(d);
        }
      });
    }
  });
  return Array.from(result);
}
