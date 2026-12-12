// В каких днях виден блок «Повторение». Подключается в index.html до app.js и в тестах через require.
(function (root) {
  "use strict";

  /* Повторения дня не сгорают в полночь: блок остаётся в прошедшем дне, пока Claude его не разобрал.
     Разобранный день и дни до последнего разбора блок не получают — иначе всплывут давно брошенные дни.
     Даты — строки YYYY-MM-DD, их можно сравнивать как строки. */
  function recallOpenOn(key, today, reviewedDays) {
    if (key === today) return true;
    if (key > today) return false;
    const before = reviewedDays.filter(d => d < today).sort();
    const last = before[before.length - 1];
    return !!last && key > last;
  }

  // Какой день открыть при заходе: запомненный, пока Claude его не разобрал, иначе сегодня
  function startDay(saved, today, reviewedDays) {
    if (typeof saved !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(saved)) return today;
    return recallOpenOn(saved, today, reviewedDays) ? saved : today;
  }

  // Минуты повторения за день: введённое время, а если его нет — по perChapter на оценённую главу
  function recallMinutes(count, actual, perChapter) {
    const m = Number(actual) || 0;
    return m > 0 ? m : count * perChapter;
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { recallOpenOn, recallMinutes, startDay };
  else { root.recallOpenOn = recallOpenOn; root.recallMinutes = recallMinutes; root.startDay = startDay; }
})(this);
