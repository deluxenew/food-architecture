// Nuxt-конфиг исполняется в Node; process.env нужен для порта dev-сервера.
// @types/node в проекте не подключён, поэтому минимальное объявление.
declare const process: { env: Record<string, string | undefined> };

export default defineNuxtConfig({
  compatibilityDate: '2026-12-24',
  devtools: { enabled: false },

  // SPA-инструмент: модель данных грузится клиентски из /data-model.json,
  // SSR не нужен → нет build-time-фетчей и пред-рендер-сложностей.
  ssr: false,

  devServer: { port: Number(process.env.NUXT_PORT ?? 3110) },

  app: {
    head: {
      htmlAttrs: { lang: 'ru' },
      title: 'Шаварма — карта сущностей и связей',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Интерактивная карта сущностей БД и связей между ними' },
      ],
    },
  },

  css: [
    '@vue-flow/core/dist/style.css',
    '@vue-flow/core/dist/theme-default.css',
    '@vue-flow/controls/dist/style.css',
    '@vue-flow/minimap/dist/style.css',
    '~/assets/css/main.css',
  ],

  typescript: {
    strict: true,
    typeCheck: false,
  },
});