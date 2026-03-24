import { Link } from "react-router";
import type { CardFilters, LibraryCard } from "@/types/cards";
import { LibraryToolbar } from "@/components/cards/LibraryToolbar";
import { ImportDialog } from "@/components/import/ImportDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LibraryBig, Sparkles, Upload, AlertTriangle, RotateCcw } from "lucide-react";

// ---------------------------------------------------------------------------
// 1. Loading skeleton
// ---------------------------------------------------------------------------

export function LibraryLoadingSkeleton() {
  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-5 w-12 rounded-full" />
        </div>
        <Skeleton className="h-8 w-20" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-xl border bg-card p-4">
            <div className="mb-3 flex items-center gap-2">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-4 w-16 rounded-full" />
              <Skeleton className="ml-auto h-3 w-20" />
            </div>
            <Skeleton className="mb-2 h-4 w-full" />
            <Skeleton className="mb-2 h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <div className="mt-3 flex gap-1">
              <Skeleton className="h-4 w-12 rounded-full" />
              <Skeleton className="h-4 w-16 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Error state
// ---------------------------------------------------------------------------

interface LibraryErrorStateProps {
  error: string;
  onRetry: () => void;
}

export function LibraryErrorState({ error, onRetry }: LibraryErrorStateProps) {
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Card Library</h1>
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <div className="rounded-2xl bg-destructive/10 p-4">
          <AlertTriangle className="h-10 w-10 text-destructive" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold">Unable to load cards</h2>
          <p className="max-w-sm text-sm text-muted-foreground">{error}</p>
        </div>
        <Button variant="outline" className="mt-2" onClick={onRetry}>
          <RotateCcw className="mr-2 h-4 w-4" />
          Try again
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. No cards at all (includes ImportDialog)
// ---------------------------------------------------------------------------

interface LibraryEmptyProps {
  importDialogOpen: boolean;
  onImportOpenChange: (open: boolean) => void;
  onImportComplete: () => void;
}

export function LibraryEmpty({ importDialogOpen, onImportOpenChange, onImportComplete }: LibraryEmptyProps) {
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Card Library</h1>
      <div className="flex flex-col items-center gap-5 py-20 text-center">
        <div className="rounded-2xl bg-muted/50 p-5">
          <LibraryBig className="h-12 w-12 text-muted-foreground/60" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold">No cards yet</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Generate your first flashcards and they&apos;ll appear here for review, editing, and export.
          </p>
        </div>
        <div className="mt-2 flex gap-2">
          <Button asChild>
            <Link to="/app">
              <Sparkles className="mr-2 h-4 w-4" />
              Generate your first cards
            </Link>
          </Button>
          <Button variant="outline" onClick={() => onImportOpenChange(true)}>
            <Upload className="mr-2 h-4 w-4" />
            Import from Anki
          </Button>
        </div>
        <ImportDialog
          open={importDialogOpen}
          onOpenChange={onImportOpenChange}
          onImportComplete={onImportComplete}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. No filter results
// ---------------------------------------------------------------------------

interface LibraryFilterEmptyProps {
  filters: CardFilters;
  libraryCards: LibraryCard[];
  onFilterChange: (updates: Partial<CardFilters>) => void;
  onClearFilters: () => void;
}

export function LibraryFilterEmpty({ filters, libraryCards, onFilterChange, onClearFilters }: LibraryFilterEmptyProps) {
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Card Library</h1>
      <LibraryToolbar
        filters={filters}
        libraryCards={libraryCards}
        onFilterChange={onFilterChange}
        onClearFilters={onClearFilters}
      />
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <p className="text-sm text-muted-foreground">No cards match your filters.</p>
        <Button variant="outline" size="sm" onClick={onClearFilters}>
          Clear filters
        </Button>
      </div>
    </div>
  );
}
