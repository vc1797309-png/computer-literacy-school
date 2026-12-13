import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'wouter';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, Clock3 } from 'lucide-react';
import { CodePlayground } from '../components/CodePlayground';
import { WindowsInterfaceDiagram } from '../components/WindowsInterfaceDiagram';
import { ContentSection } from '../components/reference-ui';
import { ArticleTermText } from '../components/reference-ui/ArticleTermText';
import { ArticleQuiz } from '../components/gamification-ui/ArticleQuiz';
import { useLearningProgress } from '../components/gamification-ui/ProgressStore';
import { SiteLayout } from '../components/SiteLayout';
import { updatePageMeta } from '../lib/seo';
import { pluralizeRu } from '../lib/russian';
import { articleHref, findArticleByRouteSlug, referenceArticles, referenceSections, sectionHref } from '../data/catalog';
import { createArticleQuiz } from '../data/article-quizzes';
import { dictionary } from '../data/dictionary';
import type { ContentBlock } from '../data/library';
import { useInitialArticleContent, type ArticleContentPayload } from '../data/article-content-context';

function tocLabel(block: ContentBlock, index: number) {
  if (block.type === 'heading') return block.text;
  if (block.type === 'security') return `Симптом: ${block.symptom}`;
  if (block.type === 'steps') return 'Пошаговая инструкция';
  if (block.type === 'list') return 'Основные пункты';
  if (block.type === 'warning') return 'Важное предупреждение';
  if (block.type === 'sources') return 'Источники и дата проверки';
  if (block.type === 'articleLink') return block.label;
  if (block.type === 'screenshot') return 'Иллюстрация к шагам';
  if (block.type === 'editor') return 'Практика в редакторе';
  return `Раздел ${index + 1}`;
}

function SelfCheckBlock({ question, answer, id }: { question: string; answer: string; id: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const answerId = `self-check-answer-${id}`;

  return (
    <section className="self-check" id={id} aria-labelledby={`self-check-question-${id}`}>
      <span className="self-check-label">Проверьте себя</span>
      <p className="self-check-question" id={`self-check-question-${id}`}><ArticleTermText text={question} /></p>
      <button
        type="button"
        className="self-check-toggle"
        aria-expanded={isOpen}
        aria-controls={answerId}
        onClick={() => setIsOpen((current) => !current)}
      >
        {isOpen ? 'Скрыть ответ' : 'Показать ответ'}
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div id={answerId} className={`self-check-answer${isOpen ? ' is-open' : ''}`} aria-hidden={!isOpen}>
        <div className="self-check-answer-inner"><strong>Ответ:</strong> <ArticleTermText text={answer} /></div>
      </div>
    </section>
  );
}

export default function ArticlePage() {
  const params = useParams<{ slug?: string }>();
  const slug = params.slug;
  const initialContent = useInitialArticleContent();
  const [loadedContent, setLoadedContent] = useState<ArticleContentPayload | null>(initialContent);
  const [contentError, setContentError] = useState(false);
  const [contentRetryAttempt, setContentRetryAttempt] = useState(0);
  const articleMetadata = slug ? findArticleByRouteSlug(slug) : undefined;
  const contentSlug = articleMetadata?.slug ?? slug;
  const articleIndexPosition = articleMetadata
    ? referenceArticles.findIndex((item) => item.slug === articleMetadata.slug)
    : -1;
  const content = loadedContent && loadedContent.slug === contentSlug ? loadedContent.content : null;
  const article = articleMetadata && content ? { ...articleMetadata, content } : undefined;
  const articleQuiz = useMemo(
    () => article ? createArticleQuiz(article) : null,
    [article?.slug, article?.content],
  );
  const { progress, recordArticleView, toggleArticleRead } = useLearningProgress();
  const isRead = article ? progress.readArticles.includes(article.slug) : false;
  const hasEarnedReadXp = article ? progress.earnedArticleXp.includes(article.slug) : false;
  const section = referenceSections.find((item) => item.id === articleMetadata?.sectionId);
  const previousArticle = articleIndexPosition > 0 ? referenceArticles[articleIndexPosition - 1] : undefined;
  const nextArticle = articleIndexPosition >= 0 ? referenceArticles[articleIndexPosition + 1] : undefined;
  const [readingProgress, setReadingProgress] = useState(0);
  const [activeTocIndex, setActiveTocIndex] = useState<number | null>(null);
  const hasHeadings = article?.content.some((block) => block.type === 'heading') ?? false;
  const tocItems = article?.content
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => hasHeadings
      ? block.type === 'heading'
      : ['security', 'steps', 'list', 'editor'].includes(block.type)) ?? [];
  if (article && tocItems.length === 0 && article.content.length > 0) {
    tocItems.push({ block: article.content[0], index: 0 });
  }

  useEffect(() => {
    if (!slug || !articleMetadata) {
      updatePageMeta({
        title: 'Статья не найдена',
        description: 'Материал не найден. Откройте каталог справочника.',
        path: null,
        noIndex: true,
      });
      return;
    }
    updatePageMeta({
      title: articleMetadata.title,
      description: articleMetadata.summary,
      path: `/statya/${articleMetadata.routeSlug}`,
      type: 'article',
      sectionTitle: section?.title,
      sectionPath: section ? sectionHref(section.id) : undefined,
    });
  }, [articleMetadata?.slug, articleMetadata?.routeSlug, section?.title, slug]);

  useEffect(() => {
    if (articleMetadata) recordArticleView(articleMetadata.slug);
  }, [articleMetadata?.slug, recordArticleView]);

  const relatedArticles = article
    ? referenceArticles
      .filter((item) => item.sectionId === article.sectionId && item.slug !== article.slug)
      .filter((item) => article.content.some((block) => block.type === "articleLink" && block.slug === item.slug))
      .slice(0, 4)
    : [];
  const articleSearchableText = article
    ? `${article.title} ${article.summary} ${JSON.stringify(article.content)}`.toLocaleLowerCase("ru").replaceAll("ё", "е")
    : "";
  const relatedTerms = article
    ? dictionary.filter((entry) => entry.term.length > 3
      && (articleSearchableText.includes(entry.term.toLocaleLowerCase("ru").replaceAll("ё", "е"))
        || entry.aliases.some((alias) => alias.length > 3 && articleSearchableText.includes(alias.toLocaleLowerCase("ru").replaceAll("ё", "е")))))
      .slice(0, 6)
    : [];

  useEffect(() => {
    if (!contentSlug) return;
    if (initialContent?.slug === contentSlug) {
      setLoadedContent(initialContent);
      setContentError(false);
      return;
    }

    const controller = new AbortController();
    setContentError(false);
    fetch(`${import.meta.env.BASE_URL}data/articles/${encodeURIComponent(contentSlug)}.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error(`Не удалось загрузить статью (${response.status}).`);
        return response.json() as Promise<ArticleContentPayload>;
      })
      .then((payload) => {
        if (payload.slug !== contentSlug || !Array.isArray(payload.content)) {
          throw new Error('Получены некорректные данные статьи.');
        }
        setLoadedContent(payload);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setContentError(true);
      });
    return () => controller.abort();
  }, [contentSlug, initialContent, contentRetryAttempt]);

  useEffect(() => {
    if (!article) return;
    const updateProgress = () => {
      const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = scrollableHeight > 0 ? (window.scrollY / scrollableHeight) * 100 : 100;
      setReadingProgress(Math.min(100, Math.max(0, progress)));
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);
    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, [article?.slug]);

  useEffect(() => {
    if (!article || tocItems.length === 0 || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      const current = entries
        .filter((entry) => entry.isIntersecting)
        .sort((first, second) => first.boundingClientRect.top - second.boundingClientRect.top)[0];
      if (!current) return;
      const index = Number(current.target.id.replace("article-block-", ""));
      if (Number.isFinite(index)) setActiveTocIndex(index);
    }, { rootMargin: "-88px 0px -72% 0px", threshold: 0 });

    for (const { index } of tocItems) {
      const node = document.getElementById(`article-block-${index}`);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [article?.slug, tocItems.length]);

  if (!article) {
    if (articleMetadata) {
      return (
        <SiteLayout>
          <div
            className="refui refui-shell refui-not-found"
            role={contentError ? 'alert' : 'status'}
            data-testid={contentError ? 'article-content-error' : 'article-content-loading'}
          >
            <p className="refui-eyebrow">{contentError ? 'Не удалось открыть статью' : 'Загружаем материал'}</p>
            <h1>{contentError ? 'Попробуйте ещё раз' : articleMetadata.title}</h1>
            <p>
              {contentError
                ? 'Текст статьи пока не загрузился. Проверьте подключение к интернету и повторите попытку.'
                : 'Подготавливаем текст статьи. Обычно это занимает всего пару секунд.'}
            </p>
            {contentError && (
              <button
                type="button"
                className="primary-button"
                onClick={() => setContentRetryAttempt((attempt) => attempt + 1)}
                data-testid="button-retry-article-content"
              >
                Повторить загрузку
              </button>
            )}
          </div>
        </SiteLayout>
      );
    }
    return <SiteLayout><div className="refui refui-shell refui-not-found"><p className="refui-eyebrow">Такой статьи нет</p><h1>Найдём другой ответ?</h1><p>Возможно, ссылка устарела. В каталоге собраны все доступные материалы.</p><Link href="/" className="refui-primary-button" data-testid="link-back-library"><ArrowLeft size={16} /> Открыть каталог</Link></div></SiteLayout>;
  }

  return (
    <SiteLayout>
      <div className="refui-reading-progress" role="progressbar" aria-label="Прогресс чтения статьи" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(readingProgress)}>
        <span style={{ width: `${readingProgress}%` }} />
      </div>
      <nav className="refui refui-shell refui-breadcrumbs" aria-label="Хлебные крошки">
        <Link href="/" data-testid="link-back-home">Главная</Link><span aria-hidden="true">/</span>
        <Link href="/">Каталог</Link><span aria-hidden="true">/</span>
        {section ? <Link href={sectionHref(section.id)}>{section.title}</Link> : <span>Статья</span>}<span aria-hidden="true">/</span>
        <span aria-current="page">{article.title}</span>
      </nav>
      <div className="refui refui-shell refui-article-layout">
        <nav className="refui-toc toc-desktop" aria-label="Содержание статьи">
          <strong>В этой статье</strong>
          {tocItems.map(({ block, index }) => (
            <a
              className={activeTocIndex === index ? "is-active" : undefined}
              key={`toc-${index}`}
              href={`#article-block-${index}`}
              aria-current={activeTocIndex === index ? "location" : undefined}
              onClick={() => setActiveTocIndex(index)}
              data-testid={`link-toc-${index}`}
            >
              {tocLabel(block, index)}
            </a>
          ))}
        </nav>
        <details className="refui-toc-mobile">
          <summary>В этой статье <ChevronDown size={16} aria-hidden="true" /></summary>
          <nav className="refui-toc-mobile-links" aria-label="Содержание статьи">
            {tocItems.map(({ block, index }) => (
              <a
                className={activeTocIndex === index ? "is-active" : undefined}
                key={`toc-mobile-${index}`}
                href={`#article-block-${index}`}
                aria-current={activeTocIndex === index ? "location" : undefined}
                data-testid={`link-toc-mobile-${index}`}
                onClick={(event) => {
                  setActiveTocIndex(index);
                  event.currentTarget.closest('details')?.removeAttribute('open');
                }}
              >
                {tocLabel(block, index)}
              </a>
            ))}
          </nav>
        </details>
        <article className="refui-article-body">
          <div className="refui-eyebrow">// {section?.title ?? 'статья'}</div>
          <h1>{article.title}</h1>
          <p className="article-summary"><ArticleTermText text={article.summary} /></p>
          <div className="refui-article-meta"><Clock3 size={15} aria-hidden="true" /> {article.readTime} мин чтения</div>
          {article.content.map((block, index) => {
            if (block.type === 'paragraph') return <div className="content-block" id={`article-block-${index}`} key={index}><p><ArticleTermText text={block.text} /></p></div>;
            if (block.type === 'heading') return <section className="content-block" id={`article-block-${index}`} key={index}><h2><ArticleTermText text={block.text} /></h2></section>;
            if (block.type === 'list') return <div className="content-block" id={`article-block-${index}`} key={index}><ul>{block.items.map((item, itemIndex) => <li key={`${index}-${itemIndex}`}><ArticleTermText text={item} /></li>)}</ul></div>;
            if (block.type === 'steps') return <div className="content-block" id={`article-block-${index}`} key={index}><ol>{block.items.map((item, itemIndex) => <li key={`${index}-${itemIndex}`}><ArticleTermText text={item} /></li>)}</ol></div>;
            if (block.type === 'tip') return <aside className="tip-box" id={`article-block-${index}`} key={index}><strong>Полезно помнить</strong><br /><ArticleTermText text={block.text} /></aside>;
            if (block.type === 'warning') return <aside className="warning-box" id={`article-block-${index}`} key={index}><AlertTriangle className="warning-box-icon" size={21} aria-hidden="true" /><div className="warning-box-content"><strong>Важно</strong><p><ArticleTermText text={block.text} /></p></div></aside>;
            if (block.type === 'selfCheck') return <SelfCheckBlock question={block.question} answer={block.answer} id={`article-block-${index}`} key={index} />;
            if (block.type === 'cheatSheet') return <aside className="cheat-sheet" id={`article-block-${index}`} key={index}><h2>Шпаргалка</h2><ol>{block.items.map((item, itemIndex) => <li key={`${index}-${itemIndex}`}><ArticleTermText text={item} /></li>)}</ol></aside>;
            if (block.type === 'screenshot') return block.diagram
              ? <div id={`article-block-${index}`} key={index}><WindowsInterfaceDiagram kind={block.diagram} label={block.label} /></div>
              : <figure className="shot-placeholder" id={`article-block-${index}`} key={index}><figcaption><ArticleTermText text={block.label} /></figcaption></figure>;
            if (block.type === 'security') return <section className="security-block" id={`article-block-${index}`} key={index}><span className="security-label">Симптом</span><p><ArticleTermText text={block.symptom} /></p><span className="security-label">Риск</span><p><ArticleTermText text={block.risk} /></p><span className="security-label">Что делать</span><p><ArticleTermText text={block.action} /></p></section>;
            if (block.type === 'sources') return (
              <aside className="source-box" id={`article-block-${index}`} key={index} aria-label="Официальные источники">
                <strong>Проверено {block.checkedAt}</strong>
                <ul>
                  {block.items.map((item) => (
                    <li key={item.url}>
                      <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
                    </li>
                  ))}
                </ul>
              </aside>
            );
              if (block.type === 'articleLink') return (
              <aside className="related-article-box" id={`article-block-${index}`} key={index}>
                <strong>{block.label}</strong>
                  <Link href={articleHref(block.slug)} className="related-article-link">
                  <ArticleTermText text={block.title} /><ArrowRight size={16} aria-hidden="true" />
                </Link>
              </aside>
            );
            if (block.type === 'editor') return <div id={`article-block-${index}`} key={index}><CodePlayground starter={block.starter} /></div>;
            return null;
          })}
          {relatedArticles.length > 0 && (
            <ContentSection eyebrow="// дальше по теме" title="Связанные статьи" count={`${relatedArticles.length} материала`}>
              <div className="refui-related-articles">
                {relatedArticles.map((item) => (
                  <Link href={articleHref(item.slug)} key={item.slug} data-testid={`related-article-${item.slug}`}>
                    <strong>{item.title}</strong>
                    <span>{item.summary}</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </ContentSection>
          )}
          {relatedTerms.length > 0 && (
            <ContentSection eyebrow="// словарь" title="Термины из статьи" count={pluralizeRu(relatedTerms.length, "слово", "слова", "слов")}>
              <div className="refui-related-terms">
                {relatedTerms.map((entry) => (
                  <Link href={`/slovar?q=${encodeURIComponent(entry.term)}`} key={entry.term} data-testid={`article-related-term-${entry.term}`}>
                    <strong>{entry.term}</strong><span>{entry.definition}</span>
                  </Link>
                ))}
              </div>
            </ContentSection>
          )}
          {articleQuiz && <ArticleQuiz quiz={articleQuiz} />}
          <button
            type="button"
            className="refui-read-article-button"
            aria-pressed={isRead}
            onClick={() => article && toggleArticleRead(article.slug)}
            data-testid={`button-mark-read-${article.slug}`}
          >
            <Check size={17} aria-hidden="true" />
            {isRead
              ? "Снять отметку · XP сохранены"
              : hasEarnedReadXp
                ? "Отметить как пройденное"
                : "Отметить как пройденное · +10 XP"}
          </button>
          <div className="article-end">
            <nav className="article-navigation" aria-label="Навигация по статьям">
              {previousArticle ? (
                <Link href={articleHref(previousArticle.slug)} className="article-nav-link article-nav-previous" data-testid="link-previous-article">
                  <span><ArrowLeft size={16} aria-hidden="true" /> Предыдущая статья</span><strong>{previousArticle.title}</strong>
                </Link>
              ) : <span className="article-nav-empty" />}
              {nextArticle ? (
                <Link href={articleHref(nextArticle.slug)} className="article-nav-link article-nav-next" data-testid="link-next-article">
                  <span>Продолжить чтение <ArrowRight size={16} aria-hidden="true" /></span><strong>{nextArticle.title}</strong>
                </Link>
              ) : (
                <Link href="/" className="article-nav-link article-nav-next" data-testid="link-next-article">
                  <span>Продолжить чтение <ArrowRight size={16} aria-hidden="true" /></span><strong>Вернуться в каталог</strong>
                </Link>
              )}
            </nav>
            <Link href="/" className="text-link article-library-link" data-testid="link-more-lessons"><ArrowLeft size={15} aria-hidden="true" /> Вернуться к каталогу</Link>
          </div>
        </article>
      </div>
    </SiteLayout>
  );
}
