// api/reviews.js — serverless-функция для Vercel.
// Тянет страницу отзывов с Авито и отдаёт их в JSON для виджета на сайте.
// Если Авито поменяет разметку — правки делаются здесь, сайт трогать не нужно.

const SELLER_URL = process.env.AVITO_SELLER_URL || "";

// Кэш: по умолчанию отдаём закэшированный ответ до 2 часов.
// Это и даёт "отзывы обновляются каждые ~2 дня" даже при редких заходах,
// а свежая версия подтягивается при первом заходе после сброса кэша.
const MAX_AGE = 60 * 60 * 2; // секунды

export default async function handler(req, res) {
  if (!SELLER_URL) {
    res.status(500).json({ error: "ENV AVITO_SELLER_URL не задан" });
    return;
  }

  // CORS: разрешаем запросы с любых сайтов (виджет будет жить на вашем домене)
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", `public, max-age=${MAX_AGE}, s-maxage=${MAX_AGE}, stale-while-revalidate=86400`);

  try {
    const html = await fetchPage(SELLER_URL);
    const reviews = parseReviews(html);

    res.status(200).json({
      ok: true,
      count: reviews.length,
      reviews,
      updated_at: new Date().toISOString(),
      source: SELLER_URL
    });
  } catch (e) {
    res.status(200).json({ ok: false, error: String(e), reviews: [] });
  }
}

async function fetchPage(url) {
  const r = await fetch(url, {
    headers: {
      // Обычные заголовки браузера, чтобы получить страницу целиком
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      "Accept-Language": "ru-RU,ru;q=0.9",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    },
    redirect: "follow"
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return await r.text();
}

// ---- Парсинг: несколько стратегий подряд, сработает хотя бы одна ----

function parseReviews(html) {
  const out = [];

  // 1) JSON-LD (schema.org) — самый надёжный источник
  try {
    const ld = extractJsonLd(html);
    for (const node of ld) {
      const items = node && node.review ? [node.review].flat() : [];
      for (const r of items) {
        if (!r) continue;
        out.push({
          author: strip(r.author && r.author.name) || "Клиент",
          text: strip(r.reviewBody) || "",
          date: isoToDate(r.datePublished) || null,
          rating: r.reviewRating && r.reviewRating.ratingValue ? Number(r.reviewRating.ratingValue) : 5
        });
      }
    }
  } catch (_) {}

  // 2) Встроенные скрипты Авито с данными отзывов (initial-data)
  if (out.length === 0) {
    try {
      const embedded = extractEmbeddedReviews(html);
      out.push(...embedded);
    } catch (_) {}
  }

  // 3) Резервный путь — по разметке страницы (менее надёжен)
  if (out.length === 0) {
    try {
      out.push(...extractFromMarkup(html));
    } catch (_) {}
  }

  // нормализация и сортировка: сначала новые
  const cleaned = out
    .filter(r => r.text || r.author)
    .map(r => ({
      author: r.author || "Клиент",
      text: r.text || "",
      date: r.date || null,
      rating: Math.min(5, Math.max(1, Math.round(r.rating || 5)))
    }));

  cleaned.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  return cleaned.slice(0, 3);
}

function extractJsonLd(html) {
  const nodes = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    try { nodes.push(JSON.parse(m[1].trim())); } catch (_) {}
  }
  return nodes.flat ? nodes.flat() : nodes;
}

function extractEmbeddedReviews(html) {
  const results = [];
  // Авито часто кладёт данные в window.__initialData__ или в JSON внутри <script>
  const candidates = [];

  const m1 = html.match(/window\.__initialData__\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/);
  if (m1) candidates.push(m1[1]);

  const re = /<script[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) && candidates.length < 10) {
    const s = m[1];
    if (s.includes("review") && (s.includes("reviewBody") || s.includes("ratingValue"))) {
      const obj = s.match(/(\{[\s\S]*\})/);
      if (obj) candidates.push(obj[1]);
    }
  }

  for (const c of candidates) {
    try {
      const data = JSON.parse(c);
      walk(data, (node) => {
        if (node && typeof node === "object" && (node.reviewBody || (node.review && node.review.reviewBody))) {
          const r = node.review || node;
          results.push({
            author: r.author && r.author.name || "Клиент",
            text: r.reviewBody || "",
            date: isoToDate(r.datePublished || r.date) || null,
            rating: r.reviewRating && r.reviewRating.ratingValue || 5
          });
        }
      });
    } catch (_) {}
  }
  return results;
}

function extractFromMarkup(html) {
  const results = [];
  // Типичные классы блоков отзывов на странице бренда/профиля Авито.
  // Если разметка изменится — добавьте сюда новые селекторы.
  const blockRe = /<div[^>]+class="[^"]*(?:reviews|review-item|single-page-review)[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi;
  let m;
  while ((m = blockRe.exec(html)) && results.length < 20) {
    const block = m[1];
    const text = strip(textOf(block));
    if (!text) continue;
    const stars = (block.match(/stars\d/g) || []).length || 5;
    results.push({ author: "Клиент", text, date: null, rating: stars });
  }
  return results;
}

function textOf(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ");
}

function strip(s) {
  return (s || "").replace(/\s+/g, " ").trim();
}

function isoToDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

// обход произвольного JSON-дерева
function walk(node, cb) {
  if (Array.isArray(node)) { node.forEach(n => walk(n, cb)); return; }
  if (node && typeof node === "object") {
    cb(node);
    Object.values(node).forEach(n => walk(n, cb));
  }
}
