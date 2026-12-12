import type { CSSProperties } from "react";
import { nounFormRu, pluralizeRu } from "@/lib/russian";
import "./progress-ui.css";

export type ProgressHeatmapDay = {
  date: string;
  count: number;
};

export type ProgressAchievement = {
  id: string;
  hash: string;
  title: string;
  description: string;
  earnedAt: string;
};

export type ProgressSummary = {
  xp: number;
  levelId: string;
  levelLabel: string;
  nextLevelLabel: string | null;
  nextLevelXp: number | null;
  levelProgress: number;
  streak: number;
  articlesRead: number;
  quizzesCompleted: number;
  savedTerms: number;
  totalTerms: number;
  heatmap: ProgressHeatmapDay[];
  achievements: ProgressAchievement[];
};

export type ProgressDashboardProps = {
  summary: ProgressSummary;
  compact?: boolean;
};

type HeatmapCell = {
  date: string;
  count: number;
  placeholder?: boolean;
};

function countLevel(count: number): number {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}

function formatDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

function buildHeatmap(heatmap: ProgressHeatmapDay[]): HeatmapCell[] {
  if (heatmap.length === 0) return [];
  const firstDate = new Date(`${heatmap[0].date}T00:00:00Z`);
  const firstWeekday = Number.isNaN(firstDate.getTime()) ? 0 : firstDate.getUTCDay();
  const cells: HeatmapCell[] = Array.from({ length: firstWeekday }, () => ({
    date: "",
    count: 0,
    placeholder: true,
  }));

  heatmap.forEach((day) => cells.push({ ...day }));
  while (cells.length % 7 !== 0) {
    cells.push({ date: "", count: 0, placeholder: true });
  }
  return cells;
}

function Heatmap({ summary, compact = false }: { summary: ProgressSummary; compact?: boolean }) {
  const cells = buildHeatmap(summary.heatmap);
  const rangeLabel = summary.heatmap.length
    ? `${formatDate(summary.heatmap[0].date)} — ${formatDate(summary.heatmap[summary.heatmap.length - 1].date)}`
    : "нет данных";

  return (
    <section
      className="progress-dashboard__panel progress-dashboard__heatmap-panel"
      aria-label="Активность по дням"
      data-testid="progress-heatmap"
    >
      {!compact && (
        <div className="progress-dashboard__panel-heading">
          <h3>Ритм обучения</h3>
          <span>{rangeLabel}</span>
        </div>
      )}
      <div
        className={compact ? "progress-dashboard__compact-map" : undefined}
      >
        {compact && <span className="progress-dashboard__compact-label">активность</span>}
        <div className="progress-dashboard__heatmap-scroll">
          {cells.length ? (
            <div
              className="progress-dashboard__heatmap"
              role="img"
              aria-label={`Карта активности за период: ${rangeLabel}`}
              data-testid="progress-heatmap-grid"
            >
              {cells.map((cell, index) => (
                <span
                  className="progress-dashboard__cell"
                  data-level={cell.placeholder ? 0 : countLevel(cell.count)}
                  key={cell.placeholder ? `placeholder-${index}` : cell.date}
                  title={cell.placeholder ? undefined : `${formatDate(cell.date)}: ${cell.count}`}
                  aria-hidden="true"
                />
              ))}
            </div>
          ) : (
            <span className="progress-dashboard__heatmap-empty">Пока нет отметок активности</span>
          )}
        </div>
      </div>
      {!compact && (
        <div className="progress-dashboard__legend" aria-hidden="true">
          <span>меньше</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <span className="progress-dashboard__cell" data-level={level} key={level} />
          ))}
          <span>больше</span>
        </div>
      )}
    </section>
  );
}

function AchievementLog({ achievements }: { achievements: ProgressAchievement[] }) {
  const recentAchievements = [...achievements]
    .sort((a, b) => new Date(b.earnedAt).getTime() - new Date(a.earnedAt).getTime())

  return (
    <section
      className="progress-dashboard__panel"
      aria-labelledby="progress-achievements-title"
      data-testid="progress-achievements"
    >
      <div className="progress-dashboard__panel-heading">
        <h3 id="progress-achievements-title">Лог достижений</h3>
          <span>{pluralizeRu(achievements.length, "достижение", "достижения", "достижений")}</span>
      </div>
      {recentAchievements.length > 0 ? (
        <ul className="progress-dashboard__activity" aria-label="Последние достижения">
          {recentAchievements.map((achievement) => (
            <li className="progress-dashboard__commit" key={achievement.id}>
                <span className="progress-dashboard__commit-hash">commit {achievement.hash.slice(0, 7)}</span>
              <span className="progress-dashboard__commit-copy">
                <strong>{achievement.title}</strong>
                {" — "}
                {achievement.description}
                <span className="progress-dashboard__mono"> · {formatDate(achievement.earnedAt.slice(0, 10))}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="progress-dashboard__empty-log" data-testid="progress-achievements-empty">
          <code>$ git log --achievements</code>
          <span>Записей пока нет. Первый шаг уже может стать достижением.</span>
        </div>
      )}
    </section>
  );
}

export function ProgressDashboard({ summary, compact = false }: ProgressDashboardProps) {
  if (compact) {
    return (
      <div className="progress-dashboard progress-dashboard--compact" data-testid="progress-dashboard-compact">
        <Heatmap summary={summary} compact />
      </div>
    );
  }

  const progress = Math.min(100, Math.max(0, Number.isFinite(summary.levelProgress) ? summary.levelProgress : 0));
  const nextLevelCopy = summary.nextLevelLabel
    ? `${summary.nextLevelLabel} · ${summary.nextLevelXp ?? "—"} XP`
    : "Достигнут максимальный уровень";

  return (
    <section
      className="progress-dashboard"
      aria-label="Личный прогресс"
      data-testid="progress-dashboard"
      data-level-id={summary.levelId}
    >
      <div className="progress-dashboard__overview" data-testid="progress-level-summary">
        <div className="progress-dashboard__level">
          <span className="progress-dashboard__eyebrow">текущий уровень</span>
          <h2 className="progress-dashboard__level-name">{summary.levelLabel}</h2>
        </div>
        <div className="progress-dashboard__xp" aria-label={`${summary.xp} очков опыта`}>
          {summary.xp.toLocaleString("ru-RU")}
          <small>XP всего</small>
        </div>
        <div className="progress-dashboard__level-progress">
          <div className="progress-dashboard__progress-copy">
            <span>{nextLevelCopy}</span>
            <strong>{Math.round(progress)}%</strong>
          </div>
          <div
            className="progress-dashboard__progress-track"
            role="progressbar"
            aria-label="Прогресс до следующего уровня"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            data-testid="progress-level-meter"
          >
            <div className="progress-dashboard__progress-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      <div className="progress-dashboard__stats" aria-label="Показатели обучения" data-testid="progress-counters">
        <div className="progress-dashboard__stat progress-dashboard__stat--streak">
          <span className="progress-dashboard__stat-value">{summary.streak}</span>
          <span className="progress-dashboard__stat-label">{nounFormRu(summary.streak, "день", "дня", "дней")} подряд</span>
        </div>
        <div className="progress-dashboard__stat">
          <span className="progress-dashboard__stat-value">{summary.articlesRead}</span>
          <span className="progress-dashboard__stat-label">{nounFormRu(summary.articlesRead, "статья", "статьи", "статей")} прочитано</span>
        </div>
        <div className="progress-dashboard__stat">
          <span className="progress-dashboard__stat-value">{summary.quizzesCompleted}</span>
          <span className="progress-dashboard__stat-label">{nounFormRu(summary.quizzesCompleted, "квиз", "квиза", "квизов")} пройдено</span>
        </div>
        <div className="progress-dashboard__stat">
          <span className="progress-dashboard__stat-value">
            {summary.savedTerms}
            <span className="progress-dashboard__mono"> / {summary.totalTerms}</span>
          </span>
          <span className="progress-dashboard__stat-label">{nounFormRu(summary.savedTerms, "термин", "термина", "терминов")} в словаре</span>
        </div>
      </div>

      <Heatmap summary={summary} />
      <AchievementLog achievements={summary.achievements} />
    </section>
  );
}
