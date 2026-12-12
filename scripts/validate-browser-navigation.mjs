import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const basePath = process.env.BASE_PATH || "/";

const articles = JSON.parse(await readFile("src/data/article-index.json", "utf8"));
const sections = JSON.parse(await readFile("src/data/sections.json", "utf8"));
const searchIndex = JSON.parse(await readFile("public/data/search-index.json", "utf8"));
const learningPathsSource = await readFile("src/data/learningPaths.ts", "utf8");
const learningPathIds = [...learningPathsSource.matchAll(/\bid:\s*'([^']+)'/g)].map(([, id]) => id);
const learningPathSlugs = [...learningPathsSource.matchAll(/lessonSlugs:\s*\[([\s\S]*?)\]/g)]
  .map(([, block]) => [...block.matchAll(/'([^']+)'/g)].map(([, slug]) => slug));
const catalogSource = await readFile("src/data/catalog.ts", "utf8");
const routeAliasesBlock = catalogSource.match(
  /const articleRouteSlugAliases:\s*Record<string,\s*string>\s*=\s*\{([\s\S]*?)\};/,
)?.[1] ?? "";
const routeAliases = Object.fromEntries(
  [...routeAliasesBlock.matchAll(/"([^"]+)"\s*:\s*"([^"]+)"/g)]
    .map(([, slug, routeSlug]) => [slug, routeSlug]),
);
const routeSlugFor = (slug) => routeAliases[slug] ?? slug;
const lastArticle = articles.at(-1);
assert.ok(lastArticle, "Article catalog is empty.");
assert.ok(learningPathIds.length > 0 && learningPathIds.length === learningPathSlugs.length, "Learning path data is incomplete.");
const firstPathId = learningPathIds[0];
const firstPathSlugs = learningPathSlugs[0];
const firstPathArticle = articles.find((article) => article.slug === firstPathSlugs[0]);
assert.ok(firstPathArticle, `Learning path references an unknown article: ${firstPathSlugs[0]}`);
for (const slug of learningPathSlugs.flat()) {
  assert.ok(articles.some((article) => article.slug === slug), `Learning path references an unknown article: ${slug}`);
}

const normalize = (value) => value
  .toLocaleLowerCase("ru")
  .replaceAll("ё", "е")
  .replace(/[\u2010-\u2015-]/g, " ")
  .replace(/\s+/g, " ")
  .normalize("NFC")
  .trim();
const articleBodyText = normalize(searchIndex[lastArticle.slug] ?? "");
const articleMetadataText = normalize(`${lastArticle.title} ${lastArticle.summary}`);
const otherArticleText = articles
  .filter((article) => article.slug !== lastArticle.slug)
  .map((article) => normalize(`${article.title} ${article.summary} ${searchIndex[article.slug] ?? ""}`))
  .join(" ");
const contentOnlyQuery = [...new Set(articleBodyText.match(/[a-zа-яё0-9]{6,}/gi) ?? [])]
  .filter((word) => !articleMetadataText.includes(word) && !otherArticleText.includes(word))
  .sort((first, second) => second.length - first.length)[0];
assert.ok(contentOnlyQuery, `Could not find a body-only search term for ${lastArticle.slug}.`);

const firstSectionBoundary = articles.findIndex(
  (article, index) => index < articles.length - 1 && article.sectionId !== articles[index + 1].sectionId,
);
assert.ok(firstSectionBoundary >= 0, "Article catalog has no section boundary to verify.");

const previewUrl = new URL(basePath, `http://127.0.0.1:${await reservePort()}/`);
const serverPort = Number(previewUrl.port);
const baseUrl = previewUrl.href;
let devServer;
let chrome;
let chromeProfile;
let cdp;
let devServerOutput = "";
let browserErrors = [];
let testContext = "startup";
let testFailure;

try {
  devServer = spawn("pnpm", ["run", "dev"], {
    cwd: root,
    env: { ...process.env, PORT: String(serverPort), BASE_PATH: basePath },
    stdio: ["ignore", "pipe", "pipe"],
  });
  devServer.stdout.on("data", (chunk) => { devServerOutput = `${devServerOutput}${chunk}`.slice(-5000); });
  devServer.stderr.on("data", (chunk) => { devServerOutput = `${devServerOutput}${chunk}`.slice(-5000); });
  await waitForServer(baseUrl, devServer, () => devServerOutput);

  const chromium = process.env.CHROMIUM_BIN || "chromium";
  chromeProfile = await mkdtemp(path.join(os.tmpdir(), "computer-literacy-navigation-"));
  chrome = spawn(chromium, [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-allow-origins=*",
    "--remote-debugging-port=0",
    `--user-data-dir=${chromeProfile}`,
    "about:blank",
  ], { stdio: "ignore" });

  const debuggerPort = await waitForDebuggerPort(chromeProfile, chrome);
  const targets = await waitForPageTarget(debuggerPort);
  cdp = await createCdpPage(targets.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("Log.enable");
  cdp.on("Runtime.exceptionThrown", (event) => {
    browserErrors.push(`${testContext}: ${event.exceptionDetails?.text ?? "uncaught browser exception"}`);
  });
  cdp.on("Log.entryAdded", (event) => {
    if (event.entry?.level === "error") browserErrors.push(`${testContext}: ${event.entry.text}`);
  });

  const viewports = [
    { name: "телефон", width: 390, height: 844, mobile: true },
    { name: "планшет", width: 768, height: 1024, mobile: true },
    { name: "компьютер", width: 1440, height: 900, mobile: false },
  ];

  for (const viewport of viewports) {
    testContext = `${viewport.name}: главная`;
    await setViewport(cdp, viewport);
    await navigate(cdp, baseUrl);
    await waitForExpression(cdp, `document.querySelector("h1")?.textContent.includes("Понятный справочник")`);
    await assertNoHorizontalOverflow(cdp, testContext);

    testContext = `${viewport.name}: карточка раздела и статья`;
    const firstSection = sections[0];
    const firstSectionArticle = articles.find((article) => article.sectionId === firstSection.id);
    assert.ok(firstSectionArticle, `Section has no articles: ${firstSection.id}`);
    await clickTestId(cdp, `reference-section-${firstSection.id}`);
    await waitForExpression(cdp, `document.querySelector("h1")?.textContent.trim() === ${JSON.stringify(firstSection.title)}`);
    await clickTestId(cdp, `section-article-${firstSectionArticle.slug}`);
    await waitForArticle(cdp, firstSectionArticle, baseUrl);
    await assertNoHorizontalOverflow(cdp, `${viewport.name}: ссылка карточки статьи`);
    await navigate(cdp, baseUrl);

    testContext = `${viewport.name}: поиск по заголовку`;
    await searchAndOpen(cdp, lastArticle, lastArticle.title, baseUrl);
    await assertNoHorizontalOverflow(cdp, testContext);

    testContext = `${viewport.name}: поиск по содержанию`;
    await navigate(cdp, baseUrl);
    await searchAndOpen(cdp, lastArticle, contentOnlyQuery, baseUrl);
    await assertNoHorizontalOverflow(cdp, testContext);

    testContext = `${viewport.name}: карта сайта`;
    await navigate(cdp, new URL("map/", baseUrl).href);
    await waitForExpression(cdp, `document.querySelector("h1")?.textContent.trim() === "Карта сайта"`);
    await assertNoHorizontalOverflow(cdp, testContext);
    await clickTestId(cdp, `sitemap-${lastArticle.slug}`);
    await waitForArticle(cdp, lastArticle, baseUrl);
    await assertNoHorizontalOverflow(cdp, `${viewport.name}: переход из карты сайта`);
    assertNoBrowserErrors();
  }

  await runSearchKeyboardChecks(cdp, baseUrl);
  await runSearchSynonymChecks(cdp, baseUrl, articles);
  await runZoomAndNarrowLayoutChecks(cdp, baseUrl, articles[2]);
  await runSearchIndexRecoveryChecks(cdp, baseUrl, lastArticle, contentOnlyQuery, lastArticle.summary);
  await runArticleContentRecoveryChecks(cdp, baseUrl, articles[2]);

  const desktop = viewports.at(-1);
  testContext = "граница каталога: первая статья";
  await setViewport(cdp, desktop);
  await navigate(cdp, articleUrl(articles[0], baseUrl));
  await waitForArticle(cdp, articles[0], baseUrl);
  assert.equal(
    await evaluate(cdp, `Boolean(document.querySelector('[data-testid="link-previous-article"]'))`),
    false,
    "The first article must not link to a previous article.",
  );
  assert.equal(
    await evaluate(cdp, `document.querySelector('[data-testid="link-next-article"]')?.textContent.includes(${JSON.stringify(articles[1].title)})`),
    true,
    "The first article must link forward to the second article.",
  );

  testContext = "переход между разделами";
  const boundaryArticle = articles[firstSectionBoundary];
  const nextSectionArticle = articles[firstSectionBoundary + 1];
  await navigate(cdp, articleUrl(boundaryArticle, baseUrl));
  await waitForArticle(cdp, boundaryArticle, baseUrl);
  await clickTestId(cdp, "link-next-article");
  await waitForArticle(cdp, nextSectionArticle, baseUrl);
  await clickTestId(cdp, "link-previous-article");
  await waitForArticle(cdp, boundaryArticle, baseUrl);

  testContext = "граница каталога: последняя статья";
  await navigate(cdp, articleUrl(lastArticle, baseUrl));
  await waitForArticle(cdp, lastArticle, baseUrl);
  await clickTestId(cdp, "link-next-article");
  await waitForExpression(cdp, `document.querySelector("h1")?.textContent.includes("Понятный справочник")`);
  assert.equal(
    await evaluate(cdp, `(location.pathname.replace(/\\/+$/, "") + "/") === ${JSON.stringify(new URL(basePath, baseUrl).pathname)}`),
    true,
    "The final article must return to the catalog.",
  );
  await runThemeContrastChecks(cdp, baseUrl, articles[0]);
  await runForcedColorsChecks(cdp, baseUrl, articles[2]);
  await runProgressPersistenceChecks(cdp, baseUrl, firstPathId, firstPathSlugs, firstPathArticle, debuggerPort);
  assertNoBrowserErrors();

  console.log(
    `Browser checks passed at ${viewports.map(({ name }) => name).join(", ")} widths; checked keyboard search, synonyms, 200% zoom, narrow layouts, recovery, both themes, forced colors, quiz controls, and progress persistence.`,
  );
} catch (error) {
  testFailure = error;
} finally {
  await stopChild(chrome);
  await stopChild(devServer);
  await cdp?.close();
  if (chromeProfile) {
    await rm(chromeProfile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
if (testFailure) {
  console.error(testFailure);
  process.exit(1);
}
await new Promise((resolve) => process.stdout.write("", resolve));
process.exit(0);

function articleUrl(article, origin) {
  return new URL(`statya/${routeSlugFor(article.slug)}/`, origin).href;
}

async function runThemeContrastChecks(client, origin, article) {
  await setViewport(client, { width: 1440, height: 1000, mobile: false });
  const pages = [
    {
      name: "главная",
      url: origin,
      ready: async () => {
        await waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Понятный справочник")`);
        await evaluate(client, `document.querySelector(".refui-letter:not(:disabled)")?.click()`);
        await waitForExpression(client, `Boolean(document.querySelector('.refui-letter[aria-current="true"]'))`);
      },
    },
    {
      name: "статья",
      url: articleUrl(article, origin),
      ready: () => waitForArticle(client, article, origin),
    },
    {
      name: "карта сайта",
      url: new URL("map/", origin).href,
      ready: () => waitForExpression(client, `document.querySelector("h1")?.textContent.trim() === "Карта сайта"`),
    },
    {
      name: "диагностика",
      url: new URL("problem/", origin).href,
      ready: async () => {
        await waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Что случилось с компьютером")`);
        await clickTestId(client, "button-symptom-power");
        await waitForExpression(client, `Boolean(document.querySelector(".refui-diagnostic-wizard"))`);
        for (let step = 0; step < 8; step += 1) {
          if (await evaluate(client, `Boolean(document.querySelector('[data-testid^="diagnostic-result-"]'))`)) return;
          const previous = await evaluate(client, `document.querySelector(".refui-diagnostic-wizard")?.dataset.testid`);
          const answerButton = await evaluate(client, `document.querySelector('[data-testid^="button-answer-"]')?.dataset.testid`);
          if (!previous || !answerButton) break;
          await clickTestId(client, answerButton);
          await waitForExpression(client, `document.querySelector(".refui-diagnostic-wizard")?.dataset.testid !== ${JSON.stringify(previous)}`);
        }
        assert.equal(
          await evaluate(client, `Boolean(document.querySelector('[data-testid^="diagnostic-result-"]'))`),
          true,
          "The contrast check could not reach a diagnostic result.",
        );
      },
    },
  ];

  for (const page of pages) {
    testContext = `контраст: ${page.name}, тёмная тема`;
    await evaluate(client, `localStorage.setItem("computer-literacy-theme", "dark")`);
    await navigate(client, page.url);
    await waitForExpression(client, `document.querySelector(".refui-page")?.dataset.theme === "dark"`);
    await page.ready();
    await delay(220);
    await assertThemeTextContrast(client, `${page.name}, тёмная тема`);

    testContext = `контраст: ${page.name}, светлая тема`;
    await clickTestId(client, "reference-theme-toggle");
    await waitForExpression(client, `document.querySelector(".refui-page")?.dataset.theme === "light"`);
    await delay(220);
    await assertThemeTextContrast(client, `${page.name}, светлая тема`);
  }
}

async function runForcedColorsChecks(client, origin, article) {
  await setViewport(client, { width: 1440, height: 1000, mobile: false });
  await client.send("Emulation.setEmulatedMedia", {
    features: [{ name: "forced-colors", value: "active" }],
  });
  try {
    assert.equal(
      await evaluate(client, `matchMedia("(forced-colors: active)").matches`),
      true,
      "Chromium did not enable forced system colors for the check.",
    );

    const pages = [
      {
        name: "главная",
        url: origin,
        border: '[data-testid^="reference-section-"]',
        active: '[data-testid="reference-filter-programming"]',
        focus: '[data-testid="reference-filter-programming"]',
        ready: async () => {
          await waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Понятный справочник")`);
          await clickTestId(client, "reference-filter-programming");
        },
      },
      {
        name: "статья",
        url: articleUrl(article, origin),
        border: ".refui-toc",
        active: '[data-testid="link-toc-1"]',
        focus: '[data-testid="link-toc-1"]',
        ready: async () => {
          await waitForArticle(client, article, origin);
          await clickTestId(client, "link-toc-1");
        },
      },
      {
        name: "карта сайта",
        url: new URL("map/", origin).href,
        border: ".refui-sitemap-section",
        focus: '[data-testid^="sitemap-"]',
        ready: () => waitForExpression(client, `document.querySelector("h1")?.textContent.trim() === "Карта сайта"`),
      },
      {
        name: "диагностика",
        url: new URL("problem/", origin).href,
        border: ".refui-checks-panel",
        active: '[data-testid="button-symptom-power"]',
        focus: '[data-testid="button-symptom-power"]',
        ready: async () => {
          await waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Что случилось с компьютером")`);
          await clickTestId(client, "button-symptom-power");
          await waitForExpression(client, `Boolean(document.querySelector(".refui-diagnostic-wizard"))`);
        },
      },
      {
        name: "диалог поиска",
        url: origin,
        border: ".refui-dialog",
        alsoBorders: [".refui-search"],
        focus: '[data-testid="reference-dialog-search-input"]',
        ready: async () => {
          await waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Понятный справочник")`);
          await clickTestId(client, "reference-search-open");
          await waitForExpression(client, `document.querySelector('[data-testid="reference-search-dialog"]')?.open === true`);
        },
      },
      {
        name: "окно прогресса",
        url: origin,
        border: '[data-testid="dialog-progress-details"]',
        alsoBorders: [".progress-dashboard__panel"],
        focus: '[data-testid="button-close-progress"]',
        ready: async () => {
          await waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Понятный справочник")`);
          await clickTestId(client, "button-open-progress");
          await waitForExpression(client, `document.querySelector('[data-testid="dialog-progress-details"]')?.open === true`);
        },
      },
      {
        name: "квиз в статье",
        url: articleUrl(article, origin),
        border: `[data-testid="article-quiz-${article.slug}"]`,
        alsoBorders: [".refui-quiz-option"],
        focus: "",
        ready: async () => {
          await waitForArticle(client, article, origin);
          await evaluate(client, `document.querySelector('[data-testid="article-quiz-${article.slug}"]')?.scrollIntoView({ block: "center" })`);
          await waitForExpression(client, `Boolean(document.querySelector('[data-testid^="quiz-option-"]'))`);
          await evaluate(client, `document.querySelector('[data-testid^="quiz-option-"]')?.click()`);
          await waitForExpression(client, `document.querySelector('[data-testid^="quiz-option-"][aria-pressed="true"]') !== null`);
          const nextButtonTestId = await evaluate(client, `document.querySelector('[data-testid^="button-next-quiz-"]')?.dataset.testid`);
          return {
            active: '[data-testid^="quiz-option-"][aria-pressed="true"]',
            focus: `[data-testid="${nextButtonTestId}"]`,
          };
        },
      },
    ];

    for (const page of pages) {
      testContext = `принудительные цвета: ${page.name}`;
      await evaluate(client, `localStorage.setItem("computer-literacy-theme", "dark")`);
      await navigate(client, page.url);
      await waitForExpression(client, `document.querySelector(".refui-page")?.dataset.theme === "dark"`);
      const dynamicSelectors = await page.ready();
      await assertForcedColorsAppearance(client, { ...page, ...dynamicSelectors });
      if (page.name === "диалог поиска") {
        await clickTestId(client, "reference-dialog-close");
        await waitForExpression(client, `document.querySelector('[data-testid="reference-search-dialog"]')?.open === false`);
      }
      if (page.name === "окно прогресса") {
        await clickTestId(client, "button-close-progress");
        await waitForExpression(client, `document.querySelector('[data-testid="dialog-progress-details"]')?.open === false`);
      }
    }

    for (const width of [320, 402]) {
      testContext = `принудительные цвета: телефон ${width}px`;
      await setViewport(client, { width, height: 844, mobile: true });
      await evaluate(client, `localStorage.setItem("computer-literacy-theme", "dark")`);
      await navigate(client, origin);
      await waitForExpression(client, `document.querySelector(".refui-page")?.dataset.theme === "dark"`);
      await clickTestId(client, "reference-filter-programming");
      const mobilePage = {
        name: `главная на телефоне ${width}px`,
        border: '[data-testid^="reference-section-"]',
        active: '[data-testid="reference-filter-programming"]',
        focus: '[data-testid="reference-filter-programming"]',
      };
      await assertForcedColorsAppearance(client, mobilePage);
      await assertNoHorizontalOverflow(client, testContext);
    }
  } finally {
    await client.send("Emulation.setEmulatedMedia", {
      features: [{ name: "forced-colors", value: "none" }],
    });
    await setViewport(client, { width: 1440, height: 1000, mobile: false });
  }
}

async function assertForcedColorsAppearance(client, page) {
  await client.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Tab",
    code: "Tab",
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
  });
  await client.send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Tab",
    code: "Tab",
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
  });
  const hasVisibleColor = (value) => {
    if (!value || value === "transparent") return false;
    const rgba = value.match(/^rgba\([^)]*,\s*([^)]+)\)$/i);
    return !rgba || Number(rgba[1]) > 0.05;
  };
  const state = await evaluate(client, `(() => {
    const isVisible = (element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden"
        && rect.width > 0 && rect.height > 0
        && !element.closest('[aria-hidden="true"], .sr-only');
    };
    const border = document.querySelector(${JSON.stringify(page.border)});
    const borderStyle = border ? getComputedStyle(border) : null;
    const additionalBorders = ${JSON.stringify(page.alsoBorders ?? [])}.map((selector) => {
      const element = document.querySelector(selector);
      const style = element ? getComputedStyle(element) : null;
      return style ? { selector, style: style.borderTopStyle, width: parseFloat(style.borderTopWidth), color: style.borderTopColor } : { selector, missing: true };
    });
    const active = ${page.active ? `document.querySelector(${JSON.stringify(page.active)})` : "null"};
    const activeStyle = active ? getComputedStyle(active) : null;
    const activeState = active ? {
      pressed: active.getAttribute("aria-pressed"),
      current: active.getAttribute("aria-current"),
      className: active.className,
      outlineStyle: activeStyle.outlineStyle,
      outlineWidth: parseFloat(activeStyle.outlineWidth),
      textDecoration: activeStyle.textDecorationLine,
    } : null;
    const focus = document.querySelector(${JSON.stringify(page.focus)});
    focus?.focus({ preventScroll: true });
    const focusStyle = focus ? getComputedStyle(focus) : null;
    const invisibleText = [...document.querySelectorAll("h1,h2,p,a[href],button,summary")]
      .filter(isVisible)
      .filter((element) => {
        const style = getComputedStyle(element);
        return style.color === "transparent" || Number(style.opacity) < 0.05;
      })
      .slice(0, 8)
      .map((element) => element.textContent?.trim().replace(/\\s+/g, " ").slice(0, 50));
    const buttons = [...document.querySelectorAll("button")].filter(isVisible).map((button) => {
      const style = getComputedStyle(button);
      return {
        testId: button.dataset.testid ?? button.textContent?.trim().slice(0, 35) ?? "button",
        textColor: style.color,
        borderStyle: style.borderTopStyle,
        borderWidth: parseFloat(style.borderTopWidth),
        borderColor: style.borderTopColor,
      };
    });
    return {
      forcedColors: matchMedia("(forced-colors: active)").matches,
      invisibleText,
      buttons,
      additionalBorders,
      border: borderStyle ? {
        style: borderStyle.borderTopStyle,
        width: parseFloat(borderStyle.borderTopWidth),
        color: borderStyle.borderTopColor,
      } : null,
      active: activeState,
      focus: focusStyle ? {
        focused: document.activeElement === focus,
        outlineStyle: focusStyle.outlineStyle,
        outlineWidth: parseFloat(focusStyle.outlineWidth),
        outlineColor: focusStyle.outlineColor,
      } : null,
    };
  })()`);

  assert.equal(state.forcedColors, true, `${page.name}: forced colors were not active.`);
  assert.deepEqual(state.invisibleText, [], `${page.name}: text disappeared in forced colors.`);
  assert.ok(state.buttons.length > 0, `${page.name}: no buttons were found to check.`);
  assert.deepEqual(
    state.buttons.filter((button) => button.borderStyle === "none" || button.borderWidth < 1
      || !hasVisibleColor(button.borderColor) || !hasVisibleColor(button.textColor)),
    [],
    `${page.name}: buttons lost visible borders or text in forced colors.`,
  );
  assert.ok(
    state.border && state.border.style !== "none" && state.border.width >= 1
      && hasVisibleColor(state.border.color),
    `${page.name}: card or panel boundaries are not visible: ${JSON.stringify(state.border)}.`,
  );
  assert.deepEqual(
    state.additionalBorders.filter((border) => border.missing || border.style === "none"
      || border.width < 1 || !hasVisibleColor(border.color)),
    [],
    `${page.name}: an inner panel or option lost its visible boundary.`,
  );
  assert.ok(
    state.focus?.focused && state.focus.outlineStyle !== "none" && state.focus.outlineWidth >= 2
      && hasVisibleColor(state.focus.outlineColor),
    `${page.name}: keyboard focus is not clearly visible: ${JSON.stringify(state.focus)}.`,
  );
  if (state.active) {
    const hasActiveMark = state.active.pressed === "true"
      ? state.active.outlineStyle !== "none" && state.active.outlineWidth >= 1
      : state.active.className?.includes("is-active")
        && state.active.textDecoration.includes("underline");
    assert.ok(hasActiveMark, `${page.name}: active state is not visually marked: ${JSON.stringify(state.active)}.`);
  }
}

async function runProgressPersistenceChecks(client, origin, pathId, pathSlugs, article, debuggerPort) {
  const progressKey = "pk:progress";
  const term = "Аккаунт";
  const termButtonTestId = "button-save-glossary-term-аккаунт";
  const quizPanelTestId = `article-quiz-${article.slug}`;
  const buttonSelector = `[data-testid="button-mark-read-${article.slug}"]`;
  const routeCardTestId = `learning-path-${pathId}`;
  const routeCountTestId = `learning-path-progress-${pathId}`;
  const lessonTestId = `learning-path-step-${pathId}-${article.slug}`;
  const expectedInitialCount = `0 из ${pathSlugs.length} уроков`;
  const expectedReadCount = `1 из ${pathSlugs.length} уроков`;
  const expectedTotalXp = 17;

  testContext = "прогресс: начальное состояние";
  await evaluate(client, `localStorage.removeItem(${JSON.stringify(progressKey)})`);
  await navigate(client, origin);
  await waitForExpression(client, `document.querySelector('[data-testid="${routeCardTestId}"]')?.textContent.includes(${JSON.stringify(expectedInitialCount)})`);
  await clickTestId(client, `learning-path-lesson-${pathId}-${article.slug}`);
  await waitForArticle(client, article, origin);
  assert.equal(await evaluate(client, `document.querySelector(${JSON.stringify(buttonSelector)})?.getAttribute("aria-pressed")`), "false");

  testContext = "прогресс: отметить урок";
  await clickTestId(client, `button-mark-read-${article.slug}`);
  await waitForExpression(client, `document.querySelector(${JSON.stringify(buttonSelector)})?.getAttribute("aria-pressed") === "true"`);
  let savedProgress = await evaluate(client, `JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)}))`);
  assert.ok(savedProgress.readArticles.includes(article.slug), "Completing a lesson did not save it to localStorage.");
  assert.equal(savedProgress.xp, 10, "Completing the lesson should award 10 XP once.");
  assert.ok(savedProgress.earnedArticleXp.includes(article.slug), "The lesson's first completion award was not recorded.");

  testContext = "прогресс: после обновления страницы";
  await navigate(client, articleUrl(article, origin));
  await waitForArticle(client, article, origin);
  assert.equal(await evaluate(client, `document.querySelector(${JSON.stringify(buttonSelector)})?.getAttribute("aria-pressed")`), "true");
  await navigate(client, origin);
  await waitForExpression(client, `document.querySelector('[data-testid="${routeCountTestId}"]')?.textContent.trim() === ${JSON.stringify(expectedReadCount)}`);
  assert.equal(await evaluate(client, `document.querySelector('[data-testid="${lessonTestId}"]')?.dataset.completed`), "true");
  assert.ok(await evaluate(client, `document.querySelector('[data-testid="${lessonTestId}"]')?.textContent.includes("Пройдено")`));

  testContext = "прогресс: снять отметку";
  await clickTestId(client, `learning-path-lesson-${pathId}-${article.slug}`);
  await waitForArticle(client, article, origin);
  await clickTestId(client, `button-mark-read-${article.slug}`);
  await waitForExpression(client, `document.querySelector(${JSON.stringify(buttonSelector)})?.getAttribute("aria-pressed") === "false"`);
  await navigate(client, articleUrl(article, origin));
  await waitForArticle(client, article, origin);
  assert.equal(await evaluate(client, `document.querySelector(${JSON.stringify(buttonSelector)})?.getAttribute("aria-pressed")`), "false");
  savedProgress = await evaluate(client, `JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)}))`);
  assert.ok(!savedProgress.readArticles.includes(article.slug), "Removing the completion mark did not update localStorage.");
  assert.equal(savedProgress.xp, 10, "Removing a completion mark must not revoke previously earned XP.");
  await navigate(client, origin);
  await waitForExpression(client, `document.querySelector('[data-testid="${routeCountTestId}"]')?.textContent.trim() === ${JSON.stringify(expectedInitialCount)}`);
  assert.equal(await evaluate(client, `document.querySelector('[data-testid="${lessonTestId}"]')?.dataset.completed`), "false");

  testContext = "прогресс: повторная отметка без повторной награды";
  await clickTestId(client, `learning-path-lesson-${pathId}-${article.slug}`);
  await waitForArticle(client, article, origin);
  await clickTestId(client, `button-mark-read-${article.slug}`);
  await waitForExpression(client, `document.querySelector(${JSON.stringify(buttonSelector)})?.getAttribute("aria-pressed") === "true"`);
  savedProgress = await evaluate(client, `JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)}))`);
  assert.equal(savedProgress.xp, 10, "Toggling a completion mark must not award XP a second time.");

  testContext = "прогресс: завершить квиз";
  await finishQuiz(client, article.slug);
  savedProgress = await evaluate(client, `JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)}))`);
  assert.ok(savedProgress.completedQuizzes.includes(article.slug), "Completing the quiz did not save it to localStorage.");
  assert.equal(savedProgress.xp, 15, "Completing the quiz should add 5 XP once.");

  testContext = "прогресс: квиз после перезагрузки";
  await navigate(client, articleUrl(article, origin));
  await waitForArticle(client, article, origin);
  await waitForExpression(client, `document.querySelector(${JSON.stringify(`[data-testid="${quizPanelTestId}"]`)})?.textContent.includes("повторное прохождение")`);
  savedProgress = await evaluate(client, `JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)}))`);
  assert.equal(savedProgress.xp, 15, "Reloading a completed quiz must not change XP.");

  testContext = "прогресс: повторно пройти квиз";
  await finishQuiz(client, article.slug);
  savedProgress = await evaluate(client, `JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)}))`);
  assert.equal(savedProgress.xp, 15, "Retrying a completed quiz must not award XP again.");
  assert.equal(savedProgress.completedQuizzes.filter((slug) => slug === article.slug).length, 1, "A completed quiz must be stored only once.");

  testContext = "прогресс: сохранить термин";
  await navigate(client, new URL(`slovar?q=${encodeURIComponent(term)}`, origin).href);
  await waitForExpression(client, `Boolean(document.querySelector(${JSON.stringify(`[data-testid="${termButtonTestId}"]`)}))`);
  await clickTestId(client, termButtonTestId);
  await waitForExpression(client, `document.querySelector(${JSON.stringify(`[data-testid="${termButtonTestId}"]`)})?.getAttribute("aria-pressed") === "true"`);
  savedProgress = await evaluate(client, `JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)}))`);
  assert.ok(savedProgress.savedTerms.includes(term), "Saving a glossary term did not persist it.");
  assert.ok(savedProgress.earnedTermXp.includes(term), "The glossary term's first XP award was not recorded.");
  assert.equal(savedProgress.xp, expectedTotalXp, "Saving the first glossary term should add 2 XP once.");

  testContext = "прогресс: термин после перезагрузки";
  await navigate(client, new URL(`slovar?q=${encodeURIComponent(term)}`, origin).href);
  await waitForExpression(client, `document.querySelector(${JSON.stringify(`[data-testid="${termButtonTestId}"]`)})?.getAttribute("aria-pressed") === "true"`);
  await navigate(client, new URL("moj-slovar/", origin).href);
  await waitForExpression(client, `Boolean(document.querySelector('[data-testid="saved-term-аккаунт"]'))`);
  savedProgress = await evaluate(client, `JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)}))`);
  assert.equal(savedProgress.xp, expectedTotalXp, "Reloading the saved glossary term must not change XP.");

  testContext = "прогресс: повторно сохранить термин";
  await clickTestId(client, "button-remove-saved-term-аккаунт");
  await waitForExpression(client, `!JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)})).savedTerms.includes(${JSON.stringify(term)})`);
  await navigate(client, new URL(`slovar?q=${encodeURIComponent(term)}`, origin).href);
  await waitForExpression(client, `Boolean(document.querySelector(${JSON.stringify(`[data-testid="${termButtonTestId}"]`)}))`);
  await clickTestId(client, termButtonTestId);
  await waitForExpression(client, `document.querySelector(${JSON.stringify(`[data-testid="${termButtonTestId}"]`)})?.getAttribute("aria-pressed") === "true"`);
  savedProgress = await evaluate(client, `JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)}))`);
  assert.equal(savedProgress.xp, expectedTotalXp, "Removing and re-saving a term must not award its XP again.");

  testContext = "прогресс: создать вторую вкладку";
  await navigate(client, articleUrl(article, origin));
  await waitForArticle(client, article, origin);
  const secondTarget = await createPageTarget(debuggerPort, articleUrl(article, origin));
  const secondTab = await createCdpPage(secondTarget.webSocketDebuggerUrl);
  try {
    await secondTab.send("Page.enable");
    await secondTab.send("Runtime.enable");
    await secondTab.send("Log.enable");
    secondTab.on("Runtime.exceptionThrown", (event) => {
      browserErrors.push(`вторая вкладка: ${event.exceptionDetails?.text ?? "uncaught browser exception"}`);
    });
    secondTab.on("Log.entryAdded", (event) => {
      if (event.entry?.level === "error") browserErrors.push(`вторая вкладка: ${event.entry.text}`);
    });
    await navigate(secondTab, articleUrl(article, origin));
    await waitForArticle(secondTab, article, origin);
    await waitForExpression(secondTab, `document.querySelector(${JSON.stringify(`[data-testid="button-mark-read-${article.slug}"]`)})?.getAttribute("aria-pressed") === "true"`);
    await clickTestId(secondTab, "button-open-progress");
    await waitForExpression(secondTab, `document.querySelector('[data-testid="dialog-progress-details"]')?.open === true`);
    const dashboardArticlesRead = `document.querySelector('[data-testid="progress-counters"] .progress-dashboard__stat:nth-child(2) .progress-dashboard__stat-value')?.textContent.trim()`;
    await waitForExpression(secondTab, `${dashboardArticlesRead} === "1"`);

    testContext = "прогресс: обновление отметки в другой вкладке";
    await clickTestId(client, `button-mark-read-${article.slug}`);
    await waitForExpression(secondTab, `document.querySelector(${JSON.stringify(`[data-testid="button-mark-read-${article.slug}"]`)})?.getAttribute("aria-pressed") === "false"`);
    await waitForExpression(secondTab, `${dashboardArticlesRead} === "0"`);
    await clickTestId(client, `button-mark-read-${article.slug}`);
    await waitForExpression(secondTab, `document.querySelector(${JSON.stringify(`[data-testid="button-mark-read-${article.slug}"]`)})?.getAttribute("aria-pressed") === "true"`);
    await waitForExpression(secondTab, `${dashboardArticlesRead} === "1"`);
    const syncedXp = await evaluate(secondTab, `document.querySelector('[data-testid="button-open-progress"]')?.getAttribute("aria-label")`);
    assert.ok(syncedXp?.includes(`${expectedTotalXp} XP`), `The second tab did not receive the latest XP state: ${syncedXp}`);
    savedProgress = await evaluate(client, `JSON.parse(localStorage.getItem(${JSON.stringify(progressKey)}))`);
    assert.equal(savedProgress.xp, expectedTotalXp, "Cross-tab read-state changes must not award XP twice.");
  } finally {
    await secondTab.close();
  }
}

async function finishQuiz(client, slug) {
  const panelSelector = `[data-testid="article-quiz-${slug}"]`;
  await waitForExpression(client, `Boolean(document.querySelector(${JSON.stringify(panelSelector)}))`);

  for (let step = 0; step < 4; step += 1) {
    const state = await evaluate(client, `(() => {
      const panel = document.querySelector(${JSON.stringify(panelSelector)});
      if (!panel) return null;
      const result = panel.querySelector('[data-testid^="quiz-result-"]');
      const option = panel.querySelector('[data-testid^="quiz-option-"]:not(:disabled)');
      const next = panel.querySelector('[data-testid^="button-next-quiz-"]');
      return {
        finished: Boolean(result),
        option: option?.dataset.testid ?? null,
        next: next?.dataset.testid ?? null,
      };
    })()`);
    assert.ok(state, `The quiz panel did not render for ${slug}.`);
    if (state.finished) return;
    assert.ok(state.option && state.next, `The quiz has no available answer or next button for ${slug}.`);

    await clickTestId(client, state.option);
    await waitForExpression(client, `document.querySelector(${JSON.stringify(`[data-testid="${state.next}"]`)})?.disabled === false`);
    await clickTestId(client, state.next);
    await waitForExpression(client, `(() => {
      const panel = document.querySelector(${JSON.stringify(panelSelector)});
      return Boolean(panel?.querySelector('[data-testid^="quiz-result-"]'))
        || panel?.querySelector('[data-testid^="button-next-quiz-"]')?.dataset.testid !== ${JSON.stringify(state.next)};
    })()`);
  }

  assert.equal(
    await evaluate(client, `Boolean(document.querySelector(${JSON.stringify(`[data-testid="quiz-result-${slug}"]`)}))`),
    true,
    `The quiz did not finish after its available questions for ${slug}.`,
  );
}

async function assertThemeTextContrast(client, pageName) {
  const failures = await evaluate(client, `(() => {
    const parse = (value) => {
      const match = value.match(/rgba?\\(([^)]+)\\)/);
      if (!match) return null;
      const channels = match[1].split(/[\\s,\\/]+/).filter(Boolean).map(Number);
      return { r: channels[0], g: channels[1], b: channels[2], a: channels[3] ?? 1 };
    };
    const composite = (front, back) => {
      const alpha = front.a ?? 1;
      return {
        r: front.r * alpha + back.r * (1 - alpha),
        g: front.g * alpha + back.g * (1 - alpha),
        b: front.b * alpha + back.b * (1 - alpha),
        a: 1,
      };
    };
    const luminance = ({ r, g, b }) => {
      const linear = (channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    };
    const contrast = (foreground, background) => {
      const first = luminance(foreground);
      const second = luminance(background);
      return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
    };
    const page = document.querySelector(".refui-page");
    const pageBackground = parse(getComputedStyle(page).backgroundColor) ?? { r: 255, g: 255, b: 255, a: 1 };
    const backgroundFor = (element) => {
      const hero = element.closest(".refui-hero");
      let background = hero
        ? parse(getComputedStyle(page).getPropertyValue("--ref-bg").trim()) ?? pageBackground
        : pageBackground;
      const ancestors = [];
      for (let node = element; node && node !== page; node = node.parentElement) ancestors.push(node);
      for (const node of ancestors.reverse()) {
        if (hero && node === hero) continue;
        const layer = parse(getComputedStyle(node).backgroundColor);
        if (layer && layer.a > 0) background = composite(layer, background);
      }
      return background;
    };
    const labelFor = (element, text) => {
      const className = [...element.classList].slice(0, 2).join(".");
      return element.tagName.toLowerCase() + (className ? "." + className : "") + ': "' + text.slice(0, 70) + '"';
    };
    const failures = [];
    for (const element of page.querySelectorAll("*")) {
      if (element.closest('[aria-hidden="true"], .sr-only')) continue;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (!rect.width || !rect.height || style.display === "none" || style.visibility === "hidden") continue;
      const directText = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.nodeValue)
        .join(" ")
        .replace(/\\s+/g, " ")
        .trim();
      if (directText) {
        const foreground = parse(style.color);
        if (foreground) {
          const background = backgroundFor(element);
          let opacity = 1;
          for (let node = element; node && node !== page.parentElement; node = node.parentElement) {
            opacity *= Number(getComputedStyle(node).opacity || 1);
          }
          foreground.a *= opacity;
          const ratio = contrast(composite(foreground, background), background);
          const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700);
          const minimum = large ? 3 : 4.5;
          if (ratio < minimum) failures.push({
            element: labelFor(element, directText),
            ratio: Number(ratio.toFixed(2)),
            minimum,
          });
        }
      }
      if (element.matches("input[placeholder], textarea[placeholder]")) {
        const placeholderStyle = getComputedStyle(element, "::placeholder");
        const foreground = parse(placeholderStyle.color);
        const text = element.getAttribute("placeholder") ?? "";
        if (foreground && text) {
          const background = backgroundFor(element);
          const ratio = contrast(composite(foreground, background), background);
          if (ratio < 4.5) failures.push({ element: labelFor(element, "placeholder " + text), ratio: Number(ratio.toFixed(2)), minimum: 4.5 });
        }
      }
    }
    return failures;
  })()`);
  assert.equal(
    failures.length,
    0,
    `Text contrast below WCAG AA on ${pageName}:\n${failures.slice(0, 25).map((failure) => `${failure.ratio}:1 (minimum ${failure.minimum}:1) ${failure.element}`).join("\n")}`,
  );
}

async function searchAndOpen(client, article, query, origin) {
  await clickTestId(client, "reference-search-open");
  await waitForExpression(
    client,
    `document.querySelector('[data-testid="reference-search-dialog"]')?.open && document.activeElement?.dataset.testid === "reference-dialog-search-input"`,
  );
  await client.send("Input.insertText", { text: query });
  await waitForExpression(
    client,
    `Boolean(document.querySelector('[data-testid="search-result-article-${article.slug}"]'))`,
  );
  await clickTestId(client, `search-result-article-${article.slug}`);
  await waitForArticle(client, article, origin);
}

async function runSearchKeyboardChecks(client, origin) {
  testContext = "поиск: Ctrl+K, Esc и возврат фокуса";
  await navigate(client, origin);
  await waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Понятный справочник")`);
  await evaluate(client, `document.querySelector('[data-testid="reference-search-open"]')?.focus()`);
  await dispatchSearchKey(client, "k", 2);
  await waitForExpression(
    client,
    `document.querySelector('[data-testid="reference-search-dialog"]')?.open && document.activeElement?.dataset.testid === "reference-dialog-search-input"`,
  );
  await dispatchSearchKey(client, "Escape");
  await waitForExpression(client, `document.querySelector('[data-testid="reference-search-dialog"]')?.open === false`);
  assert.equal(
    await evaluate(client, `document.activeElement?.dataset.testid`),
    "reference-search-open",
    "Escape did not return focus to the search trigger.",
  );

  testContext = "поиск: Cmd+K, стрелки и Enter";
  await evaluate(client, `document.querySelector('[data-testid="reference-search-open"]')?.focus()`);
  await dispatchSearchKey(client, "k", 4);
  await waitForExpression(
    client,
    `document.querySelector('[data-testid="reference-search-dialog"]')?.open && document.activeElement?.dataset.testid === "reference-dialog-search-input"`,
  );
  await client.send("Input.insertText", { text: "пароль" });
  await waitForExpression(client, `document.querySelectorAll('[data-testid^="search-result-"][role="option"]').length >= 2`);
  const firstSelected = await evaluate(client, `document.querySelector('[role="option"][aria-selected="true"]')?.id`);
  await dispatchSearchKey(client, "ArrowDown");
  const nextSelected = await evaluate(client, `document.querySelector('[role="option"][aria-selected="true"]')?.id`);
  assert.ok(firstSelected && nextSelected && firstSelected !== nextSelected, "ArrowDown did not move the active search result.");
  const selectedHref = await evaluate(
    client,
    `document.querySelector('[role="option"][aria-selected="true"]')?.getAttribute("href")`,
  );
  assert.ok(selectedHref, "The keyboard-selected result has no link destination.");
  const expectedPath = new URL(selectedHref, origin).pathname;
  await dispatchSearchKey(client, "Enter");
  await waitForExpression(
    client,
    `document.querySelector('[data-testid="reference-search-dialog"]')?.open === false && location.pathname === ${JSON.stringify(expectedPath)}`,
  );
}

async function runSearchSynonymChecks(client, origin, articleList) {
  const target = articleList.find((article) => article.slug === "slow-computer");
  assert.ok(target, "The slow-computer article is missing from the search catalog.");
  const expectedPath = new URL(articleUrl(target, origin)).pathname.replace(/\/+$/, "");
  testContext = "поиск: бытовой синоним «тормозит»";
  await navigate(client, origin);
  await waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Понятный справочник")`);
  await clickTestId(client, "reference-search-open");
  await waitForExpression(
    client,
    `document.querySelector('[data-testid="reference-search-dialog"]')?.open && document.activeElement?.dataset.testid === "reference-dialog-search-input"`,
  );
  await client.send("Input.insertText", { text: "тормозит" });
  await waitForExpression(
    client,
    `Array.from(document.querySelectorAll('[role="option"]')).some((result) => new URL(result.href).pathname.replace(/\\/+$/, "") === ${JSON.stringify(expectedPath)})`,
  );
  const synonymResult = await evaluate(
    client,
    `Array.from(document.querySelectorAll('[role="option"]')).find((result) => new URL(result.href).pathname.replace(/\\/+$/, "") === ${JSON.stringify(expectedPath)})?.dataset.testid`,
  );
  assert.ok(synonymResult, "The everyday synonym did not show a result leading to the slow-computer lesson.");
  await clickTestId(client, synonymResult);
  await waitForArticle(client, target, origin);

  testContext = "поиск: точный заголовок после поиска по синониму";
  await navigate(client, origin);
  await clickTestId(client, "reference-search-open");
  await waitForExpression(
    client,
    `document.querySelector('[data-testid="reference-search-dialog"]')?.open && document.activeElement?.dataset.testid === "reference-dialog-search-input"`,
  );
  await client.send("Input.insertText", { text: target.title });
  await waitForExpression(
    client,
    `Array.from(document.querySelectorAll('[role="option"]')).some((result) => new URL(result.href).pathname.replace(/\\/+$/, "") === ${JSON.stringify(expectedPath)})`,
  );
  const exactTitleResult = await evaluate(
    client,
    `Array.from(document.querySelectorAll('[role="option"]')).find((result) => new URL(result.href).pathname.replace(/\\/+$/, "") === ${JSON.stringify(expectedPath)})?.dataset.testid`,
  );
  assert.ok(exactTitleResult, "The exact article title did not produce a matching result.");
  await clickTestId(client, exactTitleResult);
  await waitForArticle(client, target, origin);
}

async function dispatchSearchKey(client, key, modifiers = 0) {
  const keyCode = key === "k" ? 75 : key === "Escape" ? 27 : key === "ArrowDown" ? 40 : 13;
  const code = key === "k" ? "KeyK" : key;
  const event = {
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
    modifiers,
  };
  await client.send("Input.dispatchKeyEvent", { ...event, type: "keyDown" });
  await client.send("Input.dispatchKeyEvent", { ...event, type: "keyUp" });
}

async function runSearchIndexRecoveryChecks(client, origin, article, bodyQuery, summaryQuery) {
  testContext = "поиск: заголовки при сбое текстового индекса";
  await navigate(client, origin);
  await waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Понятный справочник")`);
  await evaluate(client, `(() => {
    const nativeFetch = window.fetch.bind(window);
    window.__searchIndexFail = true;
    window.__searchIndexAttempts = 0;
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input?.url ?? "";
      if (url.includes("/data/search-index.json")) {
        window.__searchIndexAttempts += 1;
        if (window.__searchIndexFail) {
          return Promise.resolve(new Response("temporary failure", { status: 503, statusText: "Service Unavailable" }));
        }
      }
      return nativeFetch(input, init);
    };
    return true;
  })()`);

  await clickTestId(client, "reference-search-open");
  await waitForExpression(client, `document.querySelector('[data-testid="reference-search-dialog"]')?.open === true`);
  await client.send("Input.insertText", { text: article.title });
  await waitForExpression(client, `Boolean(document.querySelector('[data-testid="search-result-article-${article.slug}"]'))`);
  await waitForExpression(client, `Boolean(document.querySelector('[data-testid="search-index-error"]'))`);
  assert.ok(
    await evaluate(client, `document.querySelector('[data-testid="search-index-error"]')?.textContent.includes("По названиям, описаниям и терминам искать можно")`),
    "The search failure notice did not explain that title and summary search still works.",
  );

  await replaceSearchQuery(client, summaryQuery);
  await waitForExpression(client, `document.querySelector('[data-testid="reference-dialog-search-input"]')?.value === ${JSON.stringify(summaryQuery)}`);
  await waitForExpression(client, `Boolean(document.querySelector('[data-testid="search-result-article-${article.slug}"]'))`);
  await waitForExpression(client, `Boolean(document.querySelector('[data-testid="search-index-error"]'))`);

  await replaceSearchQuery(client, bodyQuery);
  await waitForExpression(client, `document.querySelector('[data-testid="reference-dialog-search-input"]')?.value === ${JSON.stringify(bodyQuery)}`);
  await waitForExpression(client, `!document.querySelector('[data-testid="search-result-article-${article.slug}"]')`);
  await waitForExpression(client, `Boolean(document.querySelector('[data-testid="search-index-error"]'))`);

  testContext = "поиск: ручная повторная загрузка";
  await clickTestId(client, "button-retry-search-index");
  await waitForExpression(client, `window.__searchIndexAttempts >= 2 && Boolean(document.querySelector('[data-testid="search-index-error"]'))`);
  await waitForExpression(client, `!document.querySelector('[data-testid="search-result-article-${article.slug}"]')`);

  testContext = "поиск: повторная загрузка после восстановления соединения";
  await evaluate(client, `(() => {
    window.__searchIndexFail = false;
    window.dispatchEvent(new Event("online"));
    return true;
  })()`);
  await waitForExpression(client, `document.querySelector('[data-testid="search-result-article-${article.slug}"]') && !document.querySelector('[data-testid="search-index-error"]') && window.__searchIndexAttempts >= 3`);
  assert.equal(
    await evaluate(client, `window.__searchIndexAttempts`),
    3,
    "The search index was not retried after the connection returned.",
  );
}

async function replaceSearchQuery(client, query) {
  await client.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "a",
    code: "KeyA",
    windowsVirtualKeyCode: 65,
    nativeVirtualKeyCode: 65,
    modifiers: 2,
  });
  await client.send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "a",
    code: "KeyA",
    windowsVirtualKeyCode: 65,
    nativeVirtualKeyCode: 65,
    modifiers: 2,
  });
  await client.send("Input.insertText", { text: query });
}

async function runArticleContentRecoveryChecks(client, origin, article) {
  testContext = "телефон: восстановление текста статьи";
  await setViewport(client, { width: 390, height: 844, mobile: true });
  await navigate(client, origin);
  const payload = JSON.parse(await readFile(`public/data/articles/${article.slug}.json`, "utf8"));
  const openingParagraphIndex = payload.content.findIndex((block) => block.type === "paragraph");
  const openingParagraph = payload.content[openingParagraphIndex]?.text;
  const firstHeadingIndex = payload.content.findIndex((block) => block.type === "heading");
  const firstHeading = payload.content[firstHeadingIndex]?.text;
  const articlePosition = articles.findIndex((item) => item.slug === article.slug);
  const previousArticle = articles[articlePosition - 1];
  const nextArticle = articles[articlePosition + 1];
  assert.ok(openingParagraph && firstHeading && previousArticle && nextArticle, "The recovery test article must have text, a heading, and two neighbors.");

  await evaluate(client, `(() => {
    const nativeFetch = window.fetch.bind(window);
    window.__articleContentFail = true;
    window.__articleContentAttempts = 0;
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input?.url ?? "";
      if (url.includes(${JSON.stringify(`/data/articles/${article.slug}.json`)})) {
        window.__articleContentAttempts += 1;
        if (window.__articleContentFail) {
          return Promise.resolve(new Response("temporary failure", { status: 503, statusText: "Service Unavailable" }));
        }
      }
      return nativeFetch(input, init);
    };
    return true;
  })()`);

  await clickTestId(client, "reference-search-open");
  await waitForExpression(client, `document.querySelector('[data-testid="reference-search-dialog"]')?.open === true`);
  await client.send("Input.insertText", { text: article.title });
  await waitForExpression(client, `Boolean(document.querySelector('[data-testid="search-result-article-${article.slug}"]'))`);
  await clickTestId(client, `search-result-article-${article.slug}`);
  await waitForExpression(client, `Boolean(document.querySelector('[data-testid="article-content-error"]'))`);
  assert.equal(await evaluate(client, `window.__articleContentAttempts`), 1, "The test did not simulate the first article-content failure.");
  assert.ok(
    await evaluate(client, `document.querySelector('[data-testid="article-content-error"]')?.textContent.includes("повторите попытку")`),
    "The article error state did not explain how to recover.",
  );
  assert.equal(
    await evaluate(client, `Boolean(document.querySelector('[data-testid="button-retry-article-content"]'))`),
    true,
    "The article error state did not offer a retry action.",
  );
  await assertNoHorizontalOverflow(client, testContext);

  testContext = "телефон: повторная загрузка полного текста";
  await evaluate(client, `(() => {
    window.__articleContentFail = false;
    return true;
  })()`);
  await clickTestId(client, "button-retry-article-content");
  await waitForArticle(client, article, origin);
  assert.equal(await evaluate(client, `window.__articleContentAttempts`), 2, "Retry did not make a second article-content request.");
  assert.equal(
    await evaluate(client, `document.getElementById("article-block-${openingParagraphIndex}")?.textContent.includes(${JSON.stringify(openingParagraph)})`),
    true,
    "The complete article text did not appear after retry.",
  );
  assert.equal(
    await evaluate(client, `document.querySelector('[data-testid="link-toc-mobile-${firstHeadingIndex}"]')?.textContent.trim() === ${JSON.stringify(firstHeading)}`),
    true,
    "The article table of contents did not appear after retry.",
  );
  assert.equal(
    await evaluate(client, `document.querySelector('[data-testid="link-previous-article"]')?.textContent.includes(${JSON.stringify(previousArticle.title)}) && document.querySelector('[data-testid="link-next-article"]')?.textContent.includes(${JSON.stringify(nextArticle.title)})`),
    true,
    "Links to the adjacent articles did not appear after retry.",
  );
  await assertNoHorizontalOverflow(client, testContext);

  await clickTestId(client, "link-next-article");
  await waitForArticle(client, nextArticle, origin);
  await clickTestId(client, "link-previous-article");
  await waitForArticle(client, article, origin);
}

async function runZoomAndNarrowLayoutChecks(client, origin, article) {
  const viewports = [
    { name: "200% масштаб", width: 720, height: 450, deviceScaleFactor: 2, mobile: false },
    { name: "узкий экран", width: 320, height: 800, deviceScaleFactor: 1, mobile: true },
  ];
  const pages = [
    {
      name: "главная",
      url: origin,
      required: '[data-testid="reference-hero-search-input"]',
      ready: () => waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Понятный справочник")`),
    },
    {
      name: "статья",
      url: articleUrl(article, origin),
      required: '.refui-article-layout [data-testid^="link-toc-"]',
      ready: () => waitForArticle(client, article, origin),
    },
    {
      name: "карта сайта",
      url: new URL("map/", origin).href,
      required: '[data-testid^="sitemap-"]',
      ready: () => waitForExpression(client, `document.querySelector("h1")?.textContent.trim() === "Карта сайта"`),
    },
    {
      name: "диагностика",
      url: new URL("problem/", origin).href,
      required: '[data-testid^="button-answer-"]',
      ready: async () => {
        await waitForExpression(client, `document.querySelector("h1")?.textContent.includes("Что случилось с компьютером")`);
        await clickTestId(client, "button-symptom-power");
        await waitForExpression(client, `Boolean(document.querySelector(".refui-diagnostic-wizard [data-testid^='button-answer-']"))`);
      },
    },
  ];

  for (const viewport of viewports) {
    await setViewport(client, viewport);
    if (viewport.deviceScaleFactor === 2) {
      assert.equal(await evaluate(client, `window.devicePixelRatio`), 2, "The 200% zoom-equivalent viewport did not use a 2x device scale.");
    }
    for (const page of pages) {
      testContext = `${viewport.name}: ${page.name}`;
      await navigate(client, page.url);
      await page.ready();
      await waitForExpression(client, `Boolean(document.querySelector(${JSON.stringify(page.required)}))`);
      await assertNoHorizontalOverflow(client, testContext);
      await assertNoTextClippingOrControlOverlap(client, testContext);
      if (page.name === "главная") {
        testContext = `${viewport.name}: мобильное меню`;
        await clickTestId(client, "reference-mobile-menu-toggle");
        await waitForExpression(client, `document.querySelector('[data-testid="reference-mobile-menu-toggle"]')?.getAttribute("aria-expanded") === "true" && Boolean(document.querySelector("#reference-mobile-nav"))`);
        await assertNoHorizontalOverflow(client, testContext);
        await assertNoTextClippingOrControlOverlap(client, testContext, "#reference-mobile-nav");
        await clickTestId(client, "reference-mobile-menu-toggle");

        testContext = `${viewport.name}: поиск`;
        await clickTestId(client, "reference-search-open");
        await waitForExpression(client, `document.querySelector('[data-testid="reference-search-dialog"]')?.open === true && document.activeElement?.dataset.testid === "reference-dialog-search-input"`);
        await client.send("Input.insertText", { text: article.title });
        await waitForExpression(client, `Boolean(document.querySelector('[data-testid="search-result-article-${article.slug}"]'))`);
        await assertNoHorizontalOverflow(client, testContext);
        await assertNoTextClippingOrControlOverlap(client, testContext, '[data-testid="reference-search-dialog"]');
      }
    }
  }
}

async function waitForArticle(client, article, origin) {
  const expectedUrl = articleUrl(article, origin);
  try {
    await waitForExpression(
      client,
      `(location.pathname.replace(/\\/+$/, "") + "/") === ${JSON.stringify(new URL(expectedUrl).pathname)} && document.querySelector("h1")?.textContent.trim() === ${JSON.stringify(article.title)} && Boolean(document.querySelector('[data-testid="button-mark-read-${article.slug}"]'))`,
    );
  } catch (error) {
    const pageState = await evaluate(client, `({
      path: location.pathname,
      title: document.querySelector("h1")?.textContent.trim() ?? null,
      status: document.querySelector(".refui-not-found")?.textContent.trim() ?? null,
      searchDialogOpen: Boolean(document.querySelector('[data-testid="reference-search-dialog"]')?.open)
    })`);
    throw new Error(`Article navigation failed. Expected ${expectedUrl}; got ${JSON.stringify(pageState)}. ${error.message}`);
  }
}

async function navigate(client, url) {
  const loaded = client.waitForEvent("Page.loadEventFired", 20_000);
  const result = await client.send("Page.navigate", { url });
  assert.ok(!result.errorText, `Could not open ${url}: ${result.errorText ?? "unknown navigation error"}`);
  await loaded;
  await waitForExpression(
    client,
    `Boolean(document.querySelector('[data-testid="reference-search-open"]'))`,
  );
}

async function setViewport(client, viewport) {
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: viewport.deviceScaleFactor ?? 1,
    mobile: viewport.mobile,
  });
}

async function clickTestId(client, testId) {
  const selector = `[data-testid="${testId}"]`;
  await evaluate(
    client,
    `(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (!element) throw new Error("Missing element: ${testId}"); element.click(); return true; })()`,
  );
}

async function assertNoHorizontalOverflow(client, label) {
  const size = await evaluate(
    client,
    `(() => {
      const viewport = window.innerWidth;
      const offenders = [...document.body.querySelectorAll("*")].filter((element) => {
        const rect = element.getBoundingClientRect();
        const parentRect = element.parentElement?.getBoundingClientRect();
        return rect.width > 0 && rect.right > viewport + 1 && parentRect && parentRect.right <= viewport + 1;
      }).slice(0, 8).map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          className: typeof element.className === "string" ? element.className : "",
          testId: element.dataset.testid ?? "",
          text: element.textContent?.trim().replace(/\\s+/g, " ").slice(0, 55) ?? "",
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        };
      });
      return {
        viewport,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        offenders,
      };
    })()`,
  );
  assert.ok(
    size.document <= size.viewport + 1 && size.body <= size.viewport + 1,
    `${label} overflows horizontally: viewport ${size.viewport}px, document ${size.document}px, body ${size.body}px. Elements: ${JSON.stringify(size.offenders)}.`,
  );
}

async function assertNoTextClippingOrControlOverlap(client, label, rootSelector = "body") {
  const layout = await evaluate(
    client,
    `(() => {
      const root = document.querySelector(${JSON.stringify(rootSelector)}) ?? document.body;
      const isVisible = (element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden"
          && !element.matches(".sr-only,.visually-hidden")
          && !element.closest('[aria-hidden="true"]') && rect.width > 0 && rect.height > 0;
      };
      const targets = [...root.querySelectorAll("h1,h2,p,button,input,textarea,select,summary,a[href],label")]
        .filter(isVisible);
      const controls = targets.filter((element) => element.matches("button,input,textarea,select,summary,a[href]"));
      const clips = [];
      for (const element of targets) {
        const style = getComputedStyle(element);
        const label = element.dataset.testid || element.textContent?.trim().replace(/\\s+/g, " ").slice(0, 42) || element.tagName.toLowerCase();
        const textElement = !element.matches("input,textarea,select");
        if (textElement && (style.overflowX === "hidden" || style.overflowX === "clip") && element.scrollWidth > element.clientWidth + 2) {
          clips.push({ label, axis: "horizontal" });
        }
        if (textElement && (style.overflowY === "hidden" || style.overflowY === "clip") && element.scrollHeight > element.clientHeight + 2) {
          clips.push({ label, axis: "vertical" });
        }
        let ancestor = element.parentElement;
        const rect = element.getBoundingClientRect();
        while (ancestor && ancestor !== document.body) {
          const ancestorStyle = getComputedStyle(ancestor);
          const bounds = ancestor.getBoundingClientRect();
          if ((ancestorStyle.overflowX === "hidden" || ancestorStyle.overflowX === "clip")
            && (rect.left < bounds.left - 2 || rect.right > bounds.right + 2)) {
            clips.push({ label, axis: "ancestor-horizontal" });
            break;
          }
          if ((ancestorStyle.overflowY === "hidden" || ancestorStyle.overflowY === "clip")
            && (rect.top < bounds.top - 2 || rect.bottom > bounds.bottom + 2)) {
            clips.push({ label, axis: "ancestor-vertical" });
            break;
          }
          ancestor = ancestor.parentElement;
        }
      }
      const overlaps = [];
      for (let firstIndex = 0; firstIndex < controls.length; firstIndex += 1) {
        const first = controls[firstIndex];
        for (const second of controls.slice(firstIndex + 1)) {
          if (first.contains(second) || second.contains(first)) continue;
          const a = first.getBoundingClientRect();
          const b = second.getBoundingClientRect();
          const overlapWidth = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const overlapHeight = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (overlapWidth > 2 && overlapHeight > 2) {
            overlaps.push({
              first: first.dataset.testid || first.textContent?.trim().replace(/\\s+/g, " ").slice(0, 32) || first.tagName.toLowerCase(),
              second: second.dataset.testid || second.textContent?.trim().replace(/\\s+/g, " ").slice(0, 32) || second.tagName.toLowerCase(),
            });
          }
        }
      }
      const outside = controls.filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.left < -2 || rect.right > document.documentElement.clientWidth + 2;
      }).map((element) => element.dataset.testid || element.textContent?.trim().replace(/\\s+/g, " ").slice(0, 32) || element.tagName.toLowerCase());
      return { clips, overlaps, outside, targetCount: targets.length };
    })()`,
  );
  assert.deepEqual(layout.clips, [], `${label} clips visible text: ${JSON.stringify(layout.clips)}`);
  assert.deepEqual(layout.overlaps, [], `${label} has overlapping controls: ${JSON.stringify(layout.overlaps)}`);
  assert.deepEqual(layout.outside, [], `${label} has controls outside the viewport: ${JSON.stringify(layout.outside)}`);
}

function assertNoBrowserErrors() {
  assert.deepEqual(browserErrors, [], `Browser errors were found:\n${browserErrors.join("\n")}`);
}

async function evaluate(client, expression) {
  const response = await client.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
  }
  return response.result?.value;
}

async function waitForExpression(client, expression, timeout = 15_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await evaluate(client, expression)) return;
    await delay(100);
  }
  throw new Error(`Timed out waiting for browser condition: ${expression}`);
}

async function waitForServer(url, process, getOutput) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (process.exitCode !== null) {
      throw new Error(`Development server stopped early.\n${getOutput()}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The Vite server is still starting.
    }
    await delay(250);
  }
  throw new Error(`Development server did not respond at ${url}.\n${getOutput()}`);
}

async function waitForDebuggerPort(profile, process) {
  const filePath = path.join(profile, "DevToolsActivePort");
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (process.exitCode !== null) throw new Error("Chromium stopped before opening its debugging port.");
    try {
      const [port] = (await readFile(filePath, "utf8")).trim().split(/\r?\n/);
      if (port) return Number(port);
    } catch {
      // Chromium has not written its debugging port yet.
    }
    await delay(100);
  }
  throw new Error("Chromium did not expose its debugging port.");
}

async function waitForPageTarget(port) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === "page");
      if (page?.webSocketDebuggerUrl) return page;
    } catch {
      // Chromium's debugging endpoint is still starting.
    }
    await delay(100);
  }
  throw new Error("Chromium did not provide a page target.");
}

async function createPageTarget(port, url) {
  const response = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, {
    method: "PUT",
  });
  if (!response.ok) {
    throw new Error(`Could not open a second browser tab: ${response.status} ${response.statusText}`);
  }
  const target = await response.json();
  assert.ok(target.webSocketDebuggerUrl, "Chromium did not return a debugger URL for the second tab.");
  return target;
}

async function reservePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      resolve();
    }, 3000);
    child.once("exit", () => {
      clearTimeout(timeout);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function createCdpPage(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const eventHandlers = new Map();
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(typeof data === "string" ? data : Buffer.from(data).toString("utf8"));
    if (message.id) {
      const request = pending.get(message.id);
      if (!request) return;
      pending.delete(message.id);
      clearTimeout(request.timeout);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result ?? {});
      return;
    }
    for (const handler of eventHandlers.get(message.method) ?? []) handler(message.params ?? {});
  });

  return {
    send(method, params = {}) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`Browser command timed out: ${method}`));
        }, 20_000);
        pending.set(id, { resolve, reject, timeout });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    on(method, handler) {
      const handlers = eventHandlers.get(method) ?? [];
      handlers.push(handler);
      eventHandlers.set(method, handlers);
    },
    waitForEvent(method, timeoutMs) {
      return new Promise((resolve, reject) => {
        const handlerWithTimeout = (params) => {
          clearTimeout(timeout);
          eventHandlers.set(method, (eventHandlers.get(method) ?? []).filter((handler) => handler !== handlerWithTimeout));
          resolve(params);
        };
        const timeout = setTimeout(() => {
          eventHandlers.set(method, (eventHandlers.get(method) ?? []).filter((handler) => handler !== handlerWithTimeout));
          reject(new Error(`Browser event timed out: ${method}`));
        }, timeoutMs);
        const handlers = eventHandlers.get(method) ?? [];
        handlers.push(handlerWithTimeout);
        eventHandlers.set(method, handlers);
      });
    },
    close() {
      return new Promise((resolve) => {
        const timeout = setTimeout(resolve, 1500);
        socket.addEventListener("close", () => {
          clearTimeout(timeout);
          resolve();
        }, { once: true });
        socket.close();
      });
    },
  };
}
