import { useEffect, useMemo, useState } from "react";
import { BookmarkCheck, Search, Trash2 } from "lucide-react";
import { ContentSection, ReferenceEmptyState } from "@/components/reference-ui";
import { SiteLayout } from "@/components/SiteLayout";
import { useLearningProgress } from "@/components/gamification-ui/ProgressStore";
import { dictionary } from "@/data/dictionary";
import { updatePageMeta } from "@/lib/seo";

function normalize(value: string) {
  return value.toLocaleLowerCase("ru").replaceAll("ё", "е").trim();
}

export default function MyGlossaryPage() {
  const { progress, toggleSavedTerm } = useLearningProgress();
  const [query, setQuery] = useState("");
  const normalizedQuery = normalize(query);
  const savedTerms = useMemo(() => dictionary
    .filter((entry) => progress.savedTerms.includes(entry.term))
    .filter((entry) => !normalizedQuery || normalize(`${entry.term} ${entry.aliases.join(" ")} ${entry.definition}`).includes(normalizedQuery))
    .sort((first, second) => first.term.localeCompare(second.term, "ru")),
  [normalizedQuery, progress.savedTerms]);

  useEffect(() => {
    updatePageMeta({
      title: "Мой словарь терминов",
      description: "Личная подборка компьютерных терминов, сохранённая в этом браузере.",
      path: "/moj-slovar",
      noIndex: true,
    });
  }, []);

  return (
    <SiteLayout>
      <div className="refui refui-shell refui-subpage refui-my-glossary">
        <header className="refui-subpage-heading">
          <div className="refui-eyebrow">// личный словарь · {progress.savedTerms.length} из {dictionary.length}</div>
          <h1>Сохранённые понятия</h1>
          <p>Термины хранятся только в этом браузере. Добавляйте понятия из статей, чтобы вернуться к ним позже.</p>
        </header>
        <ContentSection eyebrow="// моя подборка" title="Изученные термины" count={`${progress.savedTerms.length} из ${dictionary.length}`}>
          {progress.savedTerms.length > 0 && (
            <div className="refui-search refui-glossary-search">
              <Search size={18} aria-hidden="true" />
              <label className="sr-only" htmlFor="my-glossary-search">Поиск по сохранённым понятиям</label>
              <input
                id="my-glossary-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Найти сохранённое понятие"
                data-testid="input-my-glossary-search"
              />
            </div>
          )}
          {savedTerms.length > 0 ? (
            <div className="refui-glossary-groups" data-testid="list-my-glossary">
              <dl className="refui-glossary-list">
                {savedTerms.map((entry) => (
                  <div className="refui-glossary-entry" key={entry.term} data-testid={`saved-term-${normalize(entry.term).replace(/\s+/g, "-")}`}>
                    <dt>{entry.term}</dt>
                    {entry.aliases.length > 0 && <dd className="refui-glossary-aliases"><span>Также называют:</span> {entry.aliases.join(", ")}</dd>}
                    <dd className="refui-glossary-definition">{entry.definition}</dd>
                    <dd className="refui-glossary-save-row">
                      <span><BookmarkCheck size={14} aria-hidden="true" /> Сохранено · +2 XP при первом добавлении</span>
                      <button type="button" onClick={() => toggleSavedTerm(entry.term)} data-testid={`button-remove-saved-term-${normalize(entry.term).replace(/\s+/g, "-")}`}>
                        <Trash2 size={14} aria-hidden="true" /> Убрать
                      </button>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            <ReferenceEmptyState
              title={query ? "Ничего не найдено" : "Пока нет сохранённых понятий"}
              message={query ? "Измените запрос или очистите поле поиска." : "Откройте словарь или нажмите на термин в статье, чтобы сохранить его сюда."}
              action={query ? <button type="button" className="refui-secondary-button" onClick={() => setQuery("")} data-testid="button-clear-my-glossary-search">Очистить поиск</button> : undefined}
            />
          )}
        </ContentSection>
      </div>
    </SiteLayout>
  );
}
