import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { Check, X } from "lucide-react";

export function ReferencePage({ children }: { children: ReactNode }) {
  return <div className="refui-page">{children}</div>;
}

export function AlphabetIndex({
  letters,
  activeLetter,
  onSelect,
  disabledLetters = [],
  label = "Переход к букве",
}: {
  letters: string[];
  activeLetter?: string;
  onSelect: (letter: string) => void;
  disabledLetters?: string[];
  label?: string;
}) {
  const disabled = new Set(disabledLetters);
  return (
    <nav className="refui refui-alphabet" aria-label={label}>
      {letters.map((letter) => (
        <button
          className="refui-letter"
          key={letter}
          type="button"
          aria-current={activeLetter === letter ? "true" : undefined}
          disabled={disabled.has(letter)}
          onClick={() => onSelect(letter)}
          data-testid={`reference-letter-${letter.toLowerCase()}`}
        >
          {letter}
        </button>
      ))}
    </nav>
  );
}

export function StatusFooter({
  status = "Справочник доступен",
  version,
  updated,
  children,
}: {
  status?: string;
  version?: string;
  updated?: string;
  children?: ReactNode;
}) {
  return (
    <footer className="refui refui-shell refui-footer" data-testid="reference-status-footer">
      <span className="refui-status"><span className="refui-status-dot" aria-hidden="true" />{status}</span>
      <div className="refui-footer-details">
        {children ?? [version, updated].filter(Boolean).join(" · ")}
      </div>
    </footer>
  );
}

export type SearchDialogProps = {
  open: boolean;
  query: string;
  onOpenChange: (open: boolean) => void;
  onQueryChange: (query: string) => void;
  onSubmit?: () => void;
  activeResultIndex?: number;
  onActiveResultIndexChange?: (index: number) => void;
  resultCount?: number;
  children?: ReactNode;
  results?: ReactNode;
  placeholder?: string;
  title?: string;
};

export function SearchDialog({
  open,
  query,
  onOpenChange,
  onQueryChange,
  onSubmit,
  activeResultIndex = 0,
  onActiveResultIndexChange,
  resultCount = 0,
  children,
  results,
  placeholder = "Что нужно найти?",
  title = "Поиск по справочнику",
}: SearchDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      window.requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      className="refui refui-dialog-backdrop"
      ref={dialogRef}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onOpenChange(false);
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onOpenChange(false);
      }}
      onClose={() => {
        if (open) onOpenChange(false);
      }}
      data-testid="reference-search-dialog"
    >
      <div className="refui-dialog">
        <div className="refui-dialog-top">
          <div className="refui-search">
            <label className="sr-only" htmlFor="reference-dialog-search">{title}</label>
            <input
              ref={inputRef}
              id="reference-dialog-search"
              type="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={open && resultCount > 0}
              aria-controls="reference-dialog-results-list"
              aria-activedescendant={resultCount > 0 ? `reference-search-result-${activeResultIndex}` : undefined}
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" && resultCount > 0) {
                  event.preventDefault();
                  onActiveResultIndexChange?.(Math.min(resultCount - 1, activeResultIndex + 1));
                } else if (event.key === "ArrowUp" && resultCount > 0) {
                  event.preventDefault();
                  onActiveResultIndexChange?.(Math.max(0, activeResultIndex - 1));
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  onSubmit?.();
                }
              }}
              placeholder={placeholder}
              data-testid="reference-dialog-search-input"
            />
          </div>
          <button className="refui-dialog-close" type="button" onClick={() => onOpenChange(false)} aria-label="Закрыть поиск" data-testid="reference-dialog-close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="refui-dialog-results" aria-live="polite" id="reference-dialog-results" data-testid="reference-dialog-results">
          {results ?? children}
        </div>
        <div className="refui-dialog-hint"><Check size={12} aria-hidden="true" /> Esc — закрыть · Enter — открыть результат</div>
      </div>
    </dialog>
  );
}
