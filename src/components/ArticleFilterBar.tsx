import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BESTELGROEPEN } from '@/lib/article-meta-types';
import { getAllTags } from '@/lib/article-meta-storage';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { Button } from '@/components/ui/button';
import { Filter, X } from 'lucide-react';

interface Props {
  bestelgroep: string;
  tag: string;
  onChange: (next: { bestelgroep?: string; tag?: string }) => void;
}

export function ArticleFilterBar({ bestelgroep, tag, onChange }: Props) {
  // subscribe so tags refresh after edits
  useArticleMetaFile();
  const tags = getAllTags();
  const active = !!bestelgroep || !!tag;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Filter className="h-3 w-3 text-muted-foreground" />
      <Select value={bestelgroep || '__all__'} onValueChange={v => onChange({ bestelgroep: v === '__all__' ? '' : v })}>
        <SelectTrigger className="w-36 h-7 text-xs"><SelectValue placeholder="Bestelgroep" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">Alle bestelgroepen</SelectItem>
          <SelectItem value="__none__">⚠︎ Zonder bestelgroep</SelectItem>
          {BESTELGROEPEN.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={tag || '__all__'} onValueChange={v => onChange({ tag: v === '__all__' ? '' : v })}>
        <SelectTrigger className="w-32 h-7 text-xs"><SelectValue placeholder="Tag" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">Alle tags</SelectItem>
          <SelectItem value="__none__">⚠︎ Zonder tag</SelectItem>
          {tags.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
        </SelectContent>
      </Select>
      {active && (
        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => onChange({ bestelgroep: '', tag: '' })}>
          <X className="h-3 w-3 mr-1" /> Reset
        </Button>
      )}
    </div>
  );
}