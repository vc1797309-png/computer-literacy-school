import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, Search, Wrench } from "lucide-react";
import { Link } from "wouter";
import { dictionaryTermCount } from "@/data/dictionary";
import { referenceArticleCount, referenceSectionCount } from "@/data/catalog";
import { SiteHeader } from "@/components/reference-ui/SiteHeader";
import { StatusFooter } from "@/components/reference-ui/ReferenceUtilities";
import { useReferenceSearch } from "@/components/reference-ui/SearchProvider";
import { ProgressDashboard } from "@/components/gamification-ui/ProgressDashboard";
import { AchievementToast, ProgressDialog, ProgressTrigger } from "@/components/gamification-ui/ProgressExperience";
import { useLearningProgress } from "@/components/gamification-ui/ProgressStore";
import { pluralizeRu } from "@/lib/russian";

const navigation = [
  { label: "Каталог", href: "/", icon: <BookOpen size={16} aria-hidden="true" /> },
  { label: "Словарь", href: "/slovar", icon: <BookOpen size={16} aria-hidden="true" /> },
  { label: "Мой словарь", href: "/moj-slovar", icon: <BookOpen size={16} aria-hidden="true" /> },
  { label: "Если что-то сломалось", href: "/problem", icon: <Wrench size={16} aria-hidden="true" /> },
];

export function SiteLayout({ children }: { children: ReactNode }) {
  const [isDark, setIsDark] = useState(true);
  const [topic, setTopic] = useState("");
  const [feedbackNote, setFeedbackNote] = useState("");
  const [progressOpen, setProgressOpen] = useState(false);
  const { openSearch } = useReferenceSearch();
  const { summary } = useLearningProgress();

  useEffect(() => {
    try {
      setIsDark(localStorage.getItem("computer-literacy-theme") !== "light");
    } catch {
      setIsDark(true);
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    try {
      localStorage.setItem("computer-literacy-theme", isDark ? "dark" : "light");
    } catch {
      // The reference remains usable if browser storage is unavailable.
    }
  }, [isDark]);

  return (
    <div className={`refui-page${isDark ? "" : " refui-light"}`} data-theme={isDark ? "dark" : "light"}>
      <SiteHeader
        navItems={navigation}
        isDark={isDark}
        onToggleTheme={() => setIsDark((current) => !current)}
        onOpenSearch={() => openSearch()}
        progressControl={<ProgressTrigger onClick={() => setProgressOpen(true)} />}
      />
      <main id="main-content" className="refui-main">{children}</main>
      <StatusFooter
        status="Справочник доступен"
        updated="обновлено: декабрь 2026"
      >
        <div className="refui-footer-content">
          <span className="refui-footer-updated">обновлено: декабрь 2026</span>
          <span className="refui-footer-stat">{pluralizeRu(referenceArticleCount, "статья", "статьи", "статей")} · {pluralizeRu(referenceSectionCount, "раздел", "раздела", "разделов")} · {pluralizeRu(dictionaryTermCount, "термин", "термина", "терминов")}</span>
          <div className="refui-footer-activity"><ProgressDashboard summary={summary} compact /></div>
          <nav className="refui-footer-links" aria-label="Ссылки внизу страницы">
            <Link href="/slovar" data-testid="reference-footer-dictionary">Словарь</Link>
            <Link href="/map" data-testid="reference-footer-sitemap">Карта сайта</Link>
          </nav>
          <form
            className="refui-feedback"
            onSubmit={(event) => {
              event.preventDefault();
              if (!topic.trim()) {
                setFeedbackNote("Напишите, какую тему вы искали.");
                return;
              }
              setFeedbackNote("Отправка не настроена — ваш текст никуда не ушёл.");
            }}
          >
            <label htmlFor="reference-topic">Не нашли ответ — подскажите тему</label>
            <div className="refui-feedback-row">
              <input
                id="reference-topic"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                placeholder="Какой ответ добавить?"
                maxLength={180}
                data-testid="reference-topic-input"
              />
              <button type="submit" data-testid="reference-topic-submit">Подсказать</button>
            </div>
            {feedbackNote && <span role="status" className="refui-feedback-note">{feedbackNote}</span>}
          </form>
          <span className="refui-footer-safe"><Search size={14} aria-hidden="true" /> Материалы открываются без регистрации.</span>
        </div>
      </StatusFooter>
      <ProgressDialog open={progressOpen} onClose={() => setProgressOpen(false)} />
      <AchievementToast />
    </div>
  );
}

export function SearchMark() {
  return <Search className="search-icon" size={20} aria-hidden="true" />;
}
