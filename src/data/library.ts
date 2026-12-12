import sourceArticleIndex from "./article-index.json";
import sourceSections from "./sections.json";
import type { ArticleRecord, ContentBlock, WindowsDiagramKind } from "./expandedArticles";

export type { ContentBlock, WindowsDiagramKind };

export type SectionCategory = 'basic' | 'programming' | 'advanced' | 'career-marketing';

export const sectionIconNames = [
  'monitor',
  'download',
  'wifi',
  'shield-check',
  'code',
  'wrench',
  'globe',
  'layout',
  'terminal',
  'router',
  'chart',
  'lock',
  'smartphone',
  'cpu',
  'briefcase',
  'megaphone',
] as const;

export type SectionIconName = (typeof sectionIconNames)[number];

export type SectionRecord = {
  id: string;
  number: string;
  title: string;
  description: string;
  icon: SectionIconName;
  category: SectionCategory;
  accent: string;
};

export type ArticleMetadataRecord = Omit<ArticleRecord, "content">;

const validSectionIcons = new Set<string>(sectionIconNames);
const rawSections = sourceSections as SectionRecord[];
const sectionsWithUnknownIcons = rawSections.filter((section) => !validSectionIcons.has(section.icon));

if (sectionsWithUnknownIcons.length > 0) {
  const invalidSections = sectionsWithUnknownIcons
    .map(({ number, title, icon }) => `${number} «${title}»: ${icon}`)
    .join(', ');
  throw new Error(`Для разделов не заданы поддерживаемые иконки: ${invalidSections}.`);
}

export const sectionLibrary = rawSections;
const indexedArticles = sourceArticleIndex as ArticleMetadataRecord[];
const sectionOrder = new Map(sectionLibrary.map((section, index) => [section.id, index]));

// The homepage only needs article metadata; lesson bodies are fetched on demand.
export const articleLibrary: ArticleMetadataRecord[] = [...indexedArticles].sort(
  (first, second) =>
    (sectionOrder.get(first.sectionId) ?? Number.MAX_SAFE_INTEGER) -
    (sectionOrder.get(second.sectionId) ?? Number.MAX_SAFE_INTEGER)
);

export type SectionCatalogRecord = SectionRecord & {
  lessons_count: number;
  lessons_list: string[];
  lessons: ArticleMetadataRecord[];
};

// Уроки берутся из общего каталога, чтобы счётчики и списки не расходились с материалами.
export const sectionCatalog: SectionCatalogRecord[] = sectionLibrary.map((section) => {
  const lessons_list = articleLibrary.filter((article) => article.sectionId === section.id);
  return {
    ...section,
    lessons_count: lessons_list.length,
    lessons_list: lessons_list.map((article) => article.title),
    lessons: lessons_list,
  };
});
