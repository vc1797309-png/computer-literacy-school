import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, BookOpen, Search } from "lucide-react";
import { Link, useLocation } from "wouter";
import { articleHref, referenceArticles, sectionHref, referenceSections } from "@/data/catalog";
import { dictionary } from "@/data/dictionary";
import { quickAnswers } from "@/data/faq";
import searchSynonyms from "@/data/searchSynonyms.json";
import { SearchDialog } from "./ReferenceUtilities";

type SearchResult = {
  id: string;
  title: string;
  description: string;
  href: string;
  type: string;
  score: number;
};

const searchGroups = [
  { title: "Статьи", types: new Set(["Статья", "Раздел"]) },
  { title: "Термины", types: new Set(["Термин"]) },
  { title: "Вопросы", types: new Set(["Вопрос"]) },
];

type SearchContextValue = {
  openSearch: (query?: string) => void;
};

const SearchContext = createContext<SearchContextValue | null>(null);
let searchIndexPromise: Promise<Record<string, string>> | null = null;

function normalize(value: string) {
  return value
    .toLocaleLowerCase("ru")
    .replaceAll("ё", "е")
    .replace(/[\u2010-\u2015-]/g, " ")
    .replace(/\s+/g, " ")
    .normalize("NFC")
    .trim();
}

function editDistanceAtMostOne(first: string, second: string) {
  if (Math.abs(first.length - second.length) > 1) return false;
  let firstIndex = 0;
  let secondIndex = 0;
  let edits = 0;
  while (firstIndex < first.length && secondIndex < second.length) {
    if (first[firstIndex] === second[secondIndex]) {
      firstIndex += 1;
      secondIndex += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (first.length > second.length) firstIndex += 1;
    else if (second.length > first.length) secondIndex += 1;
    else {
      firstIndex += 1;
      secondIndex += 1;
    }
  }
  if (firstIndex < first.length || secondIndex < second.length) edits += 1;
  return edits <= 1;
}

function scoreText(query: string, value: string, allowFuzzy: boolean) {
  const text = normalize(value);
  if (!text) return 0;
  if (text.includes(query)) return 100;
  const tokens = query.split(" ").filter((token) => token.length > 1);
  if (!tokens.length) return 0;
  const words = text.split(/[^a-zа-яё0-9]+/i).filter(Boolean);
  let matched = 0;
  let fuzzyMatched = 0;
  for (const token of tokens) {
    if (text.includes(token) || words.some((word) => word.startsWith(token))) {
      matched += 1;
      continue;
    }
    if (allowFuzzy && token.length >= 5 && words.some((word) => word.length >= 4 && editDistanceAtMostOne(token, word))) {
      matched += 1;
      fuzzyMatched += 1;
    }
  }
  if (matched !== tokens.length) return 0;
  return 60 - fuzzyMatched * 8;
}

function searchVariants(query: string) {
  const variants = new Set([query]);
  for (const synonymGroup of searchSynonyms) {
    const normalizedAliases = synonymGroup.map(normalize);
    if (normalizedAliases.some((alias) => query.includes(alias) || alias.includes(query))) {
      normalizedAliases.forEach((alias) => variants.add(alias));
    }
  }
  return [...variants];
}

function highlightText(value: string, terms: string[]) {
  const escapedTerms = [...new Set(terms.filter((term) => term.length >= 2))]
    .sort((first, second) => second.length - first.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "[\\s‐‑–—-]+"));
  if (!escapedTerms.length) return value;
  const splitPattern = new RegExp(`(${escapedTerms.join("|")})`, "giu");
  const exactPattern = new RegExp(`^(?:${escapedTerms.join("|")})$`, "iu");
  return value.split(splitPattern).map((part, index) => (
    exactPattern.test(part)
      ? <mark className="refui-search-highlight" key={`match-${index}`}>{part}</mark>
      : part
  ));
}

function articleTextIndex() {
  if (!searchIndexPromise) {
    const request = fetch(`${import.meta.env.BASE_URL}data/search-index.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`Поисковый индекс недоступен (${response.status}).`);
        return response.json() as Promise<Record<string, string>>;
      })
      .catch((error: unknown) => {
        if (searchIndexPromise === request) searchIndexPromise = null;
        throw error;
      });
    searchIndexPromise = request;
  }
  return searchIndexPromise;
}

export function SearchProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeResultIndex, setActiveResultIndex] = useState(0);
  const [articleIndex, setArticleIndex] = useState<Record<string, string>>({});
  const [searchError, setSearchError] = useState(false);
  const [searchIndexRetry, setSearchIndexRetry] = useState(0);
  const [, setLocation] = useLocation();

  const retrySearchIndex = useCallback(() => {
    searchIndexPromise = null;
    setSearchError(false);
    setSearchIndexRetry((retry) => retry + 1);
  }, []);

  const openSearch = (initialQuery = "") => {
    setQuery(initialQuery);
    setActiveResultIndex(0);
    setOpen(true);
  };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    if (!open || !query.trim() || Object.keys(articleIndex).length || searchError) return;
    let current = true;
    articleTextIndex()
      .then((index) => {
        if (current) {
          setArticleIndex(index);
          setSearchError(false);
        }
      })
      .catch(() => {
        if (current) setSearchError(true);
      });
    return () => {
      current = false;
    };
  }, [articleIndex, open, query, searchError, searchIndexRetry]);

  useEffect(() => {
    if (!searchError) return;
    const retryWhenOnline = () => retrySearchIndex();
    window.addEventListener("online", retryWhenOnline);
    return () => window.removeEventListener("online", retryWhenOnline);
  }, [retrySearchIndex, searchError]);

  const results = useMemo(() => {
    const normalizedQuery = normalize(query);
    if (!normalizedQuery) {
      return quickAnswers.slice(0, 6).map((item, index) => ({
        id: `popular-${item.id}`,
        title: item.question,
        description: item.preview,
        href: articleHref(item.articleSlug),
        type: "Вопрос",
        score: 100 - index,
      }));
    }

    const variants = searchVariants(normalizedQuery);
    const score = (value: string, allowFuzzy = true) => Math.max(
      ...variants.map((variant) => scoreText(variant, value, allowFuzzy)),
      0,
    );
    const ranked: SearchResult[] = [];

    quickAnswers.forEach((item) => {
      const resultScore = score(`${item.question} ${item.preview}`);
      if (resultScore) ranked.push({
        id: `faq-${item.id}`,
        title: item.question,
        description: item.preview,
        href: articleHref(item.articleSlug),
        type: "Вопрос",
        score: resultScore + 12,
      });
    });

    referenceArticles.forEach((article) => {
      const resultScore = Math.max(
        score(`${article.title} ${article.summary}`),
        score(articleIndex[article.slug] ?? "", false) ? 42 : 0,
      );
      if (resultScore) ranked.push({
        id: `article-${article.slug}`,
        title: article.title,
        description: article.summary,
        href: articleHref(article.slug),
        type: "Статья",
        score: resultScore,
      });
    });

    dictionary.forEach((entry) => {
      const resultScore = score(`${entry.term} ${entry.aliases.join(" ")} ${entry.definition}`);
      if (resultScore) ranked.push({
        id: `term-${entry.term}`,
        title: entry.term,
        description: entry.definition,
        href: `/slovar?q=${encodeURIComponent(entry.term)}`,
        type: "Термин",
        score: resultScore,
      });
    });

    referenceSections.forEach((section) => {
      const resultScore = score(`${section.title} ${section.description}`, false);
      if (resultScore) ranked.push({
        id: `section-${section.id}`,
        title: section.title,
        description: section.description,
        href: sectionHref(section.id),
        type: "Раздел",
        score: resultScore,
      });
    });

    const seen = new Set<string>();
    return ranked
      .sort((first, second) => second.score - first.score)
      .filter((result) => {
        if (seen.has(result.href)) return false;
        seen.add(result.href);
        return true;
      })
      .slice(0, 12);
  }, [articleIndex, query]);
  const groupedResults = searchGroups
    .map((group) => ({
      title: group.title,
      results: results.filter((result) => group.types.has(result.type)),
    }))
    .filter((group) => group.results.length > 0);
  let visibleIndex = 0;
  const resultGroups = groupedResults.map((group) => ({
    ...group,
    results: group.results.map((result) => ({ ...result, index: visibleIndex++ })),
  }));
  const navigableResults = resultGroups.flatMap((group) => group.results);
  const highlightTerms = query.trim() ? searchVariants(normalize(query)) : [];

  useEffect(() => {
    if (!open || navigableResults.length === 0) return;
    document
      .getElementById(`reference-search-result-${activeResultIndex}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeResultIndex, navigableResults.length, open]);

  return (
    <SearchContext.Provider value={{ openSearch }}>
      {children}
      <SearchDialog
        open={open}
        query={query}
        onOpenChange={setOpen}
        onQueryChange={(nextQuery) => {
          setQuery(nextQuery);
          setActiveResultIndex(0);
        }}
        activeResultIndex={activeResultIndex}
        onActiveResultIndexChange={setActiveResultIndex}
        resultCount={navigableResults.length}
        onSubmit={() => {
          const selectedResult = navigableResults[activeResultIndex];
          if (!selectedResult) return;
          setLocation(selectedResult.href);
          setOpen(false);
        }}
        placeholder="Например: Wi‑Fi, пароль, синий экран…"
        results={(
          <>
            {searchError && (
              <div className="refui-search-index-notice" role="status" data-testid="search-index-error">
                <span>Поиск по тексту статей временно недоступен. По названиям, описаниям и терминам искать можно.</span>
                <button type="button" onClick={retrySearchIndex} data-testid="button-retry-search-index">
                  Повторить
                </button>
              </div>
            )}
            <div className="refui-search-results" id="reference-dialog-results-list" role="listbox" aria-label="Результаты поиска">
              {resultGroups.map((group) => (
                <section className="refui-search-group" key={group.title} role="group" aria-label={group.title}>
                  <h3>{group.title}</h3>
                  {group.results.map((result) => (
                    <Link
                      id={`reference-search-result-${result.index}`}
                      key={result.id}
                      href={result.href}
                      className={`refui-search-result${activeResultIndex === result.index ? " is-active" : ""}`}
                      role="option"
                      aria-selected={activeResultIndex === result.index}
                      onMouseMove={() => setActiveResultIndex(result.index)}
                      onClick={() => setOpen(false)}
                      data-testid={`search-result-${result.id}`}
                    >
                      <span className="refui-search-result-icon" aria-hidden="true">
                        {result.type === "Термин" ? <BookOpen size={15} /> : <Search size={15} />}
                      </span>
                      <span className="refui-search-result-copy">
                        <span className="refui-search-result-meta">{result.type}</span>
                        <strong>{highlightText(result.title, highlightTerms)}</strong>
                        <span>{highlightText(result.description, highlightTerms)}</span>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  ))}
                </section>
              ))}
            </div>
            {!results.length && (
              <p className="refui-search-empty" role="status">
                {query.trim()
                  ? "Пока ничего не найдено. Попробуйте другое слово или его синоним."
                  : "Введите вопрос, термин или название статьи."}
              </p>
            )}
          </>
        )}
      />
    </SearchContext.Provider>
  );
}

export function useReferenceSearch() {
  const context = useContext(SearchContext);
  if (!context) throw new Error("useReferenceSearch должен использоваться внутри SearchProvider.");
  return context;
}
