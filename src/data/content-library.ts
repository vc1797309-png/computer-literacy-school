import sourceArticles from "./articles.json";
import sourceSections from "./sections.json";
import { expandedArticles, type ArticleRecord, type ContentBlock } from "./expandedArticles";

export type FullArticleRecord = ArticleRecord & {
  content: ContentBlock[];
};

const sectionOrder = new Map(
  sourceSections.map((section, index) => [section.id, index]),
);

const sourceArticleRecords = sourceArticles as unknown as FullArticleRecord[];

export const fullArticleLibrary: FullArticleRecord[] = [
  ...sourceArticleRecords,
  ...(expandedArticles as unknown as FullArticleRecord[]),
].sort(
  (first, second) =>
    (sectionOrder.get(first.sectionId) ?? Number.MAX_SAFE_INTEGER) -
    (sectionOrder.get(second.sectionId) ?? Number.MAX_SAFE_INTEGER),
);
