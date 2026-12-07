# avito-reviews-proxy

Виджет, который показывает последние отзывы с Авито на сайте.

## Деплой (один раз, ~10 минут)

1. Зайдите на github.com/new → создайте репозиторий `avito-reviews-proxy`.
2. Загрузите туда все файлы из этой папки (Add file → Upload files → Commit).
3. Зайдите на vercel.com → New Project → выберите этот репозиторий.
4. В шаге Environment Variables добавьте:
   AVITO_SELLER_URL = https://www.avito.ru/brands/eb6c83981636d6b3795a57fbe4f02b77
   (ссылка на страницу бренда с отзывами)
5. Нажмите Deploy. Через минуту у вас будет адрес вида https://имя-проекта.vercel.app

## Проверка

Откройте в браузере: https://ваш-домен.vercel.app/api/reviews
Должен быть JSON с полем "reviews" — список последних отзывов с Авито.

## Подключение к сайту

В index.html, в блок отзывов, вставьте контейнер и скрипт (см. index-snippet.html).
