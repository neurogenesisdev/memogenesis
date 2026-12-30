import { useState, useRef, useEffect, useCallback } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { useKeyboardShortcut, isMac } from "@/lib/hooks/useKeyboardShortcut";
import {
  generateFormSchema,
  type GenerateFormValues,
} from "@/lib/validation/cards";
import { useCardActions } from "@/lib/hooks/useCards";
import { useSettingsStore } from "@/stores/settings";
import { ApiError } from "@/lib/api";
import type { CardDomain } from "@/types/cards";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Sparkles,
  Loader2,
  Languages,
  BookOpen,
  Stethoscope,
  Calculator,
  Code,
  Landmark,
  Scale,
  Palette,
  Wrench,
  Brain,
  X,
  Check,
  ChevronsUpDown,
} from "lucide-react";
import {
  LANGUAGE_OPTIONS,
  getHookKeyForCode,
  BCP47_PATTERN,
} from "@/lib/constants/languages";

// ---------------------------------------------------------------------------
// Domain configuration
// ---------------------------------------------------------------------------

interface DomainOption {
  value: CardDomain;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DOMAIN_OPTIONS: DomainOption[] = [
  { value: "lang", label: "Language", description: "Vocabulary, grammar & translations", icon: Languages },
  { value: "general", label: "General Knowledge", description: "Academic facts, definitions, concepts", icon: BookOpen },
  { value: "med", label: "Medical", description: "Pharmacology, pathology, anatomy", icon: Stethoscope },
  { value: "stem-m", label: "Mathematics", description: "Formulas, theorems, proofs", icon: Calculator },
  { value: "stem-cs", label: "Computer Science", description: "Programming, algorithms, data structures", icon: Code },
  { value: "fin", label: "Finance", description: "CFA, CPA, accounting, investments", icon: Landmark },
  { value: "law", label: "Legal", description: "Bar exam, case law, statutes", icon: Scale },
  { value: "arts", label: "Arts & Humanities", description: "Art history, music, literature", icon: Palette },
  { value: "skill", label: "Hobbies & Skills", description: "Chess, cooking, sports, crafts", icon: Wrench },
  { value: "mem", label: "Memory Techniques", description: "Mnemonics, memory palaces, PAO", icon: Brain },
];


const MAX_HIGHLIGHTS = 5;
const MAX_HIGHLIGHT_LENGTH = 80;
const MAX_GUIDANCE_LENGTH = 500;

// Extension storage-handoff contract (see flashcard-extension/src/lib/storage.ts).
const CAPTURE_PAYLOAD_STORAGE_KEY = "memogenesis-capture-payload";

interface ExtensionCapturePayload {
  content: string;
  sourceUrl?: string;
  sourceTitle?: string;
  domain?: string;
  mode?: string;
  languageHint?: string;
  timestamp?: number;
}

function formatExtensionContent(
  content: string,
  mode: string | null,
  languageHint: string | null,
): string {
  if (mode !== "code") return content;
  const fenceLang = (languageHint ?? "").replace(/[\r\n]/g, "");
  return `\`\`\`${fenceLang}\n${content}\n\`\`\``;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface GenerateFormProps {
  onUsageExceeded?: () => void;
}

export function GenerateForm({ onUsageExceeded }: GenerateFormProps) {
  const { generateCards } = useCardActions();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<GenerateFormValues>({
    resolver: zodResolver(generateFormSchema),
    defaultValues: {
      content: "",
      contentType: "text" as const,
      domain: undefined,
      hookKey: undefined,
      cardStyle: "mixed",
      maxCards: 10,
    },
  });

  const selectedDomain = watch("domain");
  const maxCards = watch("maxCards");
  const contentValue = watch("content");
  const contentType = watch("contentType");
  const isDirective = contentType === "prompt";

  // Focus state (not part of react-hook-form)
  const [highlights, setHighlights] = useState<string[]>([]);
  const [freeText, setFreeText] = useState("");
  const [focusButtonPos, setFocusButtonPos] = useState<{ top: number; left: number } | null>(null);
  const [pendingSelection, setPendingSelection] = useState("");
  const highlightDivRef = useRef<HTMLDivElement>(null);

  // Extension capture metadata (UI-only — never sent to backend)
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceTitle, setSourceTitle] = useState<string | null>(null);

  // Language state (not in react-hook-form)
  const [sourceLanguage, setSourceLanguage] = useState(() => useSettingsStore.getState().userLanguage ?? "");
  const [outputLanguage, setOutputLanguage] = useState("");
  const [selectedLangCode, setSelectedLangCode] = useState('ja');
  const [langOpen, setLangOpen] = useState(false);
  const [customLangCode, setCustomLangCode] = useState('');
  const [customLangError, setCustomLangError] = useState('');

  // Extension handoff: read URL params on mount
  useEffect(() => {
    const content = searchParams.get("content");
    const domain = searchParams.get("domain");
    const rawSourceUrl = searchParams.get("source_url");
    const rawSourceTitle = searchParams.get("source_title");
    const mode = searchParams.get("mode");
    const languageHint = searchParams.get("language_hint");

    if (content) {
      setValue("content", formatExtensionContent(content, mode, languageHint));
    }
    if (domain && DOMAIN_OPTIONS.some((d) => d.value === domain)) {
      setValue("domain", domain as CardDomain);
    }

    // Validate source_url scheme (http/https only)
    if (rawSourceUrl) {
      try {
        const parsed = new URL(rawSourceUrl);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          setSourceUrl(rawSourceUrl);
          setSourceTitle(rawSourceTitle || null);
        }
      } catch {
        // Invalid URL — ignore silently
      }
    }

    // Clean URL params
    if (
      content ||
      domain ||
      rawSourceUrl ||
      rawSourceTitle ||
      mode ||
      languageHint
    ) {
      setSearchParams({}, { replace: true });
    }

  }, []);

  // Extension storage handoff via ?capture_key=<uuid>. Extension-injected
  // content script dispatches `memogenesis-capture` with the payload; we
  // populate the form and ack so it can clean up. 5s timeout falls back to
  // sessionStorage (auth-redirect scenario) or a toast.
  useEffect(() => {
    const captureKey = searchParams.get("capture_key");
    if (!captureKey) return;
    // Clean URL immediately
    setSearchParams({}, { replace: true });

    let processed = false;
    const applyPayload = (payload: ExtensionCapturePayload) => {
      if (processed) return;
      processed = true;

      if (typeof payload.content === "string" && payload.content.length > 0) {
        setValue(
          "content",
          formatExtensionContent(
            payload.content,
            payload.mode ?? null,
            payload.languageHint ?? null,
          ),
        );
      }
      if (
        payload.domain &&
        DOMAIN_OPTIONS.some((d) => d.value === payload.domain)
      ) {
        setValue("domain", payload.domain as CardDomain);
      }
      if (typeof payload.sourceUrl === "string") {
        try {
          const parsed = new URL(payload.sourceUrl);
          if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            setSourceUrl(payload.sourceUrl);
            setSourceTitle(payload.sourceTitle ?? null);
          }
        } catch {
          // ignore malformed url
        }
      }

      try {
        sessionStorage.setItem(
          CAPTURE_PAYLOAD_STORAGE_KEY,
          JSON.stringify(payload),
        );
      } catch {
        // quota exceeded or private mode — best-effort only
      }
    };

    const onData = (e: Event) => {
      const detail = (e as CustomEvent<{
        captureKey?: string;
        payload?: ExtensionCapturePayload;
      }>).detail;
      if (!detail?.payload || detail.captureKey !== captureKey) return;
      if (processed) return;
      applyPayload(detail.payload);
      document.dispatchEvent(
        new CustomEvent("memogenesis-capture-ack", {
          detail: { captureKey },
        }),
      );
    };
    document.addEventListener("memogenesis-capture", onData);

    const fallbackTimer = window.setTimeout(() => {
      if (processed) return;
      try {
        const raw = sessionStorage.getItem(CAPTURE_PAYLOAD_STORAGE_KEY);
        if (raw) {
          const cached = JSON.parse(raw) as ExtensionCapturePayload;
          applyPayload(cached);
          return;
        }
      } catch {
        // malformed cached payload — fall through to toast
      }
      toast.error("Capture timed out — paste your content directly.");
    }, 5_000);

    return () => {
      document.removeEventListener("memogenesis-capture", onData);
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  // Unified selection detection (desktop + mobile)
  useEffect(() => {
    let debounceId: number = 0;

    const showButtonForSelection = () => {
      const sel = window.getSelection();
      const div = highlightDivRef.current;
      if (!sel || sel.isCollapsed || !sel.toString().trim() || !div || !div.contains(sel.anchorNode)) {
        return;
      }
      const text = sel.toString().trim();
      if (!text) return;
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      setPendingSelection(text.slice(0, MAX_HIGHLIGHT_LENGTH));
      setFocusButtonPos({
        top: rect.top - 36,
        left: rect.left + rect.width / 2 - 45,
      });
    };

    const handleSelectionChange = () => {
      const sel = window.getSelection();
      const div = highlightDivRef.current;

      // Hide immediately when selection is empty or outside highlight div
      if (!sel || sel.isCollapsed || !sel.toString().trim() || !div || !div.contains(sel.anchorNode)) {
        clearTimeout(debounceId);
        setFocusButtonPos(null);
        setPendingSelection("");
        return;
      }

      // Debounce show (300ms) — prevents flash during mobile drag
      clearTimeout(debounceId);
      debounceId = window.setTimeout(showButtonForSelection, 300);
    };

    const handleTouchEnd = () => {
      // Short delay lets the browser finalize the selection after touch
      window.setTimeout(showButtonForSelection, 50);
    };

    const div = highlightDivRef.current;
    document.addEventListener("selectionchange", handleSelectionChange);
    div?.addEventListener("touchend", handleTouchEnd);
    return () => {
      clearTimeout(debounceId);
      document.removeEventListener("selectionchange", handleSelectionChange);
      div?.removeEventListener("touchend", handleTouchEnd);
    };
  }, []);

  // Clear floating button on scroll (prevents drift)
  useEffect(() => {
    const div = highlightDivRef.current;
    const clearButton = () => setFocusButtonPos(null);
    if (div) {
      div.addEventListener("scroll", clearButton);
    }
    window.addEventListener("scroll", clearButton, true);
    return () => {
      if (div) {
        div.removeEventListener("scroll", clearButton);
      }
      window.removeEventListener("scroll", clearButton, true);
    };
  }, []);

  const addHighlight = useCallback(() => {
    if (!pendingSelection || highlights.length >= MAX_HIGHLIGHTS) return;
    // Avoid duplicates
    if (!highlights.includes(pendingSelection)) {
      setHighlights((prev) => [...prev, pendingSelection]);
    }
    setPendingSelection("");
    setFocusButtonPos(null);
    window.getSelection()?.removeAllRanges();
  }, [pendingSelection, highlights]);

  const removeHighlight = useCallback((index: number) => {
    setHighlights((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const onSubmit = async (values: GenerateFormValues) => {
    const isDir = values.contentType === "prompt";

    // Derive userGuidance from highlights + freeText (skip in directive mode)
    const serialized = !isDir && highlights.length ? `Focus on: ${highlights.join("; ")}.` : "";
    const userGuidance = isDir ? undefined : ([serialized, freeText.trim()].filter(Boolean).join(" ").slice(0, MAX_GUIDANCE_LENGTH) || undefined);

    // Language fields: pass only the relevant one for the current domain
    const srcLang = values.domain === "lang" ? sourceLanguage.trim() || undefined : undefined;
    const outLang = values.domain !== "lang" ? outputLanguage.trim() || undefined : undefined;

    let hookKey = values.hookKey;
    let targetLanguage: string | undefined;

    if (values.domain === 'lang') {
      if (selectedLangCode === 'other') {
        const code = customLangCode.trim();
        if (!code || !BCP47_PATTERN.test(code)) {
          setCustomLangError('Enter a valid language code (e.g., "tl", "sw")');
          return;
        }
        setCustomLangError('');
        hookKey = 'default';
        targetLanguage = code;
      } else {
        hookKey = getHookKeyForCode(selectedLangCode);
        targetLanguage = selectedLangCode;
      }
    }

    try {
      await generateCards({
        content: values.content,
        domain: values.domain,
        cardStyle: values.cardStyle,
        maxCards: values.maxCards,
        hookKey,
        userGuidance,
        sourceLanguage: srcLang,
        outputLanguage: outLang,
        contentType: values.contentType,
        targetLanguage,
      });
    } catch (error) {
      if (error instanceof ApiError) {
        switch (error.code) {
          case "USAGE_EXCEEDED":
            onUsageExceeded?.();
            toast.error("Card limit reached", {
              description: "Upgrade your plan to generate more cards.",
            });
            return;
          case "RATE_LIMITED":
            toast.error("Too many requests", {
              description: "Please try again in a moment.",
            });
            return;
          case "VALIDATION_ERROR":
            // Inline errors handled by react-hook-form
            return;
          default:
            toast.error("Generation failed", {
              description: error.requestId
                ? `${error.message} (Reference: ${error.requestId})`
                : error.message || "Something went wrong. Please try again.",
            });
            return;
        }
      }
      toast.error("Network error", {
        description: "Could not reach the server. Check your connection.",
      });
    }
  };

  // Ctrl+Enter / ⌘+Enter to submit from textarea
  useKeyboardShortcut(
    { key: "Enter", ctrl: true },
    useCallback(() => { handleSubmit(onSubmit)(); }, [handleSubmit, onSubmit]),
    { enabled: !isSubmitting },
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Content type toggle */}
      <div className="space-y-2">
        <Label>Input mode</Label>
        <Controller
          name="contentType"
          control={control}
          render={({ field }) => (
            <ToggleGroup
              type="single"
              value={field.value}
              onValueChange={(val) => {
                if (val) field.onChange(val);
              }}
              className="justify-start"
            >
              <ToggleGroupItem value="text" className="text-xs">
                Source Material
              </ToggleGroupItem>
              <ToggleGroupItem value="prompt" className="text-xs">
                Directive
              </ToggleGroupItem>
            </ToggleGroup>
          )}
        />
      </div>

      {/* Source badge (extension capture metadata — UI-only) */}
      {sourceUrl && (
        <div className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Captured from:</span>
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate font-medium text-primary underline-offset-4 hover:underline"
          >
            {sourceTitle || sourceUrl}
          </a>
          <button
            type="button"
            onClick={() => { setSourceUrl(null); setSourceTitle(null); }}
            className="ml-auto shrink-0 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
            aria-label="Dismiss source"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Content */}
      <div className="space-y-2">
        <Label htmlFor="content">
          {isDirective ? "Directive" : "Content"}
          <span className="ml-1 text-xs font-normal text-muted-foreground">
            {isDirective
              ? "Describe what flashcards you want"
              : "Paste text to generate flashcards from"}
          </span>
        </Label>
        <Textarea
          id="content"
          placeholder={isDirective
            ? "e.g., Japanese directions vocabulary, WWII key battles, Python list comprehension patterns..."
            : "Paste article text, lecture notes, textbook excerpts..."}
          className={isDirective ? "min-h-[80px] resize-y" : "min-h-[160px] resize-y"}
          {...register("content")}
        />
        {errors.content && (
          <p className="text-sm text-destructive">{errors.content.message}</p>
        )}
      </div>

      {/* Focus section — highlight + guidance (hidden in directive mode) */}
      {!isDirective && contentValue.length >= 10 && (
        <div className="space-y-3">
          <Label>
            Focus
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              Select text below to highlight key terms, or add guidance
            </span>
          </Label>

          {/* Read-only content mirror for text selection */}
          <div
            ref={highlightDivRef}
            className="max-h-40 overflow-y-auto rounded-md border bg-muted/40 p-2 text-sm whitespace-pre-wrap select-text"
          >
            {contentValue}
          </div>

          {/* Floating "Add focus" button */}
          {focusButtonPos && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="fixed z-50 shadow-md"
              style={{ top: focusButtonPos.top, left: focusButtonPos.left }}
              disabled={highlights.length >= MAX_HIGHLIGHTS}
              onClick={addHighlight}
            >
              Add focus
            </Button>
          )}

          {/* Highlight pills */}
          {highlights.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {highlights.map((h, i) => (
                <Badge key={i} variant="secondary" className="gap-1 pr-1">
                  <span className="max-w-[10rem] truncate">{h}</span>
                  <button
                    type="button"
                    className="ml-0.5 rounded-sm p-0.5 hover:bg-muted"
                    onClick={() => removeHighlight(i)}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              <span className="text-xs text-muted-foreground">
                {highlights.length}/{MAX_HIGHLIGHTS}
              </span>
            </div>
          )}

          {/* Free-text guidance */}
          <div className="space-y-1.5">
            <Label htmlFor="guidance">
              Guidance
              <Badge variant="secondary" className="ml-1.5 text-[10px]">optional</Badge>
            </Label>
            <Textarea
              id="guidance"
              rows={2}
              className="resize-none"
              maxLength={MAX_GUIDANCE_LENGTH}
              placeholder="Optional: describe what to focus on (e.g. 'emphasize drug mechanisms', 'avoid historical context')"
              value={freeText}
              onChange={(e) => setFreeText(e.target.value)}
            />
            <p className={`text-right text-xs ${freeText.length > 480 ? "text-destructive" : "text-muted-foreground"}`}>
              {freeText.length}/{MAX_GUIDANCE_LENGTH}
            </p>
          </div>
        </div>
      )}

      {/* Domain + Language row */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Domain</Label>
          <Controller
            name="domain"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(val) => {
                  field.onChange(val);
                  // Set hookKey to "ja" when switching to lang (before Select mounts),
                  // clear it for non-lang domains so it's not sent in the request
                  setValue("hookKey", val === "lang" ? "ja" : undefined);
                  setSelectedLangCode("ja");
                  setCustomLangCode("");
                  setCustomLangError("");
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a domain" />
                </SelectTrigger>
                <SelectContent>
                  {DOMAIN_OPTIONS.map(({ value, label, description, icon: Icon }) => (
                    <SelectItem key={value} value={value}>
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <div>
                          <span>{label}</span>
                          <span className="ml-1.5 text-xs text-muted-foreground">
                            {description}
                          </span>
                        </div>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.domain && (
            <p className="text-sm text-destructive">{errors.domain.message}</p>
          )}
        </div>

        {/* Target language combobox — only for lang domain */}
        {selectedDomain === "lang" && (
          <div className="space-y-2">
            <Label>Target language</Label>
            <Popover open={langOpen} onOpenChange={setLangOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={langOpen}
                  className="w-full justify-between font-normal"
                >
                  {selectedLangCode === "other"
                    ? "Other language"
                    : LANGUAGE_OPTIONS.find((l) => l.code === selectedLangCode)?.label ?? "Select language"}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[min(250px,calc(100vw-2rem))] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search languages..." className="h-9" />
                  <CommandList>
                    <CommandEmpty>No language found.</CommandEmpty>
                    <CommandGroup heading="Specialized">
                      {LANGUAGE_OPTIONS.filter((l) => l.group === "specialized").map((lang) => (
                        <CommandItem
                          key={lang.code}
                          value={`${lang.label} ${lang.code}`}
                          onSelect={() => {
                            setSelectedLangCode(lang.code);
                            setValue("hookKey", lang.hookKey);
                            setCustomLangCode("");
                            setCustomLangError("");
                            setLangOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              selectedLangCode === lang.code ? "opacity-100" : "opacity-0",
                            )}
                          />
                          {lang.label}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                    <CommandGroup heading="Popular">
                      {LANGUAGE_OPTIONS.filter((l) => l.group === "popular").map((lang) => (
                        <CommandItem
                          key={lang.code}
                          value={`${lang.label} ${lang.code}`}
                          onSelect={() => {
                            setSelectedLangCode(lang.code);
                            setValue("hookKey", lang.hookKey);
                            setCustomLangCode("");
                            setCustomLangError("");
                            setLangOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              selectedLangCode === lang.code ? "opacity-100" : "opacity-0",
                            )}
                          />
                          {lang.label}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                    <CommandGroup>
                      <CommandItem
                        value="other language custom"
                        onSelect={() => {
                          setSelectedLangCode("other");
                          setValue("hookKey", "default");
                          setLangOpen(false);
                        }}
                      >
                        <Check
                          className={cn(
                            "mr-2 h-4 w-4",
                            selectedLangCode === "other" ? "opacity-100" : "opacity-0",
                          )}
                        />
                        Other language
                      </CommandItem>
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            {/* Free-text BCP-47 input for "Other" */}
            {selectedLangCode === "other" && (
              <div className="space-y-1.5">
                <Input
                  placeholder='Language code (e.g., "tl", "sw", "uk")'
                  value={customLangCode}
                  onChange={(e) => {
                    setCustomLangCode(e.target.value);
                    if (customLangError) setCustomLangError("");
                  }}
                  className={customLangError ? "border-destructive" : ""}
                />
                {customLangError && (
                  <p className="text-xs text-destructive">{customLangError}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Enter a BCP-47 language code
                </p>
              </div>
            )}
          </div>
        )}

        {/* Source language — for lang domain */}
        {selectedDomain === "lang" && (
          <div className="space-y-2">
            <Label htmlFor="source-language">Your language</Label>
            <Input
              id="source-language"
              placeholder="e.g. en, es, fr"
              value={sourceLanguage}
              onChange={(e) => setSourceLanguage(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Language for translations and explanations on produced cards.
            </p>
          </div>
        )}

        {/* Output language — for non-lang domains */}
        {selectedDomain && selectedDomain !== "lang" && (
          <div className="space-y-2">
            <Label htmlFor="output-language">Output language</Label>
            <Input
              id="output-language"
              placeholder="e.g. en, fr, de"
              value={outputLanguage}
              onChange={(e) => setOutputLanguage(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Leave blank to match your source content.
            </p>
          </div>
        )}
      </div>

      {/* Card style */}
      <div className="space-y-2">
        <Label>Card style</Label>
        <Controller
          name="cardStyle"
          control={control}
          render={({ field }) => (
            <ToggleGroup
              type="single"
              value={field.value}
              onValueChange={(val) => {
                if (val) field.onChange(val);
              }}
              className="justify-start"
            >
              <ToggleGroupItem value="basic" className="text-xs">
                Basic
              </ToggleGroupItem>
              <ToggleGroupItem value="cloze" className="text-xs">
                Cloze
              </ToggleGroupItem>
              <ToggleGroupItem value="mixed" className="text-xs">
                Mixed
              </ToggleGroupItem>
            </ToggleGroup>
          )}
        />
      </div>

      {/* Max cards slider */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label>Max cards</Label>
          <span className="text-sm tabular-nums text-muted-foreground">
            {maxCards}
          </span>
        </div>
        <Controller
          name="maxCards"
          control={control}
          render={({ field }) => (
            <Slider
              min={1}
              max={50}
              step={1}
              value={[field.value]}
              onValueChange={([val]) => field.onChange(val)}
            />
          )}
        />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>1</span>
          <span>50</span>
        </div>
      </div>

      {/* Submit */}
      <Button
        type="submit"
        className="w-full"
        size="lg"
        disabled={isSubmitting}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Generating...
          </>
        ) : (
          <>
            <Sparkles className="mr-2 h-4 w-4" />
            Generate Cards
          </>
        )}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {isMac() ? "⌘" : "Ctrl"}+Enter
      </p>
    </form>
  );
}
