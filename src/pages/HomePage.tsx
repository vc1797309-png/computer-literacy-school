import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ArrowRight, BookOpen, CircleHelp, Search, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import diagnostics from "@/data/diagnostics.json";
import { ContentSection, HeroSearch, QuickAnswers, CatalogFilters, CatalogCards, DictionaryTerms, DiagnosticPanels, ReferenceEmptyState } from "@/components/reference-ui";
import { LearningPathCards } from "@/components/reference-ui/LearningPathCards";
import { AlphabetIndex } from "@/components/reference-ui/ReferenceUtilities";
import { SiteLayout } from "@/components/SiteLayout";
import { useReferenceSearch } from "@/components/reference-ui/SearchProvider";
import { useLearningProgress } from "@/components/gamification-ui/ProgressStore";
import { articleHref, referenceArticles, referenceSections, sectionHref } from "@/data/catalog";
import { dictionary, russianAlphabet } from "@/data/dictionary";
import { learningPaths } from "@/data/learningPaths";
import { quickAnswers } from "@/data/faq";
import { updatePageMeta } from "@/lib/seo";
import { pluralizeRu } from "@/lib/russian";

const catalogFilters = [
  { id: "all", label: "Все темы" },
  { id: "basic", label: "Базовые навыки" },
  { id: "programming", label: "Программирование" },
  { id: "advanced", label: "Продвинутые темы" },
  { id: "adjacent", label: "Смежные темы" },
];

const searchChips = [
  { label: "Wi‑Fi", query: "Wi-Fi" },
  { label: "Пароль", query: "пароль" },
  { label: "Синий экран", query: "синий экран" },
  { label: "Флешка", query: "флешка" },
];

function normalize(value: string) {
  return value.toLocaleLowerCase("ru").replaceAll("ё", "е").normalize("NFC").trim();
}

export default function HomePage() {
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [termQuery, setTermQuery] = useState("");
  const [activeLetter, setActiveLetter] = useState<string | undefined>();
  const { openSearch } = useReferenceSearch();
  const { progress } = useLearningProgress();

  useEffect(() => {
    updatePageMeta({
      title: "Понятный компьютер — IT-справочник простыми словами",
      description: `Короткие ответы о компьютерах, интернете, безопасности и программах. ${pluralizeRu(referenceArticles.length, "статья", "статьи", "статей")}, ${pluralizeRu(referenceSections.length, "раздел", "раздела", "разделов")} и словарь терминов для начинающих.`,
      path: "/",
    });
  }, []);

  const filteredSections = useMemo(() => referenceSections.filter((section) => (
    activeFilter === "all"
    || section.category === activeFilter
    || (activeFilter === "adjacent" && section.category === "career-marketing")
  )), [activeFilter]);

  const visibleTerms = useMemo(() => {
    const normalized = normalize(termQuery);
    return dictionary
      .filter((entry) => !normalized || normalize(`${entry.term} ${entry.aliases.join(" ")} ${entry.definition}`).includes(normalized))
      .slice(0, 8);
  }, [termQuery]);

  const alphabetResults = useMemo(() => {
    if (!activeLetter) return [];
    const articleResults = referenceArticles
      .filter((article) => normalize(article.title).charAt(0).toLocaleUpperCase("ru") === activeLetter)
      .map((article) => ({ id: `article-${article.slug}`, title: article.title, subtitle: article.summary, href: articleHref(article.slug), kind: "Статья" }));
    const termResults = dictionary
      .filter((entry) => normalize(entry.term).charAt(0).toLocaleUpperCase("ru") === activeLetter)
      .map((entry) => ({ id: `term-${entry.term}`, title: entry.term, subtitle: entry.definition, href: `/slovar?q=${encodeURIComponent(entry.term)}`, kind: "Термин" }));
    return [...articleResults, ...termResults].slice(0, 24);
  }, [activeLetter]);
  const availableAlphabetLetters = useMemo(() => new Set([
    ...referenceArticles.map((article) => normalize(article.title).charAt(0).toLocaleUpperCase("ru")),
    ...dictionary.map((entry) => normalize(entry.term).charAt(0).toLocaleUpperCase("ru")),
  ]), []);
  const recentArticles = useMemo(() => progress.viewedArticles
    .map(({ slug }) => referenceArticles.find((article) => article.slug === slug))
    .filter((article): article is (typeof referenceArticles)[number] => Boolean(article))
    .slice(0, 4)
    .map((article) => ({
      id: article.slug,
      title: article.title,
      preview: article.summary,
      href: articleHref(article.slug),
    })),
  [progress.viewedArticles]);

  const heroStyle = {
    "--ref-hero-image": `url("${import.meta.env.BASE_URL}images/it-reference.webp")`,
  } as CSSProperties;

  return (
    <SiteLayout>
      <div className="refui-home">
        <HeroSearch
          title="Понятный справочник по компьютеру"
          description="Настройки, термины и решения проблем — простыми словами, спокойно и по делу."
          query={query}
          onQueryChange={setQuery}
          onSubmit={() => openSearch(query)}
          placeholder="Например: Wi‑Fi, пароль, синий экран…"
          note="Без регистрации и установки программ. Если шаг рискованный — подскажем остановиться."
          style={heroStyle}
        />
        <div className="refui refui-shell refui-search-chips" aria-label="Популярные запросы">
          <span>Часто ищут:</span>
          {searchChips.map((chip) => (
            <button
              type="button"
              key={chip.label}
              onClick={() => {
                setQuery(chip.query);
                openSearch(chip.query);
              }}
              data-testid={`reference-search-chip-${chip.label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {recentArticles.length > 0 && (
          <QuickAnswers title="Вы недавно смотрели" items={recentArticles} />
        )}

        <QuickAnswers
          title="Частые вопросы"
          items={quickAnswers.map((answer) => ({
            id: answer.id,
            title: answer.question,
            preview: answer.preview,
            href: articleHref(answer.articleSlug),
          }))}
        />

        <ContentSection
          eyebrow="// короткие маршруты"
          title="С чего начать"
          id="learning-paths"
          count={pluralizeRu(learningPaths.length, "маршрут", "маршрута", "маршрутов")}
        >
          <p className="refui-section-intro">Выберите цель и проходите уроки по порядку. Отметки останутся в этом браузере, без регистрации.</p>
          <LearningPathCards paths={learningPaths} readArticles={progress.readArticles} />
        </ContentSection>

        <ContentSection eyebrow="// каталог" title="Выберите направление" id="catalog" count={`${pluralizeRu(referenceSections.length, "раздел", "раздела", "разделов")} · ${pluralizeRu(referenceArticles.length, "статья", "статьи", "статей")}`}>
          <p className="refui-section-intro">От базовых настроек до разработки — откройте тему и выберите нужный материал.</p>
          <CatalogFilters
            filters={catalogFilters}
            selectedId={activeFilter}
            onSelect={setActiveFilter}
            label="Фильтр разделов по направлению"
          />
          {filteredSections.length ? (
            <CatalogCards sections={filteredSections.map((section) => ({
              id: section.id,
              number: section.number,
              title: section.title,
              description: section.description,
              href: sectionHref(section.id),
              count: pluralizeRu(section.lessons_count, "статья", "статьи", "статей"),
            }))} />
          ) : (
            <ReferenceEmptyState title="Разделы не найдены" message="Выберите другую категорию каталога." />
          )}
        </ContentSection>

        <ContentSection eyebrow="// словарь терминов" title="Слова, которые встречаются в статьях" id="dictionary" count={pluralizeRu(dictionary.length, "понятие", "понятия", "понятий")}>
          <p className="refui-section-intro">Короткие определения без сложных формулировок. В словаре можно искать по названию и синонимам.</p>
          <div className="refui-search refui-term-search">
            <Search size={17} aria-hidden="true" />
            <label className="sr-only" htmlFor="featured-term-search">Найти термин</label>
            <input
              id="featured-term-search"
              type="search"
              value={termQuery}
              onChange={(event) => setTermQuery(event.target.value)}
              placeholder="Найти термин"
              data-testid="reference-featured-term-search"
            />
          </div>
          {visibleTerms.length ? (
            <DictionaryTerms terms={visibleTerms.map((entry) => ({
              id: normalize(entry.term).replace(/[^a-zа-яё0-9]+/gi, "-").replace(/^-|-$/g, ""),
              term: entry.term,
              definition: entry.definition,
              href: `/slovar?q=${encodeURIComponent(entry.term)}`,
            }))} />
          ) : (
            <ReferenceEmptyState title="Термин не найден" message="Попробуйте более короткий запрос или откройте весь словарь." />
          )}
          <div className="refui-section-action">
            <Link className="refui-secondary-button" href="/slovar" data-testid="reference-open-dictionary">
              <BookOpen size={16} aria-hidden="true" /> Открыть весь словарь <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </ContentSection>

        <ContentSection eyebrow="// если что-то сломалось" title="Безопасная первая проверка" id="diagnostics">
          <div className="refui-terminal-preview" aria-label="Пример безопасной проверки">
            <span><i aria-hidden="true">$</i> сначала определите, что именно не работает</span>
            <span><i aria-hidden="true">→</i> проверьте один простой признак</span>
            <span><i aria-hidden="true">✓</i> остановитесь, если действие вызывает сомнение</span>
          </div>
          <p className="refui-section-intro">Пять частых ситуаций и проверки по одному шагу. Мы не предлагаем вскрывать корпус или отключать защиту.</p>
          <DiagnosticPanels items={diagnostics.map((issue) => ({
            id: issue.id,
            title: issue.title,
            description: issue.checks[0],
            href: `/problem?issue=${issue.id}`,
            severity: issue.id === "blue" ? "error" : "warning",
          }))} />
          <div className="refui-section-action">
            <Link className="refui-primary-button" href="/problem" data-testid="reference-open-diagnostics">
              <ShieldCheck size={16} aria-hidden="true" /> Подобрать проверки <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </ContentSection>

        <ContentSection eyebrow="// алфавитный указатель" title="Найти по первой букве" id="alphabet">
          <p className="refui-section-intro">Быстрый переход к статьям и понятиям словаря по первой букве названия.</p>
          <AlphabetIndex
            letters={russianAlphabet}
            disabledLetters={russianAlphabet.filter((letter) => !availableAlphabetLetters.has(letter))}
            activeLetter={activeLetter}
            onSelect={(letter) => setActiveLetter((current) => current === letter ? undefined : letter)}
            label="Алфавитный указатель статей и терминов"
          />
          {activeLetter && (
            <div className="refui-alpha-results" data-testid="reference-alphabet-results">
              <div className="refui-alpha-results-heading">
                <h3>На букву «{activeLetter}»</h3>
                <span>{alphabetResults.length} материалов</span>
              </div>
              {alphabetResults.length ? (
                <div className="refui-alpha-result-grid">
                  {alphabetResults.map((entry) => (
                    <Link href={entry.href} key={entry.id} data-testid={`alphabet-result-${entry.id}`}>
                      <span>{entry.kind}</span><strong>{entry.title}</strong><small>{entry.subtitle}</small><ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              ) : (
                <p>Для этой буквы пока нет заголовков.</p>
              )}
            </div>
          )}
        </ContentSection>

        <div className="refui refui-shell refui-reading-note">
          <CircleHelp size={18} aria-hidden="true" />
          <p>Не уверены в шаге? Остановитесь и попросите помощи — особенно если речь о деньгах, безопасности или изменении системных настроек.</p>
        </div>
      </div>
    </SiteLayout>
  );
}
