import { useState, useCallback } from 'react';
import { useArticleMeta } from '../lib/use-article-meta';
import { HierarchicalTagFilter } from '../components/HierarchicalTagFilter';
import { TagNode, ArticleMeta, BESTELGROEPEN } from '../lib/article-meta-types';
import { getDescendantIds } from '../lib/tag-tree-utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronDown, Plus, Trash2, Edit, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

/** Main article management page */
export default function ArtikelenBeheer() {
  const {
    loading,
    tags,
    articles,
    leafNodes,
    refresh,
    addTag,
    deleteTag,
    renameTag,
    moveTag,
    setTags,
    updateMeta,
    addArtikel,
    removeArtikel,
    getSelectedTagIds,
    matchesArticleFilter,
    getArticleMeta,
    getArticleLeafTagIds,
  } = useArticleMeta();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBestelgroepIds, setSelectedBestelgroepIds] = useState<string[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [selectedArtikel, setSelectedArtikel] = useState<ArticleMeta | null>(null);
  const [showAddTagDialog, setShowAddTagDialog] = useState(false);
  const [showRenameTagDialog, setShowRenameTagDialog] = useState(false);
    const [showDeleteTagDialog, setShowDeleteTagDialog] = useState(false);
    const [showAddArtikelDialog, setShowAddArtikelDialog] = useState(false);
    const [showArtikelTagsDialog, setShowArtikelTagsDialog] = useState(false);
    const [tagInputValue, setTagInputValue] = useState('');
    const [renameInputValue, setRenameInputValue] = useState('');
    const [artikelInputValue, setArtikelInputValue] = useState('');
    const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
    const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
    const [renamingNodeId, setRenamingNodeId] = useState<string | null>(null);
  const { toast } = useToast();

  // Filtered articles
  const filteredArticles = useCallback(() => {
    return articles.filter(article =>
      matchesArticleFilter({
        searchQuery,
        selectedBestelgroepIds,
        selectedTagNodeIds: selectedTagIds,
      })
    );
  }, [articles, matchesArticleFilter, searchQuery, selectedBestelgroepIds, selectedTagIds]);

  // Get all selected leaf tag IDs (for filtering)
  const allSelectedLeafTagIds = useCallback(() => {
    return getSelectedTagIds(selectedTagIds);
  }, [selectedTagIds, getSelectedTagIds]);

  // Get tag node by ID
  const getTagNode = useCallback((id: string): TagNode | undefined => {
    return tags.find(t => t.id === id);
  }, [tags]);

  // Get all descendants of a node
  const getDescendants = useCallback((nodeId: string): TagNode[] => {
    const descendantIds = getDescendantIds(tags, nodeId);
    return tags.filter(t => descendantIds.includes(t.id));
  }, [tags, getDescendantIds]);

  // Handle tag selection change
  const handleTagSelect = useCallback((newSelectedIds: string[]) => {
    setSelectedTagIds(newSelectedIds);
  }, []);

  // Handle bestelgroep selection change
  const handleBestelgroepSelect = useCallback((newSelectedIds: string[]) => {
    setSelectedBestelgroepIds(newSelectedIds);
  }, []);

  // Handle search change
  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  }, []);

  // Handle adding a new tag
  const handleAddTag = useCallback((parentId: string | null) => {
    if (!tagInputValue.trim()) return;
    addTag(parentId, tagInputValue.trim());
    setTagInputValue('');
    setShowAddTagDialog(false);
    toast({
      title: 'Tag toegevoegd',
      description: `Tag "${tagInputValue}" is toegevoegd`,
    });
  }, [addTag, tagInputValue, toast]);

  // Handle renaming a tag
  const handleRenameTag = useCallback((nodeId: string) => {
    if (!renameInputValue.trim()) return;
    renameTag(nodeId, renameInputValue.trim());
    setRenameInputValue('');
    setShowRenameTagDialog(false);
    toast({
      title: 'Tag hernoemd',
      description: `Tag is hernoemd naar "${renameInputValue}"`,
    });
  }, [renameInputValue, renameTag, toast]);

  // Handle deleting a tag
  const handleDeleteTag = useCallback((nodeId: string) => {
    deleteTag(nodeId);
    setShowDeleteTagDialog(false);
    toast({
      title: 'Tag verwijderd',
      description: 'Tag en alle onderliggende tags zijn verwijderd',
    });
  }, [deleteTag, toast]);

  // Handle adding a new artikel
  const handleAddArtikel = useCallback(() => {
    if (!artikelInputValue.trim()) return;
    addArtikel(artikelInputValue.trim());
    setArtikelInputValue('');
    setShowAddArtikelDialog(false);
    toast({
      title: 'Artikel toegevoegd',
      description: `Artikel "${artikelInputValue}" is toegevoegd`,
    });
  }, [addArtikel, artikelInputValue, toast]);

  // Handle selecting an artikel
  const handleSelectArtikel = useCallback((artikel: ArticleMeta) => {
    setSelectedArtikel(artikel);
  }, []);

  // Handle removing an artikel
  const handleRemoveArtikel = useCallback((artikelNr: string) => {
    removeArtikel(artikelNr);
    if (selectedArtikel?.artikelNr === artikelNr) {
      setSelectedArtikel(null);
    }
    toast({
      title: 'Artikel verwijderd',
      description: `Artikel "${artikelNr}" is verwijderd`,
    });
  }, [removeArtikel, toast, selectedArtikel]);

  // Handle setting tags for an artikel
  const handleSetArtikelTags = useCallback((tagIds: string[]) => {
    if (selectedArtikel) {
      setTags(selectedArtikel.artikelNr, tagIds);
      toast({
        title: 'Tags bijgewerkt',
        description: `Tags voor artikel "${selectedArtikel.artikelNr}" zijn bijgewerkt`,
      });
    }
  }, [selectedArtikel, setTags, toast]);

  // Handle drag start
  const handleDragStart = useCallback((e: React.DragEvent, nodeId: string) => {
    e.dataTransfer.setData('text/plain', nodeId);
    setDraggedNodeId(nodeId);
  }, []);

  // Handle drag over
  const handleDragOver = useCallback((e: React.DragEvent, nodeId: string) => {
    e.preventDefault();
    if (draggedNodeId === nodeId) {
      setHoveredNodeId(null);
      return;
    }
    const draggedNode = tags.find(t => t.id === draggedNodeId);
    if (!draggedNode) {
      setHoveredNodeId(null);
      return;
    }
    const descendants = getDescendantIds(tags, draggedNodeId);
    if (descendants.includes(nodeId)) {
      setHoveredNodeId(null);
      return;
    }
    setHoveredNodeId(nodeId);
  }, [draggedNodeId, tags, getDescendantIds]);

  // Handle drag leave
  const handleDragLeave = useCallback(() => {
    setHoveredNodeId(null);
  }, []);

  // Handle drop
  const handleDrop = useCallback((e: React.DragEvent, nodeId: string) => {
    e.preventDefault();
    setHoveredNodeId(null);
    if (!draggedNodeId) return;
    const draggedNode = tags.find(t => t.id === draggedNodeId);
    if (!draggedNode) return;
    const targetNode = tags.find(t => t.id === nodeId);
    if (!targetNode) return;
    moveTag(draggedNodeId, nodeId);
    setDraggedNodeId(null);
    toast({
      title: 'Tag verplaatst',
      description: `Tag "${draggedNode.label}" is verplaatst onder "${targetNode.label}"`,
    });
  }, [draggedNodeId, tags, moveTag, toast]);

  // Handle drag end
  const handleDragEnd = useCallback(() => {
    setDraggedNodeId(null);
    setHoveredNodeId(null);
  }, []);

  // Get children of a node
  const getChildren = useCallback((parentId: string | null): TagNode[] => {
    return tags.filter(tag => tag.parentId === parentId);
  }, [tags]);

  // Check if a node is a leaf
  const isLeafNode = useCallback((nodeId: string): boolean => {
    return !tags.some(tag => tag.parentId === nodeId);
  }, [tags]);

  // Get the depth of a node
  const getNodeDepth = useCallback((nodeId: string): number => {
    let depth = 0;
    let currentId = nodeId;
    while (true) {
      const node = tags.find(t => t.id === currentId);
      if (!node || !node.parentId) break;
      const parent = tags.find(t => t.id === node.parentId);
      if (!parent) break;
      depth++;
      currentId = parent.id;
    }
    return depth;
  }, [tags]);

  // Render tag tree for management
  function renderTagManagementTree(nodes: TagNode[], depth: number = 0): JSX.Element[] {
    return nodes.map(node => {
      const isLeaf = isLeafNode(node.id);
      const nodeDepth = getNodeDepth(node.id);
      const indent = nodeDepth * 20;
      const hasChildren = getChildren(node.id).length > 0;
      const children = hasChildren ? renderTagManagementTree(getChildren(node.id), depth + 1) : [];

      return (
        <div key={node.id} style={{ display: 'flex', alignItems: 'center', marginLeft: indent }}>
          {/* Drag handle */}
          <div
            draggable={true}
            onDragStart={(e) => handleDragStart(e, node.id)}
            onDragOver={(e) => handleDragOver(e, node.id)}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, node.id)}
            onDragEnd={handleDragEnd}
            style={{
              width: '16px',
              height: '16px',
              cursor: 'grab',
              marginRight: '8px',
              userSelect: 'none',
              opacity: draggedNodeId === node.id ? 0.5 : 1,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <div style={{ width: '100%', height: '2px', backgroundColor: '#ccc' }} />
              <div style={{ width: '80%', height: '2px', backgroundColor: '#ccc' }} />
              <div style={{ width: '60%', height: '2px', backgroundColor: '#ccc' }} />
            </div>
          </div>

          {/* Expand/collapse chevron */}
          {hasChildren && (
            <button
              onClick={() => {}}
              style={{
                width: '20px',
                height: '20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              <ChevronDown size={16} />
            </button>
          )}

          {/* Tag label and actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexGrow: 1 }}>
            <span style={{ minWidth: '120px' }}>{node.label}</span>
            <div style={{ display: 'flex', gap: '4px' }}>
              <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setRenameInputValue(node.label);
                                setShowRenameTagDialog(true);
                              }}
                              aria-label="Hernoemen"
                            >
                              <Edit size={16} />
                            </Button>
                            {!isLeaf && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  setTagInputValue('');
                                  setShowAddTagDialog(true);
                                }}
                                aria-label="Voeg kind toe"
                              >
                                <Plus size={16} />
                              </Button>
                            )}
                            {isLeaf && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  setShowDeleteTagDialog(true);
                                }}
                                aria-label="Verwijderen"
                                style={{ color: '#ef4444' }}
                              >
                                <Trash2 size={16} />
                              </Button>
                            )}
            </div>
          </div>
        </div>
      );
    });
  }

  // Render tag tree for selection (with checkboxes)
  function renderTagSelectionTree(nodes: TagNode[], depth: number = 0): JSX.Element[] {
    return nodes.map(node => {
      const isLeaf = isLeafNode(node.id);
      const nodeDepth = getNodeDepth(node.id);
      const indent = nodeDepth * 20;
      const hasChildren = getChildren(node.id).length > 0;
      const children = hasChildren ? renderTagSelectionTree(getChildren(node.id), depth + 1) : [];
      const isSelected = selectedTagIds.includes(node.id);
      const hasSelectedDescendants = getDescendants(node.id).some(d => selectedTagIds.includes(d.id));
      const isIndeterminate = !isSelected && hasSelectedDescendants;

      return (
        <div key={node.id} style={{ display: 'flex', alignItems: 'center', marginLeft: indent }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={isSelected}
              ref={(el) => {
                if (el) el.indeterminate = isIndeterminate;
              }}
              onChange={(e) => {
                if (e.target.checked) {
                  const toSelect = [node.id, ...getDescendants(node.id).map(d => d.id)];
                  setSelectedTagIds([...new Set([...selectedTagIds, ...toSelect])]);
                } else {
                  const toDeselect = [node.id, ...getDescendants(node.id).map(d => d.id)];
                  setSelectedTagIds(selectedTagIds.filter(id => !toDeselect.includes(id)));
                }
              }}
              style={{
                width: '16px',
                height: '16px',
                marginRight: '8px',
              }}
            />
            <span>{node.label}</span>
          </div>
          {children}
        </div>
      );
    });
  }

  if (loading) {
    return <div>Laden...</div>;
  }

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Artikel Beheer</h1>

      {/* Top bar with filters and actions */}
      <div className="flex flex-wrap items-center gap-4 mb-6">
        {/* Search */}
        <div className="flex-1 min-w-[200px]">
          <Input
            placeholder="Zoek artikelen..."
            value={searchQuery}
            onChange={handleSearchChange}
            className="w-full"
          />
        </div>

        {/* Bestelgroep filter */}
        <div className="flex-1 min-w-[200px]">
          <div className="relative">
            <Button variant="outline" size="sm" className="w-full justify-start">
              {selectedBestelgroepIds.length > 0 ? (
                <>
                  {BESTELGROEPEN.filter(bg => selectedBestelgroepIds.includes(bg.id)).map(bg => bg.naam).join(', ') || 'Alle groepen'}
                  <ChevronDown size={16} className="ml-2" />
                </>
              ) : (
                <>
                  Alle groepen
                  <ChevronDown size={16} className="ml-2" />
                </>
              )}
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <button className="hidden" />
              </PopoverTrigger>
              <PopoverContent className="w-[200px]">
                <div className="space-y-2 p-4">
                  {BESTELGROEPEN.map(bg => (
                    <label key={bg.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedBestelgroepIds.includes(bg.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedBestelgroepIds([...selectedBestelgroepIds, bg.id]);
                          } else {
                            setSelectedBestelgroepIds(selectedBestelgroepIds.filter(id => id !== bg.id));
                          }
                        }}
                      />
                      <span>{bg.naam}</span>
                    </label>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Tag filter (hierarchical) */}
        <div className="flex-1 min-w-[200px]">
          <div className="relative">
            <Button variant="outline" size="sm" className="w-full justify-start">
              {selectedTagIds.length > 0 ? (
                <>
                  {selectedTagIds
                    .map(id => {
                      const tag = tags.find(t => t.id === id);
                      return tag ? tag.label : '';
                    })
                    .filter(Boolean)
                    .join(', ') || 'Alle tags'}
                  <ChevronDown size={16} className="ml-2" />
                </>
              ) : (
                <>
                  Alle tags
                  <ChevronDown size={16} className="ml-2" />
                </>
              )}
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <button className="hidden" />
              </PopoverTrigger>
              <PopoverContent className="w-[300px] h-[400px]">
                <HierarchicalTagFilter
                  selectedTagIds={selectedTagIds}
                  onSelect={handleTagSelect}
                  tags={tags}
                  bestelgroepen={BESTELGROEPEN}
                  selectedBestelgroepIds={selectedBestelgroepIds}
                />
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <Button
            onClick={() => setShowAddArtikelDialog(true)}
            variant="outline"
          >
            Nieuw artikel
          </Button>
          <Button
            onClick={() => {
              setTagInputValue('');
              setShowAddTagDialog(true);
            }}
            variant="outline"
          >
            Nieuwe tag
          </Button>
        </div>
      </div>

      {/* Main content area */}
      <div className="grid grid-cols-12 gap-6">
        {/* Left panel: Artikel lijst */}
        <div className="col-span-5">
          <h2 className="text-lg font-semibold mb-4">Artikelen</h2>
          <div className="border rounded-lg p-4 h-[500px] overflow-auto">
            {filteredArticles().length === 0 ? (
              <p className="text-center text-muted-foreground py-8">Geen artikelen gevonden</p>
            ) : (
              <div className="space-y-2">
                {filteredArticles().map(artikel => (
                  <div
                    key={artikel.artikelNr}
                    className={`p-3 border rounded hover:bg-muted cursor-pointer ${
                      selectedArtikel?.artikelNr === artikel.artikelNr ? 'bg-primary/10 border-primary' : ''
                    }`}
                    onClick={() => handleSelectArtikel(artikel)}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="font-medium">{artikel.artikelNr}</div>
                        {artikel.naamOverride && (
                          <div className="text-sm text-muted-foreground">{artikel.naamOverride}</div>
                        )}
                        {artikel.bestelgroep && (
                          <div className="text-xs text-muted-foreground">
                            {artikel.bestelgroep.naam}
                          </div>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Tags: {getArticleLeafTagIds(artikel.artikelNr)
                          .map(id => {
                            const tag = tags.find(t => t.id === id);
                            return tag ? tag.label : '';
                          })
                          .filter(Boolean)
                          .join(', ') || 'Geen'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right panel: Artikel details / Tag beheer */}
        <div className="col-span-7">
          {!selectedArtikel ? (
            <div className="border rounded-lg p-4 h-[500px] overflow-auto">
              <h2 className="text-lg font-semibold mb-4">Tag Beheer</h2>
              <p className="text-muted-foreground">Selecteer een artikel om de tags te bekijken en te bewerken, of gebruik het tag beheer hieronder.</p>
              
              {/* Tag management section */}
              <div className="mt-6">
                <h3 className="text-md font-semibold mb-3">Tag structuur</h3>
                <div className="border rounded p-4 h-[300px] overflow-auto">
                  {tags.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">Geen tags beschikbaar</p>
                  ) : (
                    <div>
                      {renderTagManagementTree(getChildren(null))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-4">
                <h2 className="text-lg font-semibold">Artikel: {selectedArtikel.artikelNr}</h2>
                <div className="flex flex-wrap gap-2 mt-2">
                  {selectedArtikel.bestelgroep && (
                    <span className="px-2 py-1 bg-primary/10 text-primary rounded text-xs">
                      {selectedArtikel.bestelgroep.naam}
                    </span>
                  )}
                  {getArticleLeafTagIds(selectedArtikel.artikelNr).map(id => {
                    const tag = tags.find(t => t.id === id);
                    return tag && (
                      <span key={tag.id} className="px-2 py-1 bg-secondary/10 text-secondary rounded text-xs">
                        {tag.label}
                      </span>
                    );
                  })}
                </div>
                <Button
                  onClick={() => setShowArtikelTagsDialog(true)}
                  variant="outline"
                  size="sm"
                  className="mt-2"
                >
                  Tags bewerken
                </Button>
                <Button
                  onClick={() => handleRemoveArtikel(selectedArtikel.artikelNr)}
                  variant="destructive"
                  size="sm"
                  className="mt-2"
                >
                  Artikel verwijderen
                </Button>
              </div>

              {/* Tag selection tree for the selected artikel */}
              <div className="border rounded-lg p-4 h-[500px] overflow-auto">
                <h2 className="text-lg font-semibold mb-4">Tag selectie</h2>
                <p className="text-muted-foreground mb-4">
                  Selecteer de tags voor dit artikel. Alleen leaf-nodes kunnen worden geselecteerd.
                </p>
                <div className="border rounded p-4 h-[400px] overflow-auto">
                  {tags.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">Geen tags beschikbaar</p>
                  ) : (
                    <div>
                      {renderTagSelectionTree(getChildren(null))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Dialogs */}
      {/* Add Tag Dialog */}
      <Dialog open={showAddTagDialog} onOpenChange={setShowAddTagDialog}>
        <DialogContent className="w-[400px]">
          <DialogHeader>
            <DialogTitle>Nieuwe tag toevoegen</DialogTitle>
            <DialogDescription>
              Voeg een nieuwe tag toe als kind van de geselecteerde parent
            </DialogDescription>
          </DialogHeader>
          <Input
            value={tagInputValue}
            onChange={(e) => setTagInputValue(e.target.value)}
            placeholder="Tag naam"
            className="w-full mb-4"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddTagDialog(false)}>
              Annuleren
            </Button>
            <Button onClick={handleAddTag}>
              Toevoegen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename Tag Dialog */}
      <Dialog open={showRenameTagDialog} onOpenChange={setShowRenameTagDialog}>
        <DialogContent className="w-[400px]">
          <DialogTitle>Tag hernoemen</DialogTitle>
          <Input
            value={renameInputValue}
            onChange={(e) => setRenameInputValue(e.target.value)}
            placeholder="Nieuwe naam"
            className="w-full mb-4"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRenameTagDialog(false)}>
              Annuleren
            </Button>
            <Button onClick={handleRenameTag}>
              Hernoemen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Tag Dialog */}
      <Dialog open={showDeleteTagDialog} onOpenChange={setShowDeleteTagDialog}>
        <DialogContent className="w-[400px]">
          <DialogTitle>Tag verwijderen</DialogTitle>
          <p className="mb-4">
            Weet je zeker dat je deze tag wilt verwijderen? Alle onderliggende tags en
            koppelingen met artikelen worden ook verwijderd.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteTagDialog(false)}>
              Annuleren
            </Button>
            <Button variant="destructive" onClick={handleDeleteTag}>
              Verwijderen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Artikel Dialog */}
      <Dialog open={showAddArtikelDialog} onOpenChange={setShowAddArtikelDialog}>
        <DialogContent className="w-[400px]">
          <DialogTitle>Nieuw artikel toevoegen</DialogTitle>
          <Input
            value={artikelInputValue}
            onChange={(e) => setArtikelInputValue(e.target.value)}
            placeholder="Artikelnummer"
            className="w-full mb-4"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddArtikelDialog(false)}>
              Annuleren
            </Button>
            <Button onClick={handleAddArtikel}>
              Toevoegen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Artikel Tags Dialog */}
      <Dialog open={showArtikelTagsDialog} onOpenChange={setShowArtikelTagsDialog}>
        <DialogContent className="w-[500px] h-[600px]">
          <DialogTitle>Tags bewerken voor artikel: {selectedArtikel?.artikelNr}</DialogTitle>
          <DialogContent>
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold mb-2">Beschikbare tags (hiërarchisch)</h3>
                <div className="border rounded p-4 h-[400px] overflow-auto">
                  {tags.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">Geen tags beschikbaar</p>
                  ) : (
                    <HierarchicalTagFilter
                      selectedTagIds={getArticleLeafTagIds(selectedArtikel?.artikelNr || '')}
                      onSelect={handleSetArtikelTags}
                      tags={tags}
                    />
                  )}
                </div>
              </div>
              <div>
                <h3 className="font-semibold mb-2">Huidige tags</h3>
                <div className="border rounded p-3 h-[100px] overflow-auto">
                  {selectedArtikel ? (
                    <div>
                      {getArticleLeafTagIds(selectedArtikel.artikelNr).map(id => {
                        const tag = tags.find(t => t.id === id);
                        return tag && (
                          <span
                            key={tag.id}
                            className="inline-flex items-center px-3 py-1 bg-primary/10 text-primary rounded text-xs mr-2 mb-2"
                          >
                            {tag.label}
                            <X
                              className="ml-2 h-3 w-3 cursor-pointer"
                              onClick={() => {
                                const newTags = getArticleLeafTagIds(selectedArtikel.artikelNr).filter(
                                  tid => tid !== id
                                );
                                handleSetArtikelTags(newTags);
                              }}
                            />
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-muted-foreground">Geen tags geselecteerd</p>
                  )}
                </div>
              </div>
            </div>
          </DialogContent>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowArtikelTagsDialog(false)}>
              Sluiten
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}