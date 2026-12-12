import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { dictionary } from "@/data/dictionary";
import { referenceArticles, referenceSections } from "@/data/catalog";
import type { ProgressAchievement, ProgressHeatmapDay, ProgressSummary } from "./ProgressDashboard";

const STORAGE_KEY = "pk:progress";
const HEATMAP_DAYS = 105;

const LEVELS = [
  { id: "init", label: "Новичок", xp: 0 },
  { id: "clone", label: "Практик", xp: 50 },
  { id: "commit", label: "Знаток", xp: 150 },
  { id: "push", label: "Уверенный", xp: 300 },
  { id: "merge", label: "Эксперт", xp: 500 },
  { id: "maintainer", label: "Наставник", xp: 800 },
] as const;

export type ViewedArticle = {
  slug: string;
  viewedAt: string;
};

export type UserProgress = {
  version: 1;
  xp: number;
  readArticles: string[];
  earnedArticleXp: string[];
  viewedArticles: ViewedArticle[];
  completedQuizzes: string[];
  savedTerms: string[];
  earnedTermXp: string[];
  activeDays: Record<string, number>;
  readByDate: Record<string, number>;
  achievements: ProgressAchievement[];
};

type ProgressContextValue = {
  progress: UserProgress;
  summary: ProgressSummary;
  toast: ProgressAchievement | null;
  recordArticleView: (slug: string) => void;
  toggleArticleRead: (slug: string) => boolean;
  completeQuiz: (slug: string) => boolean;
  toggleSavedTerm: (term: string) => boolean;
  dismissToast: () => void;
};

const EMPTY_PROGRESS: UserProgress = {
  version: 1,
  xp: 0,
  readArticles: [],
  earnedArticleXp: [],
  viewedArticles: [],
  completedQuizzes: [],
  savedTerms: [],
  earnedTermXp: [],
  activeDays: {},
  readByDate: {},
  achievements: [],
};

const ProgressContext = createContext<ProgressContextValue | null>(null);

function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateKeyAtOffset(offset: number) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - offset);
  return dateKey(date);
}

function uniqueStrings(value: unknown) {
  return Array.isArray(value)
    ? [...new Set(value.filter((entry): entry is string => typeof entry === "string"))]
    : [];
}

function numericDateMap(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(([key, count]) => /^\d{4}-\d{2}-\d{2}$/.test(key)
      && typeof count === "number" && Number.isFinite(count) && count > 0),
  ) as Record<string, number>;
}

function sanitizeProgress(value: unknown): UserProgress {
  if (!value || typeof value !== "object") return EMPTY_PROGRESS;
  const raw = value as Partial<UserProgress>;
  const viewedArticles = Array.isArray(raw.viewedArticles)
    ? raw.viewedArticles.filter((item): item is ViewedArticle =>
      !!item && typeof item.slug === "string" && typeof item.viewedAt === "string")
    : [];
  const achievements = Array.isArray(raw.achievements)
    ? raw.achievements.filter((item): item is ProgressAchievement =>
      !!item && typeof item.id === "string" && typeof item.hash === "string"
      && typeof item.title === "string" && typeof item.description === "string"
      && typeof item.earnedAt === "string")
    : [];

  return {
    version: 1,
    xp: typeof raw.xp === "number" && Number.isFinite(raw.xp) ? Math.max(0, Math.floor(raw.xp)) : 0,
    readArticles: uniqueStrings(raw.readArticles),
    earnedArticleXp: uniqueStrings(raw.earnedArticleXp ?? raw.readArticles),
    viewedArticles: viewedArticles.slice(0, 20),
    completedQuizzes: uniqueStrings(raw.completedQuizzes),
    savedTerms: uniqueStrings(raw.savedTerms),
    earnedTermXp: uniqueStrings(raw.earnedTermXp),
    activeDays: numericDateMap(raw.activeDays),
    readByDate: numericDateMap(raw.readByDate),
    achievements,
  };
}

function readStoredProgress() {
  try {
    const serialized = window.localStorage.getItem(STORAGE_KEY);
    return serialized ? sanitizeProgress(JSON.parse(serialized)) : EMPTY_PROGRESS;
  } catch {
    return EMPTY_PROGRESS;
  }
}

function persistProgress(progress: UserProgress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Keep learning usable when browser storage is full or unavailable.
  }
}

function addActiveDay(progress: UserProgress, currentDate: string) {
  return {
    ...progress,
    activeDays: {
      ...progress.activeDays,
      [currentDate]: (progress.activeDays[currentDate] ?? 0) + 1,
    },
  };
}

function currentStreak(activeDays: Record<string, number>) {
  const today = dateKey();
  const startOffset = activeDays[today] ? 0 : 1;
  let count = 0;
  for (let offset = startOffset; activeDays[dateKeyAtOffset(offset)]; offset += 1) count += 1;
  return count;
}

function bestStreak(activeDays: Record<string, number>) {
  const days = Object.keys(activeDays).sort();
  let best = 0;
  let current = 0;
  let previousDate = "";

  for (const currentDate of days) {
    const currentTime = Date.parse(`${currentDate}T00:00:00Z`);
    const previousTime = previousDate ? Date.parse(`${previousDate}T00:00:00Z`) : 0;
    if (previousDate && currentTime - previousTime === 86_400_000) current += 1;
    else current = 1;
    best = Math.max(best, current);
    previousDate = currentDate;
  }

  return best;
}

function makeCommitHash(id: string, earnedAt: string) {
  let hash = 2166136261;
  for (const character of `${id}:${earnedAt}`) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

function eligibleAchievements(progress: UserProgress) {
  const candidates: Omit<ProgressAchievement, "hash" | "earnedAt">[] = [];
  const firstArticle = referenceArticles.find((article) => progress.readArticles.includes(article.slug));
  const firstQuiz = referenceArticles.find((article) => progress.completedQuizzes.includes(article.slug));

  if (firstArticle) {
    candidates.push({
      id: "first-article",
      title: "Первый commit",
      description: `прочитана статья «${firstArticle.title}»`,
    });
  }
  if (firstQuiz) {
    candidates.push({
      id: "first-quiz",
      title: "Первый квиз",
      description: `пройден квиз «${firstQuiz.title}»`,
    });
  }
  if (progress.savedTerms.length >= 10) {
    candidates.push({
      id: "saved-10-terms",
      title: "Термины в stash",
      description: "в личный словарь добавлено 10 понятий",
    });
  }
  if (bestStreak(progress.activeDays) >= 7) {
    candidates.push({
      id: "streak-7-days",
      title: "Серия 7 дней",
      description: "обучение отмечено семь дней подряд",
    });
  }

  for (const section of referenceSections) {
    const sectionArticles = referenceArticles.filter((article) => article.sectionId === section.id);
    const readCount = sectionArticles.filter((article) => progress.readArticles.includes(article.slug)).length;
    if (readCount >= 5) {
      candidates.push({
        id: `section-five-${section.id}`,
        title: `5 статей: ${section.title}`,
        description: `прочитано пять материалов раздела «${section.title}»`,
      });
    }
    if (sectionArticles.length > 0 && readCount === sectionArticles.length) {
      candidates.push({
        id: `section-complete-${section.id}`,
        title: `Раздел завершён: ${section.title}`,
        description: `прочитаны все ${sectionArticles.length} материалов раздела`,
      });
    }
  }

  return candidates;
}

function addNewAchievements(previous: UserProgress, candidate: UserProgress) {
  const existingIds = new Set(previous.achievements.map((achievement) => achievement.id));
  const earnedAt = new Date().toISOString();
  const newAchievements = eligibleAchievements(candidate)
    .filter((achievement) => !existingIds.has(achievement.id))
    .map((achievement) => ({
      ...achievement,
      hash: makeCommitHash(achievement.id, earnedAt),
      earnedAt,
    }));

  return {
    progress: newAchievements.length
      ? { ...candidate, achievements: [...previous.achievements, ...newAchievements] }
      : candidate,
    newAchievements,
  };
}

function buildSummary(progress: UserProgress): ProgressSummary {
  const currentLevelIndex = LEVELS.reduce((selected, level, index) => (
    progress.xp >= level.xp ? index : selected
  ), 0);
  const currentLevel = LEVELS[currentLevelIndex];
  const nextLevel = LEVELS[currentLevelIndex + 1];
  const levelProgress = nextLevel
    ? ((progress.xp - currentLevel.xp) / (nextLevel.xp - currentLevel.xp)) * 100
    : 100;
  const heatmap: ProgressHeatmapDay[] = Array.from({ length: HEATMAP_DAYS }, (_, index) => {
    const date = dateKeyAtOffset(HEATMAP_DAYS - index - 1);
    return { date, count: progress.readByDate[date] ?? 0 };
  });

  return {
    xp: progress.xp,
    levelId: currentLevel.id,
    levelLabel: currentLevel.label,
    nextLevelLabel: nextLevel?.label ?? null,
    nextLevelXp: nextLevel?.xp ?? null,
    levelProgress,
    streak: currentStreak(progress.activeDays),
    articlesRead: progress.readArticles.length,
    quizzesCompleted: progress.completedQuizzes.length,
    savedTerms: progress.savedTerms.length,
    totalTerms: dictionary.length,
    heatmap,
    achievements: progress.achievements,
  };
}

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<UserProgress>(EMPTY_PROGRESS);
  const [toast, setToast] = useState<ProgressAchievement | null>(null);
  const progressRef = useRef(progress);

  useEffect(() => {
    const savedProgress = readStoredProgress();
    progressRef.current = savedProgress;
    setProgress(savedProgress);

    const syncFromOtherTab = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      let next: UserProgress;
      try {
        next = event.newValue ? sanitizeProgress(JSON.parse(event.newValue)) : EMPTY_PROGRESS;
      } catch {
        return;
      }
      progressRef.current = next;
      setProgress(next);
    };
    window.addEventListener("storage", syncFromOtherTab);
    return () => window.removeEventListener("storage", syncFromOtherTab);
  }, []);

  const commit = useCallback((update: (current: UserProgress) => UserProgress) => {
    const previous = progressRef.current;
    const candidate = update(previous);
    if (candidate === previous) return false;
    const { progress: next, newAchievements } = addNewAchievements(previous, candidate);
    progressRef.current = next;
    setProgress(next);
    persistProgress(next);
    if (newAchievements.length) setToast(newAchievements.at(-1) ?? null);
    return true;
  }, []);

  const recordArticleView = useCallback((slug: string) => {
    commit((current) => {
      const recent = current.viewedArticles.filter((item) => item.slug !== slug);
      return {
        ...current,
        viewedArticles: [{ slug, viewedAt: new Date().toISOString() }, ...recent].slice(0, 20),
      };
    });
  }, [commit]);

  const toggleArticleRead = useCallback((slug: string) => {
    const today = dateKey();
    return commit((current) => {
      if (current.readArticles.includes(slug)) {
        return { ...current, readArticles: current.readArticles.filter((item) => item !== slug) };
      }
      const hasEarnedXp = current.earnedArticleXp.includes(slug);
      const next = {
        ...current,
        xp: current.xp + (hasEarnedXp ? 0 : 10),
        readArticles: [...current.readArticles, slug],
        earnedArticleXp: hasEarnedXp ? current.earnedArticleXp : [...current.earnedArticleXp, slug],
        readByDate: {
          ...current.readByDate,
          [today]: (current.readByDate[today] ?? 0) + 1,
        },
      };
      return addActiveDay(next, today);
    });
  }, [commit]);

  const completeQuiz = useCallback((slug: string) => {
    if (progressRef.current.completedQuizzes.includes(slug)) return false;
    const today = dateKey();
    return commit((current) => current.completedQuizzes.includes(slug)
      ? current
      : addActiveDay({
        ...current,
        xp: current.xp + 5,
        completedQuizzes: [...current.completedQuizzes, slug],
      }, today));
  }, [commit]);

  const toggleSavedTerm = useCallback((term: string) => {
    const currentlySaved = progressRef.current.savedTerms.includes(term);
    const today = dateKey();
    commit((current) => {
      if (current.savedTerms.includes(term)) {
        return { ...current, savedTerms: current.savedTerms.filter((item) => item !== term) };
      }
      const alreadyEarned = current.earnedTermXp.includes(term);
      const updated: UserProgress = {
        ...current,
        savedTerms: [...current.savedTerms, term],
        earnedTermXp: alreadyEarned ? current.earnedTermXp : [...current.earnedTermXp, term],
        xp: current.xp + (alreadyEarned ? 0 : 2),
      };
      return alreadyEarned ? updated : addActiveDay(updated, today);
    });
    return !currentlySaved;
  }, [commit]);

  const summary = useMemo(() => buildSummary(progress), [progress]);
  const value = useMemo<ProgressContextValue>(() => ({
    progress,
    summary,
    toast,
    recordArticleView,
    toggleArticleRead,
    completeQuiz,
    toggleSavedTerm,
    dismissToast: () => setToast(null),
  }), [completeQuiz, progress, recordArticleView, summary, toast, toggleArticleRead, toggleSavedTerm]);

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useLearningProgress() {
  const context = useContext(ProgressContext);
  if (!context) throw new Error("useLearningProgress должен использоваться внутри ProgressProvider.");
  return context;
}
