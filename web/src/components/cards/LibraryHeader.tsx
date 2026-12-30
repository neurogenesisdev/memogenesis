import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  LayoutGrid,
  List,
  Sparkles,
  Trash2,
  Download,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface LibraryHeaderProps {
  total: number;
  someSelected: boolean;
  selectedCount: number;
  libraryViewMode: "grid" | "list";
  onSetViewMode: (mode: "grid" | "list") => void;
  onExportSelected: () => void;
  onEnhanceSelected: () => void;
  onBulkDelete: () => void;
  onImport: () => void;
}

export function LibraryHeader({
  total,
  someSelected,
  selectedCount,
  libraryViewMode,
  onSetViewMode,
  onExportSelected,
  onEnhanceSelected,
  onBulkDelete,
  onImport,
}: LibraryHeaderProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Card Library</h1>
      <Badge variant="secondary" className="tabular-nums">
        {total} card{total !== 1 ? "s" : ""}
      </Badge>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        {/* Bulk actions */}
        {someSelected && (
          <>
            <Button variant="outline" size="sm" className="gap-1.5" aria-label={`Export ${selectedCount} cards`} onClick={onExportSelected}>
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export</span> {selectedCount}
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" aria-label={`Enhance ${selectedCount} cards`} onClick={onEnhanceSelected}>
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Enhance</span> {selectedCount}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" className="gap-1.5" aria-label={`Delete ${selectedCount} cards`}>
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Delete</span> {selectedCount}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete {selectedCount} card{selectedCount > 1 ? "s" : ""}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This action cannot be undone. The selected cards will be permanently deleted.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={onBulkDelete}>
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}

        {/* Import button — always visible */}
        <Button variant="outline" size="sm" className="gap-1.5" onClick={onImport}>
          <Upload className="h-3.5 w-3.5" />
          Import
        </Button>

        {/* View mode toggle */}
        <div className="flex rounded-md border">
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "h-8 w-8 rounded-r-none",
              libraryViewMode === "grid" && "bg-accent",
            )}
            onClick={() => onSetViewMode("grid")}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span className="sr-only">Grid view</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "h-8 w-8 rounded-l-none",
              libraryViewMode === "list" && "bg-accent",
            )}
            onClick={() => onSetViewMode("list")}
          >
            <List className="h-3.5 w-3.5" />
            <span className="sr-only">List view</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
