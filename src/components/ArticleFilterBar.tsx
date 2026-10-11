import { useMemo } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BESTELGROEPEN } from '@/lib/article-meta-types';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { Button } from '@/components/ui/button';
import { Filter, X } from 'lucide-react';

interface Props {
  bestelgroep: string;
  tag: string;
  onChange: (next: { bestelgroep?: string; tag?: string }) => void;
}

export function ArticleFilterBar({ bestelgroep, tag, onChange }: Props) {
  const metaFile = useArticleMetaFile();
  const meta = metaFile.meta;
  const allTags = metaFile.tags;

  // Bereken welke bestelgroepen beschikbaar zijn op basis van de geselecteerde tag
  const availableBestelgroepen = useMemo(() => {
    if (!tag) return BESTELGROEPEN;
    
    const found = new Set<string>();
    Object.values(meta).forEach(m => {
      const hasTag = tag === '__none__' 
        ? (!m.tags || m.tags.length === 0)
        : m.tags?.includes(tag);
        
      if (hasTag && m.bestelgroep) {
        found.add(m.bestelgroep);
      }
    });
    
    // Filter de standaard lijst op basis van wat we gevonden hebben
    return BESTELGROEPEN.filter(bg => found.has(bg));
  }, [tag, meta]);

  // Bereken welke tags beschikbaar zijn op basis van de geselecteerde bestelgroep
  const availableTags = useMemo(() => {
    if (!bestelgroep) return allTags;
    
    const found = new Set<string>();
    Object.values(meta).forEach(m => {
      const matchesBg = bestelgroep === '__none__'
        ? !m.bestelgroep
        : m.bestelgroep === bestelgroep;
        
      if (matchesBg && m.tags) {
        m.tags.forEach(t => found.add(t));
      }
    });
    
    return allTags.filter(t => found.has(t));
  }, [bestelgroep, meta, allTags]);

  const active = !!bestelgroep || !!tag;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Filter className="h-3.5 w-3.5 text-muted-foreground" />
      
      {/* Bestelgroep Selectie */}
      <Select 
        value={bestelgroep || '__all__'} 
        onValueChange={v => onChange({ bestelgroep: v === '__all__' ? '' : v })}
      >
        <SelectTrigger className="h-8 w-40 rounded-md border-input bg-background text-xs shadow-none">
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

      {/* Tag Selectie */}
      <Select 
        value={tag || '__all__'} 
        onValueChange={v => onChange({ tag: v === '__all__' ? '' : v })}
      >
        <SelectTrigger className="h-8 w-36 rounded-md border-input bg-background text-xs shadow-none">
          <SelectValue placeholder="Tag" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">Alle tags</SelectItem>
          <SelectItem value="__none__">⚠︎ Zonder tag</SelectItem>
          {availableTags.map(t => (
            <SelectItem key={t} value={t}>{t}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {active && (
        <Button 
          variant="ghost" 
          size="sm" 
          className="h-8 px-2 text-xs" 
          onClick={() => onChange({ bestelgroep: '', tag: '' })}
        >
          <X className="h-3 w-3 mr-1" /> Reset
        </Button>
      )}
    </div>
  );
}
