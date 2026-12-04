/* Облачное хранилище «Органона»: Supabase (вход по паролю + таблица docs).
   Каждый файл data/<name>.json — одна строка docs(name, body). Доступ закрыт RLS: строки видит только владелец.
   Без зависимостей: работает в браузере (window.makeCloud) и в node (module.exports) для тестов. */
(function (root) {
  const SESSION_KEY = "organon.session";
  const VIEWER_KEY = "organon.viewer"; // устройство выбрало режим наблюдателя
  const SKEW_MS = 60 * 1000; // обновляем токен за минуту до истечения

  function authError(message) {
    const e = new Error(message);
    e.auth = true;
    return e;
  }

  function viewerError() {
    const e = new Error("Режим наблюдателя: изменения не сохраняются");
    e.viewer = true;
    return e;
  }

  // owner — id владельца: наблюдатель читает только его строки
  function makeCloud({ url, key, owner, fetch, storage, now }) {
    let session = null;
    try { session = JSON.parse(storage.getItem(SESSION_KEY) || "null"); } catch (e) { session = null; }

    function keep(s) {
      session = s;
      if (s) storage.removeItem(VIEWER_KEY);
      if (s) storage.setItem(SESSION_KEY, JSON.stringify(s));
      else storage.removeItem(SESSION_KEY);
    }

    async function auth(grant, body) {
      const r = await fetch(`${url}/auth/v1/token?grant_type=${grant}`, {
        method: "POST",
        headers: { apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        keep(null);
        throw authError(grant === "password" ? "Неверная почта или пароль" : "Сессия истекла");
      }
      const j = await r.json();
      keep({ access: j.access_token, refresh: j.refresh_token, exp: now() + (j.expires_in || 3600) * 1000 - SKEW_MS });
    }

    // Один общий запрос обновления на все параллельные вызовы
    let refreshing = null;
    async function token() {
      if (!session) throw authError("Нужен вход");
      if (now() >= session.exp) {
        refreshing = refreshing || auth("refresh_token", { refresh_token: session.refresh }).finally(() => { refreshing = null; });
        await refreshing;
      }
      return session.access;
    }

    const headers = tok => ({ apikey: key, Authorization: `Bearer ${tok}`, "Content-Type": "application/json" });

    function check(r, what) {
      if (r.status === 401) { keep(null); throw authError("Сессия истекла"); }
      if (!r.ok) { const e = new Error(`${what}: ${r.status}`); e.status = r.status; throw e; }
    }

    const isViewer = () => !session && storage.getItem(VIEWER_KEY) === "1";

    async function get(name, fallback) {
      const q = `name=eq.${encodeURIComponent(name)}&select=body`;
      const r = isViewer()
        ? await fetch(`${url}/rest/v1/docs?owner=eq.${encodeURIComponent(owner)}&${q}`, { headers: { apikey: key } })
        : await fetch(`${url}/rest/v1/docs?${q}`, { headers: headers(await token()) });
      check(r, name);
      const rows = await r.json();
      return rows.length ? rows[0].body : fallback;
    }

    async function put(name, value, opts) {
      if (isViewer()) throw viewerError();
      const r = await fetch(`${url}/rest/v1/docs?on_conflict=owner,name`, {
        method: "POST",
        headers: { ...headers(await token()), Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ name, body: value, updated_at: new Date(now()).toISOString() }),
        keepalive: !!(opts && opts.keepalive),
      });
      check(r, name);
    }

    return {
      login: (email, password) => auth("password", { email, password }),
      logout: () => { keep(null); storage.removeItem(VIEWER_KEY); },
      enterViewer: () => { if (!owner) throw new Error("Не задан owner"); keep(null); storage.setItem(VIEWER_KEY, "1"); },
      isViewer,
      hasSession: () => !!session,
      get,
      put,
    };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { makeCloud };
  else root.makeCloud = makeCloud;
})(this);
