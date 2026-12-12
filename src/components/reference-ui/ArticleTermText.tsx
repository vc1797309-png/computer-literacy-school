import { useId, useMemo, useState } from "react";
import { Bookmark, BookmarkCheck, X } from "lucide-react";
import { Link } from "wouter";
import { dictionary, type DictionaryEntry } from "@/data/dictionary";
import { useLearningProgress } from "@/components/gamification-ui/ProgressStore";

const normalize = (value: string) => value.toLocaleLowerCase("ru").replaceAll("ё", "е").normalize("NFC");

const termMatchers = dictionary
  .flatMap((entry) => [entry.term, ...entry.aliases].map((alias) => ({ alias: alias.trim(), entry })))
  .filter(({ alias }) => alias.length >= 3)
  .sort((first, second) => second.alias.length - first.alias.length);

const entryByAlias = new Map<string, DictionaryEntry>(
  termMatchers.map(({ alias, entry }) => [normalize(alias), entry]),
);

const escapedMatchers = [...new Set(termMatchers.map(({ alias }) => alias))]
  .map((alias) => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

const termPattern = escapedMatchers
  ? new RegExp(`(^|[^a-zа-яё0-9])(${escapedMatchers})(?=$|[^a-zа-яё0-9])`, "giu")
  : null;

function TermPopup({ entry, text }: { entry: DictionaryEntry; text: string }) {
  const [open, setOpen] = useState(false);
  const { progress, toggleSavedTerm } = useLearningProgress();
  const isSaved = progress.savedTerms.includes(entry.term);
  const popupId = useId();

  return (
    <span className="refui-term-popover-wrap">
      <button
        type="button"
        className="refui-article-term"
        aria-expanded={open}
        aria-controls={popupId}
        onClick={() => setOpen((current) => !current)}
        data-testid={`article-term-${entry.term.replace(/[^a-zа-яё0-9]+/gi, "-").toLowerCase()}`}
      >
        {text}
      </button>
      {open && (
        <span className="refui-term-popover" id={popupId} role="group" aria-label={`Определение: ${entry.term}`}>
          <span className="refui-term-popover-heading">
            <strong>{entry.term}</strong>
            <button type="button" onClick={() => setOpen(false)} aria-label="Закрыть определение" data-testid="button-close-term-definition">
              <X size={15} aria-hidden="true" />
            </button>
          </span>
          <span className="refui-term-popover-definition">{entry.definition}</span>
          <span className="refui-term-popover-actions">
            <button type="button" onClick={() => toggleSavedTerm(entry.term)} data-testid={`button-save-article-term-${entry.term.replace(/[^a-zа-яё0-9]+/gi, "-").toLowerCase()}`}>
              {isSaved ? <BookmarkCheck size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
              {isSaved ? "Убрать из словаря" : "Взять в глоссарий"}
            </button>
            <Link href={`/slovar?q=${encodeURIComponent(entry.term)}`} data-testid={`link-open-term-${entry.term.replace(/[^a-zа-яё0-9]+/gi, "-").toLowerCase()}`}>
              Открыть в словаре
            </Link>
          </span>
        </span>
      )}
    </span>
  );
}

export function ArticleTermText({ text }: { text: string }) {
  const pieces = useMemo(() => {
    if (!termPattern || !text) return [{ text, entry: null as DictionaryEntry | null, match: "" }];
    const output: Array<{ text: string; entry: DictionaryEntry | null; match: string }> = [];
    let cursor = 0;

    for (const result of text.matchAll(termPattern)) {
      const matchIndex = result.index ?? 0;
      const boundary = result[1] ?? "";
      const matchedText = result[2] ?? "";
      const entry = entryByAlias.get(normalize(matchedText));
      const contentStart = matchIndex + boundary.length;

      if (contentStart > cursor) output.push({ text: text.slice(cursor, contentStart), entry: null, match: "" });
      if (entry) output.push({ text: "", entry, match: matchedText });
      else output.push({ text: matchedText, entry: null, match: "" });
      cursor = contentStart + matchedText.length;
    }

    if (cursor < text.length) output.push({ text: text.slice(cursor), entry: null, match: "" });
    return output.length ? output : [{ text, entry: null, match: "" }];
  }, [text]);

  return (
    <>
      {pieces.map((piece, index) => piece.entry
        ? <TermPopup key={`${piece.entry.term}-${index}`} entry={piece.entry} text={piece.match} />
        : <span key={`text-${index}`}>{piece.text}</span>)}
    </>
  );
}
