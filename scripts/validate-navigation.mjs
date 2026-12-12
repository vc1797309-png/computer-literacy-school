import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const readJson = async (filePath) =>
  JSON.parse(await readFile(path.join(root, filePath), "utf8"));
const normalize = (value) => value.toLocaleLowerCase("ru").normalize("NFC");

const articles = await readJson("src/data/article-index.json");
const sections = await readJson("src/data/sections.json");
const searchIndex = await readJson("public/data/search-index.json");
const diagnostics = await readJson("src/data/diagnostics.json");
const glossaryTerms = await readJson("src/data/glossary.json");
const searchSynonyms = await readJson("src/data/searchSynonyms.json");
const sectionIds = new Set(sections.map((section) => section.id));
const articleRouteAliases = { "home-wifi-setup": "kak-nastroit-wifi" };
const articleRouteSlug = (slug) => articleRouteAliases[slug] ?? slug;
const articleBySlug = new Map();
const sitemap = await readFile(path.join(root, "public/sitemap.xml"), "utf8");

function assertSeoMetadata(html, label) {
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  const description = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1] ?? "";
  const canonical = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1];
  const socialImage = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1];
  assert.ok(title.length >= 50 && title.length <= 60, `${label} title should be 50–60 characters, got ${title.length}.`);
  assert.ok(description.length >= 140 && description.length <= 160, `${label} description should be 140–160 characters, got ${description.length}.`);
  assert.ok(canonical?.startsWith("https://"), `${label} is missing an HTTPS canonical URL.`);
  assert.ok(socialImage?.endsWith("/images/it-reference.jpg"), `${label} is missing the optimized social preview image.`);
  assert.ok(html.includes('name="twitter:image"'), `${label} is missing the Twitter image.`);
  assert.ok(html.includes('id="page-structured-data"'), `${label} is missing JSON-LD structured data.`);
}

assert.ok(articles.length > 0, "Article catalog is empty.");
for (const article of articles) {
  assert.ok(article.slug, "Every article needs a slug.");
  assert.ok(!articleBySlug.has(article.slug), `Duplicate slug: ${article.slug}`);
  assert.ok(sectionIds.has(article.sectionId), `Unknown section: ${article.sectionId}`);
  articleBySlug.set(article.slug, article);
}

const extractSearchableText = (value) => {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(extractSearchableText).join(" ");
  if (value && typeof value === "object") {
    return Object.values(value).map(extractSearchableText).join(" ");
  }
  return "";
};
const normalizeSearchText = (value) =>
  value.toLocaleLowerCase("ru")
    .replaceAll("ё", "е")
    .replace(/[\u2010-\u2015-]/g, " ")
    .replace(/\s+/g, " ")
    .normalize("NFC")
    .trim();
const articleSearchCorpus = articles.map((article) =>
  normalizeSearchText(`${article.title} ${article.summary} ${searchIndex[article.slug] ?? ""}`),
);

for (const group of searchSynonyms) {
  const aliases = group.map(normalizeSearchText);
  assert.ok(aliases.length > 1, "Each synonym group needs at least two search terms.");
  assert.ok(articleSearchCorpus.some((text) => aliases.some((alias) => text.includes(alias))),
    `Synonym group has no matching articles: ${group.join(", ")}`);
}

for (const article of articles) {
  const body = await readJson(`public/data/articles/${article.slug}.json`);
  assert.equal(body.slug, article.slug, `Body slug mismatch: ${article.slug}`);
  assert.ok(Array.isArray(body.content), `Missing article body: ${article.slug}`);

  const expectedSearchText = normalize(extractSearchableText(body.content));
  assert.equal(searchIndex[article.slug], expectedSearchText, `Search index mismatch: ${article.slug}`);

  const titleQuery = normalize(article.title);
  const titleMatches = articles.filter((candidate) =>
    normalize(`${candidate.title} ${candidate.summary} ${searchIndex[candidate.slug] ?? ""}`)
      .includes(titleQuery),
  );
  assert.ok(titleMatches.some((candidate) => candidate.slug === article.slug), `Title search misses ${article.slug}`);

  const bodyToken = expectedSearchText.match(/[a-zа-яё0-9]{5,}/i)?.[0];
  assert.ok(bodyToken, `No searchable text in ${article.slug}`);
  assert.ok(
    normalize(`${article.title} ${article.summary} ${searchIndex[article.slug]}`).includes(normalize(bodyToken)),
    `Body search misses ${article.slug}`,
  );

  const pagePath = path.join(root, "dist/public/article", article.slug, "index.html");
  await access(pagePath);
  const html = await readFile(pagePath, "utf8");
  assertSeoMetadata(html, `Article ${article.slug}`);
  const links = [...html.matchAll(/<a\b[^>]*>/g)].map(([tag]) => tag);
  const linkByTestId = (testId) =>
    links.find((tag) => tag.includes(`data-testid="${testId}"`));
  const hrefOf = (tag) => tag?.match(/\bhref="([^"]+)"/)?.[1]?.replaceAll("&amp;", "&");

  const index = articles.indexOf(article);
  const previousLink = linkByTestId("link-previous-article");
  const nextLink = linkByTestId("link-next-article");
  if (index === 0) {
    assert.ok(!previousLink, "First article unexpectedly has a previous link.");
  } else {
    assert.ok(previousLink, `Missing previous link: ${article.slug}`);
    assert.ok(hrefOf(previousLink).includes(`/statya/${articleRouteSlug(articles[index - 1].slug)}`));
  }
  assert.ok(nextLink, `Missing next link: ${article.slug}`);
  if (index < articles.length - 1) {
    assert.ok(hrefOf(nextLink).includes(`/statya/${articleRouteSlug(articles[index + 1].slug)}`));
  } else {
    assert.ok(hrefOf(nextLink).endsWith("/") || hrefOf(nextLink) === "/");
  }

  assert.ok(sitemap.includes(`/statya/${articleRouteSlug(article.slug)}/`), `Missing sitemap route: ${article.slug}`);
}

const windowsInstallText = extractSearchableText(
  await readJson("public/data/articles/install-windows.json"),
);
const windowsUpdateText = extractSearchableText(
  await readJson("public/data/articles/security-updates-and-patches.json"),
);
assert.ok(windowsInstallText.includes("14 октября 2025 года"), "Windows installation guidance should state when regular Windows 10 support ended.");
assert.ok(windowsInstallText.includes("расширенные обновления безопасности (ESU)"), "Windows installation guidance should distinguish ESU from regular support.");
assert.ok(!windowsInstallText.includes("12 октября 2027 года"), "Do not hard-code an unverified future end date for Windows 10 ESU.");
assert.ok(windowsUpdateText.includes("условия и срок нужно проверить на официальной странице Microsoft"), "Windows update guidance should direct readers to current official ESU terms.");

for (const symptom of diagnostics) {
  assert.ok(articleBySlug.has(symptom.articleSlug), `Missing diagnostic article: ${symptom.id}`);
}

const homeHtml = await readFile(path.join(root, "dist/public/index.html"), "utf8");
const glossaryHtml = await readFile(path.join(root, "dist/public/slovar/index.html"), "utf8");
const personalGlossaryHtml = await readFile(path.join(root, "dist/public/moj-slovar/index.html"), "utf8");
const sitemapHtml = await readFile(path.join(root, "dist/public/map/index.html"), "utf8");
const sitemapNodes = parseHtmlElements(sitemapHtml);
const sitemapArticleLinks = sitemapNodes.filter((node) =>
  node.tag === "a" && node.attributes["data-testid"]?.startsWith("sitemap-"),
);
assert.equal(sitemapArticleLinks.length, articles.length, "Sitemap must link to every article exactly once.");
for (const article of articles) {
  const link = sitemapArticleLinks.find((node) => node.attributes["data-testid"] === `sitemap-${article.slug}`);
  assert.ok(link, `Sitemap is missing the article link: ${article.slug}`);
  assert.ok(
    link.attributes.href?.includes(`/statya/${articleRouteSlug(article.slug)}`),
    `Sitemap link points to the wrong route: ${article.slug}`,
  );
}
assertSeoMetadata(homeHtml, "Home page");
assert.ok(homeHtml.includes("Новичок"), "The progress control should show a clear Russian level label.");
assert.ok(!homeHtml.includes("init 0 XP"), "The progress control should not expose its internal level id.");
assertSeoMetadata(glossaryHtml, "Glossary");
assertSeoMetadata(personalGlossaryHtml, "Personal glossary");
assert.ok(personalGlossaryHtml.includes('name="robots" content="noindex,follow"'), "Personal glossary must not be indexed.");
assert.ok(!sitemap.includes("/moj-slovar/"), "Personal glossary must stay out of the public sitemap.");
const homeNodes = parseHtmlElements(homeHtml);
const glossaryNodes = parseHtmlElements(glossaryHtml);
const rootNode = homeNodes.find((node) => node.attributes.id === "root");
const pageWrapper = homeNodes.find((node) => node.classes.includes("refui-page"));
const header = homeNodes.find((node) => node.tag === "header");
const main = homeNodes.find((node) => node.tag === "main");
const sectionGrid = homeNodes.find((node) => node.classes.includes("refui-card-grid"));
const helpCallout = homeNodes.find((node) => node.tag === "section" && node.attributes["aria-labelledby"] === "diagnostics");

assert.ok(rootNode && pageWrapper && header && main, "Home page is missing its root, header, or main landmark.");
assert.ok(homeHtml.includes("Выберите направление"), "Home page is missing the approved catalog heading.");
assert.equal((homeHtml.match(/<h1\b/g) ?? []).length, 1, "Home page must contain exactly one H1.");
assert.ok(glossaryHtml.includes("Словарь компьютерных терминов"), "Glossary route is missing its page title.");
assert.ok(sitemap.includes("/slovar/"), "Glossary route is missing from the sitemap.");
assert.ok(glossaryTerms.length >= 30, "Glossary needs at least 30 beginner terms.");
assert.equal(new Set(glossaryTerms.map((entry) => entry.term)).size, glossaryTerms.length, "Glossary has duplicate terms.");
assert.ok(
  glossaryNodes.some((node) => node.attributes["data-testid"] === "input-glossary-search"),
  "Glossary is missing its search input.",
);
assert.equal(
  glossaryNodes.filter((node) => node.attributes["data-testid"]?.startsWith("item-glossary-")).length,
  glossaryTerms.length,
  "Not all glossary entries are present on the rendered page.",
);
assert.equal(pageWrapper.parent, rootNode, "Page wrapper must be a direct child of the app root.");
assert.equal(header.parent, pageWrapper, "Header must remain inside the page wrapper.");
assert.equal(main.parent, pageWrapper, "Main must remain inside the page wrapper.");
assert.ok(header.start < main.start && header.end <= main.start, "Header must render completely above main.");
assert.ok(sectionGrid && isDescendantOf(sectionGrid, main), "The section grid must stay inside main.");
assert.ok(!isDescendantOf(header, sectionGrid), "Header must never be nested in the lesson grid.");

const sectionCards = homeNodes.filter((node) =>
  node.tag === "a" && node.attributes["data-testid"]?.startsWith("reference-section-"),
);
assert.equal(sectionCards.length, sections.length, "Home page must render one card per section.");
const sitemapSectionLinks = sitemapNodes.filter((node) =>
  node.tag === "a" && node.attributes["aria-label"]?.startsWith("Открыть раздел "),
);
assert.equal(sitemapSectionLinks.length, sections.length, "Sitemap must link to every section exactly once.");
for (const section of sections) {
  const card = sectionCards.find((node) => node.attributes["data-testid"] === `reference-section-${section.id}`);
  assert.ok(card, `Missing section card: ${section.id}`);
  assert.ok(card.end > card.start, `Unclosed section card: ${section.id}`);
  const sectionLink = sitemapSectionLinks.find(
    (node) => node.attributes["aria-label"] === `Открыть раздел ${section.title}`,
  );
  assert.ok(sectionLink, `Sitemap is missing the section link: ${section.id}`);
  assert.equal(card.attributes.href, sectionLink.attributes.href, `Section card and sitemap route differ: ${section.id}`);
  const sectionRouteSlug = sectionLink.attributes.href?.split("/").filter(Boolean).at(-1);
  assert.ok(sectionRouteSlug, `Section route is empty: ${section.id}`);
  const sectionPage = await readFile(
    path.join(root, "dist/public/razdel", sectionRouteSlug, "index.html"),
    "utf8",
  );
  assertSeoMetadata(sectionPage, `Section ${section.id}`);
  const sectionPageNodes = parseHtmlElements(sectionPage);
  const sectionArticleLinks = sectionPageNodes.filter(
    (node) => node.tag === "a" && node.attributes["data-testid"]?.startsWith("section-article-"),
  );
  const expectedArticles = articles.filter((article) => article.sectionId === section.id);
  assert.equal(
    sectionArticleLinks.length,
    expectedArticles.length,
    `Section ${section.id} does not render a card for every article.`,
  );
  for (const article of expectedArticles) {
    const articleLink = sectionArticleLinks.find(
      (node) => node.attributes["data-testid"] === `section-article-${article.slug}`,
    );
    assert.ok(articleLink, `Missing article card in section ${section.id}: ${article.slug}`);
    assert.ok(
      articleLink.attributes.href?.includes(`/statya/${articleRouteSlug(article.slug)}`),
      `Article card points to the wrong route: ${article.slug}`,
    );
  }
}

assert.ok(helpCallout, "Home page is missing the diagnostics callout.");
assert.ok(
  homeNodes.some(
    (node) =>
      node.attributes["data-testid"] === "reference-open-diagnostics"
      && isDescendantOf(node, helpCallout),
  ),
  "Diagnostics button must remain inside its callout.",
);
assert.ok(
  homeNodes.some((node) => node.attributes["data-testid"] === "reference-nav--slovar"),
  "Glossary must be reachable from the main navigation.",
);
assert.ok(
  homeNodes.some((node) => node.attributes["data-testid"] === "reference-footer-dictionary"),
  "Glossary must be linked from the footer.",
);

const styles = await readFile(path.join(root, "src/styles/reference-ui.css"), "utf8");
assert.ok(
  [...styles.matchAll(/\.refui-card-grid\s*\{([^}]*)\}/g)]
    .some(([, declarations]) => /align-items\s*:\s*start/.test(declarations)),
  "Catalog grid must align cards to the start.",
);
assert.ok(
  [...styles.matchAll(/\.refui-section-card\s*\{([^}]*)\}/g)]
    .some(([, declarations]) => /overflow\s*:\s*hidden/.test(declarations)),
  "Catalog cards must clip overflowing content.",
);

console.log(
  `Navigation, search, and layout checks passed for ${articles.length} articles, ${sections.length} sections, and ${diagnostics.length} diagnostic paths.`,
);

function isDescendantOf(node, ancestor) {
  let parent = node.parent;
  while (parent) {
    if (parent === ancestor) return true;
    parent = parent.parent;
  }
  return false;
}

function parseHtmlElements(html) {
  const nodes = [];
  const stack = [];
  const voidTags = new Set([
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
    "param", "source", "track", "wbr",
  ]);
  const tagPattern = /<\/?([a-z][\w:-]*)\b([^>]*)>/gi;

  for (const match of html.matchAll(tagPattern)) {
    const tag = match[1].toLowerCase();
    const rawAttributes = match[2];
    if (match[0].startsWith("</")) {
      for (let index = stack.length - 1; index >= 0; index -= 1) {
        const node = stack[index];
        if (node.tag !== tag) continue;
        node.end = match.index + match[0].length;
        stack.length = index;
        break;
      }
      continue;
    }

    const attributes = {};
    for (const attribute of rawAttributes.matchAll(/([^\s=/>]+)="([^"]*)"/g)) {
      attributes[attribute[1]] = attribute[2];
    }
    const parent = stack.at(-1) ?? null;
    const node = {
      tag,
      attributes,
      classes: (attributes.class ?? "").split(/\s+/).filter(Boolean),
      parent,
      start: match.index,
      end: null,
    };
    nodes.push(node);
    if (!voidTags.has(tag) && !rawAttributes.trimEnd().endsWith("/")) {
      stack.push(node);
    } else {
      node.end = match.index + match[0].length;
    }
  }

  return nodes;
}
