# Понятный компьютер

Самостоятельный справочник по компьютерной грамотности: практические инструкции, статьи по разделам, безопасная диагностика и словарь терминов.

Публичная версия сайта: https://ponyatny-computer.netlify.app/

## Запуск

Требуются Node.js 22.6+ и pnpm 10.

```sh
pnpm install
pnpm dev
```

## Сборка и проверки

```sh
pnpm run build
pnpm run typecheck
pnpm run test:navigation:static
```

Сборка генерирует отдельные HTML-страницы для статей, SEO-метаданные, sitemap и поисковый индекс. Адрес сайта по умолчанию — `https://ponyatny-computer.netlify.app`; для другого домена задайте `VITE_PUBLIC_SITE_URL`. Переменные `PORT` и `BASE_PATH` по умолчанию равны `5173` и `/`.
