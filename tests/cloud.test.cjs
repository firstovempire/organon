// Тесты site/cloud.js: fetch, хранилище и часы подменены. Запуск: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { makeCloud } = require(path.join(__dirname, "..", "site", "cloud.js"));

function setup(responses, startSession) {
  const calls = [];
  const store = new Map(startSession ? [["organon.session", JSON.stringify(startSession)]] : []);
  const storage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  let t = 1000;
  const fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    const key = Object.keys(responses).find(p => url.includes(p));
    if (!key) throw new Error("неожиданный запрос " + url);
    const r = typeof responses[key] === "function" ? responses[key]() : responses[key];
    return { ok: r.status < 300, status: r.status, json: async () => r.body };
  };
  const cloud = makeCloud({ url: "https://x.supabase.co", key: "pk", fetch, storage, now: () => t });
  return { cloud, calls, store, tick: ms => { t += ms; } };
}
const TOKEN = { status: 200, body: { access_token: "a1", refresh_token: "r1", expires_in: 3600 } };

test("вход сохраняет сессию, чтение идёт с токеном пользователя", async () => {
  const { cloud, calls, store } = setup({ "grant_type=password": TOKEN, "docs?name=eq.state": { status: 200, body: [{ body: { x: 1 } }] } });
  assert.equal(cloud.hasSession(), false);
  await cloud.login("a@b.c", "pw");
  assert.ok(store.has("organon.session"));
  assert.deepEqual(await cloud.get("state", {}), { x: 1 });
  assert.equal(calls[1].opts.headers.Authorization, "Bearer a1");
});

test("нет строки в базе — значение по умолчанию", async () => {
  const { cloud } = setup({ "docs?name=eq.entries": { status: 200, body: [] } }, { access: "a", refresh: "r", exp: 1e12 });
  assert.deepEqual(await cloud.get("entries", []), []);
});

test("неверный пароль — ошибка входа, сессии нет", async () => {
  const { cloud } = setup({ "grant_type=password": { status: 400, body: {} } });
  await assert.rejects(cloud.login("a@b.c", "bad"), e => e.auth === true);
  assert.equal(cloud.hasSession(), false);
});

test("истёкший токен обновляется один раз на параллельные запросы", async () => {
  let n = 0;
  const { cloud, calls, tick } = setup({
    "grant_type=refresh_token": () => { n++; return { status: 200, body: { access_token: "a2", refresh_token: "r2", expires_in: 3600 } }; },
    "docs?name=eq.": { status: 200, body: [] },
  }, { access: "a1", refresh: "r1", exp: 2000 });
  tick(5000);
  await Promise.all([cloud.get("state", {}), cloud.get("entries", [])]);
  assert.equal(n, 1);
  assert.equal(calls.at(-1).opts.headers.Authorization, "Bearer a2");
});

test("401 от базы сбрасывает сессию и отдаёт ошибку входа", async () => {
  const { cloud } = setup({ "docs?name=eq.state": { status: 401, body: {} } }, { access: "a", refresh: "r", exp: 1e12 });
  await assert.rejects(cloud.get("state", {}), e => e.auth === true);
  assert.equal(cloud.hasSession(), false);
});

test("запись — upsert по (owner, name), keepalive передаётся", async () => {
  const { cloud, calls } = setup({ "on_conflict=owner,name": { status: 201, body: null } }, { access: "a", refresh: "r", exp: 1e12 });
  await cloud.put("state", { y: 2 }, { keepalive: true });
  const { opts } = calls[0];
  assert.equal(opts.method, "POST");
  assert.match(opts.headers.Prefer, /merge-duplicates/);
  assert.equal(opts.keepalive, true);
  const sent = JSON.parse(opts.body);
  assert.equal(sent.name, "state");
  assert.deepEqual(sent.body, { y: 2 });
});

test("ошибка сервера при записи — обычная ошибка, сессия цела", async () => {
  const { cloud } = setup({ "on_conflict": { status: 500, body: null } }, { access: "a", refresh: "r", exp: 1e12 });
  await assert.rejects(cloud.put("state", {}), e => e.status === 500 && !e.auth);
  assert.equal(cloud.hasSession(), true);
});

test("без сессии запрос не уходит в сеть", async () => {
  const { cloud, calls } = setup({});
  await assert.rejects(cloud.get("state", {}), e => e.auth === true);
  assert.equal(calls.length, 0);
});
