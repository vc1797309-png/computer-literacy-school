import { useEffect, useMemo, useState } from "react";
import { Bookmark, BookmarkCheck, BookOpen, Search, X } from "lucide-react";
import { Link } from "wouter";
import { useLearningProgress } from "@/components/gamification-ui/ProgressStore";
import { AlphabetIndex } from "@/components/reference-ui/ReferenceUtilities";
import { ContentSection, ReferenceEmptyState } from "@/components/reference-ui";
import { SiteLayout } from "@/components/SiteLayout";
import { dictionary, russianAlphabet } from "@/data/dictionary";
import { updatePageMeta } from "@/lib/seo";
import { pluralizeRu } from "@/lib/russian";

function normalize(value: string) {
  return value.toLocaleLowerCase("ru").replaceAll("ё", "е").normalize("NFC").trim();
}

export default function GlossaryPage() {
  const { progress, toggleSavedTerm } = useLearningProgress();
  const [query, setQuery] = useState("");
  const [activeLetter, setActiveLetter] = useState<string | undefined>();
  const normalizedQuery = normalize(query);
  const availableLetters = useMemo(() => new Set(
    dictionary.map((entry) => normalize(entry.term).charAt(0).toLocaleUpperCase("ru")),
  ), []);

  useEffect(() => {
    const initialQuery = new URLSearchParams(window.location.search).get("q");
    if (initialQuery) setQuery(initialQuery);
    updatePageMeta({
      title: "Словарь компьютерных терминов",
      description: `Понятные определения компьютерных слов и технологий для начинающих. ${dictionary.length} терминов с синонимами и объяснениями.`,
      path: "/slovar",
    });
  }, []);

  const matchingTerms = useMemo(() => dictionary.filter((entry) => {
    const matchesText = !normalizedQuery
      || normalize(`${entry.term} ${entry.aliases.join(" ")} ${entry.definition}`).includes(normalizedQuery);
    const matchesLetter = !activeLetter || normalize(entry.term).charAt(0).toLocaleUpperCase("ru") === activeLetter;
    return matchesText && matchesLetter;
  }).sort((first, second) => first.term.localeCompare(second.term, "ru")), [activeLetter, normalizedQuery]);

  const groupedTerms = useMemo(() => matchingTerms.reduce<Record<string, typeof matchingTerms>>((groups, entry) => {
    (groups[entry.category] ??= []).push(entry);
    return groups;
  }, {}), [matchingTerms]);

  return (
    <SiteLayout>
      <div className="refui refui-shell refui-subpage refui-glossary">
        <header className="refui-subpage-heading refui-glossary-heading">
          <div className="refui-eyebrow">// словарь · {pluralizeRu(dictionary.length, "понятие", "понятия", "понятий")}</div>
          <h1>Словарь компьютерных терминов</h1>
          <p>Незнакомое слово? Здесь его можно найти по названию, синониму или объяснению — без сложных формулировок.</p>
          <div className="refui-glossary-note"><BookOpen size={17} aria-hidden="true" /> Определения помогают понять статьи и настройки, а не требуют запоминания.</div>
        </header>

        <ContentSection eyebrow="// поиск" title="Найти понятие" count={`${pluralizeRu(matchingTerms.length, "термин", "термина", "терминов")} из ${dictionary.length}`}>
          <div className="refui-search refui-glossary-search">
            <Search size={18} aria-hidden="true" />
            <label className="sr-only" htmlFor="glossary-search">Найти термин в словаре</label>
            <input
              id="glossary-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Например: папка, пароль, браузер…"
              autoComplete="off"
              data-testid="input-glossary-search"
            />
            {query && (
              <button type="button" className="refui-search-clear" onClick={() => setQuery("")} aria-label="Очистить поиск" data-testid="button-clear-glossary-search">
                <X size={17} aria-hidden="true" />
              </button>
            )}
          </div>
          <AlphabetIndex
            letters={russianAlphabet}
            disabledLetters={russianAlphabet.filter((letter) => !availableLetters.has(letter))}
            activeLetter={activeLetter}
            onSelect={(letter) => setActiveLetter((current) => current === letter ? undefined : letter)}
            label="Фильтр терминов по первой букве"
          />
        </ContentSection>

        <ContentSection eyebrow={normalizedQuery || activeLetter ? "// результаты" : "// все термины"} title={normalizedQuery ? `По запросу «${query}»` : activeLetter ? `На букву «${activeLetter}»` : "Все понятия"} id="glossary-results" count={pluralizeRu(matchingTerms.length, "термин", "термина", "терминов")}>
          {matchingTerms.length ? (
          <div className="refui-glossary-groups" data-testid="list-glossary-results">
              {Object.entries(groupedTerms).map(([category, terms]) => (
                <section className="refui-glossary-group" key={category} aria-labelledby={`glossary-category-${category.replace(/\s+/g, "-")}`}>
                  <div className="refui-glossary-group-heading">
                    <h3 id={`glossary-category-${category.replace(/\s+/g, "-")}`}>{category}</h3>
                     <span>{pluralizeRu(terms.length, "термин", "термина", "терминов")}</span>
                  </div>
                  <dl className="refui-glossary-list">
                    {terms.map((entry) => (
                      <div className="refui-glossary-entry" key={entry.term} data-testid={`item-glossary-${normalize(entry.term).replace(/\s+/g, "-")}`}>
                        <dt>{entry.term}</dt>
                        {entry.aliases.length > 0 && <dd className="refui-glossary-aliases"><span>Также называют:</span> {entry.aliases.join(", ")}</dd>}
                        <dd className="refui-glossary-definition">{entry.definition}</dd>
                        <dd className="refui-glossary-save-row">
                          <button type="button" onClick={() => toggleSavedTerm(entry.term)} aria-pressed={progress.savedTerms.includes(entry.term)} data-testid={`button-save-glossary-term-${normalize(entry.term).replace(/[^\p{L}\p{N}]+/gu, "-")}`}>
                            {progress.savedTerms.includes(entry.term) ? <BookmarkCheck size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
                            {progress.savedTerms.includes(entry.term) ? "Убрать из моего словаря" : "Взять в глоссарий · +2 XP"}
                          </button>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          ) : (
            <ReferenceEmptyState
              title="Такого понятия пока не нашли"
              message="Попробуйте более короткий запрос или выберите другую букву."
              action={<button type="button" className="refui-secondary-button" onClick={() => { setQuery(""); setActiveLetter(undefined); }}>Показать все термины</button>}
            />
          )}
        </ContentSection>
        <div className="refui refui-shell refui-glossary-footnote">
          <span>Термины объясняются в контексте обычных задач.</span>
          <div className="refui-glossary-footer-actions">
            <Link href="/moj-slovar" data-testid="glossary-open-my-list">Мой словарь · {progress.savedTerms.length}</Link>
            <Link href="/" data-testid="glossary-back-catalog">Вернуться в каталог</Link>
          </div>
        </div>
      </div>
    </SiteLayout>
  );
}
