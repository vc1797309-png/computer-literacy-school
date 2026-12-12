import { articleLibrary, sectionCatalog } from "./library";

const sectionRouteSlugs: Record<string, string> = {
  computer: "zhelezo",
  windows: "ustanovka-os",
  internet: "seti",
  safety: "bezopasnost",
  coding: "programmirovanie",
  help: "diagnostika",
  "web-development": "veb-razrabotka",
  interfaces: "interfeysy",
  "programming-foundations": "osnovy-programmirovaniya",
  "command-line-git": "komandnaya-stroka-git",
  "linux-networks": "linux-i-seti",
  "data-analytics": "dannye-i-analitika",
  cybersecurity: "kiberbezopasnost",
  "mobile-game-development": "mobilnaya-i-igrovaya-razrabotka",
  "low-level-programming": "nizkourovnevoe-programmirovanie",
  "it-career": "karera-v-it",
  "internet-marketing": "marketing-v-internete",
};

const articleRouteSlugAliases: Record<string, string> = {
  "home-wifi-setup": "kak-nastroit-wifi",
};

const reverseSectionSlugs = new Map(
  Object.entries(sectionRouteSlugs).flatMap(([id, slug]) => [[slug, id], [id, id]]),
);
const reverseArticleSlugs = new Map(
  Object.entries(articleRouteSlugAliases).flatMap(([id, slug]) => [[slug, id], [id, id]]),
);

export const referenceSections = sectionCatalog.map((section) => ({
  ...section,
  routeSlug: sectionRouteSlugs[section.id] ?? section.id,
}));

export const referenceArticles = articleLibrary.map((article) => ({
  ...article,
  routeSlug: articleRouteSlugAliases[article.slug] ?? article.slug,
}));

export const referenceArticleCount = referenceArticles.length;
export const referenceSectionCount = referenceSections.length;

export function sectionHref(sectionId: string) {
  const section = referenceSections.find((item) => item.id === sectionId);
  return `/razdel/${section?.routeSlug ?? sectionId}`;
}

export function articleHref(articleSlug: string) {
  const article = referenceArticles.find((item) => item.slug === articleSlug);
  return `/statya/${article?.routeSlug ?? articleSlug}`;
}

export function findSectionByRouteSlug(routeSlug: string) {
  const id = reverseSectionSlugs.get(routeSlug);
  return referenceSections.find((section) => section.id === id);
}

export function findArticleByRouteSlug(routeSlug: string) {
  const slug = reverseArticleSlugs.get(routeSlug) ?? routeSlug;
  return referenceArticles.find((article) => article.slug === slug);
}
