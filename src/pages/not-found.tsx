import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "wouter";
import { SiteLayout } from "@/components/SiteLayout";
import { updatePageMeta } from "@/lib/seo";

export default function NotFound() {
  useEffect(() => {
    updatePageMeta({
      title: "Страница не найдена",
      description: "Такой страницы нет. Вернитесь к каталогу статей компьютерного справочника.",
      path: null,
      noIndex: true,
    });
  }, []);

  return (
    <SiteLayout>
      <div className="refui refui-shell refui-not-found">
        <p className="refui-eyebrow">// ошибка 404</p>
        <h1>Такой страницы нет</h1>
        <p>Возможно, ссылка устарела. В каталоге собраны все доступные статьи.</p>
        <Link href="/" className="refui-primary-button" data-testid="link-back-library">
          <ArrowLeft size={16} aria-hidden="true" /> Открыть каталог
        </Link>
      </div>
    </SiteLayout>
  );
}
