import { lazy, Suspense, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { ErrorBoundary } from "@/components/error-boundary";
import { ArticleContentProvider, type ArticleContentPayload } from "@/data/article-content-context";
import { SearchProvider } from "@/components/reference-ui/SearchProvider";
import { ProgressProvider } from "@/components/gamification-ui/ProgressStore";
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from "wouter";

const HomePage = lazy(() => import("@/pages/HomePage"));
const ArticlePage = lazy(() => import("@/pages/ArticlePage"));
const SectionPage = lazy(() => import("@/pages/SectionPage"));
const DiagnosticsPage = lazy(() => import("@/pages/DiagnosticsPage"));
const GlossaryPage = lazy(() => import("@/pages/GlossaryPage"));
const MyGlossaryPage = lazy(() => import("@/pages/MyGlossaryPage"));
const SitemapPage = lazy(() => import("@/pages/SitemapPage"));
const NotFound = lazy(() => import("@/pages/not-found"));
const staticSubscribe = () => () => {};

function makeStaticLocationHook(location: string) {
  const hook = (): [string, (path: string) => void] => [
    useSyncExternalStore(staticSubscribe, () => location, () => location),
    () => {},
  ];
  hook.searchHook = () => "";
  return hook;
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Suspense fallback={<div className="refui refui-shell refui-route-loading" role="status">Загружаем страницу…</div>}>
        <Switch>
          <Route path="/statya/:slug" component={ArticlePage} />
          <Route path="/article/:slug" component={ArticlePage} />
          <Route path="/razdel/:slug" component={SectionPage} />
          <Route path="/problem" component={DiagnosticsPage} />
          <Route path="/diagnostics" component={DiagnosticsPage} />
          <Route path="/slovar" component={GlossaryPage} />
          <Route path="/glossary" component={GlossaryPage} />
          <Route path="/moj-slovar" component={MyGlossaryPage} />
          <Route path="/map" component={SitemapPage} />
          <Route path="/" component={HomePage} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

type AppProps = {
  initialLocation?: string;
  initialArticle?: ArticleContentPayload | null;
};

function App({ initialLocation, initialArticle = null }: AppProps) {
  const staticLocationHook = useMemo(
    () => initialLocation
      ? makeStaticLocationHook(initialLocation)
      : undefined,
    [initialLocation],
  );

  return (
    <ArticleContentProvider article={initialArticle}>
      <ProgressProvider>
        <WouterRouter
          base={import.meta.env.BASE_URL.replace(/\/$/, "")}
          hook={staticLocationHook}
        >
          <SearchProvider>
            <Router />
          </SearchProvider>
        </WouterRouter>
      </ProgressProvider>
    </ArticleContentProvider>
  );
}

export default App;
