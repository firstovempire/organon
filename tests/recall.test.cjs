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
