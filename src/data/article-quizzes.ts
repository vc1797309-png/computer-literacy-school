import type { ContentBlock } from "./library";

export type ArticleQuizQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
};

export type ArticleQuiz = {
  slug: string;
  questions: ArticleQuizQuestion[];
};

function textFromBlock(block: ContentBlock): string | undefined {
  if (block.type === "paragraph" || block.type === "tip" || block.type === "warning") return block.text;
  if (block.type === "list" || block.type === "steps" || block.type === "cheatSheet") return block.items[0];
  if (block.type === "selfCheck") return block.answer;
  if (block.type === "security") return block.action;
  return undefined;
}

function firstSentence(value: string, limit = 190) {
  const normalized = value.replace(/\s+/g, " ").trim();
  const sentence = normalized.match(/^.*?[.!?](?=\s|$)/u)?.[0] ?? normalized;
  if (sentence.length <= limit) return sentence;
  const clipped = sentence.slice(0, limit - 1);
  const lastSpace = clipped.lastIndexOf(" ");
  return `${clipped.slice(0, lastSpace > limit * 0.65 ? lastSpace : limit - 1).trimEnd()}…`;
}

function stableChoices(correct: string, distractors: string[], seed: string) {
  const candidates = [correct, ...distractors]
    .map((choice) => choice.trim())
    .filter((choice) => choice && choice !== correct);
  const choices = [correct, ...new Set(candidates)].slice(0, 4);
  let hash = 0;
  for (const character of seed) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  const shuffled = [...choices];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    const swapIndex = hash % (index + 1);
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return {
    choices: shuffled,
    correctIndex: shuffled.indexOf(correct),
  };
}

export function createArticleQuiz(article: {
  slug: string;
  title: string;
  content: ContentBlock[];
}): ArticleQuiz {
  const firstParagraph = article.content.find((block) => block.type === "paragraph");
  const firstFact = firstSentence(
    firstParagraph ? firstParagraph.text : article.content.map(textFromBlock).find(Boolean) ?? article.title,
  );
  const practiceBlock = article.content.find((block) => block.type === "steps" || block.type === "list");
  const practiceItem = practiceBlock?.type === "steps" || practiceBlock?.type === "list"
    ? practiceBlock.items[0]
    : undefined;
  const selfCheck = article.content.find((block) => block.type === "selfCheck");
  const firstPractice = practiceBlock
    ? firstSentence(practiceItem ?? firstFact)
    : selfCheck?.type === "selfCheck"
      ? firstSentence(selfCheck.answer)
      : "Если действие кажется рискованным, остановитесь и попросите помощи.";
  const practicePrompt = practiceBlock?.type === "steps"
    ? "Какой шаг указан первым в статье?"
    : practiceBlock?.type === "list"
      ? "Какой пункт приведён первым в списке статьи?"
      : selfCheck?.type === "selfCheck"
        ? `Какой ответ дан на вопрос «${firstSentence(selfCheck.question, 90)}»?`
        : "Что сделать, если предложенный шаг кажется рискованным?";

  const generalDistractors = [
    "Изменить все настройки сразу, не проверяя результат.",
    "Установить первую найденную в интернете программу.",
    "Продолжать наугад, даже если шаг непонятен.",
  ];
  const takeawayChoices = stableChoices(firstFact, generalDistractors, `${article.slug}:fact`);
  const practiceChoices = stableChoices(
    firstPractice,
    [
      "Отключить защиту устройства и повторить попытку.",
      "Сбросить настройки без резервной копии.",
      "Выбрать случайный вариант, не читая предупреждения.",
    ],
    `${article.slug}:practice`,
  );

  return {
    slug: article.slug,
    questions: [
      {
        id: `${article.slug}-fact`,
        prompt: `Какой факт из начала статьи «${article.title}» верно описывает тему?`,
        ...takeawayChoices,
        explanation: "Этот факт приведён в начале статьи.",
      },
      {
        id: `${article.slug}-practice`,
        prompt: practicePrompt,
        ...practiceChoices,
        explanation: "Этот ответ соответствует материалу статьи.",
      },
    ],
  };
}
