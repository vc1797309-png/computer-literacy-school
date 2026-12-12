import { useEffect } from 'react';
import { Link } from 'wouter';
import { ArrowRight, BookOpen } from 'lucide-react';
import { articleHref, referenceArticles, referenceSections, sectionHref } from '../data/catalog';
import { SiteLayout } from '../components/SiteLayout';
import { updatePageMeta } from '../lib/seo';

export default function SitemapPage() {
  useEffect(() => {
    updatePageMeta({
      title: 'Карта сайта',
      description: 'Все разделы и статьи компьютерного справочника для начинающих.',
      path: '/map',
    });
  }, []);

  return (
    <SiteLayout>
      <div className="refui refui-shell refui-subpage refui-sitemap">
        <div className="refui-eyebrow">// структура справочника</div>
        <h1>Карта сайта</h1>
        <p className="refui-section-intro">Выберите тему или откройте отдельную статью. Всего в справочнике {referenceArticles.length} материалов.</p>
        <div className="refui-sitemap-grid">
          {referenceSections.map((section) => {
            const sectionArticles = referenceArticles.filter((article) => article.sectionId === section.id);
            return (
              <section className="refui-sitemap-section" key={section.id} aria-labelledby={`sitemap-${section.id}`}>
                <div className="refui-sitemap-section-heading">
                  <Link className="refui-section-number" href={sectionHref(section.id)} aria-label={`Открыть раздел ${section.title}`}>{section.number}</Link>
                  <div>
                    <h2 id={`sitemap-${section.id}`}>{section.title}</h2>
                    <p>{section.description}</p>
                  </div>
                </div>
                <ul>
                  {sectionArticles.map((article) => (
                    <li key={article.slug}>
                      <Link href={articleHref(article.slug)} data-testid={`sitemap-${article.slug}`}>
                        <BookOpen size={15} aria-hidden="true" /> {article.title} <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </SiteLayout>
  );
}
