import { useState, type ReactNode } from "react";
import { BookOpen, ChevronDown, Menu, Moon, Search, Sun, Wrench, X } from "lucide-react";
import { Link } from "wouter";

export type ReferenceNavItem = {
  label: string;
  href: string;
  icon?: ReactNode;
};

export type SiteHeaderProps = {
  brand?: string;
  navItems?: ReferenceNavItem[];
  isDark?: boolean;
  onToggleTheme?: () => void;
  onOpenSearch?: () => void;
  progressControl?: ReactNode;
};

const defaultNavItems: ReferenceNavItem[] = [
  { label: "Каталог", href: "/", icon: <BookOpen size={16} aria-hidden="true" /> },
  { label: "Словарь", href: "/slovar", icon: <BookOpen size={16} aria-hidden="true" /> },
  { label: "Если что-то сломалось", href: "/problem", icon: <Wrench size={16} aria-hidden="true" /> },
];

export function SiteHeader({
  brand = "Понятный компьютер",
  navItems = defaultNavItems,
  isDark = true,
  onToggleTheme,
  onOpenSearch,
  progressControl,
}: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="refui refui-header">
      <div className="refui-shell refui-header-inner">
        <Link className="refui-brand" href="/" aria-label={brand} data-testid="reference-brand">
          <span className="refui-brand-mark" aria-hidden="true">$</span>
          <span className="refui-brand-name">понятный_компьютер<span className="refui-cursor" aria-hidden="true">_</span></span>
        </Link>

        <nav className="refui-desktop-nav" aria-label="Основная навигация">
          {navItems.map((item) => (
            <Link className="refui-nav-link" href={item.href} key={item.href} data-testid={`reference-nav-${item.href.replace(/\W+/g, "-")}`}>
              {item.icon}
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="refui-header-actions">
          {progressControl}
          <button className="refui-search-shortcut" type="button" onClick={onOpenSearch} aria-label="Открыть поиск" data-testid="reference-search-open">
            <Search size={17} aria-hidden="true" />
            <span className="refui-search-shortcut-label">Поиск</span>
            <kbd className="refui-keycap">⌘ K</kbd>
          </button>
          <button
            className="refui-icon-button"
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? "Переключить на светлую тему" : "Переключить на тёмную тему"}
            aria-pressed={isDark}
            data-testid="reference-theme-toggle"
          >
            {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <button
            className="refui-icon-button refui-menu-toggle"
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"}
            aria-expanded={menuOpen}
            aria-controls="reference-mobile-nav"
            data-testid="reference-mobile-menu-toggle"
          >
            {menuOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="refui-shell refui-mobile-menu" id="reference-mobile-nav" aria-label="Навигация">
          {navItems.map((item) => (
            <Link className="refui-nav-link" href={item.href} key={item.href} onClick={closeMenu} data-testid={`reference-mobile-nav-${item.href.replace(/\W+/g, "-")}`}>
              {item.icon}
              <span>{item.label}</span>
              <ChevronDown size={14} className="sr-only" aria-hidden="true" />
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
