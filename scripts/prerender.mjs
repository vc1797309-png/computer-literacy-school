import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import React from "react";
import { renderToPipeableStream } from "react-dom/server";
import { Writable } from "node:stream";
import { createServer } from "vite";

const projectRoot = process.cwd();
const outputRoot = path.join(projectRoot, "dist", "public");
const basePath = (process.env.BASE_PATH ?? "/").replace(/\/+$/, "");
const vite = await createServer({
  configFile: path.join(projectRoot, "vite.config.ts"),
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});

try {
  const [{ default: App }, { fullArticleLibrary }, { referenceSections, referenceArticles }, { sectionLibrary }, { dictionary }, { pluralizeRu }, { createPageMetadata }] =
    await Promise.all([
      vite.ssrLoadModule("/src/App.tsx"),
      vite.ssrLoadModule("/src/data/content-library.ts"),
      vite.ssrLoadModule("/src/data/catalog.ts"),
      vite.ssrLoadModule("/src/data/library.ts"),
      vite.ssrLoadModule("/src/data/dictionary.ts"),
      vite.ssrLoadModule("/src/lib/russian.ts"),
      vite.ssrLoadModule("/src/lib/seo.ts"),
    ]);

  const articleBySlug = new Map(fullArticleLibrary.map((article) => [article.slug, article]));
  const routes = [
    {
      path: "/",
      output: "index.html",
      title: "Понятный компьютер — IT-справочник простыми словами",
      description: `Короткие ответы о компьютерах, интернете, безопасности и программах. ${pluralizeRu(referenceArticles.length, "статья", "статьи", "статей")}, ${pluralizeRu(referenceSections.length, "раздел", "раздела", "разделов")} и словарь терминов для начинающих.`,
      preloadHero: true,
    },
    {
      path: "/problem",
      canonicalPath: "/problem",
      output: "problem/index.html",
      title: "Безопасная проверка проблем с компьютером",
      description: "Безопасные пошаговые проверки, если компьютер не включается, медленно работает или потерял звук и интернет.",
    },
    {
      path: "/diagnostics",
      canonicalPath: "/problem",
      output: "diagnostics/index.html",
      title: "Безопасная проверка проблем с компьютером",
      description: "Безопасные пошаговые проверки, если компьютер не включается, медленно работает или потерял звук и интернет.",
    },
    {
      path: "/slovar",
      canonicalPath: "/slovar",
      output: "slovar/index.html",
      title: "Словарь компьютерных терминов",
      description: "Понятные определения компьютерных слов и технологий для начинающих.",
    },
    {
      path: "/glossary",
      canonicalPath: "/slovar",
      output: "glossary/index.html",
      title: "Словарь компьютерных терминов",
      description: "Понятные определения компьютерных слов и технологий для начинающих.",
    },
    {
      path: "/map",
      output: "map/index.html",
      title: "Карта сайта",
      description: "Все разделы и статьи компьютерного справочника для начинающих.",
    },
    {
      path: "/moj-slovar",
      output: "moj-slovar/index.html",
      title: "Мой словарь терминов",
      description: "Личная подборка компьютерных терминов, сохранённая в этом браузере.",
      noIndex: true,
    },
    ...referenceSections.map((section) => ({
      path: `/razdel/${section.routeSlug}`,
      output: `razdel/${section.routeSlug}/index.html`,
      title: section.title,
      description: `${section.description} ${section.lessons_count} статей с понятными объяснениями.`,
    })),
    ...referenceArticles.flatMap((metadata) => {
      const article = articleBySlug.get(metadata.slug);
      if (!article) throw new Error(`Missing full article content: ${metadata.slug}`);
      const section = sectionLibrary.find((item) => item.id === article.sectionId);
      const canonicalPath = `/statya/${metadata.routeSlug}`;
      const common = {
        title: article.title,
        description: article.summary,
        type: "article",
        sectionTitle: section?.title,
        sectionPath: section ? `/razdel/${referenceSections.find((item) => item.id === section.id)?.routeSlug ?? section.id}` : undefined,
        initialArticle: { slug: article.slug, content: article.content },
      };
      return {
        path: canonicalPath,
        canonicalPath,
        output: `statya/${metadata.routeSlug}/index.html`,
        ...common,
      };
    }).concat(referenceArticles.map((metadata) => {
      const article = articleBySlug.get(metadata.slug);
      if (!article) throw new Error(`Missing legacy article content: ${metadata.slug}`);
      const section = sectionLibrary.find((item) => item.id === article.sectionId);
      return {
        path: `/article/${article.slug}`,
        canonicalPath: `/statya/${metadata.routeSlug}`,
        output: `article/${article.slug}/index.html`,
        title: article.title,
        description: article.summary,
        type: "article",
        sectionTitle: section?.title,
        sectionPath: section ? `/razdel/${referenceSections.find((item) => item.id === section.id)?.routeSlug ?? section.id}` : undefined,
        initialArticle: { slug: article.slug, content: article.content },
      };
    })),
  ];

  const template = await readFile(path.join(outputRoot, "index.html"), "utf8");
  for (const route of routes) {
    const initialLocation = route.path === "/"
      ? (basePath || "/")
      : `${basePath}${route.path}`;
    const markup = await renderReactToString(
      React.createElement(App, {
        initialLocation,
        initialArticle: route.initialArticle ?? null,
      }),
    );
    const metadata = createPageMetadata({
      title: route.title,
      description: route.description,
      path: route.canonicalPath ?? route.path,
      type: route.type,
      sectionTitle: route.sectionTitle,
      sectionPath: route.sectionPath,
      noIndex: route.noIndex,
    });

    let html = applyMetadata(template, metadata);
    if (route.preloadHero) {
      const heroUrl = `${basePath}/images/it-reference.webp` || "/images/it-reference.webp";
      html = html.replace(
        "</head>",
        `  <link rel="preload" as="image" type="image/webp" href="${escapeHtml(heroUrl)}" fetchpriority="high" />\n  </head>`,
      );
    }
    html = html.replace(
      '<div id="root"></div>',
      `<div id="root" data-prerendered="true">${markup}</div>`,
    );
    if (route.initialArticle) {
      const initialData = JSON.stringify(route.initialArticle).replaceAll("<", "\\u003c");
      html = html.replace(
        '<script type="module"',
        `<script id="initial-article-data" type="application/json">${initialData}</script>\n    <script type="module"`,
      );
    }

    const outputFile = path.join(outputRoot, route.output);
    await mkdir(path.dirname(outputFile), { recursive: true });
    await writeFile(outputFile, html, "utf8");
  }

  console.log(`Pre-rendered ${routes.length} pages for search engines and direct links.`);
} finally {
  await vite.close();
}

function renderReactToString(element) {
  return new Promise((resolve, reject) => {
    let markup = "";
    let renderError;
    let settled = false;
    const writable = new Writable({
      write(chunk, _encoding, callback) {
        markup += chunk.toString();
        callback();
      },
    });
    const timeout = setTimeout(() => {
      if (settled) return;
      renderer.abort();
      settled = true;
      reject(new Error("Timed out while rendering a page."));
    }, 30_000);

    writable.on("finish", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (renderError) reject(renderError);
      else resolve(markup);
    });
    writable.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(error);
    });

    const renderer = renderToPipeableStream(element, {
      onAllReady() {
        renderer.pipe(writable);
      },
      onShellError(error) {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        reject(error);
      },
      onError(error) {
        renderError ??= error;
      },
    });
  });
}

function applyMetadata(html, metadata) {
  let result = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtml(metadata.title)}</title>`,
  );
  result = setMeta(result, "name", "description", metadata.description);
  result = setMeta(result, "name", "robots", metadata.robots);
  result = setMeta(result, "property", "og:title", metadata.title);
  result = setMeta(result, "property", "og:description", metadata.description);
  result = setMeta(result, "property", "og:type", metadata.type ?? "website");
  result = setMeta(result, "property", "og:site_name", "Понятный компьютер");
  result = setMeta(result, "property", "og:locale", "ru_RU");
  result = setMeta(result, "property", "og:url", metadata.canonicalUrl);
  result = setMeta(result, "property", "og:image", metadata.socialImageUrl);
  result = setMeta(result, "property", "og:image:alt", "Компьютерная техника и основы цифровой грамотности");
  result = setMeta(result, "name", "twitter:card", "summary_large_image");
  result = setMeta(result, "name", "twitter:title", metadata.title);
  result = setMeta(result, "name", "twitter:description", metadata.description);
  result = setMeta(result, "name", "twitter:image", metadata.socialImageUrl);

  const canonicalPattern = /<link\b(?=[^>]*\brel="canonical")[^>]*>/i;
  result = metadata.canonicalUrl
    ? replaceOrInsert(
      result,
      canonicalPattern,
      `<link rel="canonical" href="${escapeHtml(metadata.canonicalUrl)}" />`,
    )
    : result.replace(canonicalPattern, "");

  const schemaPattern = /<script\b(?=[^>]*\bid="page-structured-data")[^>]*>[\s\S]*?<\/script>/i;
  if (metadata.structuredData) {
    const data = JSON.stringify(metadata.structuredData).replaceAll("<", "\\u003c");
    result = replaceOrInsert(
      result,
      schemaPattern,
      `<script id="page-structured-data" type="application/ld+json">${data}</script>`,
    );
  } else {
    result = result.replace(schemaPattern, "");
  }
  return result;
}

function setMeta(html, keyType, key, value) {
  if (!value) return html;
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `<meta\\b(?=[^>]*\\b${keyType}="${escapedKey}")[^>]*>`,
    "i",
  );
  const tag = `<meta ${keyType}="${key}" content="${escapeHtml(value)}" />`;
  return replaceOrInsert(html, pattern, tag);
}

function replaceOrInsert(html, pattern, tag) {
  return pattern.test(html)
    ? html.replace(pattern, tag)
    : html.replace("</head>", `  ${tag}\n  </head>`);
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
