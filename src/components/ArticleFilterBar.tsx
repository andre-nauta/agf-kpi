import { useMemo } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BESTELGROEPEN } from '@/lib/article-meta-types';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { Button } from '@/components/ui/button';
import { Filter, X } from 'lucide-react';
import { TagNode } from '@/lib/article-meta-types';
import { getDescendantIds } from '@/lib/tag-tree-utils';

interface Props {
  bestelgroep: string;
  tagFilterIds: Set<string>;    // Set of selected tag node IDs (hierarchical)
  nodes: TagNode[];             // tag nodes for descendant expansion
  onChange: (next: { bestelgroep?: string; tagFilterIds?: Set<string> }) => void;
}

export function ArticleFilterBar({ bestelgroep, tagFilterIds, nodes, onChange }: Props) {
  const metaFile = useArticleMetaFile();
  const meta = metaFile.meta;

  // Bereken welke bestelgroepen beschikbaar zijn op basis van de geselecteerde tag(s)
  const availableBestelgroepen = useMemo(() => {
    if (!bestelgroep) return BESTELGROEPEN;

    const found = new Set<string>();
    Object.values(meta).forEach(m => {
      if (!m.tagIds || m.tagIds.length === 0) return;

      // Check if any of the article's tagIds match the selected filter (including descendants)
      const hasMatchingTag = m.tagIds.some((tagId: string) => {
        // Check direct match
        if (tagFilterIds.has(tagId)) return true;
        // Check if tagId is a descendant of any selected filter
        for (const selectedId of tagFilterIds) {
          const descendants = getDescendantIds(nodes, selectedId);
          if (descendants.includes(tagId)) return true;
        }
        return false;
      });

      if (hasMatchingTag && m.bestelgroep) {
        found.add(m.bestelgroep);
      }
    });

    // Filter de standaard lijst op basis van wat we gevonden hebben
    return BESTELGROEPEN.filter(bg => found.has(bg));
  }, [bestelgroep, meta, tagFilterIds, nodes]);

  // Bereken welke tags beschikbaar zijn op basis van de geselecteerde bestelgroep
  const availableTags = useMemo(() => {
    if (!bestelgroep) return nodes;

    const found = new Set<TagNode>();
    Object.values(meta).forEach(m => {
      if (!m.tagIds || m.tagIds.length === 0) return;

      const matchesBg = bestelgroep === '__none__'
        ? !m.bestelgroep
        : m.bestelgroep === bestelgroep;

      if (matchesBg) {
        m.tagIds.forEach((tagId: string) => {
          const node = nodes.find(n => n.id === tagId);
          if (node) found.add(node);
        });
      }
    });

    return Array.from(found);
  }, [bestelgroep, meta, nodes]);

  const active = !!bestelgroep || tagFilterIds.size > 0;

  // Helper to convert Set to string for onChange serialization
  const tagFilterIdsStr = Array.from(tagFilterIds).join(',');

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Filter className="h-3 w-3 text-muted-foreground" />

      {/* Bestelgroep Selectie */}
      <Select
        value={bestelgroep || '__all__'}
        onValueChange={v => onChange({ bestelgroep: v === '__all__' ? '' : v })}
      >
        <SelectTrigger className="w-40 h-7 text-xs">
          <SelectValue placeholder="Bestelgroep" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">Alle bestelgroepen</SelectItem>
          <SelectItem value="__none__">⚠︎ Zonder bestelgroep</SelectItem>
          {availableBestelgroepen.map(b => (
            <SelectItem key={b} value={b}>{b}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Tag Selectie (hiërarchisch) */}
      <Select
        value={tagFilterIdsStr || '__all__'}
        onValueChange={v => {
          const nextIds = v ? new Set(v.split(',').filter(Boolean)) : new Set();
          onChange({ tagFilterIds: nextIds });
        }}
      >
        <SelectTrigger className="w-36 h-7 text-xs">
          <SelectValue placeholder="Tag" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">Alle tags</SelectItem>
          <SelectItem value="__none__">⚠︎ Zonder tag</SelectItem>
          {availableTags.map(t => (
            <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {active && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => onChange({ bestelgroep: '', tagFilterIds: new Set() })}
        >
          <X className="h-3 w-3 mr-1" /> Reset
        </Button>
      )}
    </div>
  );
}