import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Clock3, Search } from "lucide-react";
import { Link, useParams } from "wouter";
import { ContentSection, ReferenceEmptyState } from "@/components/reference-ui";
import { SiteLayout } from "@/components/SiteLayout";
import { dictionary } from "@/data/dictionary";
import { findSectionByRouteSlug, articleHref } from "@/data/catalog";
import { updatePageMeta } from "@/lib/seo";
import { pluralizeRu } from "@/lib/russian";

function normalize(value: string) {
  return value.toLocaleLowerCase("ru").replaceAll("ё", "е").normalize("NFC").trim();
}

export default function SectionPage() {
  const { slug = "" } = useParams<{ slug?: string }>();
  const section = findSectionByRouteSlug(slug);
  const [query, setQuery] = useState("");
  const normalizedQuery = normalize(query);
  const articles = useMemo(() => (
    section?.lessons.filter((article) => !normalizedQuery
      || normalize(`${article.title} ${article.summary}`).includes(normalizedQuery)) ?? []
  ), [normalizedQuery, section]);
  const relatedTerms = useMemo(() => {
    if (!section) return [];
    const corpus = normalize(`${section.title} ${section.description} ${section.lessons.map((article) => `${article.title} ${article.summary}`).join(" ")}`);
    return dictionary.filter((entry) => (
      corpus.includes(normalize(entry.term))
      || entry.aliases.some((alias) => alias.length > 3 && corpus.includes(normalize(alias)))
    )).slice(0, 8);
  }, [section]);

  useEffect(() => {
    if (!section) {
      updatePageMeta({
        title: "Раздел не найден",
        description: "Такого раздела нет в справочнике. Откройте каталог всех тем.",
        path: null,
        noIndex: true,
      });
      return;
    }
    updatePageMeta({
      title: section.title,
      description: `${section.description} ${section.lessons_count} статей с понятными объяснениями.`,
      path: `/razdel/${section.routeSlug}`,
    });
  }, [section]);

  return (
    <SiteLayout>
      <div className="refui refui-shell refui-subpage">
        <nav className="refui-breadcrumbs" aria-label="Путь страницы">
          <Link href="/" data-testid="section-breadcrumb-home"><ArrowLeft size={14} aria-hidden="true" /> Каталог</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{section?.title ?? "Раздел не найден"}</span>
        </nav>
        {section ? (
          <>
            <header className="refui-subpage-heading">
              <div className="refui-eyebrow">// раздел {section.number}</div>
              <h1>{section.title}</h1>
              <p>{section.description}</p>
              <span className="refui-count">{section.lessons_count} статей</span>
            </header>

            <div className="refui-search refui-section-search">
              <Search size={18} aria-hidden="true" />
              <label className="sr-only" htmlFor="section-filter">Найти статью в разделе</label>
              <input
                id="section-filter"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Фильтр по заголовкам статей"
                data-testid="section-article-search"
              />
            </div>

            <ContentSection eyebrow="// статьи" title={query ? "Результаты" : "Материалы раздела"} count={`${articles.length} из ${section.lessons_count}`}>
              {articles.length ? (
                <div className="refui-article-list">
                  {articles.map((article, index) => (
                    <Link
                      className="refui-article-card"
                      href={articleHref(article.slug)}
                      key={article.slug}
                      data-testid={`section-article-${article.slug}`}
                    >
                      <span className="refui-section-number">{String(index + 1).padStart(2, "0")}</span>
                      <span className="refui-article-card-copy">
                        <strong>{article.title}</strong>
                        <span>{article.summary}</span>
                        <small><Clock3 size={13} aria-hidden="true" /> {article.readTime} мин чтения</small>
                      </span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              ) : (
                <ReferenceEmptyState
                  title="Ничего не найдено"
                  message="Измените запрос или очистите строку поиска."
                  action={<button type="button" className="refui-secondary-button" onClick={() => setQuery("")}>Очистить фильтр</button>}
                />
              )}
            </ContentSection>

            {relatedTerms.length > 0 && (
              <ContentSection eyebrow="// словарь" title="Родственные термины" count={pluralizeRu(relatedTerms.length, "слово", "слова", "слов")}>
                <div className="refui-related-terms">
                  {relatedTerms.map((entry) => (
                    <Link key={entry.term} href={`/slovar?q=${encodeURIComponent(entry.term)}`} data-testid={`section-related-term-${entry.term}`}>
                      <strong>{entry.term}</strong><span>{entry.definition}</span>
                    </Link>
                  ))}
                </div>
              </ContentSection>
            )}
          </>
        ) : (
          <ReferenceEmptyState title="Раздел не найден" message="Вернитесь в каталог и выберите одну из доступных тем." action={<Link className="refui-secondary-button" href="/">Открыть каталог</Link>} />
        )}
      </div>
    </SiteLayout>
  );
}
