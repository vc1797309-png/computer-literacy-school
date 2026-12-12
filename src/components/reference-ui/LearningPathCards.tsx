import { ArrowRight, Check, Code2, FolderOpen, Monitor, ShieldCheck, Wifi } from "lucide-react";
import { Link } from "wouter";
import { articleHref, referenceArticles } from "@/data/catalog";
import type { LearningPath } from "@/data/learningPaths";

const pathIcons = {
  monitor: <Monitor size={19} aria-hidden="true" />,
  wifi: <Wifi size={19} aria-hidden="true" />,
  "shield-check": <ShieldCheck size={19} aria-hidden="true" />,
  code: <Code2 size={19} aria-hidden="true" />,
  "folder-open": <FolderOpen size={19} aria-hidden="true" />,
};

export function LearningPathCards({
  paths,
  readArticles,
}: {
  paths: LearningPath[];
  readArticles: string[];
}) {
  const completedSlugs = new Set(readArticles);

  return (
    <div className="refui-learning-path-grid">
      {paths.map((path) => {
        const lessons = path.lessonSlugs
          .map((slug) => referenceArticles.find((article) => article.slug === slug))
          .filter((article): article is (typeof referenceArticles)[number] => Boolean(article));
        const completedCount = lessons.filter((lesson) => completedSlugs.has(lesson.slug)).length;
        const progressPercent = lessons.length ? (completedCount / lessons.length) * 100 : 0;

        return (
          <article
            className={`refui-learning-path-card${completedCount === lessons.length && lessons.length ? " is-complete" : ""}`}
            key={path.id}
            data-testid={`learning-path-${path.id}`}
          >
            <div className="refui-learning-path-topline">
              <span className="refui-learning-path-icon">{pathIcons[path.icon]}</span>
              <span className="refui-learning-path-count" data-testid={`learning-path-progress-${path.id}`}>
                {completedCount} из {lessons.length} уроков
              </span>
            </div>
            <h3>{path.title}</h3>
            <p className="refui-learning-path-description">{path.description}</p>
            <div
              className="refui-learning-path-track"
              role="progressbar"
              aria-label={`Прогресс маршрута «${path.title}»`}
              aria-valuemin={0}
              aria-valuemax={lessons.length}
              aria-valuenow={completedCount}
            >
              <span style={{ width: `${progressPercent}%` }} />
            </div>
            <ol className="refui-learning-path-lessons">
              {lessons.map((lesson, index) => {
                const isRead = completedSlugs.has(lesson.slug);
                return (
                  <li key={lesson.slug} data-completed={isRead} data-testid={`learning-path-step-${path.id}-${lesson.slug}`}>
                    <span className={`refui-learning-path-step${isRead ? " is-complete" : ""}`} aria-hidden="true">
                      {isRead ? <Check size={13} /> : index + 1}
                    </span>
                    <Link
                      href={articleHref(lesson.slug)}
                      aria-label={`${lesson.title} — ${isRead ? "пройдено" : "ещё не пройдено"}`}
                      data-testid={`learning-path-lesson-${path.id}-${lesson.slug}`}
                    >
                      <span>{lesson.title}</span>
                      {isRead
                        ? <span className="refui-learning-path-status">Пройдено</span>
                        : <ArrowRight size={15} aria-hidden="true" />}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </article>
        );
      })}
    </div>
  );
}
