import { useId, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, BookOpen, CircleAlert, CircleHelp, FileText, Search, ShieldCheck, Wrench } from "lucide-react";
import { Link } from "wouter";
import { pluralizeRu } from "@/lib/russian";

export type HeroSearchProps = {
  title: string;
  description?: string;
  query: string;
  onQueryChange: (query: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  note?: string;
  style?: CSSProperties;
};

export function HeroSearch({
  title,
  description,
  query,
  onQueryChange,
  onSubmit,
  placeholder = "Например: как подключить Wi-Fi",
  note = "Ответы короткие и безопасные — без лишних шагов.",
  style,
}: HeroSearchProps) {
  return (
    <section className="refui refui-shell refui-hero" aria-labelledby="reference-hero-title" style={style}>
      <div className="refui-hero-copy">
        <div className="refui-eyebrow">Справочник · короткие ответы</div>
        <h1 id="reference-hero-title">{title}</h1>
        {description && <p>{description}</p>}
        <form
          className="refui-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit?.();
          }}
        >
          <Search size={19} aria-hidden="true" />
          <label className="sr-only" htmlFor="reference-hero-search">Найти ответ</label>
          <input
            id="reference-hero-search"
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={placeholder}
            data-testid="reference-hero-search-input"
          />
          <button className="refui-search-submit" type="submit" aria-label="Искать" data-testid="reference-hero-search-submit">
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
        {note && <div className="refui-hero-note"><ShieldCheck size={15} aria-hidden="true" />{note}</div>}
      </div>
    </section>
  );
}

export type QuickAnswer = {
  id: string;
  title: string;
  href: string;
  meta?: string;
  preview?: string;
};

export function QuickAnswers({ title = "Быстрые ответы", items }: { title?: string; items: QuickAnswer[] }) {
  const headingId = useId();
  return (
    <section className="refui refui-shell refui-section" aria-labelledby={headingId}>
      <div className="refui-section-heading">
        <div>
          <div className="refui-eyebrow">Начните с вопроса</div>
          <h2 id={headingId}>{title}</h2>
        </div>
        <span className="refui-count">{pluralizeRu(items.length, "ответ", "ответа", "ответов")}</span>
      </div>
      <div className="refui-quick-list">
        {items.map((item, index) => (
          <Link className="refui-quick-row" href={item.href} key={item.id} data-testid={`reference-quick-answer-${item.id}`}>
            <span className="refui-quick-index">{(index + 1).toString().padStart(2, "0")}</span>
            <span className="refui-quick-copy">
              <span className="refui-quick-title">{item.title}</span>
              {item.preview && <span className="refui-quick-preview">{item.preview}</span>}
            </span>
            {item.meta && <span className="refui-count">{item.meta}</span>}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}

export type CatalogFilter = { id: string; label: string };

export function CatalogFilters({
  filters,
  selectedId,
  onSelect,
  label = "Фильтр по темам",
}: {
  filters: CatalogFilter[];
  selectedId: string;
  onSelect: (id: string) => void;
  label?: string;
}) {
  return (
    <div className="refui refui-filter-list" role="group" aria-label={label}>
      {filters.map((filter) => (
        <button
          className="refui-filter"
          type="button"
          key={filter.id}
          aria-pressed={selectedId === filter.id}
          onClick={() => onSelect(filter.id)}
          data-testid={`reference-filter-${filter.id}`}
        >
          {filter.label}
        </button>
      ))}
    </div>
  );
}

export type CatalogSection = {
  id: string;
  number: string;
  title: string;
  description: string;
  href: string;
  count?: string;
  icon?: ReactNode;
};

export function CatalogCards({ sections }: { sections: CatalogSection[] }) {
  return (
    <div className="refui refui-card-grid">
      {sections.map((section) => (
        <Link className="refui-section-card" href={section.href} key={section.id} data-testid={`reference-section-${section.id}`}>
          <span className="refui-section-number">{section.icon ?? section.number}</span>
          <span className="refui-section-card-content">
            <h3>{section.title}</h3>
            <p>{section.description}</p>
            <span className="refui-section-meta">
              <BookOpen size={13} aria-hidden="true" />
              {section.count ?? "Открыть раздел"}
              <ArrowRight size={13} aria-hidden="true" />
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}

export type DictionaryTerm = {
  id: string;
  term: string;
  definition: ReactNode;
  href?: string;
};

export function DictionaryTerms({ terms }: { terms: DictionaryTerm[] }) {
  return (
    <div className="refui refui-term-list" role="list">
      {terms.map((term) => {
        const content = (
          <>
            <span className="refui-term-name">{term.term}</span>
            <span className="refui-term-description">{term.definition}</span>
          </>
        );
        return term.href ? (
          <Link className="refui-term-row" href={term.href} key={term.id} role="listitem" data-testid={`reference-term-${term.id}`}>{content}</Link>
        ) : (
          <div className="refui-term-row" key={term.id} role="listitem" data-testid={`reference-term-${term.id}`}>{content}</div>
        );
      })}
    </div>
  );
}

export type DiagnosticPanelItem = {
  id: string;
  title: string;
  description: string;
  href?: string;
  severity?: "warning" | "error" | "neutral";
  icon?: ReactNode;
};

export function DiagnosticPanels({ items }: { items: DiagnosticPanelItem[] }) {
  return (
    <div className="refui refui-diagnostic-list">
      {items.map((item) => {
        const Icon = item.severity === "error" ? CircleAlert : item.severity === "neutral" ? CircleHelp : Wrench;
        const content = (
          <>
            <span className="refui-diagnostic-icon" aria-hidden="true">{item.icon ?? <Icon size={17} />}</span>
            <span className="refui-diagnostic-body">
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </span>
            {item.href && <ArrowRight size={16} aria-hidden="true" />}
          </>
        );
        return item.href ? (
          <Link className="refui-diagnostic" href={item.href} key={item.id} data-severity={item.severity ?? "warning"} data-testid={`reference-diagnostic-${item.id}`}>{content}</Link>
        ) : (
          <article className="refui-diagnostic" key={item.id} data-severity={item.severity ?? "warning"} data-testid={`reference-diagnostic-${item.id}`}>{content}</article>
        );
      })}
    </div>
  );
}

export function ContentSection({
  eyebrow,
  title,
  count,
  children,
  id,
}: {
  eyebrow?: string;
  title: string;
  count?: string;
  children: ReactNode;
  id?: string;
}) {
  const generatedId = useId();
  const headingId = id ?? `reference-section-${generatedId}`;
  return (
    <section className="refui refui-shell refui-section" aria-labelledby={headingId}>
      <div className="refui-section-heading">
        <div>
          {eyebrow && <div className="refui-eyebrow">{eyebrow}</div>}
          <h2 id={headingId}>{title}</h2>
        </div>
        {count && <span className="refui-count">{count}</span>}
      </div>
      {children}
    </section>
  );
}

export function ReferenceEmptyState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div className="refui refui-panel" role="status" data-testid="reference-empty-state" style={{ padding: 20 }}>
      <FileText size={19} aria-hidden="true" />
      <h3 style={{ margin: "8px 0 3px", fontSize: 15 }}>{title}</h3>
      <p style={{ margin: 0, color: "var(--ref-muted)" }}>{message}</p>
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}
