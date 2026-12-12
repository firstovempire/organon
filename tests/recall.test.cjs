// Тесты site/recall.js: в каких днях виден блок «Повторение». Запуск: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { recallOpenOn } = require(path.join(__dirname, "..", "site", "recall.js"));

const REVIEWED = ["2026-12-08", "2026-12-09"];

test("сегодня блок виден всегда, даже если день уже разобран", () => {
  assert.equal(recallOpenOn("2026-12-12", "2026-12-12", []), true);
  assert.equal(recallOpenOn("2026-12-12", "2026-12-12", ["2026-12-12"]), true);
});

test("после полуночи вчерашний день без разбора сохраняет блок", () => {
  assert.equal(recallOpenOn("2026-12-11", "2026-12-12", REVIEWED), true);
  assert.equal(recallOpenOn("2026-12-10", "2026-12-12", REVIEWED), true);
});

test("разобранный день блок теряет", () => {
  assert.equal(recallOpenOn("2026-12-09", "2026-12-12", REVIEWED), false);
  assert.equal(recallOpenOn("2026-12-11", "2026-12-12", [...REVIEWED, "2026-12-11"]), false);
});

test("дни до последнего разбора блок не получают, даже без своего разбора", () => {
  assert.equal(recallOpenOn("2026-11-29", "2026-12-12", REVIEWED), false);
  assert.equal(recallOpenOn("2026-12-07", "2026-12-12", REVIEWED), false);
});

test("будущий день блока не показывает", () => {
  assert.equal(recallOpenOn("2026-12-13", "2026-12-12", REVIEWED), false);
});

test("без единого разбора прошлые дни блока не показывают", () => {
  assert.equal(recallOpenOn("2026-12-11", "2026-12-12", []), false);
});

test("разбор сегодняшнего дня не закрывает вчерашний", () => {
  assert.equal(recallOpenOn("2026-12-11", "2026-12-12", [...REVIEWED, "2026-12-12"]), true);
});

const { recallMinutes } = require(path.join(__dirname, "..", "site", "recall.js"));

test("введённое время повторения заменяет расчёт по 5 минут на главу", () => {
  assert.equal(recallMinutes(8, 26, 5), 26);
});

test("без введённого времени — по 5 минут на главу", () => {
  assert.equal(recallMinutes(8, 0, 5), 40);
  assert.equal(recallMinutes(8, undefined, 5), 40);
});

test("нет повторений и нет времени — ноль", () => {
  assert.equal(recallMinutes(0, undefined, 5), 0);
});

test("время засчитывается, даже если ни одна глава ещё не оценена", () => {
  assert.equal(recallMinutes(0, 12, 5), 12);
});

const { startDay } = require(path.join(__dirname, "..", "site", "recall.js"));

test("открытие сайта: запомненного дня нет — сегодня", () => {
  assert.equal(startDay(null, "2026-12-12", REVIEWED), "2026-12-12");
});

test("открытие сайта: запомненный день без разбора открывается снова", () => {
  assert.equal(startDay("2026-12-11", "2026-12-12", [...REVIEWED, "2026-12-10"]), "2026-12-11");
});

test("открытие сайта: после разбора запомненного дня — сегодня", () => {
  assert.equal(startDay("2026-12-11", "2026-12-12", [...REVIEWED, "2026-12-11"]), "2026-12-12");
});

test("открытие сайта: день до последнего разбора — сегодня", () => {
  assert.equal(startDay("2026-12-01", "2026-12-12", REVIEWED), "2026-12-12");
});

test("открытие сайта: будущий день — сегодня", () => {
  assert.equal(startDay("2026-12-13", "2026-12-12", REVIEWED), "2026-12-12");
});

test("открытие сайта: мусор вместо даты — сегодня", () => {
  assert.equal(startDay("2026-12-11x", "2026-12-12", REVIEWED), "2026-12-12");
  assert.equal(startDay("вчера", "2026-12-12", REVIEWED), "2026-12-12");
});

// ---------- график повторения: оценку ставит Claude ----------
const { recallSchedule } = require(path.join(__dirname, "..", "site", "recall.js"));
const L = (date, grade) => (grade ? { date, text: "т", grade } : { date, text: "т" });

test("без повторений первый срок — день после пересказа, у художественной — неделя", () => {
  assert.strictEqual(recallSchedule([], {}, "2026-12-10", false).next, "2026-12-11");
  assert.strictEqual(recallSchedule([], {}, "2026-12-10", true).next, "2026-12-17");
});

test("«помню» Claude двигает этап по 1 → 3 → 7 → 21 → 60, пятое снимает главу", () => {
  const log = [L("2026-12-01"), L("2026-12-04"), L("2026-12-11"), L("2027-01-01"), L("2027-03-02")];
  const all = Object.fromEntries(log.map(l => [l.date, { grade: "ok" }]));
  const two = recallSchedule(log.slice(0, 2), all, "2026-11-30", false);
  assert.deepStrictEqual([two.stage, two.next, two.done], [2, "2026-12-11", false]);
  const five = recallSchedule(log, all, "2026-11-30", false);
  assert.deepStrictEqual([five.stage, five.next, five.done], [5, null, true]);
});

test("«частично» — завтра без смены этапа, «забыл» — этап сначала", () => {
  const log = [L("2026-12-01"), L("2026-12-04")];
  const part = recallSchedule(log, { "2026-12-01": { grade: "ok" }, "2026-12-04": { grade: "part" } }, "2026-11-30", false);
  assert.deepStrictEqual([part.stage, part.next], [1, "2026-12-05"]);
  const miss = recallSchedule(log, { "2026-12-01": { grade: "ok" }, "2026-12-04": { grade: "miss" } }, "2026-11-30", false);
  assert.deepStrictEqual([miss.stage, miss.next], [0, "2026-12-05"]);
});

test("запись без оценки ждёт разбора и не выходит на повторение", () => {
  const sc = recallSchedule([L("2026-12-01")], {}, "2026-11-30", false);
  assert.deepStrictEqual([sc.pending, sc.next, sc.done], [true, null, false]);
  assert.strictEqual(sc.entries[0].grade, null);
});

test("оценка Claude заменяет старую самооценку, а без неё самооценка действует", () => {
  const log = [L("2026-12-08", "ok"), L("2026-12-11", "part")];
  const self = recallSchedule(log, {}, "2026-12-07", false);
  assert.deepStrictEqual([self.stage, self.next, self.pending], [1, "2026-12-12", false]);
  const fixed = recallSchedule(log, { "2026-12-11": { grade: "ok", note: "главное удержано" } }, "2026-12-07", false);
  assert.deepStrictEqual([fixed.stage, fixed.next], [2, "2026-12-18"]);
  assert.deepStrictEqual([fixed.entries[1].by, fixed.entries[1].note, fixed.entries[0].by], ["claude", "главное удержано", "self"]);
});

test("записи учитываются по дате, а не по порядку в журнале", () => {
  const g = { "2026-12-01": { grade: "ok" }, "2026-12-04": { grade: "miss" } };
  const sc = recallSchedule([L("2026-12-04"), L("2026-12-01")], g, "2026-11-30", false);
  assert.deepStrictEqual([sc.stage, sc.next], [0, "2026-12-05"]);
});

test("художественная часть: одно повторение снимает её, «забыл» — ещё раз через неделю", () => {
  assert.strictEqual(recallSchedule([L("2026-12-10")], { "2026-12-10": { grade: "part" } }, "2026-12-03", true).done, true);
  const miss = recallSchedule([L("2026-12-10")], { "2026-12-10": { grade: "miss" } }, "2026-12-03", true);
  assert.deepStrictEqual([miss.done, miss.next], [false, "2026-12-17"]);
});
