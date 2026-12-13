const BRAND_NAME = "Понятный компьютер";
const PUBLIC_SITE_BASE = (import.meta.env.VITE_PUBLIC_SITE_URL ?? "https://ponyatny-computer.netlify.app").replace(/\/+$/, "");
const DESCRIPTION_SUFFIX = " Короткие и безопасные инструкции для начинающих.";

export type PageMetaInput = {
  title: string;
  description: string;
  path: string | null;
  type?: "website" | "article";
  sectionTitle?: string;
  sectionPath?: string;
  noIndex?: boolean;
};

export type PageMetadata = PageMetaInput & {
  title: string;
  description: string;
  canonicalUrl?: string;
  socialImageUrl?: string;
  robots: string;
  structuredData?: Record<string, unknown>;
};

function trimAtWord(value: string, limit: number) {
  if (value.length <= limit) return value;
  const clipped = value.slice(0, limit - 1);
  const lastSpace = clipped.lastIndexOf(" ");
  return `${clipped.slice(0, lastSpace > limit - 30 ? lastSpace : limit - 1).trimEnd()}…`;
}

function formatTitle(title: string) {
  const plainTitle = title.replace(new RegExp(`\\s*[|—-]\\s*${BRAND_NAME}$`), "").trim();
  const alreadyBranded = plainTitle.startsWith(BRAND_NAME);
  const suffix = alreadyBranded ? "" : ` | ${BRAND_NAME}`;
  const addition = /^карта сайта$/i.test(plainTitle)
    ? " — разделы и статьи"
    : /^мой словарь/i.test(plainTitle)
      ? " — сохранённые термины"
    : /^понятный компьютер$/i.test(plainTitle)
      ? " — справочник для начинающих"
      : /проблем|ошибк|не работает|нет звука|нет интернета/i.test(plainTitle)
        ? " — что проверить"
        : /как |настроить|подключить|установить/i.test(plainTitle)
          ? " — инструкция"
      : " — простое объяснение";
  const candidates = [
    `${plainTitle}${addition}${suffix}`,
    `${plainTitle}${addition}`,
    `${plainTitle} — разбор${suffix}`,
    `${plainTitle} — разбор`,
    `${plainTitle} — объяснение${suffix}`,
    `${plainTitle} — объяснение`,
    `${plainTitle}${suffix}`,
    plainTitle,
  ];
  return candidates.find(candidate => candidate.length >= 50 && candidate.length <= 60)
    ?? candidates.find(candidate => candidate.length <= 60)
    ?? trimAtWord(plainTitle, 60);
}

function formatDescription(description: string) {
  let result = `${description.trim().replace(/\s+/g, " ")}${DESCRIPTION_SUFFIX}`;
  if (result.length < 140) result += " Простые объяснения без лишних шагов.";
  if (result.length < 140) result += " Для начинающих.";
  return trimAtWord(result, 160);
}

function canonicalFor(path: string | null) {
  if (!path || !PUBLIC_SITE_BASE) return undefined;
  const normalizedPath = path === "/"
    ? "/"
    : `/${path.replace(/^\/+/, "").replace(/\/+$/, "")}/`;
  return `${PUBLIC_SITE_BASE}${normalizedPath}`;
}

function socialImageFor() {
  return PUBLIC_SITE_BASE ? `${PUBLIC_SITE_BASE}/images/it-reference.jpg` : undefined;
}

function schemaFor(
  input: PageMetaInput,
  canonicalUrl: string | undefined,
  title: string,
  description: string,
  socialImageUrl: string | undefined,
) {
  if (!canonicalUrl) return undefined;

  const graph: Record<string, unknown>[] = [];
  if (input.path === "/") {
    graph.push({
      "@type": "WebSite",
      name: BRAND_NAME,
      url: canonicalUrl,
      inLanguage: "ru-RU",
    });
  } else if (input.type === "article") {
    graph.push({
      "@type": "Article",
      name: title,
      headline: title,
      description,
      url: canonicalUrl,
      mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
      author: { "@type": "Organization", name: BRAND_NAME },
      publisher: { "@type": "Organization", name: BRAND_NAME },
      ...(socialImageUrl ? { image: [socialImageUrl] } : {}),
      inLanguage: "ru-RU",
      articleSection: input.sectionTitle,
      isAccessibleForFree: true,
    });
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: BRAND_NAME, item: `${PUBLIC_SITE_BASE}/` },
        ...(input.sectionTitle
          ? [{ "@type": "ListItem", position: 2, name: input.sectionTitle, item: input.sectionPath ? `${PUBLIC_SITE_BASE}${input.sectionPath}/` : `${PUBLIC_SITE_BASE}/` }]
          : []),
        { "@type": "ListItem", position: input.sectionTitle ? 3 : 2, name: title, item: canonicalUrl },
      ],
    });
  } else {
    graph.push({
      "@type": input.path?.startsWith("/razdel/") ? "CollectionPage" : "WebPage",
      name: title,
      description,
      url: canonicalUrl,
      inLanguage: "ru-RU",
    });
  }

  return graph.length
    ? { "@context": "https://schema.org", "@graph": graph }
    : undefined;
}

export function createPageMetadata(input: PageMetaInput): PageMetadata {
  const title = formatTitle(input.title);
  const description = formatDescription(input.description);
  const canonicalUrl = canonicalFor(input.path);
  const socialImageUrl = socialImageFor();
  return {
    ...input,
    title,
    description,
    canonicalUrl,
    socialImageUrl,
    robots: input.noIndex ? "noindex,follow" : "index,follow",
    structuredData: schemaFor(input, canonicalUrl, title, description, socialImageUrl),
  };
}

function setMeta(selector: string, attribute: string, value: string | undefined) {
  let element = document.querySelector<HTMLMetaElement>(selector);
  if (!value) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement("meta");
    if (selector.includes('property="')) {
      element.setAttribute("property", selector.match(/property="([^"]+)"/)?.[1] ?? "");
    } else {
      element.setAttribute("name", selector.match(/name="([^"]+)"/)?.[1] ?? "");
    }
    document.head.append(element);
  }
  element.setAttribute(attribute, value);
}

export function updatePageMeta(input: PageMetaInput) {
  const metadata = createPageMetadata(input);
  document.title = metadata.title;
  setMeta('meta[name="description"]', "content", metadata.description);
  setMeta('meta[name="robots"]', "content", metadata.robots);
  setMeta('meta[property="og:title"]', "content", metadata.title);
  setMeta('meta[property="og:description"]', "content", metadata.description);
  setMeta('meta[property="og:type"]', "content", input.type ?? "website");
  setMeta('meta[property="og:url"]', "content", metadata.canonicalUrl);
  setMeta('meta[property="og:site_name"]', "content", BRAND_NAME);
  setMeta('meta[property="og:locale"]', "content", "ru_RU");
  setMeta('meta[property="og:image"]', "content", metadata.socialImageUrl);
  setMeta('meta[property="og:image:alt"]', "content", "Компьютерная техника и основы цифровой грамотности");
  setMeta('meta[name="twitter:card"]', "content", "summary_large_image");
  setMeta('meta[name="twitter:image"]', "content", metadata.socialImageUrl);
  setMeta('meta[name="twitter:title"]', "content", metadata.title);
  setMeta('meta[name="twitter:description"]', "content", metadata.description);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (metadata.canonicalUrl) {
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.append(canonical);
    }
    canonical.href = metadata.canonicalUrl;
  } else {
    canonical?.remove();
  }

  let schema = document.head.querySelector<HTMLScriptElement>("#page-structured-data");
  if (metadata.structuredData) {
    if (!schema) {
      schema = document.createElement("script");
      schema.id = "page-structured-data";
      schema.type = "application/ld+json";
      document.head.append(schema);
    }
    schema.textContent = JSON.stringify(metadata.structuredData);
  } else {
    schema?.remove();
  }
}
