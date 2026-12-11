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

  if (typeof module !== "undefined" && module.exports) module.exports = { recallOpenOn };
  else root.recallOpenOn = recallOpenOn;
})(this);
