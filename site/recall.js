// Повторение глав: в каких днях виден блок и какой у главы график. Подключается в index.html до app.js и в тестах через require.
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

  const RECALL_INT = [1, 3, 7, 21, 60];
  const addDaysIso = (key, n) => { const d = new Date(key + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  /* График повторения главы. Оценку ставит Claude в /den (grades[дата] = { grade, note });
     grade в самой записи — старая самооценка, действует, пока Claude её не заменил.
     Запись без оценки — «ждёт разбора»: глава не выходит на повторение, пока её не оценят. */
  function recallSchedule(log, grades, firstDate, fiction) {
    grades = grades || {};
    let stage = 0, done = false, pending = false;
    let next = addDaysIso(firstDate, fiction ? 7 : 1);
    const entries = (log || []).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).map(l => {
      const c = grades[l.date];
      const grade = (c && c.grade) || l.grade || null;
      const by = c && c.grade ? "claude" : l.grade ? "self" : null;
      if (!grade) { pending = true; return { ...l, grade: null, note: "", by }; }
      if (fiction) {
        if (grade === "miss") next = addDaysIso(l.date, 7); else { done = true; next = null; }
      } else if (grade === "ok") {
        stage += 1;
        if (stage >= RECALL_INT.length) { done = true; next = null; } else next = addDaysIso(l.date, RECALL_INT[stage]);
      } else if (grade === "part") next = addDaysIso(l.date, 1);
      else { stage = 0; next = addDaysIso(l.date, 1); }
      return { ...l, grade, note: (c && c.note) || "", by };
    });
    if (pending && !done) next = null;
    return { stage, next, done, pending: pending && !done, entries };
  }

  const api = { recallOpenOn, recallMinutes, startDay, recallSchedule, RECALL_INT };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(this);
