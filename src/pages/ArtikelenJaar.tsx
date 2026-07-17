"useclient"
<Card className="border-none shadow-none bg-transparent">
  <CardContent className="p-0">
    <div className="flex items-center gap-2">
      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <Input
        placeholder="Zoek artikelnummer of naam..."
        className="h-8 pl-8 text-xs border-none bg-background"
        value={searchTerm}
        onChange={e => setSearchTerm(e.target.value)}
        className="w-24"
      />
    </div>
  </CardHeader>
  <CardContent className="p-0">
    <div className="flex items-center gap-2">
      <ArticleFilterBar
        bestelgroep={bgFilter}
        tag={tagFilter}
        onChange={c => {
          if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
          if (c.tag !== undefined) setTagFilter(c.tag);
        }} 
      </div>
    </div>

    <div className="flex items-center gap-2">
      <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
        <SelectTrigger className="w-24 h-8 text-xs"><SelectValue /></SelectTrigger>
        <SelectContent>
          {[year - 2, year - 1, year, year + 1].map(y => (
            <SelectItem key={y} value={String(y)}>{y}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  </CardHeader>