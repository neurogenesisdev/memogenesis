import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CARD_DOMAINS } from "@/lib/validation/cards";
import { DOMAIN_LABELS } from "@/lib/constants/domains";
import { importCards, ApiError } from "@/lib/api";
import type { ApkgImportResult } from "@/lib/apkg/reader";
import type { CardDomain, ImportCard } from "@/types/cards";

const MAX_FILE_SIZE_MB = 50;
const BATCH_SIZE = 500;

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImportComplete: () => void;
}

type Step = "select-file" | "preview" | "uploading" | "results";

interface ImportResults {
  imported: number;
  failed: number;
  deckName: string;
}

export function ImportDialog({
  open,
  onOpenChange,
  onImportComplete,
}: ImportDialogProps) {
  const [step, setStep] = useState<Step>("select-file");
  const [isParsing, setIsParsing] = useState(false);
  const [parseResult, setParseResult] = useState<ApkgImportResult | null>(null);
  const [domain, setDomain] = useState<CardDomain | "">("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState("");
  const [results, setResults] = useState<ImportResults | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setStep("select-file");
      setIsParsing(false);
      setParseResult(null);
      setDomain("");
      setUploadProgress(0);
      setUploadStatus("");
      setResults(null);
    }
  }, [open]);

  const handleFileSelect = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      // Clear the input so re-selecting the same file works
      event.target.value = "";

      // Client-side size check
      if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        toast.error(`File too large. Maximum size is ${MAX_FILE_SIZE_MB}MB.`);
        return;
      }

      setIsParsing(true);

      try {
        const buffer = await file.arrayBuffer();
        // Lazy-import the reader to avoid loading sql.js WASM until needed
        const { readApkg } = await import("@/lib/apkg/reader");
        const result = await readApkg(buffer);

        if (result.totalCards === 0) {
          toast.error("No cards found in this file.");
          setIsParsing(false);
          return;
        }

        setParseResult(result);
        setStep("preview");
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Failed to read the .apkg file.",
        );
      } finally {
        setIsParsing(false);
      }
    },
    [],
  );

  const handleImport = useCallback(async () => {
    if (!parseResult || domain === "") return;

    setStep("uploading");
    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Flatten all cards from all decks
    const allCards: ImportCard[] = [];
    for (const deck of parseResult.decks) {
      for (const card of deck.cards) {
        allCards.push({
          front: card.front,
          back: card.back,
          tags: card.tags,
          card_type: card.cardType,
        });
      }
    }

    const totalBatches = Math.ceil(allCards.length / BATCH_SIZE);
    let totalImported = 0;
    let totalFailed = 0;

    // Primary deck name for display
    const deckName =
      parseResult.decks.length === 1
        ? parseResult.decks[0]!.name
        : `${parseResult.decks.length} decks`;

    try {
      for (let i = 0; i < totalBatches; i++) {
        if (controller.signal.aborted) break;

        const batch = allCards.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE);

        if (totalBatches > 1) {
          setUploadStatus(`Uploading batch ${i + 1} of ${totalBatches}...`);
        } else {
          setUploadStatus("Uploading...");
        }

        const response = await importCards(
          {
            cards: batch,
            domain: domain as CardDomain,
            source_deck:
              parseResult.decks.length === 1
                ? parseResult.decks[0]!.name
                : undefined,
          },
          controller.signal,
        );

        totalImported += response.imported;
        totalFailed += response.failed;
        setUploadProgress(((i + 1) / totalBatches) * 100);
      }

      setResults({ imported: totalImported, failed: totalFailed, deckName });
      setStep("results");
    } catch (error) {
      if (controller.signal.aborted) return;

      if (error instanceof ApiError) {
        if (error.code === "RATE_LIMITED") {
          toast.error("Rate limited. Please wait and try again.");
        } else {
          toast.error(error.message);
        }
      } else {
        toast.error("An unexpected error occurred during import.");
      }
      setStep("preview");
    }
  }, [parseResult, domain]);

  const handleCancel = useCallback(() => {
    abortControllerRef.current?.abort();
    setStep("preview");
  }, []);

  const handleDone = useCallback(() => {
    onImportComplete();
    onOpenChange(false);
  }, [onImportComplete, onOpenChange]);

  const handleOpenChange = useCallback(
    (value: boolean) => {
      if (step === "uploading") return;
      onOpenChange(value);
    },
    [step, onOpenChange],
  );

  // Preview: first 5 cards across all decks
  const previewCards =
    parseResult?.decks.flatMap((d) => d.cards).slice(0, 5) ?? [];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={step !== "uploading"}
        className="max-h-[85vh] overflow-y-auto"
      >
        {/* --- Select File --- */}
        {step === "select-file" && (
          <>
            <DialogHeader>
              <DialogTitle>Import Cards</DialogTitle>
              <DialogDescription>
                Upload an .apkg file exported from Anki to import your existing
                cards.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col items-center gap-4 py-6">
              {isParsing ? (
                <div className="flex flex-col items-center gap-3">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <p className="text-sm text-muted-foreground">
                    Reading .apkg file...
                  </p>
                </div>
              ) : (
                <>
                  <div
                    className="flex w-full cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed p-8 transition-colors hover:border-primary/50 hover:bg-muted/50"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <FileUp className="h-10 w-10 text-muted-foreground/60" />
                    <div className="text-center">
                      <p className="text-sm font-medium">
                        Click to select .apkg file
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Maximum {MAX_FILE_SIZE_MB}MB
                      </p>
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".apkg"
                    className="hidden"
                    onChange={handleFileSelect}
                  />
                </>
              )}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
            </DialogFooter>
          </>
        )}

        {/* --- Preview --- */}
        {step === "preview" && parseResult && (
          <>
            <DialogHeader>
              <DialogTitle>Import Preview</DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              {/* Deck info */}
              <div className="text-sm">
                <span className="font-medium">
                  {parseResult.totalCards.toLocaleString()} cards
                </span>
                {parseResult.decks.length === 1 && (
                  <span className="text-muted-foreground">
                    {" "}
                    from &ldquo;{parseResult.decks[0]!.name}&rdquo;
                  </span>
                )}
                {parseResult.decks.length > 1 && (
                  <span className="text-muted-foreground">
                    {" "}
                    from {parseResult.decks.length} decks
                  </span>
                )}
              </div>

              {/* Warnings */}
              {parseResult.warnings.length > 0 && (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-1 text-sm text-amber-800 dark:text-amber-200">
                    {parseResult.warnings.map((w, i) => (
                      <p key={i}>{w}</p>
                    ))}
                  </div>
                </div>
              )}

              {/* Media warning */}
              <div className="flex items-start gap-2 rounded-md border p-3 text-sm text-muted-foreground">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Media files (images, audio) are not imported. Card text
                  content is preserved.
                </p>
              </div>

              {/* Card preview */}
              <div className="space-y-2">
                <p className="text-sm font-medium">Preview</p>
                <div className="space-y-1.5">
                  {previewCards.map((card, i) => (
                    <div
                      key={i}
                      className="rounded-md border bg-muted/30 px-3 py-2 text-sm"
                    >
                      <span className="text-muted-foreground">Q: </span>
                      {card.front.length > 80
                        ? card.front.slice(0, 80) + "..."
                        : card.front}
                    </div>
                  ))}
                  {parseResult.totalCards > 5 && (
                    <p className="text-xs text-muted-foreground">
                      ...and {(parseResult.totalCards - 5).toLocaleString()} more
                    </p>
                  )}
                </div>
              </div>

              {/* Domain selector */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Domain</label>
                <Select
                  value={domain}
                  onValueChange={(v) => setDomain(v as CardDomain)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select domain" />
                  </SelectTrigger>
                  <SelectContent>
                    {CARD_DOMAINS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {DOMAIN_LABELS[d] ?? d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleImport} disabled={domain === ""}>
                Import {parseResult.totalCards.toLocaleString()} cards
              </Button>
            </DialogFooter>
          </>
        )}

        {/* --- Uploading --- */}
        {step === "uploading" && (
          <div className="flex flex-col items-center gap-4 py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">{uploadStatus}</p>
            <Progress value={uploadProgress} className="w-full" />
            <Button variant="outline" size="sm" onClick={handleCancel}>
              Cancel
            </Button>
          </div>
        )}

        {/* --- Results --- */}
        {step === "results" && results && (
          <>
            <DialogHeader>
              <DialogTitle>Import Complete</DialogTitle>
            </DialogHeader>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400">
                <CheckCircle2 className="h-4 w-4" />
                Imported {results.imported.toLocaleString()} cards
                {results.deckName && (
                  <span className="text-muted-foreground">
                    from &ldquo;{results.deckName}&rdquo;
                  </span>
                )}
              </div>

              {results.failed > 0 && (
                <div className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
                  <XCircle className="h-4 w-4" />
                  {results.failed.toLocaleString()} cards could not be imported
                </div>
              )}
            </div>

            <DialogFooter>
              <Button onClick={handleDone}>Done</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
