import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useLibrary, useLibrarySelection, useExportCards } from "@/lib/hooks/useCards";
import { useUndoDelete } from "@/lib/hooks/useUndoDelete";
import { EnhanceModal } from "@/components/cards/EnhanceModal";
import { ImportDialog } from "@/components/import/ImportDialog";
import {
  LibraryLoadingSkeleton,
  LibraryErrorState,
  LibraryEmpty,
  LibraryFilterEmpty,
} from "@/components/cards/LibraryEmptyState";
import { LibraryPagination } from "@/components/cards/LibraryPagination";
import { useSettingsStore } from "@/stores/settings";
import type { CardFilters, UpdateCardRequest } from "@/types/cards";
import { LibraryCardItem } from "@/components/cards/LibraryCardItem";
import { LibraryToolbar } from "@/components/cards/LibraryToolbar";
import { Checkbox } from "@/components/ui/checkbox";
import { LibraryHeader } from "@/components/cards/LibraryHeader";
import { toast } from "sonner";

const DEFAULT_FILTERS: CardFilters = {
  page: 1,
  limit: 20,
  sort: "created_at",
  order: "desc",
};

export default function Library() {
  const {
    libraryCards,
    libraryPagination,
    isLoadingLibrary,
    libraryError,
    fetchLibrary,
    updateLibraryCard,
    bulkDeleteLibraryCards,
  } = useLibrary();

  const {
    librarySelectedIds,
    toggleLibrarySelection,
    selectAllLibraryCards,
    deselectAllLibraryCards,
  } = useLibrarySelection();

  const { setExportCards } = useExportCards();
  const { handleDelete } = useUndoDelete();
  const navigate = useNavigate();

  const libraryViewMode = useSettingsStore((s) => s.libraryViewMode);
  const setLibraryViewMode = useSettingsStore((s) => s.setLibraryViewMode);

  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [currentFilters, setCurrentFilters] = useState<CardFilters>(DEFAULT_FILTERS);
  const [enhanceModalOpen, setEnhanceModalOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  const handleToggleSelect = useCallback((id: string) => {
    toggleLibrarySelection(id);
  }, [toggleLibrarySelection]);

  const handleEdit = useCallback((id: string) => {
    setEditingCardId(id);
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingCardId(null);
  }, []);

  useEffect(() => {
    fetchLibrary(currentFilters);
  }, [currentFilters, fetchLibrary]);

  const { page, total, total_pages } = libraryPagination;
  const hasActiveFilters =
    currentFilters.domain !== undefined ||
    currentFilters.search !== undefined ||
    currentFilters.tag !== undefined ||
    currentFilters.created_after !== undefined ||
    currentFilters.created_before !== undefined;

  const allSelected = libraryCards.length > 0 && librarySelectedIds.size === libraryCards.length;
  const someSelected = librarySelectedIds.size > 0;

  const handlePageChange = (newPage: number) => {
    setCurrentFilters((prev) => ({ ...prev, page: newPage }));
  };

  const handleFilterChange = (updates: Partial<CardFilters>) => {
    setCurrentFilters((prev) => ({ ...prev, ...updates, page: 1 }));
  };

  const clearFilters = () => {
    setCurrentFilters(DEFAULT_FILTERS);
  };

  const handleSave = useCallback(async (id: string, updates: UpdateCardRequest) => {
    try {
      await updateLibraryCard(id, updates);
      setEditingCardId(null);
      toast.success("Card updated");
    } catch {
      toast.error("Failed to update card");
    }
  }, [updateLibraryCard]);

  const handleBulkDelete = async () => {
    const ids = [...librarySelectedIds];
    try {
      await bulkDeleteLibraryCards(ids);
      toast.success(`Deleted ${ids.length} card${ids.length > 1 ? "s" : ""}`);
    } catch {
      toast.error("Failed to delete cards");
    }
  };

  const handleExportSelected = () => {
    const selectedCards = libraryCards.filter((c) => librarySelectedIds.has(c.id));
    setExportCards(selectedCards);
    navigate("/app/export");
  };

  // --- Early returns for empty states ---
  if (isLoadingLibrary && libraryCards.length === 0) return <LibraryLoadingSkeleton />;
  if (!isLoadingLibrary && libraryError) return <LibraryErrorState error={libraryError} onRetry={() => fetchLibrary(currentFilters)} />;
  if (!isLoadingLibrary && libraryCards.length === 0 && !hasActiveFilters)
    return <LibraryEmpty importDialogOpen={importDialogOpen} onImportOpenChange={setImportDialogOpen} onImportComplete={() => fetchLibrary(currentFilters)} />;
  if (!isLoadingLibrary && libraryCards.length === 0 && hasActiveFilters)
    return <LibraryFilterEmpty filters={currentFilters} libraryCards={libraryCards} onFilterChange={handleFilterChange} onClearFilters={clearFilters} />;

  // --- Main library view ---
  return (
    <div className="mx-auto max-w-6xl">
      <LibraryHeader
        total={total}
        someSelected={someSelected}
        selectedCount={librarySelectedIds.size}
        libraryViewMode={libraryViewMode}
        onSetViewMode={setLibraryViewMode}
        onExportSelected={handleExportSelected}
        onEnhanceSelected={() => setEnhanceModalOpen(true)}
        onBulkDelete={handleBulkDelete}
        onImport={() => setImportDialogOpen(true)}
      />

      {/* Filter toolbar */}
      <div className="mb-4">
        <LibraryToolbar
          filters={currentFilters}
          libraryCards={libraryCards}
          onFilterChange={handleFilterChange}
          onClearFilters={clearFilters}
        />
      </div>

      {/* Select all bar */}
      {libraryCards.length > 1 && (
        <div className="mb-4 flex items-center gap-2">
          <Checkbox
            checked={allSelected}
            onCheckedChange={() => {
              if (allSelected) deselectAllLibraryCards();
              else selectAllLibraryCards();
            }}
            aria-label="Select all cards"
          />
          <span className="text-sm text-muted-foreground">
            {allSelected ? "Deselect all" : "Select all"}{" "}
            ({librarySelectedIds.size}/{libraryCards.length})
          </span>
        </div>
      )}

      {/* Card grid */}
      {libraryViewMode === "grid" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {libraryCards.map((card) => (
            <LibraryCardItem
              key={card.id}
              card={card}
              isSelected={librarySelectedIds.has(card.id)}
              isEditing={editingCardId === card.id}
              onToggleSelect={handleToggleSelect}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onSave={handleSave}
              onCancelEdit={handleCancelEdit}
            />
          ))}
        </div>
      )}

      {/* Card list */}
      {libraryViewMode === "list" && (
        <div className="space-y-2">
          {libraryCards.map((card) => (
            <LibraryCardItem
              key={card.id}
              card={card}
              isSelected={librarySelectedIds.has(card.id)}
              isEditing={editingCardId === card.id}
              onToggleSelect={handleToggleSelect}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onSave={handleSave}
              onCancelEdit={handleCancelEdit}
            />
          ))}
        </div>
      )}

      <LibraryPagination page={page} totalPages={total_pages} onPageChange={handlePageChange} />

      {/* Loading overlay for page transitions */}
      {isLoadingLibrary && libraryCards.length > 0 && (
        <div className="mt-4 text-center text-sm text-muted-foreground">Loading...</div>
      )}

      <EnhanceModal
        open={enhanceModalOpen}
        onOpenChange={setEnhanceModalOpen}
        selectedCards={libraryCards.filter((c) => librarySelectedIds.has(c.id))}
      />

      <ImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        onImportComplete={() => fetchLibrary(currentFilters)}
      />
    </div>
  );
}
