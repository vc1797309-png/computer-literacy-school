import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createServer } from "vite";

const projectRoot = process.cwd();
const publicRoot = path.join(projectRoot, "public");
const generatedArticleRoot = path.join(publicRoot, "data", "articles");
const publicSiteBase = (process.env.VITE_PUBLIC_SITE_URL ?? "https://ponyatny-computer.netlify.app").replace(/\/+$/, "");

if (!publicSiteBase) {
  throw new Error(
    "VITE_PUBLIC_SITE_URL is required to generate canonical URLs and the sitemap.",
  );
}

const parsedPublicBase = new URL(publicSiteBase);
if (parsedPublicBase.protocol !== "https:" && parsedPublicBase.hostname !== "localhost") {
  throw new Error("VITE_PUBLIC_SITE_URL must use HTTPS.");
}

const vite = await createServer({
  configFile: path.join(projectRoot, "vite.config.ts"),
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});

try {
  const { fullArticleLibrary } = await vite.ssrLoadModule(
    "/src/data/content-library.ts",
  );
  const { referenceArticles, referenceSections } = await vite.ssrLoadModule(
    "/src/data/catalog.ts",
  );
  const slugs = new Set();
  const metadata = fullArticleLibrary.map(({ slug, sectionId, title, summary, readTime }) => {
    if (slugs.has(slug)) throw new Error(`Duplicate article slug: ${slug}`);
    slugs.add(slug);
    return { slug, sectionId, title, summary, readTime };
  });

  await writeFile(
    path.join(projectRoot, "src", "data", "article-index.json"),
    `${JSON.stringify(metadata)}\n`,
    "utf8",
  );

  await mkdir(generatedArticleRoot, { recursive: true });
  for (const file of await readdir(generatedArticleRoot)) {
    if (file.endsWith(".json")) await rm(path.join(generatedArticleRoot, file));
  }

  const searchIndex = {};
  for (const article of fullArticleLibrary) {
    await writeFile(
      path.join(generatedArticleRoot, `${article.slug}.json`),
      `${JSON.stringify({ slug: article.slug, content: article.content })}\n`,
      "utf8",
    );

    searchIndex[article.slug] = extractSearchableText(article.content)
      .toLocaleLowerCase("ru")
      .normalize("NFC");
  }

  await writeFile(
    path.join(publicRoot, "data", "search-index.json"),
    `${JSON.stringify(searchIndex)}\n`,
    "utf8",
  );

  const publicPaths = [
    "/",
    "/problem",
    "/slovar",
    "/map",
    ...referenceSections.map((section) => `/razdel/${section.routeSlug}`),
    ...referenceArticles.map((article) => `/statya/${article.routeSlug}`),
  ];
  const sitemapEntries = publicPaths
    .map((route) => {
      const loc = `${publicSiteBase}${route === "/" ? "/" : `${route}/`}`;
      return `  <url><loc>${escapeXml(loc)}</loc></url>`;
    })
    .join("\n");

  await writeFile(
    path.join(publicRoot, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries}\n</urlset>\n`,
    "utf8",
  );
  await writeFile(
    path.join(publicRoot, "robots.txt"),
    `User-agent: *\nAllow: /\nSitemap: ${publicSiteBase}/sitemap.xml\n`,
    "utf8",
  );

  console.log(
    `Generated metadata for ${metadata.length} articles, on-demand article content, search index and sitemap.`,
  );
} finally {
  await vite.close();
}

function escapeXml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function extractSearchableText(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(extractSearchableText).join(" ");
  if (value && typeof value === "object") {
    return Object.values(value).map(extractSearchableText).join(" ");
  }
  return "";
}
