import { useState } from "react";
import { Check, ChevronRight, RotateCcw } from "lucide-react";
import type { ArticleQuiz as ArticleQuizData } from "@/data/article-quizzes";
import { useLearningProgress } from "./ProgressStore";

export function ArticleQuiz({ quiz }: { quiz: ArticleQuizData }) {
  const { progress, completeQuiz } = useLearningProgress();
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [finished, setFinished] = useState(false);
  const [awarded, setAwarded] = useState(false);
  const alreadyCompleted = progress.completedQuizzes.includes(quiz.slug);
  const question = quiz.questions[questionIndex];

  const chooseAnswer = (choiceIndex: number) => {
    if (selectedIndex !== null) return;
    setSelectedIndex(choiceIndex);
    setAnswers((current) => {
      const next = [...current];
      next[questionIndex] = choiceIndex;
      return next;
    });
  };

  const continueQuiz = () => {
    if (questionIndex < quiz.questions.length - 1) {
      setQuestionIndex((current) => current + 1);
      setSelectedIndex(null);
      return;
    }
    setAwarded(completeQuiz(quiz.slug));
    setFinished(true);
  };

  const restart = () => {
    setQuestionIndex(0);
    setSelectedIndex(null);
    setAnswers([]);
    setFinished(false);
    setAwarded(false);
  };

  const score = answers.reduce((total, answer, index) => (
    total + (answer === quiz.questions[index]?.correctIndex ? 1 : 0)
  ), 0);

  return (
    <section className="refui-quiz-panel" aria-labelledby="article-quiz-title" data-testid={`article-quiz-${quiz.slug}`}>
      <div className="refui-quiz-header">
        <div>
          <span className="refui-eyebrow">// мини-квиз</span>
          <h2 id="article-quiz-title">Проверьте, что запомнилось</h2>
        </div>
        <span className="refui-quiz-count">{quiz.questions.length} вопроса</span>
      </div>

      {finished ? (
        <div className="refui-quiz-finish" role="status" data-testid={`quiz-result-${quiz.slug}`}>
          <div className="refui-quiz-terminal-line"><Check size={16} aria-hidden="true" /> $ quiz завершён: {score} из {quiz.questions.length}</div>
          <p>
            {awarded
              ? "Квиз завершён — начислено +5 XP."
              : alreadyCompleted
                ? "Квиз уже был зачтён раньше; повторное прохождение не начисляет XP."
                : "Попробуйте ещё раз: ответы помогают закрепить статью."}
          </p>
          <button type="button" className="refui-secondary-button" onClick={restart} data-testid={`button-retry-quiz-${quiz.slug}`}>
            <RotateCcw size={15} aria-hidden="true" /> Пройти ещё раз
          </button>
        </div>
      ) : question ? (
        <div className="refui-quiz-question" aria-live="polite">
          <div className="refui-quiz-progress-copy">
            <span>Вопрос {questionIndex + 1} из {quiz.questions.length}</span>
            <span>{alreadyCompleted ? "повторное прохождение" : "+5 XP за завершение"}</span>
          </div>
          <h3>{question.prompt}</h3>
          <div className="refui-quiz-options" role="group" aria-label={`Варианты ответа: ${question.prompt}`}>
            {question.choices.map((choice, index) => {
              const isSelected = selectedIndex === index;
              const isCorrect = index === question.correctIndex;
              const state = selectedIndex === null ? undefined : isCorrect ? "correct" : isSelected ? "incorrect" : undefined;
              return (
                <button
                  type="button"
                  className="refui-quiz-option"
                  key={`${question.id}-${index}`}
                  aria-pressed={isSelected}
                  data-answer-state={state}
                  onClick={() => chooseAnswer(index)}
                  disabled={selectedIndex !== null}
                  data-testid={`quiz-option-${question.id}-${index}`}
                >
                  <span className="refui-quiz-option-index">{String.fromCharCode(65 + index)}</span>
                  <span>{choice}</span>
                </button>
              );
            })}
          </div>
          {selectedIndex !== null && (
            <div className={`refui-quiz-feedback${selectedIndex === question.correctIndex ? " is-correct" : ""}`} role="status" data-testid={`quiz-feedback-${question.id}`}>
              <strong>{selectedIndex === question.correctIndex ? "Верно." : "Почти."}</strong> {question.explanation}
            </div>
          )}
          <button
            type="button"
            className="refui-primary-button"
            disabled={selectedIndex === null}
            onClick={continueQuiz}
            data-testid={`button-next-quiz-${question.id}`}
          >
            {questionIndex === quiz.questions.length - 1 ? "Завершить квиз" : "Следующий вопрос"}
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <p role="status">Вопросы для этой статьи пока недоступны.</p>
      )}
    </section>
  );
}
