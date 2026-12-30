import { useCallback, useEffect, useRef } from "react";
import { useLibraryUndoDelete } from "@/lib/hooks/useCards";
import * as api from "@/lib/api";
import type { LibraryCard } from "@/types/cards";
import { toast } from "sonner";

interface PendingDelete {
  card: LibraryCard;
  index: number;
  timeoutId: ReturnType<typeof setTimeout>;
}

export function useUndoDelete() {
  const { removeLibraryCardLocally, restoreLibraryCard } = useLibraryUndoDelete();

  const pendingDeletes = useRef<Map<string, PendingDelete>>(new Map());

  const handleDelete = useCallback((id: string) => {
    const result = removeLibraryCardLocally(id);
    if (!result) return;

    const existing = pendingDeletes.current.get(id);
    if (existing) clearTimeout(existing.timeoutId);

    const timeoutId = setTimeout(async () => {
      pendingDeletes.current.delete(id);
      try {
        await api.deleteCard(id);
      } catch {
        // fire-and-forget — card already removed from UI
      }
    }, 5000);

    pendingDeletes.current.set(id, { card: result.card, index: result.index, timeoutId });

    toast("Card deleted", {
      action: {
        label: "Undo",
        onClick: () => {
          const pending = pendingDeletes.current.get(id);
          if (pending) {
            clearTimeout(pending.timeoutId);
            pendingDeletes.current.delete(id);
            restoreLibraryCard(pending.card, pending.index);
          }
        },
      },
      duration: 5000,
    });
  }, [removeLibraryCardLocally, restoreLibraryCard]);

  // Flush pending deletes on unmount
  useEffect(() => {
    return () => {
      for (const [, { timeoutId }] of pendingDeletes.current.entries()) {
        clearTimeout(timeoutId);
      }
      for (const [id] of pendingDeletes.current.entries()) {
        api.deleteCard(id).catch(() => {});
      }
      pendingDeletes.current.clear();
    };
  }, []);

  return { handleDelete };
}
