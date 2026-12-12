import { createContext, useContext, type ReactNode } from "react";
import type { ContentBlock } from "./expandedArticles";

export type ArticleContentPayload = {
  slug: string;
  content: ContentBlock[];
};

const ArticleContentContext = createContext<ArticleContentPayload | null>(null);

export function ArticleContentProvider({
  article,
  children,
}: {
  article: ArticleContentPayload | null;
  children: ReactNode;
}) {
  return (
    <ArticleContentContext.Provider value={article}>
      {children}
    </ArticleContentContext.Provider>
  );
}

export function useInitialArticleContent() {
  return useContext(ArticleContentContext);
}
