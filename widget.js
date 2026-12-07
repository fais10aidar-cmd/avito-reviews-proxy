// public/widget.js — подгружает отзывы с вашего прокси на Vercel
// и рендерит их в существующий блок отзывов сайта.
// Если прокси недоступен — блок остаётся как есть (статичные отзывы не пропадут).

(function () {
  var WIDGET_ID = "avito-reviews-widget";
  var el = document.getElementById(WIDGET_ID);
  if (!el) return;

  var endpoint = el.getAttribute("data-endpoint") || "";
  var limit = parseInt(el.getAttribute("data-limit") || "3", 10);
  var link = el.getAttribute("data-link") || "";

  fetch(endpoint)
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (!data || !data.ok || !data.reviews || !data.reviews.length) return;
      var html = data.reviews.slice(0, limit).map(renderCard).join("");
      // Кладём свежие отзывы перед кнопкой перехода на Авито (если она есть)
      var btn = el.querySelector(".reviews-btn-wrap");
      if (btn) {
        btn.insertAdjacentHTML("beforebegin", html);
      } else {
        el.innerHTML = html;
      }
    })
    .catch(function () {
      // тихо выходим — статичный блок остаётся
    });

  function renderCard(r) {
    var stars = "";
    for (var i = 0; i < 5; i++) {
      stars += '<span class="star' + (i < (r.rating || 5) ? " filled" : "") + '">★</span>';
    }
    var date = r.date ? prettyDate(r.date) : "";
    var initial = (r.author || "К").trim().charAt(0).toUpperCase();
    var linkAttr = link ? ' href="' + link + '" target="_blank" rel="noopener"' : "";
    return (
      '<a class="review-card review-card--live"' + linkAttr + '>' +
        '<div class="review-head">' +
          '<div class="review-avatar">' + initial + '</div>' +
          '<div><div class="review-name">' + esc(r.author) + '</div>' +
          (date ? '<div class="review-date">' + date + '</div>' : "") + '</div>' +
        '</div>' +
        '<div class="review-stars">' + stars + '</div>' +
        '<p class="review-text">' + esc(r.text) + '</p>' +
        '<div class="review-src">Источник: Авито</div>' +
      '</a>'
    );
  }

  function prettyDate(iso) {
    try {
      var d = new Date(iso);
      var months = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
      return d.getUTCDate() + " " + months[d.getUTCMonth()];
    } catch (_) { return ""; }
  }

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
})();
