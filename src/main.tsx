import { createRoot, hydrateRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import type { ArticleContentPayload } from '@/data/article-content-context';

import './index.css';
import './styles/reference-ui.css';

const root = document.getElementById('root');
if (!root) throw new Error('Корневой элемент #root не найден.');

const initialArticleNode = document.getElementById('initial-article-data');
let initialArticle: ArticleContentPayload | null = null;
if (initialArticleNode?.textContent) {
  try {
    initialArticle = JSON.parse(initialArticleNode.textContent) as ArticleContentPayload;
  } catch (error) {
    console.error('Не удалось прочитать начальные данные урока.', error);
  }
}

const app = (
  <ErrorBoundary>
    <App initialArticle={initialArticle} />
  </ErrorBoundary>
);

if (root.dataset.prerendered === 'true') {
  hydrateRoot(root, app, {
    onCaughtError: (error, errorInfo) => {
      console.error(error, errorInfo.componentStack);
    },
  });
} else {
  createRoot(root, {
    onCaughtError: (error, errorInfo) => {
      console.error(error, errorInfo.componentStack);
    },
  }).render(app);
}
