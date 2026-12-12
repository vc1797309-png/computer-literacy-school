import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, RotateCcw, ShieldCheck } from "lucide-react";
import { Link, useLocation } from "wouter";
import { SiteLayout } from "@/components/SiteLayout";
import { ContentSection } from "@/components/reference-ui";
import { updatePageMeta } from "@/lib/seo";
import { diagnosticAnswers, diagnosticFlows, type DiagnosticAnswer } from "@/data/diagnostics-workflow";
import { articleHref, referenceArticles } from "@/data/catalog";
import { pluralizeRu } from "@/lib/russian";

function maximumQuestionSteps(flow: (typeof diagnosticFlows)[number], nodeId = flow.startNode, visited = new Set<string>()): number {
  const node = flow.nodes[nodeId];
  if (!node || node.kind === "result" || visited.has(nodeId)) return 0;
  const nextVisited = new Set(visited).add(nodeId);
  return 1 + Math.max(
    0,
    ...Object.values(node.answers).map((nextId) => maximumQuestionSteps(flow, nextId, nextVisited)),
  );
}

export default function DiagnosticsPage() {
  const [, setLocation] = useLocation();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nodeId, setNodeId] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const selected = diagnosticFlows.find((flow) => flow.id === selectedId);
  const currentNode = selected && nodeId ? selected.nodes[nodeId] : undefined;
  const questionCount = selected ? maximumQuestionSteps(selected) : 0;
  const article = selected
    ? referenceArticles.find((item) => item.slug === selected.articleSlug)
    : undefined;

  const selectSymptom = (id: string) => {
    const flow = diagnosticFlows.find((item) => item.id === id);
    if (!flow) return;
    setSelectedId(id);
    setNodeId(flow.startNode);
    setHistory([]);
    const url = new URL(window.location.href);
    url.searchParams.set("issue", id);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  const reset = () => {
    setSelectedId(null);
    setNodeId(null);
    setHistory([]);
    const url = new URL(window.location.href);
    url.searchParams.delete("issue");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    setLocation("/problem");
  };

  const answerQuestion = (answer: DiagnosticAnswer) => {
    if (!selected || !currentNode || currentNode.kind !== "question") return;
    setHistory((previous) => [...previous, currentNode.id]);
    setNodeId(currentNode.answers[answer]);
  };

  const goBack = () => {
    const previousNode = history.at(-1);
    if (!previousNode) return;
    setNodeId(previousNode);
    setHistory((current) => current.slice(0, -1));
  };

  useEffect(() => {
    const requestedId = new URLSearchParams(window.location.search).get("issue");
    if (diagnosticFlows.some((flow) => flow.id === requestedId)) selectSymptom(requestedId!);
  }, []);

  useEffect(() => {
    updatePageMeta({
      title: "Безопасная проверка проблем с компьютером",
      description: "Пошаговый мастер проверит пять частых проблем с компьютером и подскажет безопасные действия.",
      path: "/problem",
    });
  }, []);

  return (
    <SiteLayout>
      <div className="refui refui-shell refui-subpage refui-diagnostics-page">
        <header className="refui-subpage-heading">
          <div className="refui-eyebrow">// безопасная диагностика</div>
          <h1>Что случилось с компьютером?</h1>
          <p>Ответьте на несколько вопросов. Проверки не меняют настройки автоматически и не требуют разбирать устройство.</p>
        </header>
        <ContentSection eyebrow="// шаг 1" title="Что именно не работает?" id="symptoms-title" count={pluralizeRu(diagnosticFlows.length, "ситуация", "ситуации", "ситуаций")}>
          <div className="refui-symptom-grid">
            {diagnosticFlows.map((flow) => (
              <button
                type="button"
                key={flow.id}
                className="refui-symptom-button"
                onClick={() => selectSymptom(flow.id)}
                aria-pressed={selectedId === flow.id}
                data-testid={`button-symptom-${flow.id}`}
              >
                <span className="refui-symptom-dot" aria-hidden="true">{selectedId === flow.id ? <Check size={17} /> : "•"}</span>
                {flow.title}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            ))}
          </div>
        </ContentSection>
        {selected && currentNode && (
          <section className="refui-checks-panel refui-diagnostic-wizard" aria-live="polite" aria-labelledby="checks-title" data-testid={`diagnostic-step-${currentNode.id}`}>
            <div className="refui-eyebrow">
              // {currentNode.kind === "question" ? `вопрос ${history.length + 1} · не более ${questionCount}` : "итоговая проверка"}
            </div>
            <h2 id="checks-title">{selected.title}</h2>
            {currentNode.kind === "question" ? (
              <>
                <p className="refui-check-intro">{currentNode.question}</p>
                <div className="refui-diagnostic-answers" role="group" aria-label="Выберите ответ">
                  {diagnosticAnswers.map((answer) => (
                    <button
                      type="button"
                      className="refui-primary-button"
                      key={answer.id}
                      onClick={() => answerQuestion(answer.id)}
                      data-testid={`button-answer-${currentNode.id}-${answer.id}`}
                    >
                      {answer.label}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="refui-diagnostic-result" data-testid={`diagnostic-result-${selected.id}`}>
                <div className="refui-diagnostic-terminal">
                  <span className="refui-eyebrow">// вероятные причины</span>
                  <ul>{currentNode.diagnosis.map((item) => <li key={item}>{item}</li>)}</ul>
                  <span className="refui-eyebrow">// что можно сделать</span>
                  <ol>{currentNode.steps.map((item) => <li key={item}>{item}</li>)}</ol>
                  <div className="refui-diagnostic-help"><ShieldCheck size={17} aria-hidden="true" /><span>{currentNode.callForHelp}</span></div>
                </div>
                {article && (
                  <Link href={articleHref(article.slug)} className="refui-diagnostic-article-link" data-testid={`link-diagnostic-article-${selected.id}`}>
                    <span><strong>Подробная инструкция</strong><span>{article.title}</span></span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                )}
              </div>
            )}
            <div className="refui-diagnostic-actions">
              {history.length > 0 && <button type="button" className="refui-secondary-button" onClick={goBack} data-testid="button-back-diagnostic-step"><ArrowLeft size={15} aria-hidden="true" /> Назад</button>}
              <button type="button" className="refui-secondary-button" onClick={reset} data-testid="button-reset-diagnostics"><RotateCcw size={15} aria-hidden="true" /> Начать заново</button>
            </div>
            <p className="refui-safe-note">Если действие вызывает сомнение, остановитесь. Не нажимайте Reset на роутере и не выбирайте сброс Windows без резервной копии.</p>
          </section>
        )}
        {!selected && <aside className="refui-diagnostic-note"><ShieldCheck size={20} /><span>Помощник не ставит точный диагноз. Он предлагает безопасные проверки и подсказывает, когда обратиться к специалисту.</span></aside>}
      </div>
    </SiteLayout>
  );
}
