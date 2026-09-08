import { useState, useCallback, useMemo, useEffect } from 'react';
import { TagNode } from '../lib/article-meta-types';
import { useArticleMeta } from '../lib/use-article-meta';
import { buildTree, getDescendantIds, isLeafNode, getLeafDescendantIds } from '../lib/tag-tree-utils';

/** Props for the hierarchical tag filter */
export interface HierarchicalTagFilterProps {
  /** Currently selected tag node IDs (leaf nodes) */
  selectedTagIds: string[];
  /** Callback when selection changes */
  onSelect: (selectedTagIds: string[]) => void;
  /** Optional search query to filter tags */
  searchQuery?: string;
  /** Optional callback when a node is clicked (for navigation) */
  onNodeClick?: (node: TagNode) => void;
  /** Optional callback when a node is toggled */
  onNodeToggle?: (node: TagNode, checked: boolean) => void;
  /** Available tags from the article meta file */
  tags: TagNode[];
  /** Bestelgroepen for filtering */
  bestelgroepen?: any[];
  /** Selected bestelgroep IDs */
  selectedBestelgroepIds?: string[];
}

/** Render a tree node with checkbox */
function TreeNode({
  node,
  checked,
  setChecked,
  depth,
  isSelected,
  hasChildren,
}: {
  node: TagNode;
  checked: boolean;
  setChecked: (nodeId: string, checked: boolean) => void;
  depth: number;
  isSelected: boolean;
  hasChildren: boolean;
}) {
  const indent = depth * 20;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        marginLeft: indent,
        cursor: 'pointer',
        userSelect: 'none',
      }}
      onClick={() => setChecked(node.id, !checked)}
    >
      {/* Checkbox */}
      <input
        type='checkbox'
        checked={checked}
        onChange={(e) => setChecked(node.id, e.target.checked)}
        style={{
          width: '16px',
          height: '16px',
          marginRight: '8px',
          accentColor: 'primary',
        }}
      />
      {/* Label */}
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          cursor: 'pointer',
          userSelect: 'none',
        }}
      >
        {node.label}
      </span>
    </div>
  );
}

/** Main Hierarchical Tag Filter Component */
export function HierarchicalTagFilter({
  selectedTagIds,
  onSelect,
  searchQuery,
  onNodeClick,
  onNodeToggle,
  tags,
  bestelgroepen,
  selectedBestelgroepIds,
}: HierarchicalTagFilterProps) {
  const [tree, setTree] = useState<TagNode[]>([]);
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');

  // Build tree from tags
  useEffect(() => {
    setTree(buildTree(tags));
  }, [tags]);

  // Get all selected leaf IDs (including descendants)
  const getAllSelectedLeafIds = useCallback(() => {
    if (!selectedTagIds.length) return [];
    return getLeafDescendantIds(tree, selectedTagIds);
  }, [tree, selectedTagIds]);

  // Handle node toggle (checkbox change)
  const handleToggle = useCallback((nodeId: string, checked: boolean) => {
    if (checked) {
      // Select this node and all descendants
      const descendantIds = getDescendantIds(tree, nodeId);
      const allIds = [nodeId, ...descendantIds];
      onSelect(allIds);
    } else {
      // If unchecking a parent, uncheck all descendants too
      const descendantIds = getDescendantIds(tree, nodeId);
      const allIds = [nodeId, ...descendantIds];
      const remainingIds = selectedTagIds.filter(id => !allIds.includes(id));
      onSelect(remainingIds);
    }
  }, [tree, selectedTagIds, onSelect]);

  // Handle node click (for navigation/selection)
  const handleClick = useCallback((node: TagNode) => {
    if (onNodeClick) {
      onNodeClick(node);
    }
  }, [onNodeClick]);

  // Filter nodes based on search query
  const filteredNodes = useMemo(() => {
    if (!searchQuery) return tree;
    const q = searchQuery.toLowerCase();
    return tree.filter(node =>
      node.label.toLowerCase().includes(q) ||
      (node.children && node.children.some(child => filteredNodes.includes(child)))
    );
  }, [tree, searchQuery]);

  // Compute which nodes should be checked based on selection
  const getNodeCheckedState = useCallback((nodeId: string): boolean => {
    const allSelected = getAllSelectedLeafIds();
    return allSelected.includes(nodeId);
  }, [tree, selectedTagIds]);

  // Get all nodes that should be in the checked state
  const checkedNodes = useMemo(() => {
    const result = new Set<string>();
    if (selectedTagIds.length > 0) {
      getAllSelectedLeafIds().forEach(id => result.add(id));
    }
    return result;
  }, [tree, selectedTagIds]);

  // Render tree
  function renderNodes(nodes: TagNode[], depth: number = 0): JSX.Element[] {
    return nodes.map(node => {
      const isLeaf = !node.children || node.children.length === 0;
      const isCurrentlySelected = checkedNodes.has(node.id);
      const newChecked = isCurrentlySelected;

      // Determine if this node has children that are not shown
      const hasChildren = node.children && node.children.length > 0;

      const children = hasChildren
        ? renderNodes(node.children, depth + 1)
        : [];

      return (
        <TreeNode
          key={node.id}
          node={node}
          checked={getNodeCheckedState(node.id)}
          setChecked={handleToggle}
          depth={depth}
          isSelected={isCurrentlySelected}
          hasChildren={hasChildren}
        />
      );
    });
  }

  return (
    <div style={{ width: '100%', maxHeight: '400px', overflow: 'auto' }}>
      {/* Search bar */}
      <div style={{ marginBottom: '8px' }}>
        <input
          type='text'
          placeholder='Zoek tags...'
          value={searchQuery}
          onChange={(e) => setFilter(e.target.value)}
          style={{
            width: '100%',
            padding: '8px',
            border: '1px solid #ccc',
            borderRadius: '4px',
            fontSize: '14px',
          }}
        />
      </div>

      {/* Tree view */}
      {tree.length > 0 ? (
        <div>
          {renderNodes(filteredNodes)}
        </div>
      ) : (
        <p style={{ padding: '16px', color: '#666' }}>Geen tags beschikbaar</p>
      )}
    </div>
  );
}

/** Export types for convenience */
export type { TagNode };