/* Органон — трекер чтения.
   Данные: облако Supabase (cloud.js, config.js) или, если облако не настроено, /api/<name> → data/<name>.json (server.py).
   План читается из my-reading-plan-nov2026-oct2027.json, материалы из materials.json.

   Учебная программа — course.json. План каждого дня и разбор полётов пишет Claude
   (команда /den) в data/feedback.json → days. Сайт показывает день, отмечает пункты
   и минуты и собирает отчёт дня текстом для копирования. */

const MONTHS_RU = ["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];
const FICTION = ["Астафьев", "Борхес", "Толстой", "Платонов", "Манн", "Гессе", "Замятин", "Достоевский", "Гёте"];
const PAIRS = {
  "«Вторая аналитика»": "Поппер, «Предположения и опровержения»",
  "«Никомахова этика», кн. I": "Толстой, «Смерть Ивана Ильича»; Макинтайр, «После добродетели»",
  "«Никомахова этика», кн. VI": "Макинтайр, «После добродетели»",
  "«Политика»": "Арендт, «Vita activa»; Финли, «Политика в античном мире»",
  "«О душе»": "Райл, «Понятие сознания»",
  "«Физика»": "Кун, «Структура научных революций»",
  "«Риторика», кн. II": "Барт, «Мифологии»",
};
const TOPIKA_NOTE = "Как читать: кн. I, VI, VIII целиком; II–V и VII выборочно, по 5–10 топосов из каждой.";
const INITIAL_STATUS = [["«Первая аналитика»", "done"], ["«Категории» и «Об истолковании»", "done"], ["«О софистических опровержениях»", "reading"], ["«Царь-рыба»", "reading"]];


const SPARKS = {
  "«О софистических опровержениях»": [
    "Вспомни спор, который кто-то выиграл нечестно. Каким приёмом?",
    "Можно ли выиграть спор и при этом быть неправым? Что тогда значит «выиграть»?",
    "Найди слово, которое в спорах незаметно меняет смысл: «свобода», «естественно», «нормально». Как это работает?",
    "Где на этой неделе тебя пытались убедить тем, что только похоже на довод?",
    "Аристотель составил каталог уловок. Какой из них ты сам пользуешься чаще всего?",
  ],
  "«Царь-рыба»": [
    "Кто в этой главе берёт у природы больше, чем ему нужно, и понимает ли он это сам?",
    "Что Астафьев любит в своих героях, даже когда они поступают дурно?",
    "Есть ли у тебя своя «царь-рыба»: то, за что лучше не браться, хотя очень хочется?",
  ],
  "«Вторая аналитика»": [
    "Что ты знаешь точно, не «думаю», а знаешь? Откуда?",
    "Чем знание отличается от уверенного мнения? Ответь до чтения, потом сравни с Аристотелем.",
    "Можно ли что-то доказать, не опираясь на то, что уже принято без доказательства?",
  ],
  "«Топика»": [
    "Дай определение чему-то привычному — дружбе, скуке, дому — так, чтобы оно не подошло ни к чему другому.",
    "Вспомни спор о словах, который казался спором о деле.",
  ],
  "Поппер": [
    "Какое твоё убеждение ничто не могло бы опровергнуть? Это сила или повод насторожиться?",
    "Когда ты последний раз изменил мнение? Что именно переубедило?",
  ],
  "Борхес": [
    "Если бы существовала библиотека всех возможных книг, стал бы ты искать в ней свою?",
    "Какой парадокс из рассказа не отпускает после чтения?",
  ],
  "«Никомахова этика»": [
    "Что ты делаешь ради чего-то другого, а что ради самого себя?",
    "Счастлив ли ты сегодня? И по какой мерке ты это решил?",
    "Какую свою привычку ты бы назвал добродетелью, а какую слабостью?",
  ],
  "Ивана Ильича": [
    "Что Иван Ильич считал правильной жизнью? А ты?",
    "Что в твоей жизни делается «как принято», а не потому что важно тебе?",
  ],
  "Лотман": [
    "Какие знаки вокруг ты читаешь не замечая: одежду, интонации, вещи в комнате?",
  ],
};
const SPARKS_ANY = [
  "Какая фраза сегодня просится, чтобы её подчеркнули?",
  "Если бы автор сидел напротив, о чём ты спросил бы его первым?",
  "Где прочитанное — про тебя?",
  "С чем хочется поспорить, даже если пока непонятно почему?",
  "Что из прочитанного можно рассказать другу за минуту?",
  "Что удивило? Если ничего — чего ты ждал и не нашёл?",
];

const PLACES = [
  { id: "amb", name: "Термин меняет значение", hint: "Одно слово в посылке и в выводе значит разное (омонимия, двусмысленность).", src: "О соф. опровержениях, гл. 4" },
  { id: "hidden", name: "Скрытая посылка", hint: "Вывод следует, только если добавить молчаливое допущение. Сформулируйте его и проверьте.", src: "Первая аналитика: энтимема" },
  { id: "induct", name: "Обобщение по немногим случаям", hint: "Из двух-трёх примеров сделан вывод обо всех.", src: "Первая аналитика II, 23; Топика I" },
  { id: "dilemma", name: "Ложная дилемма", hint: "«Либо A, либо B», хотя возможно третье.", src: "" },
  { id: "petitio", name: "Вывод уже в посылке", hint: "Доказывается то, что заранее принято (предвосхищение основания).", src: "Первая аналитика II, 16; СО гл. 5" },
  { id: "quant", name: "«Все» вместо «некоторых»", hint: "Сдвиг количества: из частного сделано общее, или наоборот.", src: "Первая аналитика I" },
  { id: "secundum", name: "Вообще и в каком-то отношении", hint: "Верное в одном отношении выдано за верное безусловно.", src: "СО гл. 5" },
  { id: "conseq", name: "Обращение следствия", hint: "«Если A, то B; B есть, значит A»: от следствия к причине.", src: "СО гл. 5" },
  { id: "cause", name: "Не та причина", hint: "Названа причиной то, без чего вывод всё равно получился бы.", src: "СО гл. 5" },
  { id: "questions", name: "Несколько вопросов как один", hint: "Вопрос требует одного ответа на две разные вещи.", src: "СО гл. 5" },
  { id: "elenchi", name: "Опровергнуто не то", hint: "Доказано что-то близкое, но не то, что утверждал противник.", src: "СО гл. 5–6" },
  { id: "defwide", name: "Определение шире или уже", hint: "Подходит к тому, что не входит в определяемое, или не охватывает его целиком.", src: "Топика VI" },
  { id: "genus", name: "Род указан неверно", hint: "Предмет не подпадает под названный род или подпадает лишь отчасти.", src: "Топика IV" },
  { id: "proprium", name: "Признак не собственный", hint: "Названное свойство есть и у других вещей или не всегда присуще этой.", src: "Топика V" },
];
const PLACE_BY_ID = Object.fromEntries(PLACES.map(p => [p.id, p]));

/* lvl — с какого уровня тип записи появляется в меню «+ Запись» */
const TYPES = {
  recall:   { label: "Чтение",        lvl: 1 },
  lecture:  { label: "Лекция",        lvl: 1 },
  article:  { label: "Статья",        lvl: 1 },
  review:   { label: "Повтор недели", lvl: 3 },
  argument: { label: "Разбор",        lvl: 5 },
  logic:    { label: "Логика",        lvl: 5 },
  essay:    { label: "Эссе",          lvl: 5 },
};
const VERDICTS = { fatal: "Опровергает", local: "Частное возражение", nitpick: "Скорее придирка", none: "Не нашёл, аргумент держится" };
const POSITIONS = { agree: "Согласен", partly: "Частично", disagree: "Не согласен", unsure: "Пока не знаю" };
const FB_VERDICT = { ok: "хорошо", fix: "есть что поправить", redo: "стоит переделать" };

/* ---------- dates ---------- */
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const diffDays = (a, b) => Math.round((parse(iso(a)) - parse(iso(b))) / 864e5);
let TODAY = new Date();
const longDate = d => d.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
const shortDate = s => parse(s).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
const monthName = id => { const [y, m] = id.split("-").map(Number); return `${MONTHS_RU[m - 1]} ${y}`; };
const short = title => title.replace(/^[^,«]+,\s*/, "").replace(/\s*\(.*?\)\s*/g, " ").trim();
const author = title => (title.match(/^([^,«]+),\s*«/) || [])[1] || "";
const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const plural = (n, a, b, c) => { const m = n % 10, k = n % 100; return m === 1 && k !== 11 ? a : m >= 2 && m <= 4 && (k < 12 || k > 14) ? b : c; };

/* ---------- data ---------- */
let PLAN = [], ITEMS = [], BY_ID = {};
let MATERIALS = {}, THEMES = [], COURSE = { units: [] }, FILMS = { months: {} };
let state = { startDate: iso(TODAY), current: {}, items: {}, days: {}, taskDone: {}, plan: {} };
let entries = [], topoi = [], myMaterials = [], feedback = { entries: {}, weeks: [], days: {} };
let online = false;
let materialsMonth = null, materialsTab = "plan", materialsTheme = null;
let showTopoForm = false;

function buildPlan(raw) {
  PLAN = raw.months.map(m => ({
    id: m.id,
    items: m.items.map(it => {
      const t = it.title;
      const item = { id: m.id + "|" + t, month: m.id, title: t, size: it.size || "", why: it.why || "", intro: it.intro || "",
        kind: it.kind || (FICTION.some(f => t.includes(f)) ? "fiction" : "main"), pair: it.pair || null, note: it.note || null, status: "todo" };
      if (!item.pair) for (const [k, v] of Object.entries(PAIRS)) if (t.includes(k)) item.pair = v;
      if (!item.note && t.includes("«Топика»")) item.note = TOPIKA_NOTE;
      for (const [k, s] of INITIAL_STATUS) if (t.includes(k) && m.id === "2026-11") item.status = s;
      return item;
    }),
  }));
  ITEMS = PLAN.flatMap(m => m.items);
  BY_ID = Object.fromEntries(ITEMS.map(i => [i.id, i]));
}
const findItem = part => ITEMS.find(i => i.title.includes(part));

// Облако (Supabase), если в config.js задан url; иначе локальный server.py
const CFG = window.ORGANON_CONFIG || {};
const CLOUD = CFG.url && window.makeCloud ? makeCloud({ url: CFG.url, key: CFG.key, owner: CFG.owner, fetch: (...a) => fetch(...a), storage: localStorage, now: Date.now }) : null;
const viewing = () => !!(CLOUD && CLOUD.isViewer());
const DOC_DEFAULTS = { state: {}, entries: [], topoi: [], "my-materials": [], feedback: {} };
const SAVE_FAIL = CLOUD ? "Не удалось сохранить. Проверьте интернет и повторите." : "Не удалось сохранить. Проверьте, что окно «Запуск.bat» открыто, и повторите.";

async function api(name, value) {
  if (CLOUD) {
    if (value === undefined) return CLOUD.get(name, DOC_DEFAULTS[name]);
    await CLOUD.put(name, value);
    return { ok: true };
  }
  const opts = value === undefined ? {} : { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) };
  const r = await fetch("/api/" + name, opts);
  if (!r.ok) throw new Error(name + ": " + r.status);
  return r.json();
}
const queues = {};
let pendingSaves = 0;
function saveMark(text) { document.querySelectorAll(".save-mark").forEach(el => { el.textContent = text; }); }
function save(name, getValue) {
  if (!online || viewing()) return;
  const q = queues[name] = queues[name] || { p: Promise.resolve() };
  if (!q.t) pendingSaves++;
  clearTimeout(q.t);
  q.get = getValue;
  saveMark("сохраняю…");
  q.t = setTimeout(() => flushOne(name), 300);
}
function flushOne(name, keepalive) {
  const q = queues[name];
  if (!q || !q.t) return;
  clearTimeout(q.t); q.t = null;
  const body = JSON.stringify(q.get());
  if (keepalive && CLOUD) { CLOUD.put(name, JSON.parse(body), { keepalive: true }).catch(() => {}); pendingSaves--; return; }
  if (keepalive) { fetch("/api/" + name, { method: "PUT", headers: { "Content-Type": "application/json" }, body, keepalive: true }); pendingSaves--; return; }
  q.p = q.p.then(() => api(name, JSON.parse(body))).then(() => { showNotice(""); saveMark("сохранено"); })
    .catch(e => { saveMark("не сохранено!"); if (e.auth) { online = false; renderGate(); } else showNotice(SAVE_FAIL, "warn"); })
    .finally(() => { pendingSaves--; });
}
// Закрыли вкладку или переключились — дописать на диск немедленно, не дожидаясь паузы
const flushAll = keepalive => Object.keys(queues).forEach(n => flushOne(n, keepalive));
window.addEventListener("pagehide", () => flushAll(true));
document.addEventListener("visibilitychange", () => { if (document.hidden) flushAll(true); });
const saveState = () => save("state", () => state);
const saveEntries = () => save("entries", () => entries);
const saveTopoi = () => save("topoi", () => topoi);
const saveMyMaterials = () => save("my-materials", () => myMaterials);

const statusOf = id => state.items[id] || (BY_ID[id] ? BY_ID[id].status : "todo");
const dayRec = key => (state.days[key] = state.days[key] || { done: {} });

function showNotice(text, kind) {
  const n = document.getElementById("notice");
  n.textContent = text; n.dataset.kind = kind || ""; n.hidden = !text;
}

/* ---------- врата: вход и режим наблюдателя ----------
   Полноэкранный слой поверх сайта: слева «Эмпирей» Доре, справа страница с формой. */
function renderGate() {
  showNotice("");
  document.body.classList.add("gated");
  const old = document.getElementById("gate");
  if (old) old.remove();
  const email = h("input", { type: "email", id: "gate-email", autocomplete: "username", required: true, placeholder: " " });
  const pass = h("input", { type: "password", id: "gate-pass", autocomplete: "current-password", required: true, placeholder: " " });
  const err = h("div", { class: "gate-err", role: "alert", hidden: true });
  const enter = h("button", { type: "submit", class: "gate-enter" }, h("span", { text: "Войти" }));
  const fail = text => { err.textContent = text; err.hidden = false; enter.disabled = false; };
  const open = () => { gate.classList.add("leaving"); setTimeout(() => { gate.remove(); document.body.classList.remove("gated"); }, 600); load(); };
  const submit = async e => {
    e.preventDefault();
    err.hidden = true; enter.disabled = true;
    try { await CLOUD.login(email.value.trim(), pass.value); open(); }
    catch (x) { fail(x.auth ? x.message : "Нет связи с базой. Проверьте интернет."); }
  };
  const field = (id, label, input) => h("label", { class: "gate-field", for: id }, input, h("span", { text: label }));
  const gate = h("div", { id: "gate", class: "gate" },
    h("div", { class: "gate-art", "aria-hidden": "true" },
      h("img", { src: "img/big-empyrean.jpg", alt: "" }),
      h("div", { class: "gate-scrim" })),
    h("div", { class: "gate-page" },
      h("div", { class: "gate-inner" },
        h("div", { class: "gate-eyebrow", text: "Liber · Ratio · Lumen" }),
        h("h1", { class: "gate-brand", text: "Органон" }),
        h("div", { class: "gate-rule", "aria-hidden": "true" }, h("i")),
        h("div", { class: "gate-motto", text: "Procul este, profani" }),
        h("div", { class: "gate-ru", text: "Прочь, непосвящённые" }),
        h("form", { class: "gate-form", onsubmit: submit },
          field("gate-email", "Почта", email),
          field("gate-pass", "Пароль", pass),
          err, enter),
        h("div", { class: "gate-or" }, h("span", { text: "или" })),
        h("button", { type: "button", class: "gate-viewer", onclick: () => { CLOUD.enterViewer(); open(); } },
          h("span", { class: "gate-viewer-t", text: "Войти наблюдателем" }),
          h("span", { class: "gate-viewer-s", text: "смотреть, не изменяя" })),
        h("div", { class: "gate-cap", text: "Гюстав Доре, «Эмпирей». Иллюстрация к «Раю» Данте, песнь XXXI, 1868" }))));
  document.body.append(gate);
}

/* Наблюдатель видит всё, но не меняет: поля отключены, кнопки записи скрыты.
   Сохранения и так не уходят (save() молчит, база запрещает запись без входа) — это защита интерфейса. */
const VIEW_NAV = "#day-pick, #mat-month, #film-month";
const VIEW_HIDE = new Set(["Удалить", "Убрать", "Изменить", "Записать", "читать сейчас", "Частично", "Помню", "Забыл",
  "Почитал — записать", "Нашёл ответ", "Закрыть вопрос", "Дописать рукописью", "другой"]);
function lockView(root) {
  root.querySelectorAll("textarea, input, select").forEach(el => { if (!el.matches(VIEW_NAV)) el.disabled = true; });
  root.querySelectorAll("button.status").forEach(b => { b.disabled = true; });
  root.querySelectorAll("button.btn").forEach(b => {
    const t = b.textContent.trim();
    if (VIEW_HIDE.has(t) || t.startsWith("+ ")) b.hidden = true;
  });
}
function startViewer() {
  document.body.classList.add("viewer");
  if (!document.getElementById("viewer-bar")) {
    document.getElementById("notice").before(h("div", { id: "viewer-bar", class: "viewer-bar" },
      h("span", { text: "Режим наблюдателя · смотреть, не изменяя" }),
      btn("Войти", () => { CLOUD.logout(); location.reload(); }, "ghost mini")));
  }
  for (const id of ["view", "modal-root"]) {
    const root = document.getElementById(id);
    lockView(root);
    new MutationObserver(() => lockView(root)).observe(root, { childList: true, subtree: true });
  }
}

async function load() {
  if (CLOUD && !CLOUD.hasSession() && !CLOUD.isViewer()) return renderGate();
  if (!CLOUD && location.protocol === "file:") {
    showNotice("Сайт открыт как файл, записи не сохранятся. Запустите «Запуск.bat» в папке phylosophy.", "warn");
    document.getElementById("view").replaceChildren(h("div", { class: "empty" }, "Запустите «Запуск.bat»: он откроет сайт по адресу http://localhost:8770"));
    return;
  }
  try {
    const [plan, course, mats, films, st, en, tp, mm, fb] = await Promise.all([
      fetch("../my-reading-plan-nov2026-oct2027.json").then(r => r.json()),
      fetch("../course.json").then(r => r.json()).catch(() => ({ units: [] })),
      fetch("../materials.json").then(r => r.json()).catch(() => ({ months: {} })),
      fetch("../films.json").then(r => r.json()).catch(() => ({ months: {} })),
      api("state"), api("entries"), api("topoi"), api("my-materials"), api("feedback"),
    ]);
    buildPlan(plan);
    MATERIALS = mats.months || {};
    THEMES = mats.themes || [];
    FILMS = { months: {}, ...films };
    COURSE = course || { units: [] };
    entries = en; topoi = tp; myMaterials = mm;
    feedback = { entries: {}, weeks: [], days: {}, ...fb };
    online = true;
    const fresh = !st || !st.startDate;
    state = { ...state, ...st };
    state.taskDone = state.taskDone || {};
    state.plan = state.plan || {};
    state.answers = state.answers || {};
    if (!state.current || !BY_ID[state.current.main]) state.current = { ...(state.current || {}), main: (findItem("«О софистических опровержениях»") || ITEMS[0]).id };
    if (!BY_ID[state.current.fiction]) state.current.fiction = (findItem("«Царь-рыба»") || ITEMS.find(i => i.kind === "fiction")).id;
    if (fresh) saveState();
    if (viewing()) startViewer();
    restoreDay();
  } catch (e) {
    if (e.auth) return renderGate();
    showNotice(CLOUD ? "Нет связи с базой. Проверьте интернет и обновите страницу." : "Сервер не отвечает. Запустите «Запуск.bat» и обновите страницу.", "warn");
    return;
  }
  render();
}
// Claude пишет проверку в data/feedback.json — подтягиваем, когда вы возвращаетесь на вкладку
window.addEventListener("focus", async () => {
  if (!online) return;
  TODAY = new Date();
  try {
    // Если сайт открыт в двух вкладках, старая вкладка не должна затирать то, что записано в новой:
    // при возвращении подтягиваем с диска и свои данные (когда нет несохранённых правок).
    const [fb, st, en] = await Promise.all([api("feedback"), pendingSaves ? null : api("state"), pendingSaves ? null : api("entries")]);
    let changed = false;
    if (JSON.stringify({ entries: {}, weeks: [], days: {}, ...fb }) !== JSON.stringify(feedback)) { feedback = { entries: {}, weeks: [], days: {}, ...fb }; changed = true; }
    if (!pendingSaves && st && st.startDate && JSON.stringify(st) !== JSON.stringify(state)) { state = { ...state, ...st }; state.answers = state.answers || {}; changed = true; }
    if (!pendingSaves && Array.isArray(en) && JSON.stringify(en) !== JSON.stringify(entries)) { entries = en; changed = true; }
    if (changed && !document.querySelector("#modal-root > *")) render();
  } catch (e) {}
});

/* ---------- days, plans, minutes ----------
   План дня и разбор полётов пишет Claude в data/feedback.json → days[YYYY-MM-DD].plan / .review.
   Отметки и фактические минуты по пунктам плана — в state.plan[YYYY-MM-DD][taskId] = { done, min }. */
const isWeekend = key => [0, 6].includes(parse(key).getDay());
const dayFb = key => (feedback.days && feedback.days[key]) || {};
const dayPlan = key => dayFb(key).plan || null;
const dayReview = key => dayFb(key).review || null;
const budget = key => (dayPlan(key) && dayPlan(key).minutes) || (isWeekend(key) ? 90 : 60);
const taskState = (key, id) => (state.plan[key] && state.plan[key][id]) || {};
function taskRec(key, id) { state.plan[key] = state.plan[key] || {}; return (state.plan[key][id] = state.plan[key][id] || {}); }
const entriesOn = key => entries.filter(e => e.date === key && e.type !== "review");
const planTasks = key => (dayPlan(key) && dayPlan(key).tasks) || [];

function minutesOn(key) {
  const tasks = planTasks(key);
  let m = 0;
  for (const t of tasks) m += Number(taskState(key, t.id).min) || 0;
  for (const e of entries.filter(x => x.date === key)) if (!(e.taskId && tasks.some(t => t.id === e.taskId))) m += Number(e.minutes) || 0;
  m += recallMinutes(recallLogOn(key).length, taskState(key, RECALL_TASK).min, RECALL_MIN);
  return m;
}
function dayActive(key) {
  const rec = state.days[key];
  return entriesOn(key).length > 0 || planTasks(key).some(t => taskState(key, t.id).done) || !!(rec && rec.min) || recallLogOn(key).length > 0;
}
function streak() {
  let d = new Date(TODAY), n = 0;
  if (!dayActive(iso(d))) d = addDays(d, -1);
  while (dayActive(iso(d))) { n++; d = addDays(d, -1); }
  return n;
}
function doneParts() {
  const s = new Set();
  for (const u of COURSE.units || []) for (const p of u.parts || []) if (p.done) s.add(p.id);
  for (const [key, d] of Object.entries(feedback.days || {}))
    for (const t of (d.plan && d.plan.tasks) || []) if (taskState(key, t.id).done) (t.units || []).forEach(u => s.add(u));
  return s;
}
const bookTitle = part => part ? ((ITEMS.find(i => i.title.includes(part)) || {}).title || part) : "";
function materialById(id) {
  if (!id) return null;
  const all = [...Object.values(MATERIALS).flat(), ...THEMES.flatMap(t => t.items || []), ...myMaterials];
  return all.find(m => m.id === id) || null;
}

function sparksFor() {
  const books = [state.current.main, state.current.fiction].map(id => BY_ID[id]).filter(Boolean);
  const own = books.flatMap(b => Object.entries(SPARKS).filter(([k]) => b.title.includes(k)).flatMap(([, v]) => v));
  return [...own, ...SPARKS_ANY];
}
function todaySpark() {
  const list = sparksFor();
  const day = Math.floor(parse(iso(TODAY)) / 864e5);
  return list[(day + (state.sparkShift || 0)) % list.length];
}


/* ---------- feedback helpers ---------- */
function fbFor(e) {
  const f = feedback.entries && feedback.entries[e.id];
  if (!f) return null;
  const changed = (e.editedAt || e.createdAt) > (f.basedOn || 0);
  return { ...f, changed };
}
const latestWeek = () => (feedback.weeks || []).slice().sort((a, b) => (a.week < b.week ? 1 : -1))[0];

/* ---------- dom helper ---------- */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "text") el.textContent = v;
    else if (k === "value") el.value = v;
    else if (k === "checked" || k === "selected") el[k] = !!v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const btn = (label, onclick, cls = "") => h("button", { type: "button", class: "btn " + cls, onclick }, label);
const safeUrl = u => (typeof u === "string" && /^https?:\/\//.test(u) ? u : null);
const searchLinks = q => [
  h("a", { href: "https://www.youtube.com/results?search_query=" + encodeURIComponent(q), target: "_blank", rel: "noopener" }, "поиск на YouTube"),
  " · ",
  h("a", { href: "https://yandex.ru/search/?text=" + encodeURIComponent(q), target: "_blank", rel: "noopener" }, "в Яндексе"),
];

/* ---------- views ---------- */
const ROUTES = ["today", "book", "plan", "materials", "films", "course", "rank"];
function route() { const r = location.hash.slice(1); if (r === "notes" || r === "journal") return "book"; return ROUTES.includes(r) ? r : "today"; }
let lastRoute = null;
let viewDate = null; // null = сегодня
// День, на котором стоял пользователь: открывается снова, пока Claude его не разобрал (site/recall.js)
const DAY_KEY = "organon.day";
function rememberDay(d) { try { if (d) localStorage.setItem(DAY_KEY, d); else localStorage.removeItem(DAY_KEY); } catch (e) { /* приватный режим */ } }
function restoreDay() {
  let saved = null;
  try { saved = localStorage.getItem(DAY_KEY); } catch (e) { /* приватный режим */ }
  const today = iso(TODAY), d = startDay(saved, today, reviewedDays());
  viewDate = d === today ? null : d;
}
const curDay = () => viewDate || iso(TODAY);
function render() {
  if (!online) return;
  const r = route();
  document.querySelectorAll("nav.nav a").forEach(a => { if (a.getAttribute("href") === "#" + r) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  renderDayBox();
  renderSide(r);
  renderRank();
  document.body.dataset.route = r;
  const view = document.getElementById("view");
  const focusId = document.activeElement && view.contains(document.activeElement) ? document.activeElement.id : null;
  const y = window.scrollY;
  const node = ({ today: viewDay, book: viewBook, plan: viewPlan, materials: viewMaterials, films: viewFilms, course: viewCourse, rank: viewRank })[r]();
  if (lastRoute !== r) node.classList.add("fade");
  view.replaceChildren(node);
  if (lastRoute === r) window.scrollTo(0, y);
  if (focusId) { const el = document.getElementById(focusId); if (el) el.focus({ preventScroll: true }); }
  lastRoute = r;
}
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });

/* Гравюра дня недели: левая половина экрана. На вкладке «День» — день недели открытого дня, на остальных — сегодняшний. */
const WEEK = [
  { img: "abbey", day: "Воскресенье", motto: "Memento mori", ru: "Помни о смерти", cap: "Каспар Давид Фридрих, «Аббатство в дубовом лесу», 1810", pos: "50% 50%" },
  { img: "melencolia", day: "Понедельник", motto: "Nulla dies sine linea", ru: "Ни дня без строчки", cap: "Альбрехт Дюрер, «Меланхолия I», 1514", pos: "50% 40%" },
  { img: "jerome", day: "Вторник", motto: "Tolle, lege", ru: "Возьми, читай", cap: "Альбрехт Дюрер, «Святой Иероним в келье», 1514", pos: "55% 50%" },
  { img: "wanderer", day: "Среда", motto: "Solvitur ambulando", ru: "Решается в пути", cap: "Каспар Давид Фридрих, «Странник над морем тумана», 1818", pos: "50% 30%" },
  { img: "gothic", day: "Четверг", motto: "Sapere aude", ru: "Имей мужество знать", cap: "Пиранези, «Темницы», лист XIV «Готическая арка», 1761", pos: "45% 50%" },
  { img: "faust", day: "Пятница", motto: "Verba volant, scripta manent", ru: "Слова улетают, написанное остаётся", cap: "Рембрандт, «Учёный в кабинете („Фауст“)», ок. 1652", pos: "45% 40%" },
  { img: "rembrandt", day: "Суббота", motto: "Nosce te ipsum", ru: "Познай самого себя", cap: "Рембрандт, «Философ в размышлении», 1632", pos: "40% 50%" },
];
let sideDay = null;
function renderSide(r) {
  const wd = parse(r === "today" ? curDay() : iso(TODAY)).getDay();
  if (wd === sideDay) return;
  sideDay = wd;
  const W = WEEK[wd], side = document.getElementById("side");
  if (!side) return;
  side.replaceChildren(
    h("img", { class: "side-img", src: `img/big-${W.img}.jpg`, alt: "", style: `object-position:${W.pos}` }),
    h("div", { class: "side-scrim" }),
    h("div", { class: "side-text" },
      h("div", { class: "eyebrow", text: W.day }),
      h("div", { class: "side-motto", text: W.motto }),
      h("div", { class: "side-ru", text: W.ru })),
    h("div", { class: "side-cap", text: W.cap }));
}

/* Путь по книге: ромб на каждую часть программы. */
const unitOfPart = id => (COURSE.units || []).find(u => (u.parts || []).some(p => p.id === id)) || null;
function pathLine(u, mark) {
  const done = doneParts(), parts = u.parts || [];
  const n = parts.filter(p => done.has(p.id)).length;
  return h("div", { class: "path", title: `${u.title}: пройдено ${n} из ${parts.length}` },
    h("span", { class: "path-gems", "aria-hidden": "true" }, parts.map(p => h("i", { class: (done.has(p.id) ? "d" : "") + ((mark || []).includes(p.id) ? " m" : ""), title: p.label }))),
    h("span", { class: "path-n", text: `${n} из ${parts.length}` + (parts.length - n ? ` · осталось ${parts.length - n}` : " · книга пройдена") }));
}

function renderDayBox() {
  const key = iso(TODAY), m = minutesOn(key), b = budget(key);
  const tasks = planTasks(key), done = tasks.filter(t => taskState(key, t.id).done).length;
  const s = streak();
  document.getElementById("day-box").replaceChildren(
    h("div", { class: "row" }, h("b", {}, "Сегодня"), h("span", { class: "num" }, `${m} из ${b} мин`)),
    h("div", { class: "bar", role: "img", "aria-label": `${m} из ${b} минут` }, h("i", { style: `width:${Math.max(Math.min(m / b, 1) * 100, 3).toFixed(0)}%` })),
    h("div", { class: "row muted" },
      h("span", {}, tasks.length ? `план: ${done} из ${tasks.length}` : "плана на сегодня нет"),
      h("span", {}, s ? `серия ${s} ${plural(s, "день", "дня", "дней")}` : "")));
}

/* ---------- day ---------- */
function viewDay() {
  const key = curDay(), todayKey = iso(TODAY), date = parse(key);
  const rel = diffDays(date, TODAY);
  const relLabel = { 0: "сегодня", [-1]: "вчера", [-2]: "позавчера", 1: "завтра" }[rel] || (rel < 0 ? `${-rel} дн. назад` : `через ${rel} дн.`);
  const go = d => { viewDate = d === todayKey ? null : d; rememberDay(viewDate); render(); };
  const prev = iso(addDays(date, -1));
  const m = minutesOn(key), b = budget(key);

  const head = h("section", { class: "panel day-head" },
    h("div", { class: "daynav" },
      h("button", { type: "button", class: "btn mini", "aria-label": "Предыдущий день", onclick: () => go(prev) }, "←"),
      h("div", { class: "daynav-mid" }, h("div", { class: "eyebrow", text: relLabel }), h("h2", { class: "big", text: longDate(date) })),
      h("button", { type: "button", class: "btn mini", "aria-label": "Следующий день", onclick: () => go(iso(addDays(date, 1))) }, "→")),
    h("div", { class: "day-tools" },
      rel !== 0 ? h("span", { class: "num" }, h("b", {}, `${m}`), ` из ${b} мин`) : null,
      h("input", { type: "date", id: "day-pick", "aria-label": "Выбрать день", value: key, onchange: e => e.target.value && go(e.target.value) }),
      rel !== 0 ? btn("к сегодня", () => go(todayKey), "ghost mini") : null,
      btn("Скопировать отчёт дня", () => copyReport(key), "primary")));

  // Сначала план, потом свёрнутый разбор вчерашнего дня
  const parts = [head];
  const plan = dayPlan(key);
  parts.push(plan ? planPanel(key, plan) : noPlanPanel(key, rel));
  const prevRev = dayReview(prev);
  const rc = recallPanel(key, recallOpen(key));
  if (rc) parts.push(rc);
  if (prevRev) parts.push(reviewPanel(prevRev, `Разбор полётов · ${shortDate(prev)}`, false, prev));
  if (rel === 0) parts.push(threadPanel());
  parts.push(dayEntriesPanel(key));
  parts.push(notePanel(key));
  const ownRev = dayReview(key);
  if (ownRev) parts.push(reviewPanel(ownRev, "Разбор этого дня", rel === 0, key));
  if (rel === 0) { const wk = checkPanel(); if (wk) parts.push(wk); }
  return h("div", { class: "stack" }, parts);
}

function reviewPanel(r, title, open, key) {
  // Свёрнутый вид: оценка-печать, итог в три строки, «Исправить». Остальное — по кнопке.
  const list = (label, xs) => xs && xs.length ? h("div", { class: "rv-list" }, h("div", { class: "eyebrow", text: label }), h("ul", {}, xs.map(x => h("li", { text: x })))) : null;
  const full = h("div", { class: "stack rv-full", style: "gap:22px", hidden: !open },
    h("div", { class: "rv-cols" }, list("Лучше", r.better), list("Хуже", r.worse)),
    r.text ? h("div", { class: "prose", text: r.text }) : null);
  const more = (r.better && r.better.length) || (r.worse && r.worse.length) || r.text
    ? btn(open ? "Свернуть разбор" : "Читать разбор полностью", e => { full.hidden = !full.hidden; e.currentTarget.textContent = full.hidden ? "Читать разбор полностью" : "Свернуть разбор"; }, "ghost") : null;
  return h("section", { class: "panel review" },
    h("div", { class: "rv-head" }, h("h2", { class: "rv-title", text: title }), r.grade ? h("span", { class: "grade", text: String(r.grade) }) : null),
    r.summary ? h("p", { class: "lead rv-sum", text: r.summary }) : null,
    key ? xpScroll(key) : null,
    list("Исправить", r.redo),
    more, full);
}

function planPanel(key, p) {
  const tasks = p.tasks || [];
  const rows = tasks.map(t => {
    const st = taskState(key, t.id), id = `task-${t.id}`;
    const minInput = h("input", { type: "number", min: "0", class: "min-in", id: `min-${t.id}`, "aria-label": "Минут фактически", placeholder: t.minutes ? String(t.minutes) : "мин", value: st.min || "",
      onchange: e => { taskRec(key, t.id).min = Number(e.target.value) || 0; saveState(); render(); } });
    const mat = materialById(t.materialId);
    const hasWork = (t.chapters && t.chapters.length) || t.field;
    const existing = t.form && !hasWork && entries.find(e => e.taskId === t.id && e.date === key);
    const row = h("div", { class: "task" + (st.done ? " done" : "") },
      h("input", { type: "checkbox", id, checked: !!st.done, onchange: e => { taskRec(key, t.id).done = e.target.checked; saveState(); render(); } }),
      h("label", { for: id },
        h("div", { class: "t-title", text: t.title }),
        t.detail ? h("div", { class: "t-sub", text: t.detail }) : null,
        mat && safeUrl(mat.url) ? h("a", { href: mat.url, target: "_blank", rel: "noopener", class: "small" }, "открыть: " + mat.title) : null,
        t.units && t.units.length && unitOfPart(t.units[0]) ? pathLine(unitOfPart(t.units[0]), t.units) : null),
      h("div", { class: "t-side" },
        t.minutes ? h("span", { class: "muted small", text: `план ${t.minutes}` }) : null,
        minInput,
        existing ? btn("Открыть запись", () => openEditor({ entry: existing }), "mini")
          : t.form && !hasWork ? btn("Записать", () => openEditor({ type: t.form, book: bookTitle(t.book), taskId: t.id, date: key, material: mat }), "mini") : null));
    return hasWork ? h("div", { class: "task-wrap" }, row, workbook(key, t)) : row;
  });
  const rep = (p.report || DEFAULT_REPORT).map(k => REPORT_FIELDS[k] && REPORT_FIELDS[k].label).filter(Boolean);
  return h("section", { class: "panel framed" },
    h("div", { class: "panel-head" }, h("h2", { text: "План дня" }), h("span", { class: "muted small", text: `≈ ${tasks.reduce((s, t) => s + (t.minutes || 0), 0)} мин` })),
    p.focus ? h("p", { class: "focus", text: p.focus }) : null,
    h("div", { class: "tasks" }, rows),
    rep.length ? h("div", { class: "muted small" }, h("b", {}, "В отчёте: "), rep.join(", ").toLowerCase() + ". Плюс страницы и минуты.")
      : h("div", { class: "muted small" }, "Всё, что пишешь в полях, сохраняется сразу. Вечером напиши /den — Claude прочитает сам."));
}

/* Тетрадь задачи: под каждой главой пересказ закрытой книгой и вопросы Claude.
   План: task.chapters = [{ id, title, questions: [] }], task.field = подсказка для свободного поля.
   Ответы: state.answers[дата][taskId] = { <id главы>: { retell, q: [] }, field }. Пишутся при наборе. */
function ansRec(key, taskId) {
  const a = state.answers[key] = state.answers[key] || {};
  return (a[taskId] = a[taskId] || {});
}
const ansOf = (key, taskId) => (state.answers[key] && state.answers[key][taskId]) || {};
function workbook(key, t) {
  const A = ansOf(key, t.id);
  const area = (id, value, ph, onText, rows) => h("textarea", { id, class: rows ? "" : "short", placeholder: ph, value: value || "",
    oninput: e => { onText(e.target.value); saveState(); } });
  const chapters = (t.chapters || []).map(c => {
    const a = A[c.id] || {};
    const rec = () => { const r = ansRec(key, t.id); return (r[c.id] = r[c.id] || { retell: "", q: [] }); };
    return h("div", { class: "wb-ch" },
      h("div", { class: "wb-ch-title" }, h("span", { text: c.title }),
        btn("Открыть рукописью", () => openManuscript(key, t, c), "ghost mini ms-open")),
      h("label", { class: "wb-lbl", for: `wb-${t.id}-${c.id}-r` }, c.prompt || RETELL_PROMPT),
      area(`wb-${t.id}-${c.id}-r`, a.retell, "", v => { rec().retell = v; }, true),
      citeBlock(`wb-${t.id}-${c.id}-c`, a, rec),
      (c.questions || []).map((q, i) => [
        h("label", { class: "wb-lbl wb-q", for: `wb-${t.id}-${c.id}-q${i}` }, h("span", { class: "wb-n", text: `${i + 1}` }), q),
        area(`wb-${t.id}-${c.id}-q${i}`, (a.q || [])[i], "", v => { const r = rec(); r.q = r.q || []; r.q[i] = v; }),
      ]));
  });
  const field = t.field ? h("div", { class: "wb-ch" },
    h("label", { class: "wb-lbl", for: `wb-${t.id}-f` }, t.field),
    area(`wb-${t.id}-f`, A.field, "", v => { ansRec(key, t.id).field = v; }, true)) : null;
  return h("div", { class: "workbook" }, chapters, field, h("div", { class: "save-mark muted small", role: "status" }));
}

const RETELL_PROMPT = "Перескажи закрытой книгой: о чём глава, какое различение или довод, на каком примере";

/* Выписка: 1–2 ключевые фразы главы дословно и страница. Опора для проверки пересказа в /den.
   Хранится рядом с пересказом: answers[дата][задача][глава].cite / .citePage */
function citeBlock(id, a, rec, cls, onIn) {
  return h("div", { class: "cite" },
    h("label", { class: "wb-lbl", for: id }, "Выписка дословно: 1–2 ключевые фразы главы, как в книге"),
    h("div", { class: "cite-row" },
      h("textarea", { id, class: cls || "short", value: a.cite || "", oninput: e => { if (onIn) onIn(e.target); rec().cite = e.target.value; saveState(); } }),
      h("input", { type: "text", class: "cite-page", "aria-label": "Страница выписки", placeholder: "с.", value: a.citePage || "", oninput: e => { rec().citePage = e.target.value; saveState(); } })));
}

/* Режим рукописи: одна глава на весь экран. Пишет в те же state.answers, что и тетрадь. */
function openManuscript(key, t, c, reuse) {
  const root = document.getElementById("modal-root");
  const a = ansOf(key, t.id)[c.id] || {};
  const rec = () => { const r = ansRec(key, t.id); return (r[c.id] = r[c.id] || { retell: "", q: [] }); };
  const u = unitOfPart(c.id);
  // Выход: кнопка «Назад» сверху, «Готово» внизу, Esc и кнопка «назад» браузера
  const backTo = route() === "book" ? "к книге" : "к плану дня";
  const chs = t.chapters || [], ci = chs.findIndex(x => x.id === c.id);
  const prevCh = ci > 0 ? chs[ci - 1] : null, nextCh = ci >= 0 && ci < chs.length - 1 ? chs[ci + 1] : null;
  let closed = false;
  const teardown = () => { closed = true; root.replaceChildren(); document.body.style.overflow = ""; document.removeEventListener("keydown", onKey); window.removeEventListener("popstate", onPop); };
  const close = () => { if (closed) return; teardown(); if (history.state && history.state.ms) history.back(); render(); };
  const go = ch => { teardown(); openManuscript(key, t, ch, true); };
  const onKey = e => { if (e.key === "Escape") close(); };
  const onPop = () => { if (!closed) { teardown(); render(); } };
  document.addEventListener("keydown", onKey);
  if (reuse && history.state && history.state.ms) history.replaceState({ ms: c.id }, ""); else history.pushState({ ms: c.id }, "");
  window.addEventListener("popstate", onPop);
  const fit = el => { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; };
  const area = (id, value, onText, big) => h("textarea", { id, class: big ? "ms-area big" : "ms-area", value: value || "", oninput: e => { fit(e.target); onText(e.target.value); saveState(); } });
  const box = h("div", { class: "ms", role: "dialog", "aria-modal": "true", "aria-labelledby": "ms-title" },
    h("div", { class: "ms-bar" },
      h("button", { type: "button", class: "btn ms-backbtn", onclick: close }, "← Назад " + backTo),
      h("span", { class: "save-mark muted small", role: "status" }),
      h("span", { class: "muted small ms-esc", text: "Esc" })),
    h("div", { class: "eyebrow", text: u ? u.title : (t.book || t.title) }),
    h("h2", { id: "ms-title", class: "ms-title", text: c.title }),
    u ? pathLine(u, [c.id]) : null,
    h("label", { class: "ms-lbl", for: "ms-r" }, c.prompt || RETELL_PROMPT),
    area("ms-r", a.retell, v => { rec().retell = v; }, true),
    citeBlock("ms-c", a, rec, "ms-area", fit),
    (c.questions || []).map((q, i) => h("div", { class: "ms-q" },
      h("label", { class: "ms-lbl", for: `ms-q${i}` }, h("span", { class: "ms-n", text: ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][i] || i + 1 }), q),
      area(`ms-q${i}`, (a.q || [])[i], v => { const r = rec(); r.q = r.q || []; r.q[i] = v; }))),
    h("div", { class: "ms-foot" },
      prevCh ? btn("← " + prevCh.title, () => go(prevCh), "ghost") : h("span"),
      h("div", { class: "btns" },
        nextCh ? btn("Следующая: " + nextCh.title + " →", () => go(nextCh)) : null,
        btn("Готово", close, "primary"))));
  root.replaceChildren(h("div", { class: "ms-back" }, box));
  document.body.style.overflow = "hidden";
  box.querySelectorAll(".ms-area").forEach(fit);
  box.querySelector("#ms-r").focus({ preventScroll: true });
}

function noPlanPanel(key, rel) {
  if (rel !== 0) return h("section", { class: "panel slim" }, h("p", { class: "muted" }, rel > 0 ? "План на этот день появится после разбора предыдущего." : "Плана на этот день не было."));
  const rec = state.days[key] || {};
  const bookCard = kind => {
    const cur = BY_ID[state.current[kind]];
    const id = "cur-" + kind;
    return h("div", { class: "book" },
      h("div", { class: "eyebrow", text: kind === "main" ? "философия" : "художественная" }),
      h("div", { class: "book-title", text: cur ? short(cur.title) : "не выбрана" }),
      h("div", { class: "book-actions" },
        cur ? btn("Почитал — записать", () => openEditor({ type: "recall", book: cur.title, date: key }), "primary") : null,
        h("label", { class: "swap", for: id }, "сменить",
          h("select", { id, onchange: e => { state.current[kind] = e.target.value; saveState(); render(); } },
            ITEMS.filter(i => i.kind === kind).map(i => h("option", { value: i.id, selected: state.current[kind] === i.id }, `${monthName(i.month).slice(0, 3)}. · ${short(i.title)}`))))));
  };
  return h("section", { class: "panel" },
    h("h2", { text: "Плана на сегодня нет" }),
    h("p", { class: "muted" }, "Читай текущие книги и записывай. Вечером нажми «Скопировать отчёт дня» и пришли его в Claude Code командой /den — план на завтра появится здесь."),
    h("div", { class: "books" }, bookCard("main"), bookCard("fiction")),
    h("div", { class: "spark" }, h("div", { class: "eyebrow", text: "Вопрос в дорогу" }), h("p", { text: todaySpark() }),
      btn("другой", () => { state.sparkShift = (state.sparkShift || 0) + 1; saveState(); render(); }, "ghost mini")),
    entriesOn(key).length ? null : btn(rec.min ? "Отменить «10 минут»" : "Нет сил — засчитать 10 минут", () => { const r2 = dayRec(key); r2.min = !r2.min; saveState(); render(); }, "ghost"));
}

function dayEntriesPanel(key) {
  const list = entries.filter(e => e.date === key).sort((a, b) => a.createdAt - b.createdAt);
  return h("section", { class: "stack", style: "gap:10px" },
    h("div", { class: "panel-head" }, h("h2", { text: "Записи дня" }), btn("+ Запись", () => openEditor({ date: key }), "ghost mini")),
    list.length ? h("div", { class: "entries" }, list.map(e => entryCard(e, true))) : h("div", { class: "empty" }, "Записей нет."));
}

function notePanel(key) {
  const rec = state.days[key] || {};
  return h("section", { class: "panel slim" },
    h("label", { for: "day-note", class: "lbl" }, h("b", {}, "Заметка к дню"), h("span", { class: "muted small" }, " — что мешало, что выписал, о чём спросить. Попадёт в отчёт.")),
    h("textarea", { id: "day-note", class: "short", value: rec.note || "", oninput: e => { dayRec(key).note = e.target.value; saveState(); } }));
}

function checkPanel() {
  const wk = latestWeek();
  if (!wk) return null;
  return h("section", { class: "panel" },
    h("div", { class: "panel-head" }, h("h2", { text: "Задания недели" }), h("span", { class: "muted small", text: "от " + shortDate(wk.week) })),
    wk.text ? h("p", { class: "prose", text: wk.text }) : null,
    wk.tasks && wk.tasks.length ? h("div", { class: "tasks" }, wk.tasks.map((t, i) => {
      const k = wk.week + ":" + i, id = "rt-" + i;
      const isDone = !!state.taskDone[k];
      return h("label", { class: "check" + (isDone ? " done" : ""), for: id },
        h("input", { type: "checkbox", id, checked: isDone, onchange: e => { state.taskDone[k] = e.target.checked; saveState(); render(); } }), h("span", { text: t }));
    })) : null);
}

/* ---------- report text (для копирования) ---------- */
const EXPORT_LABELS = [
  ["hooked", "Что зацепило"], ["text", "Пересказ по памяти"], ["questions", "Вопросы"], ["position", "Позиция"], ["why", "Почему"], ["gaps", "Что упустил"],
  ["title", "Название"], ["link", "Ссылка"], ["idea", "Что запомнилось"], ["disagree", "Проверить или возразить"],
  ["premises", "Посылки"], ["conclusion", "Вывод"], ["fair", "Честная формулировка"], ["places", "Места"], ["counter", "Контрпример"], ["verdict", "Вердикт"], ["reply", "Ответ автора"],
  ["source", "Источник"], ["solved", "Решено"], ["correct", "Верно"], ["mistakes", "Ошибки"],
  ["topic", "Тема"], ["thesis", "Тезис"], ["remembered", "Помню без записей"], ["question", "Остался вопрос"],
];
function reportText(key) {
  const date = parse(key), p = dayPlan(key);
  const L = [`ОТЧЁТ ${key} (${longDate(date)})`, `Время: ${minutesOn(key)} из ${budget(key)} мин`];
  if (state.days[key] && state.days[key].min) L.push("Отмечено: «нет сил, 10 минут»");
  if (p) {
    L.push("", "ПЛАН");
    for (const t of p.tasks || []) {
      const st = taskState(key, t.id);
      L.push(`[${st.done ? "x" : " "}] ${t.title}` + (t.minutes ? ` — план ${t.minutes} мин` : "") + (st.min ? `, факт ${st.min} мин` : ""));
    }
    for (const t of p.tasks || []) {
      const A = ansOf(key, t.id), out = [];
      for (const c of t.chapters || []) {
        const a = A[c.id] || {}, lines = [];
        if ((a.retell || "").trim()) lines.push("Пересказ: " + a.retell.trim());
        if ((a.cite || "").trim()) lines.push(`Выписка${a.citePage ? " (с. " + a.citePage + ")" : ""}: ` + a.cite.trim());
        (c.questions || []).forEach((q, i) => { const v = ((a.q || [])[i] || "").trim(); if (v) lines.push(`${i + 1}. ${q}\n   ${v}`); });
        if (lines.length) out.push("", "### " + c.title, ...lines);
      }
      if ((A.field || "").trim()) out.push("", "### " + t.field, A.field.trim());
      if (out.length) L.push("", "## " + t.title, ...out);
    }
  } else L.push("", "Плана на день не было.");
  const rl = recallLogOn(key), rdue = recallOpen(key) ? recallDue(key) : [];
  if (rl.length || rdue.length) {
    { const rm = Number(taskState(key, RECALL_TASK).min) || 0; L.push("", `ПОВТОРЕНИЕ (по ${RECALL_MIN} мин)` + (rm ? ` · фактически ${rm} мин` : "")); }
    for (const l of rl) { const pp = partById(l.id), uu = unitOfPart(l.id); L.push("", `### ${(uu && uu.book) || ""} ${pp ? pp.label : l.id} — ${RECALL_GRADE[l.grade]}`, l.text); }
    if (rdue.length) L.push("", "Не повторено: " + rdue.map(d => `${(d.u && d.u.book) || ""} ${d.p.label}`).join("; "));
  }
  const qNew = (state.questions || []).filter(q => q.date === key), qClosed = (state.questions || []).filter(q => q.closed === key);
  if (qNew.length || qClosed.length) {
    L.push("", "ВОПРОСЫ");
    qNew.forEach(q => L.push("Новый: " + q.text));
    qClosed.forEach(q => L.push("Закрыт: " + q.text, "   Ответ: " + q.answer));
  }
  const note = state.days[key] && state.days[key].note && state.days[key].note.trim();
  if (note) L.push("", "ЗАМЕТКА", note);
  const list = entries.filter(e => e.date === key).sort((a, b) => a.createdAt - b.createdAt);
  L.push("", "ЗАПИСИ" + (list.length ? "" : ": нет"));
  for (const e of list) {
    const head = [TYPES[e.type] ? TYPES[e.type].label : e.type, e.book ? short(e.book) : "", e.pages || e.place ? "с. " + (e.pages || e.place) : "", e.minutes ? e.minutes + " мин" : ""].filter(Boolean).join(" · ");
    L.push("", "## " + head);
    for (const [k, label] of EXPORT_LABELS) {
      let v = e[k];
      if (v == null || v === "" || v === false || (Array.isArray(v) && !v.length)) continue;
      if (k === "position") v = POSITIONS[v] || v;
      if (k === "verdict") v = VERDICTS[v] || v;
      if (k === "fair") v = "да";
      if (k === "places") v = v.map(id => id.startsWith("my:") ? (topoi.find(t => "my:" + t.id === id) || {}).name : (PLACE_BY_ID[id] || {}).name).filter(Boolean).join(", ");
      if (k === "premises") v = v.map((x, i) => `П${i + 1}. ${x}`).join("\n");
      L.push(`${label}: ${v}`);
    }
  }
  return L.join("\n");
}
async function copyReport(key) {
  const text = reportText(key);
  try { await navigator.clipboard.writeText(text); showNotice("Отчёт скопирован. Вставь его в Claude Code после команды /den.", ""); setTimeout(() => showNotice(""), 4000); }
  catch (e) {
    const root = document.getElementById("modal-root");
    const ta = h("textarea", { class: "big", readonly: true }, text);
    const close = () => { root.replaceChildren(); document.body.style.overflow = ""; };
    root.replaceChildren(h("div", { class: "modal-back", onmousedown: ev => { if (ev.target === ev.currentTarget) close(); } },
      h("div", { class: "modal" }, h("div", { class: "modal-head" }, h("h2", { text: "Отчёт дня" }), btn("✕", close, "ghost")),
        h("p", { class: "muted" }, "Не получилось скопировать автоматически. Выдели текст (Ctrl+A) и скопируй (Ctrl+C)."), ta)));
    ta.focus(); ta.select();
  }
}

/* ---------- editor (modal) ---------- */
const REPORT_FIELDS = {
  hooked:    { label: "Что зацепило",       size: "short", ph: "Одна-две фразы: мысль, пример, вопрос" },
  text:      { label: "Пересказ по памяти", size: "",      ph: "Книга закрыта. Что утверждает автор, на каких примерах, к чему приходит." },
  questions: { label: "Вопросы",            size: "short", ph: "Что непонятно, какие слова неясны, с чем хочется спорить" },
  position:  { label: "Позиция" },
  gaps:      { label: "Что упустил",        size: "short", ph: "После сверки с текстом: что пропустил или переврал" },
};
const DEFAULT_REPORT = ["hooked", "text"];

function bookPicker(value) {
  const inPlan = ITEMS.some(i => i.title === value);
  const sel = h("select", { id: "f-book" },
    h("option", { value: "" }, "Без книги"),
    h("optgroup", { label: "Сейчас читаю" }, ["main", "fiction"].map(k => BY_ID[state.current[k]]).filter(Boolean).map(i => h("option", { value: i.title }, short(i.title)))),
    PLAN.map(m => h("optgroup", { label: monthName(m.id) }, m.items.map(i => h("option", { value: i.title }, short(i.title))))),
    h("option", { value: "__other" }, "Другая книга…"));
  const other = h("input", { type: "text", id: "f-book-other", placeholder: "Автор, название", hidden: true });
  if (value && !inPlan) { sel.value = "__other"; other.value = value; other.hidden = false; }
  else sel.value = value || "";
  sel.addEventListener("change", () => { other.hidden = sel.value !== "__other"; if (!other.hidden) other.focus(); });
  const field = h("div", { class: "field field-book" }, h("label", { for: "f-book", text: "Книга" }), sel, other);
  field.read = () => sel.value === "__other" ? other.value.trim() : sel.value;
  return field;
}

function openEditor({ type, book, entry, material, taskId, date }) {
  const root = document.getElementById("modal-root");
  const editing = entry || null;
  const day = editing ? editing.date : (date || iso(TODAY));
  let curType = editing ? editing.type : (type || "recall");
  const main = BY_ID[state.current.main];
  const matBook = material && material.for ? (ITEMS.find(i => i.title.includes(material.for)) || {}).title : null;
  let curBook = editing ? (editing.book || "") : (book != null ? book : (matBook || (material ? "" : (main ? main.title : ""))));
  const preset = editing || (material ? { title: material.title, link: material.url || "", materialId: material.id } : {});
  const showTypes = !editing && !type;
  const report = (dayPlan(day) && dayPlan(day).report) || DEFAULT_REPORT;

  let submitted = false;
  const snap = () => [...box.querySelectorAll("textarea, input[type=text], input[type=url]")].map(el => el.value.trim()).join("");
  let initial = "";
  const dirty = () => !submitted && snap() !== initial && snap().replace(//g, "") !== "";
  const close = () => {
    if (dirty() && !confirm("Текст не сохранён. Закрыть и потерять его?")) return;
    root.replaceChildren(); document.body.style.overflow = ""; document.removeEventListener("keydown", onKey);
  };
  const onKey = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);

  const box = h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-labelledby": "ed-title" });
  const back = h("div", { class: "modal-back", onmousedown: e => { if (e.target === back) close(); } }, box);

  const draw = () => {
    const f = box.querySelector(".field-book"); if (f && f.read) curBook = f.read();
    const form = buildForm(curType, preset, curBook, report);
    const typebar = showTypes ? h("div", { class: "seg typebar", role: "group", "aria-label": "Тип записи" },
      Object.entries(TYPES).map(([k, t]) =>
        h("button", { type: "button", "aria-pressed": k === curType ? "true" : "false", onclick: () => { curType = k; draw(); } }, t.label))) : null;
    const saved = h("span", { class: "saved", role: "status" });
    form.el.append(h("div", { class: "btns left" }, h("button", { class: "btn primary", type: "submit" }, editing ? "Сохранить изменения" : "Сохранить"), btn("Отмена", close, "ghost"), saved));
    form.el.addEventListener("submit", ev => {
      ev.preventDefault();
      const obj = { id: editing ? editing.id : newId("e"), type: curType, date: day, createdAt: editing ? editing.createdAt : Date.now() };
      if (editing) { obj.editedAt = Date.now(); if (editing.taskId) obj.taskId = editing.taskId; }
      else if (taskId) obj.taskId = taskId;
      if (preset.materialId && (curType === "lecture" || curType === "article")) obj.materialId = preset.materialId;
      Object.assign(obj, form.read());
      const meaningful = Object.entries(obj).some(([k, v]) => !["id", "type", "date", "createdAt", "editedAt", "taskId", "book", "pages", "minutes", "fair", "materialId", "title", "link"].includes(k) && (Array.isArray(v) ? v.length : v));
      if (!meaningful) { saved.textContent = "Запись пустая."; return; }
      if (editing) entries = entries.map(x => x.id === editing.id ? obj : x); else entries.push(obj);
      saveEntries();
      if (obj.taskId) { const r = taskRec(day, obj.taskId); r.done = true; if (!r.min && obj.minutes) r.min = obj.minutes; saveState(); }
      submitted = true; close(); render();
    });
    const title = editing ? "Изменить запись" : curType === "recall" ? "Отчёт о чтении" : "Новая запись: " + TYPES[curType].label.toLowerCase();
    box.replaceChildren(
      h("div", { class: "modal-head" }, h("div", {}, h("h2", { id: "ed-title", text: title }), h("div", { class: "muted small", text: longDate(parse(day)) })),
        h("button", { class: "btn ghost", type: "button", "aria-label": "Закрыть", onclick: close }, "✕")),
      ...[typebar, form.el].filter(Boolean));
  };
  draw();
  initial = snap();
  root.replaceChildren(back);
  document.body.style.overflow = "hidden";
  setTimeout(() => { const first = box.querySelector("textarea"); if (first) first.focus({ preventScroll: true }); }, 20);
}

function buildForm(type, e, book, report) {
  e = e || {};
  report = report || DEFAULT_REPORT;
  const el = h("form", { class: "entry", novalidate: true });
  const read = {};
  const text = (name, label, opts = {}) => {
    const id = `f-${name}`;
    const input = opts.area ? h("textarea", { id, class: opts.size || null, placeholder: opts.ph || "", value: e[name] || "" }) :
      h("input", { id, type: opts.type || "text", placeholder: opts.ph || "", value: e[name] != null ? e[name] : "", min: opts.min });
    read[name] = () => input.value.trim();
    return h("div", { class: "field" }, h("label", { for: id, text: label }), opts.hint ? h("div", { class: "hint", text: opts.hint }) : null, input);
  };
  const bookField = () => { const bp = bookPicker(book); read.book = () => bp.read(); return bp; };
  const minutesField = () => {
    const inp = h("input", { type: "number", id: "f-minutes", min: "0", value: e.minutes || "", placeholder: "0" });
    read.minutes = () => Number(inp.value) || "";
    return h("div", { class: "field" }, h("label", { for: "f-minutes", text: "Минут" }),
      h("div", { class: "min-row" }, inp, [15, 30, 45, 60].map(n => h("button", { type: "button", class: "chip", onclick: () => { inp.value = n; } }, String(n)))));
  };
  const position = label => {
    const rad = h("div", { class: "chips", role: "radiogroup", "aria-label": label },
      Object.entries(POSITIONS).map(([k, v]) => h("label", { class: "chip radio" }, h("input", { type: "radio", name: "position", value: k, checked: e.position === k }), v)));
    read.position = () => (el.querySelector("input[name=position]:checked") || {}).value || "";
    return h("div", { class: "field" }, h("span", { class: "lbl", text: label }), rad,
      text("why", "Почему", { area: true, size: "short", ph: "На чём держится согласие или где вы расходитесь с автором" }));
  };
  const more = (label, kids, open) => kids.length ? h("details", { class: "more", open: !!open }, h("summary", {}, label), h("div", { class: "stack", style: "gap:14px;margin-top:12px" }, kids)) : null;

  if (type === "recall") {
    const F = k => k === "position" ? position("Согласен ли я с автором?") : text(k, REPORT_FIELDS[k].label, { area: true, size: REPORT_FIELDS[k].size, ph: REPORT_FIELDS[k].ph });
    const keys = Object.keys(REPORT_FIELDS);
    const now = report.filter(k => REPORT_FIELDS[k]);
    const later = keys.filter(k => !now.includes(k));
    const extraFilled = later.some(k => e[k] || (k === "position" && e.why));
    el.append(bookField(),
      h("div", { class: "row" }, text("pages", "Страницы", { ph: "549–556" }), minutesField()),
      ...now.map(F),
      more("Ещё поля", later.map(F), extraFilled));
  }
  if (type === "argument") {
    const premises = h("div", { class: "stack", style: "gap:8px" });
    const renumber = () => [...premises.children].forEach((row, i) => { row.querySelector(".tag").textContent = `П${i + 1}`; });
    const addPremise = (v = "") => {
      const n = premises.children.length + 1;
      const inp = h("input", { type: "text", id: newId("f-prem-"), value: v, placeholder: n === 1 ? "Например: всякое движение имеет причину" : "" });
      premises.append(h("div", { class: "premise" }, h("label", { class: "tag", for: inp.id, text: `П${n}` }), inp,
        h("button", { type: "button", class: "btn ghost mini", "aria-label": "Убрать посылку", onclick: ev => { ev.currentTarget.parentElement.remove(); renumber(); } }, "×")));
    };
    (e.premises && e.premises.length ? e.premises : ["", ""]).forEach(addPremise);
    read.premises = () => [...premises.querySelectorAll("input")].map(i => i.value.trim()).filter(Boolean);
    const concl = h("input", { type: "text", id: "f-concl", value: e.conclusion || "" });
    read.conclusion = () => concl.value.trim();
    const fair = h("input", { type: "checkbox", id: "f-fair", checked: !!e.fair });
    read.fair = () => fair.checked;
    const picked = new Set(e.places || []);
    const pickBtn = p => h("button", { type: "button", class: "chip", "aria-pressed": picked.has(p.id) ? "true" : "false", title: p.hint || "", onclick: ev => { const b = ev.currentTarget; if (picked.has(p.id)) { picked.delete(p.id); b.setAttribute("aria-pressed", "false"); } else { picked.add(p.id); b.setAttribute("aria-pressed", "true"); } } }, p.name);
    read.places = () => [...picked];
    const verdicts = h("div", { class: "chips", role: "radiogroup" }, Object.entries(VERDICTS).map(([k, v]) =>
      h("label", { class: "chip radio" }, h("input", { type: "radio", name: "verdict", value: k, checked: e.verdict === k }), v)));
    read.verdict = () => (el.querySelector("input[name=verdict]:checked") || {}).value || "";
    el.append(bookField(),
      h("div", { class: "row" }, text("pages", "Страницы", { ph: "549–556" }), minutesField()),
      h("div", { class: "field" }, h("span", { class: "lbl", text: "Посылки" }), h("div", { class: "hint", text: "Каждая посылка — одно утверждение. Нужна посылка, которую автор не написал? Это скрытая посылка, запишите и её." }), premises,
        h("div", {}, btn("+ посылка", () => addPremise(), "ghost mini"))),
      h("div", { class: "field" }, h("div", { class: "premise" }, h("label", { class: "tag", for: "f-concl", text: "∴" }), concl, h("span"))),
      h("label", { class: "check" }, fair, h("span", {}, "Автор подписался бы под такой формулировкой")),
      h("div", { class: "field" }, h("span", { class: "lbl", text: "Где слабое место" }), h("div", { class: "hint", text: "Наведите на место, чтобы увидеть подсказку." }),
        h("div", { class: "chips" }, PLACES.map(pickBtn), topoi.map(t => pickBtn({ id: "my:" + t.id, name: t.name, hint: t.hint })))),
      text("counter", "Контрпример", { area: true, size: "short", hint: "Случай, где посылки верны, а вывод ложен. Если такого нет, напишите почему." }),
      h("div", { class: "field" }, h("span", { class: "lbl", text: "Вердикт" }), verdicts),
      more("Ещё: ответ автора, моя позиция", [text("reply", "Что ответил бы автор", { area: true, size: "short" }), position("Согласен ли я с выводом, независимо от аргумента?")], e.reply || e.position));
  }
  if (type === "logic") {
    el.append(h("div", { class: "row" }, text("source", "Источник", { ph: "Гетманова, сборник, § 7" }), minutesField()),
      h("div", { class: "row" }, text("solved", "Решено задач", { type: "number", min: "0" }), text("correct", "Из них верно", { type: "number", min: "0" })),
      text("mistakes", "На чём ошибся", { area: true, size: "short" }));
  }
  if (type === "lecture" || type === "article") {
    el.append(h("div", { class: "row" }, text("title", "Название и автор"), text("link", "Ссылка", { type: "url", ph: "https://" })),
      h("div", { class: "row" }, text("pages", type === "lecture" ? "Какие минуты" : "Какие разделы", { ph: type === "lecture" ? "0:00–30:00" : "разделы 1–2" }), minutesField()),
      text("idea", "Главная мысль своими словами", { area: true, size: "short" }),
      more("Ещё поля", [bookField(), position(type === "lecture" ? "Согласен ли я с лектором?" : "Согласен ли я с автором?"),
        text("disagree", "Что проверить или чем возразить", { area: true, size: "short" })], e.position || e.disagree || e.book));
  }
  if (type === "essay") {
    el.append(bookField(),
      h("div", { class: "row" }, text("topic", "Тема", { ph: "Например: Аристотель и Поппер о том, что такое знание" }), minutesField()),
      text("thesis", "Тезис в одном предложении"),
      text("text", "Текст", { area: true, size: "big" }));
  }
  if (type === "review") {
    const weekAgo = Date.now() - 7 * 864e5;
    const week = entries.filter(x => x.createdAt >= weekAgo && x.type !== "review");
    el.append(h("p", { class: "muted", style: "margin:0" }, "Сначала вспомните, что было в записи, потом раскройте."),
      week.length ? h("div", { class: "entries" }, week.map(x => entryCard(x, false, true))) : h("div", { class: "empty" }, "За неделю записей нет."),
      text("remembered", "Что помню без записей", { area: true, size: "short" }),
      text("question", "Вопрос, который остался", { area: true, size: "short" }));
  }
  return { el, read: () => Object.fromEntries(Object.entries(read).map(([k, fn]) => [k, fn()])) };
}


/* ---------- entry card ---------- */
function entryCard(e, actions, hidden) {
  const T = TYPES[e.type] || { label: e.type };
  const fb = fbFor(e);
  const head = h("div", { class: "head" },
    h("span", { class: "ebook", text: e.book ? short(e.book) : (e.title || e.topic || e.source || T.label) }),
    e.type !== "recall" ? h("span", { class: "chip", text: T.label }) : null,
    e.minutes ? h("span", { class: "muted small", text: e.minutes + " мин" }) : null,
    fb ? h("span", { class: "chip" + (fb.changed ? "" : " on"), text: fb.changed ? "изменено после проверки" : "проверено: " + (FB_VERDICT[fb.verdict] || "есть отклик") }) : null,
    h("span", { class: "date", text: shortDate(e.date) }));
  const kv = (k, v) => v ? h("div", { class: "kv" }, h("div", { class: "k", text: k }), h("div", { class: "v", text: v })) : null;
  const body = h("div", { class: "body" });
  const push = (...xs) => body.append(...xs.filter(Boolean));
  const pos = e.position ? POSITIONS[e.position] + (e.why ? ". " + e.why : "") : e.why;
  if (e.type === "recall") push(e.hooked ? h("p", { class: "quote", text: e.hooked }) : null, kv("Пересказ по памяти", e.text), kv("Вопрос", e.questions), kv("Позиция", pos), kv("Страницы", e.pages || e.place), kv("Упустил", e.gaps));
  if (e.type === "argument") {
    if (e.premises && e.premises.length) push(h("ol", { class: "prem" }, e.premises.map(p => h("li", { text: p }))));
    if (e.conclusion) push(h("div", { class: "concl", text: "∴ " + e.conclusion }));
    const places = (e.places || []).map(id => id.startsWith("my:") ? (topoi.find(t => "my:" + t.id === id) || {}).name : (PLACE_BY_ID[id] || {}).name).filter(Boolean);
    push(h("div", { class: "chips" },
      e.verdict ? h("span", { class: "chip on", text: VERDICTS[e.verdict] || e.verdict }) : null,
      e.fair ? h("span", { class: "chip", text: "сформулировано честно" }) : null,
      places.map(p => h("span", { class: "chip", text: p }))));
    push(kv("Контрпример", e.counter), kv("Ответ автора", e.reply), kv("Позиция", pos));
  }
  if (e.type === "logic") push(kv("Источник", e.source), e.solved ? kv("Результат", `${e.correct || 0} из ${e.solved}`) : null, kv("Ошибки", e.mistakes));
  if (e.type === "lecture" || e.type === "article") {
    push(e.title && e.book ? kv("Название", e.title) : null, e.idea ? h("p", { class: "quote", text: e.idea }) : null, kv("Позиция", pos), kv("Проверить или возразить", e.disagree));
    if (safeUrl(e.link)) push(h("a", { href: e.link, target: "_blank", rel: "noopener" }, "Открыть источник"));
  }
  if (e.type === "essay") push(kv("Тема", e.book ? e.topic : null), kv("Тезис", e.thesis), kv("Текст", e.text));
  if (e.type === "review") push(kv("Помню без записей", e.remembered), kv("Остался вопрос", e.question));
  if (fb && fb.text) push(h("div", { class: "fb" }, h("div", { class: "k", text: "Claude · " + shortDate(fb.date) }), h("div", { class: "v", text: fb.text })));

  const card = h("article", { class: "card" }, head);
  if (hidden) {
    body.hidden = true;
    const b = btn("Вспомнил, показать", () => { body.hidden = !body.hidden; b.textContent = body.hidden ? "Вспомнил, показать" : "Скрыть"; }, "ghost mini");
    card.append(b, body);
    return card;
  }
  card.append(body);
  if (!actions) return card;
  const bar = h("div", { class: "btns left card-actions" });
  const reset = () => bar.replaceChildren(btn("Изменить", () => openEditor({ entry: e }), "ghost mini"), btn("Удалить", ask, "ghost mini"));
  const ask = () => bar.replaceChildren(h("span", { class: "muted small" }, "Удалить запись насовсем?"),
    btn("Удалить", () => { entries = entries.filter(x => x.id !== e.id); saveEntries(); render(); }, "mini"), btn("Отмена", reset, "ghost mini"));
  reset();
  card.append(bar);
  return card;
}

/* ---------- конспект: пересказы по частям программы ----------
   Собирает пересказы и ответы из тетради (state.answers[дата][задача][глава]) по частям course.json. */
function collectNotes() {
  const byPart = {};
  for (const [date, tasks] of Object.entries(state.answers || {}))
    for (const [taskId, chs] of Object.entries(tasks || {})) {
      const task = planTasks(date).find(t => t.id === taskId) || {};
      for (const [cid, v] of Object.entries(chs || {})) {
        if (cid === "field" || !v || typeof v !== "object") continue;
        const ch = (task.chapters || []).find(c => c.id === cid) || {};
        const qa = (ch.questions || []).map((q, i) => [q, ((v.q || [])[i] || "").trim()]).filter(([, x]) => x);
        const retell = (v.retell || "").trim(), cite = (v.cite || "").trim(), citePage = (v.citePage || "").trim();
        if (!retell && !qa.length && !cite) continue;
        (byPart[cid] = byPart[cid] || []).push({ date, retell, qa, cite, citePage, task, ch });
      }
    }
  Object.values(byPart).forEach(xs => xs.sort((a, b) => (a.date < b.date ? -1 : 1)));
  return byPart;
}
const partById = id => { const u = unitOfPart(id); return u ? (u.parts || []).find(p => p.id === id) : null; };

/* ---------- повторение глав ----------
   state.recall[id части] = { stage, next, done, draft, log: [{ date, text, grade }] }.
   Первый срок — на следующий день после первого пересказа, дальше 1 → 3 → 7 → 21 → 60 дней.
   «Частично» — повторить завтра, «забыл» — этап сначала. Каждое повторение = 5 минут дня. */
const RECALL_INT = [1, 3, 7, 21, 60];
const RECALL_GRADE = { ok: "помню", part: "частично", miss: "забыл" };
const RECALL_MIN = 5;
// Фактические минуты повторения за день — state.plan[день][RECALL_TASK].min
const RECALL_TASK = "recall";
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const isoAdd = (key, n) => iso(addDays(parse(key), n));
const isFiction = u => !!u && ITEMS.some(i => i.kind === "fiction" && i.title.includes(u.book || u.title));
const firstGap = id => (isFiction(unitOfPart(id)) ? 7 : 1);
const citeQuote = n => h("blockquote", { class: "cite-q" }, h("p", { text: n.cite }), n.citePage ? h("cite", { text: "с. " + n.citePage }) : null);
function recallRec(id) { state.recall = state.recall || {}; return (state.recall[id] = state.recall[id] || { stage: 0, log: [] }); }
// Блок виден сегодня и в прошедших днях без разбора Claude (site/recall.js)
const reviewedDays = () => Object.keys(feedback.days || {}).filter(d => dayReview(d));
const recallOpen = key => recallOpenOn(key, iso(TODAY), reviewedDays());
const recallLogOn = key => Object.entries(state.recall || {}).flatMap(([id, r]) => (r.log || []).filter(l => l.date === key).map(l => ({ id, ...l })));
function recallDue(key, notes) {
  notes = notes || collectNotes();
  const out = [];
  for (const [id, xs] of Object.entries(notes)) {
    const p = partById(id);
    if (!p) continue;
    const r = (state.recall || {})[id] || {};
    if (r.done) continue;
    if ((r.log || []).some(l => l.date === key)) continue;
    const next = r.next || isoAdd(xs[0].date, firstGap(id));
    if (next > key) continue;
    out.push({ id, p, u: unitOfPart(id), xs, r, overdue: diffDays(parse(key), parse(next)) });
  }
  return out.sort((a, b) => b.overdue - a.overdue);
}
function gradeRecall(id, key, grade, text) {
  const r = recallRec(id);
  r.log = r.log || [];
  r.log.push({ date: key, text, grade });
  delete r.draft;
  if (isFiction(unitOfPart(id))) {
    // художественное: одно смысловое повторение; «забыл» — ещё раз через неделю
    if (grade === "miss") r.next = isoAdd(key, 7); else { r.done = true; r.next = null; }
  } else if (grade === "ok") {
    r.stage = (r.stage || 0) + 1;
    if (r.stage >= RECALL_INT.length) { r.done = true; r.next = null; } else r.next = isoAdd(key, RECALL_INT[r.stage]);
  } else if (grade === "part") r.next = isoAdd(key, 1);
  else { r.stage = 0; r.next = isoAdd(key, 1); }
  saveState(); render();
}
function recallPanel(key, open) {
  const notes = collectNotes();
  const due = open ? recallDue(key, notes) : [];
  const logged = recallLogOn(key);
  if (!due.length && !logged.length) return null;
  const cards = due.map(d => {
    const r = recallRec(d.id);
    const fic = isFiction(d.u);
    const area = h("textarea", { id: `rc-${d.id}`, class: "short", placeholder: fic ? "О чём эта часть по смыслу: что она говорит о человеке, природе, совести? Не сюжет — мысль." : "Что помню: главное различение, довод, пример…", value: r.draft || "",
      oninput: e => { recallRec(d.id).draft = e.target.value; saveState(); } });
    const last = d.xs[d.xs.length - 1];
    const answer = h("div", { class: "rc-answer", hidden: true },
      h("div", { class: "eyebrow", text: "Твой пересказ · " + shortDate(last.date) }),
      last.retell ? h("p", { class: "prose", text: last.retell }) : null,
      last.cite ? citeQuote(last) : null,
      last.qa.length ? h("ol", { class: "note-qa" }, last.qa.map(([q, x]) => h("li", {}, h("div", { class: "note-q", text: q }), h("div", { class: "prose", text: x })))) : null);
    const grade = g => () => {
      const text = area.value.trim();
      if (!text) { area.focus(); showNotice("Сначала напиши, что вспомнил, — хотя бы одну фразу. Потом оценка.", "warn"); setTimeout(() => showNotice(""), 3500); return; }
      gradeRecall(d.id, key, g, text);
    };
    return h("article", { class: "rc" },
      h("div", { class: "rc-head" },
        h("h3", {}, h("span", { class: "rc-book", text: (d.u && d.u.book) || "" }), " ", d.p.label),
        h("span", { class: "rc-stage", text: (fic ? "одно повторение, о смысле" : `этап ${ROMAN[d.r.stage || 0]} из V`) + (d.overdue > 0 ? ` · просрочено на ${d.overdue} ${plural(d.overdue, "день", "дня", "дней")}` : "") })),
      d.p.topic ? h("p", { class: "rc-topic", text: d.p.topic }) : null,
      area,
      h("div", { class: "btns" },
        btn("Сверить с пересказом", e => { answer.hidden = !answer.hidden; e.currentTarget.textContent = answer.hidden ? "Сверить с пересказом" : "Скрыть пересказ"; }, "ghost mini"),
        h("span", { class: "rc-grades" }, btn("Помню", grade("ok"), "mini"), btn("Частично", grade("part"), "mini"), btn("Забыл", grade("miss"), "mini"))),
      answer);
  });
  const doneRows = logged.map(l => {
    const p = partById(l.id), u = unitOfPart(l.id), r = (state.recall || {})[l.id] || {};
    return h("li", { class: "rc-done" },
      h("span", { class: "rc-mark " + l.grade }),
      h("span", {}, `${(u && u.book) || ""} ${p ? p.label : l.id}`),
      h("span", { class: "muted small", text: RECALL_GRADE[l.grade] + (r.done ? " · выучено" : r.next ? " · снова " + shortDate(r.next) : "") }));
  });
  const minInput = h("input", { type: "number", min: "0", class: "min-in", id: "min-recall", "aria-label": "Минут на повторение фактически",
    placeholder: String((due.length + logged.length) * RECALL_MIN), value: taskState(key, RECALL_TASK).min || "",
    onchange: e => { taskRec(key, RECALL_TASK).min = Number(e.target.value) || 0; saveState(); render(); } });
  return h("section", { class: "panel recall" },
    h("div", { class: "panel-head" }, h("h2", { text: "Повторение" }),
      h("label", { class: "muted small rc-min" }, "минут фактически ", minInput),
      due.length ? h("span", { class: "muted small", text: `${due.length} ${plural(due.length, "глава", "главы", "глав")} · ≈ ${due.length * RECALL_MIN} мин` }) : h("span", { class: "muted small", text: "на сегодня всё" })),
    due.length ? h("p", { class: "muted" }, "Сначала вспомни сам — без книги и без конспекта. Потом сверь с пересказом и честно оцени. Входит в план дня.") : null,
    cards,
    doneRows.length ? h("ul", { class: "rc-list" }, doneRows) : null);
}

/* ---------- нить вопросов ----------
   state.questions = [{ id, text, book (ключ книги), part, date, status: "open"|"closed", answer, closed }]. */
function addQuestion(text, book, part) {
  state.questions = state.questions || [];
  state.questions.push({ id: newId("q"), text, book: book || "", part: part || "", date: iso(TODAY), status: "open" });
  saveState(); render();
}
function questionItem(q, showBook) {
  const b = bookList().find(x => x.key === q.book);
  const p = q.part ? partById(q.part) : null;
  const meta = [showBook && b ? b.label : "", p ? p.label : "", shortDate(q.date), q.status === "closed" && q.closed ? "закрыт " + shortDate(q.closed) : ""].filter(Boolean).join(" · ");
  const box = h("div", { class: "qn-close", hidden: true });
  const ans = h("textarea", { class: "short", placeholder: "Ответ своими словами: что нашёл и где" });
  box.append(ans, h("div", { class: "btns" }, btn("Закрыть вопрос", () => {
    if (!ans.value.trim()) { ans.focus(); return; }
    q.status = "closed"; q.answer = ans.value.trim(); q.closed = iso(TODAY); saveState(); render();
  }, "primary mini")));
  return h("li", { class: "qn " + q.status },
    h("p", { class: "qn-text", text: q.text }),
    h("div", { class: "qn-meta", text: meta }),
    q.status === "closed" && q.answer ? h("p", { class: "qn-answer prose", text: q.answer }) : null,
    q.status === "open" ? h("div", { class: "btns" },
      btn("Нашёл ответ", () => { box.hidden = !box.hidden; if (!box.hidden) ans.focus(); }, "ghost mini"),
      btn("Удалить", () => { state.questions = state.questions.filter(x => x.id !== q.id); saveState(); render(); }, "ghost mini")) : null,
    box);
}
function questionForm(defBook, unit) {
  const text = h("textarea", { class: "short", id: "qn-new", placeholder: "Вопрос к книге: что непонятно, с чем не согласен, что проверить" });
  const list = bookList();
  const bookSel = defBook ? null : h("select", { "aria-label": "Книга" }, list.map(b => h("option", { value: b.key, selected: b.key === curBookKey() }, b.label)));
  const partSel = unit ? h("select", { "aria-label": "Глава" }, h("option", { value: "" }, "без главы"), (unit.parts || []).map(p => h("option", { value: p.id }, p.label))) : null;
  return h("form", { class: "qn-form", onsubmit: e => { e.preventDefault(); if (!text.value.trim()) { text.focus(); return; } addQuestion(text.value.trim(), defBook || bookSel.value, partSel ? partSel.value : ""); } },
    text, h("div", { class: "btns" }, bookSel, partSel, h("button", { class: "btn primary mini", type: "submit" }, "Добавить вопрос")));
}
function threadPanel() {
  const open = (state.questions || []).filter(q => q.status === "open");
  return h("section", { class: "panel" },
    h("div", { class: "panel-head" }, h("h2", { text: "Нить вопросов" }), h("span", { class: "muted small", text: open.length ? `открыто ${open.length}` : "открытых нет" })),
    open.length ? h("ul", { class: "qn-list" }, open.slice(0, 5).map(q => questionItem(q, true))) : null,
    open.length > 5 ? h("a", { href: "#book", class: "small", onclick: () => { bookTab = "questions"; } }, `ещё ${open.length - 5} — во вкладке «Книга»`) : null,
    h("details", { class: "more" }, h("summary", {}, "Новый вопрос"), questionForm(null, null)));
}

/* ---------- книга: конспект, вопросы, позиция, записи ---------- */
let bookSel = null, bookTab = "notes", bookQ = "";
const openMonths = new Set();
function bookList() {
  const list = (COURSE.units || []).map(u => ({ key: u.id, title: u.title, label: u.book || u.title, unit: u, has: t => !!t && t.includes(u.book || u.title) }));
  const extra = new Set();
  for (const e of entries) if (e.book && !list.some(b => b.has(e.book))) extra.add(e.book);
  for (const t of extra) list.push({ key: "t:" + t, title: t, label: short(t), unit: null, has: x => x === t });
  if (entries.some(e => !e.book)) list.push({ key: "other", title: "Лекции, статьи и прочее", label: "Лекции и статьи", unit: null, has: x => !x });
  return list;
}
function curBookKey() {
  const list = bookList();
  if (bookSel && list.some(b => b.key === bookSel)) return bookSel;
  const main = BY_ID[state.current.main];
  const b = main && list.find(x => x.has(main.title));
  return (b || list[0] || {}).key;
}
const myLines = text => [...(text || "").matchAll(/(?:^|\n)\s*Я\s*:\s*([\s\S]*?)(?=\n\s*\n|\n\s*Я\s*:|$)/g)].map(m => m[1].trim()).filter(Boolean);

function notesSection(u, notes) {
  const done = doneParts();
  const out = [];
  let gap = [];
  const flushGap = () => {
    if (!gap.length) return;
    const allDone = gap.every(p => done.has(p.id));
    out.push(h("div", { class: "note-gap" },
      h("span", { class: "note-gap-labels", text: gap.map(p => p.label).join(" · ") }),
      h("span", { class: "note-none", text: allDone ? "пройдено до тетради, пересказов нет" : "ещё не пересказано" })));
    gap = [];
  };
  for (const p of u.parts || []) {
    const xs = notes[p.id] || [];
    if (!xs.length) { gap.push(p); continue; }
    flushGap();
    const r = (state.recall || {})[p.id] || {};
    const due = r.next || isoAdd(xs[0].date, firstGap(p.id)), late = due < iso(TODAY);
    const when = (late ? "просрочено с " : "") + shortDate(due);
    const recallInfo = r.done ? "выучено" : (r.log || []).length ? `повторений ${r.log.length} · снова ${when}` : "повторение " + (late ? when : shortDate(due));
    out.push(h("article", { class: "note" },
      h("div", { class: "note-head" },
        h("h3", { text: p.label }),
        p.topic ? h("span", { class: "note-topic", text: p.topic }) : null,
        h("span", { class: "note-mark" + (done.has(p.id) ? " d" : ""), title: recallInfo })),
      h("div", { class: "note-recall", text: recallInfo }),
      xs.map(n => h("div", { class: "note-body" },
        h("div", { class: "note-date", text: longDate(parse(n.date)) }),
        n.retell ? h("p", { class: "prose note-retell", text: n.retell }) : null,
        n.cite ? citeQuote(n) : null,
        n.qa.length ? h("ol", { class: "note-qa" }, n.qa.map(([q, x]) => h("li", {}, h("div", { class: "note-q", text: q }), h("div", { class: "prose", text: x })))) : null,
        n.task && n.task.id && n.ch && n.ch.id ? h("div", { class: "btns" }, btn("Дописать рукописью", () => openManuscript(n.date, n.task, n.ch), "ghost mini")) : null))));
  }
  flushGap();
  return out.length ? h("div", { class: "notes" }, out) : h("div", { class: "empty" }, "Пересказов по этой книге пока нет.");
}
function positionSection(b, notes) {
  const pos = (state.positions || {})[b.key] || {};
  const rec = () => { state.positions = state.positions || {}; return (state.positions[b.key] = state.positions[b.key] || {}); };
  const mine = [];
  for (const p of (b.unit && b.unit.parts) || [])
    for (const n of notes[p.id] || []) {
      myLines(n.retell).forEach(t => mine.push([p.label, t]));
      n.qa.forEach(([, x]) => myLines(x).forEach(t => mine.push([p.label, t])));
    }
  const field = (k, label, hint) => h("div", { class: "field" },
    h("label", { for: `pos-${k}`, text: label }),
    h("textarea", { id: `pos-${k}`, placeholder: hint, value: pos[k] || "", oninput: e => { rec()[k] = e.target.value; rec().edited = iso(TODAY); saveState(); } }));
  return h("div", { class: "stack", style: "gap:40px" },
    h("section", { class: "panel" },
      h("div", { class: "panel-head" }, h("h2", { text: "Мои «Я:» по главам" }), h("span", { class: "muted small", text: mine.length ? `${mine.length}` : "" })),
      mine.length ? h("ul", { class: "mine" }, mine.map(([l, t]) => h("li", {}, h("span", { class: "mine-ch", text: l }), h("p", { class: "prose", text: t }))))
        : h("p", { class: "muted" }, "Здесь соберутся твои мысли из пересказов: пиши их в тетради с новой строки, начиная с «Я:»."),
    ),
    h("section", { class: "panel" },
      h("div", { class: "panel-head" }, h("h2", { text: "Позиция" }), h("span", { class: "save-mark muted small", role: "status" })),
      field("agree", "С чем согласен", "Какие тезисы книги принимаешь и почему"),
      field("dispute", "С чем спорю", "Что считаешь неверным, где довод слабый, твой контрпример"),
      field("verdict", "Итог в одной фразе", "Что эта книга изменила в том, как ты думаешь")));
}
function entriesSection(b) {
  const list = h("div", { class: "entries" });
  const fill = () => {
    const q = bookQ.toLowerCase();
    const shown = entries.filter(e => b.has(e.book)).sort((x, y) => y.createdAt - x.createdAt).filter(e => !q || JSON.stringify(e).toLowerCase().includes(q));
    list.replaceChildren(...(shown.length ? shown.map(e => entryCard(e, true)) : [h("div", { class: "empty" }, q ? "Ничего не нашлось." : "Записей по этой книге нет.")]));
  };
  fill();
  return h("div", { class: "stack", style: "gap:28px" },
    h("div", { class: "toolbar" },
      h("input", { id: "b-q", type: "search", placeholder: "Поиск по записям", value: bookQ, oninput: e => { bookQ = e.target.value; fill(); } }),
      btn("+ Запись", () => openEditor(b.unit ? { book: bookTitle(b.unit.book) } : b.key.startsWith("t:") ? { book: b.title } : {}), "primary")),
    list);
}
function viewBook() {
  const list = bookList();
  if (!list.length) return h("div", { class: "stack" }, h("div", { class: "empty" }, "Книг пока нет."));
  const key = curBookKey(), b = list.find(x => x.key === key) || list[0];
  const notes = collectNotes();
  const qs = (state.questions || []).filter(q => q.book === b.key);
  const nNotes = b.unit ? (b.unit.parts || []).filter(p => (notes[p.id] || []).length).length : 0;
  const nEntries = entries.filter(e => b.has(e.book)).length;
  const tabs = [b.unit ? ["notes", `Конспект · ${nNotes}`] : null, ["questions", `Вопросы · ${qs.filter(q => q.status === "open").length}`], b.unit ? ["position", "Позиция"] : null, ["entries", `Записи · ${nEntries}`]].filter(Boolean);
  const tab = tabs.some(([k]) => k === bookTab) ? bookTab : tabs[0][0];
  let body;
  if (tab === "notes") body = notesSection(b.unit, notes);
  else if (tab === "position") body = positionSection(b, notes);
  else if (tab === "entries") body = entriesSection(b);
  else {
    const open = qs.filter(q => q.status === "open"), closed = qs.filter(q => q.status === "closed").sort((x, y) => (x.closed < y.closed ? 1 : -1));
    body = h("div", { class: "stack", style: "gap:40px" },
      questionForm(b.key, b.unit),
      open.length ? h("ul", { class: "qn-list" }, open.map(q => questionItem(q))) : h("p", { class: "muted" }, "Открытых вопросов нет."),
      closed.length ? h("section", { class: "panel" }, h("div", { class: "panel-head" }, h("h2", { text: "Летопись ответов" }), h("span", { class: "muted small", text: `${closed.length}` })),
        h("ul", { class: "qn-list" }, closed.map(q => questionItem(q)))) : null);
  }
  return h("div", { class: "stack" },
    list.length > 1 ? h("div", { class: "chips" }, list.map(x => h("button", { type: "button", class: "chip", "aria-pressed": String(x.key === b.key), onclick: () => { bookSel = x.key; render(); } }, x.label))) : null,
    h("div", { class: "page-head" },
      h("div", { class: "eyebrow", text: b.unit ? "Книга курса" : "Записи" }),
      h("h2", { class: "big book-h", text: b.title }),
      b.unit && b.unit.goal ? h("p", { class: "focus", text: b.unit.goal }) : null,
      b.unit ? pathLine(b.unit) : null),
    segmented(tabs, tab, k => { bookTab = k; render(); }, "Раздел книги"),
    body);
}

/* ---------- опыт и звания ----------
   Опыт начисляет и снимает только Claude в /den: feedback.json → days[дата].xp = [{ amount, reason }].
   Сайт суммирует по датам (не ниже нуля), по сумме выводит ступень: 4 алхимические стадии × 3 звания × 2 звезды
   и тайное тринадцатое. Опыт можно потерять — тогда сгорает звезда, а за ней и звание.
   state.rankSeen — последняя показанная ступень: при расхождении сайт проводит посвящение или лишение. */
const STAGES = [
  { name: "Меланозис", ru: "почернение", color: "#8E8476", fill: "#14110F",
    lore: "Материя распадается, прежде чем очиститься. Здесь учатся видеть своё незнание." },
  { name: "Леукозис", ru: "побеление", color: "#EDE3D1", fill: "#1A1714",
    lore: "Из тьмы проступает ясность. Здесь учатся записывать и толковать." },
  { name: "Ксантозис", ru: "пожелтение", color: "#B8954A", fill: "#1A150D",
    lore: "Рассвет мысли. Здесь учатся спорить и созерцать." },
  { name: "Иозис", ru: "покраснение", color: "#E0464C", fill: "#1C0E0F",
    lore: "Делание завершается. Здесь знание становится тобой." },
];
const RANKS = [
  { name: "Амиет", ru: "непосвящённый", lore: "Ты стоишь у врат. Книга ещё закрыта, но ты уже пришёл.", art: "Гюстав Доре, «Ад», песнь III" },
  { name: "Мист", ru: "закрывший глаза", lore: "Мисты закрывали глаза перед таинством. Ты пересказываешь, не глядя в книгу.", art: "Франсиско Гойя, «Сон разума рождает чудовищ»" },
  { name: "Анагност", ru: "чтец", lore: "Ты читаешь медленно, слово за словом, и слышишь, как текст звучит.", art: "Рембрандт, «Философ в размышлении»" },
  { name: "Грамматевс", ru: "писец", lore: "Слова улетают, написанное остаётся. Твои пересказы становятся летописью.", art: "Жан Тавернье, «Жан Миело за работой»" },
  { name: "Экзегет", ru: "толкователь", lore: "Ты видишь в тексте больше, чем в нём сказано прямо.", art: "Альбрехт Дюрер, «Эразм Роттердамский»" },
  { name: "Эленкт", ru: "опровергающий", lore: "Оружие Сократа — эленхос: найти место, где довод ломается.", art: "Пауль Понтиус по Рубенсу, «Сократ» (Wellcome Collection, CC BY 4.0)" },
  { name: "Диалектик", ru: "ведущий спор", lore: "Ты держишь в уме тезис и возражение и не спешишь выбрать.", art: "Рафаэль, «Афинская школа», Платон и Аристотель" },
  { name: "Теор", ru: "созерцатель", lore: "Теоры ходили смотреть на священные игры. Ты видишь идеи издалека и целиком.", art: "Каспар Давид Фридрих, «Монах у моря»" },
  { name: "Эпопт", ru: "узревший", lore: "Высшая ступень Элевсина: тот, кто увидел своими глазами.", art: "Гравюра Фламмариона, 1888" },
  { name: "Иерофант", ru: "являющий сокрытое", lore: "Ты можешь показать другому то, что понял сам.", art: "Уильям Блейк, «Ветхий днями»" },
  { name: "Логиос", ru: "сведущий в логосе", lore: "Слово и мысль у тебя стали одним.", art: "Рембрандт, «Учёный в кабинете („Фауст“)»" },
  { name: "Софос", ru: "мудрый", lore: "Немногие доходят сюда. Ещё меньше остаются.", art: "Альбрехт Дюрер, «Святой Иероним в келье»" },
];
const SECRET = { name: "Лифос", ru: "Камень", lore: "Делание завершено. Камень философов — не вещь, а тот, кто его искал.", art: "Михаэль Майер, «Убегающая Аталанта», эмблема XXI" };
// Порог опыта для ступени k (k = 0…23: звание k>>1, звезда k&1); тайное — 80 000. Около трёх лет честной работы до Софоса.
const XP_STEPS = [0, 440, 1320, 2530, 4020, 5740, 7680, 9830, 12170, 14700, 17400, 20260, 23290, 26470, 29800, 33280, 36900, 40660, 44560, 48580, 52740, 57020, 61430, 65950];
const XP_SECRET = 80000;
const xpLines = () => Object.entries(feedback.days || {}).filter(([, d]) => Array.isArray(d.xp) && d.xp.length).sort(([a], [b]) => (a < b ? -1 : 1));
function xpTotal() {
  let t = 0;
  for (const [, d] of xpLines()) t = Math.max(0, t + d.xp.reduce((s, x) => s + (Number(x.amount) || 0), 0));
  return t;
}
const daySum = d => d.xp.reduce((s, x) => s + (Number(x.amount) || 0), 0);
function stepOf(xp) {
  if (xp >= XP_SECRET) return 24;
  let k = 0;
  for (let i = 0; i < XP_STEPS.length; i++) if (xp >= XP_STEPS[i]) k = i;
  return k;
}
function stepInfo(k) {
  if (k >= 24) return { k, secret: true, rank: SECRET, idx: 12, stage: STAGES[3], stageIdx: 3, stars: 0, img: "img/rank/r13.jpg" };
  const idx = k >> 1, stageIdx = Math.floor(idx / 3);
  return { k, idx, rank: RANKS[idx], stage: STAGES[stageIdx], stageIdx, stars: (k & 1) + 1, img: `img/rank/r${pad(idx + 1)}.jpg` };
}
const starsText = n => "✦".repeat(n);
function sealEl(info, size, dim) {
  return h("span", { class: "seal" + (dim ? " dim" : ""), style: `--ring:${info.stage.color};--fill:${info.stage.fill};--sz:${size}px` },
    h("img", { src: info.img, alt: "" }));
}

function renderRank() {
  const box = document.getElementById("rank-box");
  if (!box) return;
  const xp = xpTotal(), k = stepOf(xp), info = stepInfo(k);
  const next = k >= 24 ? null : (k === 23 ? XP_SECRET : XP_STEPS[k + 1]);
  const from = k >= 24 ? XP_SECRET : XP_STEPS[k];
  const last = xpLines().slice(-1)[0];
  const pct = next ? Math.max(2, Math.min(100, ((xp - from) / (next - from)) * 100)) : 100;
  box.replaceChildren(
    sealEl(info, 64),
    h("span", { class: "rk-text" },
      h("span", { class: "rk-name" }, info.rank.name, info.stars ? h("span", { class: "rk-stars", style: `color:${info.stage.color}`, text: " " + starsText(info.stars) }) : null),
      h("span", { class: "rk-stage", text: `${info.stage.name} · ${info.rank.ru}` }),
      h("span", { class: "rk-bar", role: "img", "aria-label": `${xp} опыта` }, h("i", { style: `width:${pct.toFixed(0)}%;background:${info.stage.color}` })),
      h("span", { class: "rk-xp num" }, `${xp.toLocaleString("ru-RU")}` + (next ? ` из ${next.toLocaleString("ru-RU")}` : ""),
        last ? h("span", { class: daySum(last[1]) < 0 ? "neg" : "pos", text: ` · ${daySum(last[1]) >= 0 ? "+" : "−"}${Math.abs(daySum(last[1]))} за ${shortDate(last[0])}` }) : null)));
  box.title = "Звания и опыт";
  maybeCeremony(k);
}

/* Посвящение и лишение: полноэкранная сцена при смене ступени. */
let ceremonyOpen = false;
function maybeCeremony(k) {
  if (ceremonyOpen || !online || viewing()) return;
  if (document.querySelector("#modal-root > *")) return;
  const seen = state.rankSeen;
  if (seen === k) return;
  const up = seen == null || k > seen;
  const prev = seen == null ? null : stepInfo(seen), info = stepInfo(k);
  const newRank = seen == null || !prev || prev.idx !== info.idx;
  ceremonyOpen = true;
  const root = document.getElementById("modal-root");
  const close = () => { root.replaceChildren(); document.body.style.overflow = ""; ceremonyOpen = false; state.rankSeen = k; saveState(); document.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape" || e.key === "Enter") close(); };
  document.addEventListener("keydown", onKey);
  const title = seen == null ? "Посвящение" : up ? (newRank ? "Посвящение" : "Новая звезда") : (newRank ? "Лишение звания" : "Звезда угасла");
  const formula = seen == null ? "Врата открыты. Путь начинается с непосвящённого."
    : up ? (newRank ? info.rank.lore : `${info.rank.name}: вторая звезда зажжена.`)
    : (newRank ? `Опыт сгорел. Ты снова ${info.rank.name}. Звание возвращают делом.` : `Одна звезда погасла. ${info.rank.name} остаётся, но путь назад открыт.`);
  root.replaceChildren(h("div", { class: "rite" + (up ? "" : " down"), role: "dialog", "aria-modal": "true", "aria-labelledby": "rite-t", style: `--ring:${info.stage.color}` },
    h("div", { class: "rite-box" },
      h("div", { class: "rite-stage", text: `${info.stage.name} · ${info.stage.ru}` }),
      sealEl(info, 220, !up),
      h("div", { class: "eyebrow", id: "rite-t", text: title }),
      h("h2", { class: "rite-name" }, info.rank.name, info.stars ? h("span", { class: "rite-stars", text: " " + starsText(info.stars) }) : null),
      h("div", { class: "rite-ru", text: info.rank.ru }),
      h("p", { class: "rite-lore", text: formula }),
      newRank && up && seen != null ? h("p", { class: "rite-stage-lore", text: info.stage.lore }) : null,
      btn(up ? "Принимаю" : "Принимаю и возвращаюсь к делу", close, "primary"),
      h("div", { class: "rite-art", text: info.rank.art }))));
  document.body.style.overflow = "hidden";
}

/* Свиток опыта за день — в разборе полётов. */
function xpScroll(key) {
  const d = dayFb(key);
  if (!Array.isArray(d.xp) || !d.xp.length) return null;
  const sum = daySum(d);
  return h("div", { class: "xp-scroll" },
    h("div", { class: "xp-head" }, h("span", { class: "eyebrow", text: "Опыт за день" }), h("b", { class: "xp-sum " + (sum < 0 ? "neg" : "pos"), text: (sum >= 0 ? "+" : "−") + Math.abs(sum) })),
    h("ul", { class: "xp-list" }, d.xp.map(x => h("li", {},
      h("span", { class: "xp-amt " + ((Number(x.amount) || 0) < 0 ? "neg" : "pos"), text: ((Number(x.amount) || 0) >= 0 ? "+" : "−") + Math.abs(Number(x.amount) || 0) }),
      h("span", { text: x.reason || "" })))));
}

/* Страница званий: лестница сверху вниз (вершина наверху) и журнал опыта. */
function viewRank() {
  const xp = xpTotal(), k = stepOf(xp), info = stepInfo(k);
  const rows = [];
  rows.push(h("section", { class: "lad-stage secret" + (k >= 24 ? " got" : "") },
    h("div", { class: "lad-rank" + (k >= 24 ? " cur" : " locked") },
      k >= 24 ? sealEl(stepInfo(24), 96) : h("span", { class: "seal locked-seal", style: "--sz:96px" }, h("span", { text: "?" })),
      h("div", { class: "lad-text" },
        h("h3", { text: k >= 24 ? SECRET.name : "Тайное звание" }),
        h("div", { class: "lad-ru", text: k >= 24 ? SECRET.ru : "откроется тому, кто дойдёт" }),
        k >= 24 ? h("p", { class: "lad-lore", text: SECRET.lore }) : null),
      h("div", { class: "lad-xp num", text: XP_SECRET.toLocaleString("ru-RU") }))));
  for (let s = 3; s >= 0; s--) {
    const st = STAGES[s];
    const ranks = [];
    for (let r = s * 3 + 2; r >= s * 3; r--) {
      const base = r * 2, got = k >= base, cur = k >> 1 === r && k < 24;
      const ri = stepInfo(base);
      ranks.push(h("div", { class: "lad-rank" + (cur ? " cur" : got ? " got" : " locked") },
        sealEl(ri, cur ? 96 : 72, !got),
        h("div", { class: "lad-text" },
          h("h3", {}, RANKS[r].name, h("span", { class: "lad-stars" }, [0, 1].map(i => h("span", { class: k >= base + i ? "on" : "", style: `--c:${st.color}`, text: "✦" })))),
          h("div", { class: "lad-ru", text: RANKS[r].ru }),
          got ? h("p", { class: "lad-lore", text: RANKS[r].lore }) : null),
        h("div", { class: "lad-xp num", text: `${XP_STEPS[base].toLocaleString("ru-RU")} · ${XP_STEPS[base + 1].toLocaleString("ru-RU")}` })));
    }
    rows.push(h("section", { class: "lad-stage", style: `--c:${st.color}` },
      h("div", { class: "lad-stage-head" }, h("h2", { text: st.name }), h("span", { class: "lad-stage-ru", text: st.ru })),
      h("p", { class: "lad-stage-lore", text: st.lore }),
      ranks));
  }
  const journal = xpLines().slice().reverse();
  return h("div", { class: "stack" },
    h("div", { class: "page-head" }, h("h2", { class: "big", text: "Звания" }),
      h("p", { class: "muted" }, "Великое делание в четыре стадии: двенадцать званий по две звезды и тайное тринадцатое. Опыт начисляет и снимает Claude в разборе дня. Его можно потерять — сначала гаснет звезда, потом звание.")),
    h("section", { class: "panel framed rank-now", style: `--ring:${info.stage.color}` },
      sealEl(info, 150),
      h("div", { class: "rank-now-text" },
        h("div", { class: "eyebrow", text: `${info.stage.name} · ${info.stage.ru}` }),
        h("h2", { class: "big" }, info.rank.name, info.stars ? h("span", { class: "rk-stars", style: `color:${info.stage.color}`, text: " " + starsText(info.stars) }) : null),
        h("p", { class: "muted", text: info.rank.ru }),
        h("p", { class: "num", text: `${xp.toLocaleString("ru-RU")} опыта` + (k < 24 ? ` · до следующей ступени ${((k === 23 ? XP_SECRET : XP_STEPS[k + 1]) - xp).toLocaleString("ru-RU")}` : "") }))),
    h("div", { class: "ladder-g" }, rows),
    h("section", { class: "panel" },
      h("div", { class: "panel-head" }, h("h2", { text: "Журнал опыта" }), h("span", { class: "muted small", text: journal.length ? `${journal.length} ${plural(journal.length, "день", "дня", "дней")}` : "" })),
      journal.length ? h("div", { class: "xp-journal" }, journal.map(([key, d]) => h("details", { class: "xp-day" },
        h("summary", {}, h("span", { text: longDate(parse(key)) }), h("b", { class: daySum(d) < 0 ? "neg" : "pos", text: (daySum(d) >= 0 ? "+" : "−") + Math.abs(daySum(d)) })),
        xpScroll(key))))
        : h("p", { class: "muted" }, "Опыта пока нет. Он появится после первого разбора дня командой /den.")));
}

/* ---------- летопись года ---------- */
function yearChronicle() {
  const todayKey = iso(TODAY);
  let active = 0;
  const rows = PLAN.map(m => {
    const [y, mo] = m.id.split("-").map(Number);
    const n = new Date(y, mo, 0).getDate();
    const cells = [];
    for (let d = 1; d <= n; d++) {
      const key = `${m.id}-${pad(d)}`;
      const on = key <= todayKey && dayActive(key);
      if (on) active++;
      cells.push(h("i", { class: (on ? "a" : key > todayKey ? "f" : "") + (key === todayKey ? " t" : ""), title: shortDate(key) }));
    }
    return h("div", { class: "yr-row" }, h("span", { class: "yr-m", text: MONTHS_RU[mo - 1].slice(0, 3) }), h("span", { class: "yr-days" }, cells));
  });
  const booksDone = ITEMS.filter(i => statusOf(i.id) === "done").length;
  const stat = (n, l) => h("div", { class: "yr-stat" }, h("b", { text: String(n) }), h("span", { text: l }));
  return h("section", { class: "panel yr" },
    h("div", { class: "panel-head" }, h("h2", { text: "Летопись года" })),
    h("div", { class: "yr-stats" },
      stat(active, plural(active, "день чтения", "дня чтения", "дней чтения")),
      stat(doneParts().size, "частей программы"),
      stat(Object.keys(collectNotes()).length, "пересказов"),
      stat(booksDone, `из ${ITEMS.length} книг`)),
    h("div", { class: "yr-grid" }, rows));
}

/* ---------- plan ---------- */
function viewPlan() {
  const nowId = iso(TODAY).slice(0, 7);
  const cycle = { todo: "reading", reading: "done", done: "todo" };
  const label = { todo: "Не начато", reading: "Читаю", done: "Прочитано" };
  const countFor = title => entries.filter(x => x.book === title).length;
  // Развёрнуты текущий и следующий месяц, остальные — строкой с итогом
  const nextId = iso(new Date(TODAY.getFullYear(), TODAY.getMonth() + 1, 1)).slice(0, 7);
  const isOpen = id => id === nowId || id === nextId || openMonths.has(id);
  const toggle = id => { if (openMonths.has(id)) openMonths.delete(id); else openMonths.add(id); render(); };
  return h("div", { class: "stack" },
    h("div", { class: "page-head" }, h("h2", { class: "big", text: "Год" }),
      h("p", { class: "muted" }, "Год чтения, по месяцам. Ромб — статус книги. Порядок не священен: если книга не идёт, возьми другую и сделай её текущей.")),
    yearChronicle(),
    h("div", { class: "months" }, PLAN.map(m => !isOpen(m.id) ? h("section", { class: "panel month shut" + (m.id < nowId ? " past" : "") },
      h("button", { type: "button", class: "month-row", onclick: () => toggle(m.id), "aria-expanded": "false" },
        h("h3", { class: "cap", text: monthName(m.id) }),
        h("span", { class: "muted small", text: `${m.items.filter(it => statusOf(it.id) === "done").length} из ${m.items.length} прочитано` + (m.items.some(it => statusOf(it.id) === "reading") ? " · есть начатые" : "") }),
        h("span", { class: "month-gems", "aria-hidden": "true" }, m.items.map(it => h("i", { class: statusOf(it.id) })))))
      : h("section", { class: "panel month" + (m.id === nowId ? " now" : "") },
      h("div", { class: "panel-head" }, h("h3", { class: "cap", text: monthName(m.id) }),
        m.id === nowId ? h("span", { class: "chip on", text: "сейчас" }) : openMonths.has(m.id) ? btn("свернуть", () => toggle(m.id), "ghost mini") : null),
      m.items.map(it => {
        const s = statusOf(it.id);
        const n = countFor(it.title);
        const isCur = state.current[it.kind] === it.id;
        const extra = [it.note ? h("p", { text: it.note }) : null, it.pair ? h("p", {}, h("b", {}, "Кто возражает: "), it.pair) : null, it.intro ? h("p", {}, h("b", {}, "Что прочитать до: "), it.intro) : null].filter(Boolean);
        return h("div", { class: "item" },
          h("button", { class: "status", "data-s": s, title: label[s], "aria-label": `${label[s]}. Изменить статус`, onclick: () => { state.items[it.id] = cycle[s]; saveState(); render(); } }, s === "done" ? "✓" : ""),
          h("div", { style: "min-width:0" },
            h("div", { class: "title", text: it.title }),
            h("div", { class: "meta muted small" }, [it.kind === "fiction" ? "художественная" : "философия", it.size, n ? `записей: ${n}` : ""].filter(Boolean).join(" · ")),
            it.why ? h("div", { class: "why", text: it.why }) : null,
            extra.length ? h("details", { class: "more" }, h("summary", {}, "подробнее"), h("div", { class: "why" }, extra)) : null,
            h("div", { class: "btns left" },
              isCur ? h("span", { class: "chip on", text: "читаю сейчас" }) : btn("читать сейчас", () => { state.current[it.kind] = it.id; if (statusOf(it.id) === "todo") state.items[it.id] = "reading"; saveState(); location.hash = "today"; }, "ghost mini"),
              btn("+ запись", () => openEditor({ type: "recall", book: it.title }), "ghost mini"),
              n ? btn("записи", () => { bookSel = (bookList().find(b => b.has(it.title)) || {}).key || null; bookTab = "entries"; location.hash = "book"; }, "ghost mini") : null)));
      })))));
}

/* ---------- materials ---------- */
function segmented(items, current, onPick, label) {
  return h("div", { class: "seg", role: "group", "aria-label": label },
    items.map(([k, l]) => h("button", { type: "button", "aria-pressed": String(k === current), onclick: () => onPick(k) }, l)));
}

function materialCard(m) {
  const done = entries.some(e => e.materialId === m.id);
  const url = safeUrl(m.url);
  const by = [m.author, m.src].filter(Boolean).join(" · ");
  return h("article", { class: "panel mat" },
    h("div", { class: "chips" },
      h("span", { class: "chip", text: m.genre || (m.kind === "lecture" ? "лекция" : "статья") }),
      m.lang === "en" ? h("span", { class: "chip", text: "англ." }) : null,
      m.own ? h("span", { class: "chip", text: "моё" }) : null,
      done ? h("span", { class: "chip on", text: "есть запись" }) : null),
    h("h3", {}, url ? h("a", { href: url, target: "_blank", rel: "noopener" }, m.title) : m.title),
    by ? h("div", { class: "muted small", text: by }) : null,
    m.about ? h("p", { class: "why", text: m.about }) : null,
    m.note ? h("div", { class: "muted small", text: "Где искать: " + m.note }) : null,
    m.for ? h("div", { class: "muted small", text: "К книге: " + m.for }) : null,
    h("div", { class: "btns left" },
      url ? h("a", { class: "btn mini", href: url, target: "_blank", rel: "noopener" }, m.kind === "lecture" ? "Смотреть" : "Читать") : (m.search ? h("span", { class: "small" }, searchLinks(m.search)) : null),
      btn(done ? "Ещё запись" : "Записать", () => openEditor({ type: m.kind, material: m }), "ghost mini"),
      m.own ? btn("Убрать", () => { myMaterials = myMaterials.filter(x => x.id !== m.id); saveMyMaterials(); render(); }, "ghost mini") : null));
}

function viewMaterials() {
  const months = PLAN.map(m => m.id);
  if (!materialsMonth) materialsMonth = months.includes(iso(TODAY).slice(0, 7)) ? iso(TODAY).slice(0, 7) : months[0];
  if (!materialsTheme && THEMES.length) materialsTheme = THEMES[0].id;
  const tabs = segmented([["plan", "К книгам"], ["themes", "Темы"]], materialsTab, k => { materialsTab = k; render(); }, "Раздел материалов");
  const head = h("div", { class: "page-head row-between" },
    h("div", {}, h("h2", { class: "big", text: "Материалы" }), h("p", { class: "muted" }, "Лекции и статьи. Хороший способ разогреться: послушать лекцию проще, чем начать книгу.")), tabs);

  if (materialsTab === "themes") {
    const theme = THEMES.find(t => t.id === materialsTheme) || THEMES[0];
    if (!theme) return h("div", { class: "stack" }, head, h("div", { class: "empty" }, "Тем пока нет."));
    return h("div", { class: "stack" }, head,
      h("div", { class: "chips" }, THEMES.map(t => h("button", { type: "button", class: "chip", "aria-pressed": String(t.id === theme.id), onclick: () => { materialsTheme = t.id; render(); } }, t.title))),
      theme.about ? h("p", { class: "muted", style: "margin:0" }, theme.about) : null,
      h("div", { class: "mats" }, theme.items.map(materialCard)));
  }

  const list = [...(MATERIALS[materialsMonth] || []), ...myMaterials.filter(m => m.month === materialsMonth)];
  const mTitle = h("input", { type: "text", id: "m-title", placeholder: "Название и автор" });
  const mUrl = h("input", { type: "url", id: "m-url", placeholder: "https://" });
  const mKind = h("select", { id: "m-kind" }, h("option", { value: "lecture" }, "Лекция"), h("option", { value: "article" }, "Статья"));
  const addForm = h("form", { class: "entry", novalidate: true, onsubmit: ev => {
      ev.preventDefault();
      if (!mTitle.value.trim()) { mTitle.focus(); return; }
      myMaterials.push({ id: newId("my-"), own: true, month: materialsMonth, kind: mKind.value, title: mTitle.value.trim(), url: mUrl.value.trim() });
      saveMyMaterials(); render();
    } },
    h("div", { class: "row" },
      h("div", { class: "field" }, h("label", { for: "m-kind", text: "Тип" }), mKind),
      h("div", { class: "field" }, h("label", { for: "m-title", text: "Название" }), mTitle),
      h("div", { class: "field" }, h("label", { for: "m-url", text: "Ссылка" }), mUrl)),
    h("div", { class: "btns left" }, h("button", { class: "btn primary", type: "submit" }, "Добавить в этот месяц")));

  return h("div", { class: "stack" }, head,
    h("div", { class: "toolbar" },
      h("label", { for: "mat-month", class: "muted", text: "Месяц" }),
      h("select", { id: "mat-month", style: "width:auto", onchange: e => { materialsMonth = e.target.value; render(); } }, months.map(id => h("option", { value: id, selected: id === materialsMonth }, monthName(id))))),
    list.length ? h("div", { class: "mats" }, list.map(materialCard)) : h("div", { class: "empty" }, "На этот месяц материалов нет. Загляните в «Темы»."),
    h("details", { class: "panel more" }, h("summary", {}, "Добавить свой материал"), addForm));
}

/* ---------- films ----------
   Список — films.json (пишет Claude). Отзыв и ответы — state.films[id] = { seen: дата, note, ans: [] }. */
let filmsMonth = null;
const filmRec = id => { state.films = state.films || {}; return (state.films[id] = state.films[id] || { ans: [] }); };
function filmCard(f, i) {
  const rec = (state.films || {})[f.id] || {}, seen = !!rec.seen;
  const fit = el => { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; };
  const area = (id, value, placeholder, onText) => h("textarea", { id, class: "short", placeholder, value: value || "",
    oninput: e => { fit(e.target); onText(e.target.value); saveState(); } });
  const toggle = () => { const r = filmRec(f.id); r.seen = r.seen ? null : iso(TODAY); saveState(); render(); };
  const late = !seen && f.date && f.date < iso(TODAY);
  const today = f.date === iso(TODAY);
  return h("article", { class: "panel film" + (seen ? " seen" : "") + (today ? " today" : "") + (f.poster ? " has-poster" : "") },
    f.poster ? h("a", { class: "film-poster", href: f.poster, target: "_blank", rel: "noopener", title: "Афиша целиком" },
      h("img", { src: f.poster, alt: `Афиша: ${f.title}`, loading: "lazy" })) : null,
    h("div", { class: "film-main" },
      h("div", { class: "film-head" },
        h("span", { class: "film-n", text: ROMAN[i] || String(i + 1) }),
        h("div", {},
          h("h3", {}, f.title),
          h("div", { class: "muted small" }, [f.orig, f.director, [f.country, f.year].filter(Boolean).join(", "), f.min ? `${f.min} мин` : ""].filter(Boolean).join(" · ")),
          h("div", { class: "small " + (late ? "film-late" : "muted") }, seen ? `посмотрен ${shortDate(rec.seen)}` : f.date ? `смотреть ${shortDate(f.date)}` + (late ? " — пропущен" : "") : ""))),
      f.why ? h("p", { class: "why", text: f.why }) : null,
      h("details", { class: "film-body", open: seen || today || undefined },
        h("summary", {}, seen ? "Мой отзыв и ответы" : "Вопросы и отзыв"),
        h("div", { class: "field" }, h("label", { for: `fn-${f.id}`, text: "Отзыв: что увидел, что подумал" }),
          area(`fn-${f.id}`, rec.note, "Свободно, своими словами", v => { filmRec(f.id).note = v; })),
        (f.questions || []).map((q, k) => h("div", { class: "field" },
          h("label", { for: `fq-${f.id}-${k}` }, h("span", { class: "roman", text: ROMAN[k] + ". " }), q),
          area(`fq-${f.id}-${k}`, (rec.ans || [])[k], "", v => { const r = filmRec(f.id); r.ans = r.ans || []; r.ans[k] = v; })))),
      h("div", { class: "btns left" },
        btn(seen ? "Не смотрел" : "Посмотрел", toggle, seen ? "ghost mini" : "mini"),
        h("span", { class: "small" }, searchLinks(`${f.title} ${f.year} ${f.director} фильм смотреть`)),
        h("span", { class: "save-mark muted small" }))));
}
function viewFilms() {
  const months = Object.keys(FILMS.months || {}).sort();
  if (!months.length) return h("div", { class: "stack" }, h("h2", { class: "big", text: "Фильмы" }), h("div", { class: "empty" }, "Списка фильмов пока нет."));
  if (!filmsMonth || !months.includes(filmsMonth)) filmsMonth = months.includes(iso(TODAY).slice(0, 7)) ? iso(TODAY).slice(0, 7) : months[months.length - 1];
  const m = FILMS.months[filmsMonth], list = m.films || [];
  const seen = list.filter(f => ((state.films || {})[f.id] || {}).seen).length;
  return h("div", { class: "stack" },
    h("div", { class: "page-head row-between" },
      h("div", {}, h("h2", { class: "big", text: "Фильмы" }), h("p", { class: "muted" }, FILMS.about || "")),
      months.length > 1 ? h("select", { id: "film-month", style: "width:auto", "aria-label": "Месяц", onchange: e => { filmsMonth = e.target.value; render(); } },
        months.map(id => h("option", { value: id, selected: id === filmsMonth }, monthName(id)))) : null),
    h("div", { class: "panel" },
      h("div", { class: "row-between" }, h("h3", { class: "eyebrow", text: monthName(filmsMonth) }), h("span", { class: "muted small", text: `посмотрено ${seen} из ${list.length}` })),
      m.intro ? h("p", { class: "muted", style: "margin:0", text: m.intro }) : null),
    h("div", { class: "films" }, list.map(filmCard)));
}

/* ---------- course ---------- */
function viewCourse() {
  const done = doneParts();
  const units = (COURSE.units || []).map(u => {
    const parts = u.parts || [];
    const n = parts.filter(p => done.has(p.id)).length;
    const mats = (u.materials || []).map(materialById).filter(Boolean);
    return h("section", { class: "panel unit" },
      h("div", { class: "panel-head" }, h("h2", { text: u.title }), h("span", { class: "muted small num", text: `${n} из ${parts.length}` })),
      u.edition ? h("div", { class: "muted small", text: u.edition }) : null,
      u.goal ? h("p", { class: "focus", text: u.goal }) : null,
      h("ol", { class: "parts" }, parts.map(p => h("li", { class: done.has(p.id) ? "done" : "" },
        h("span", { class: "mark", "aria-hidden": "true", text: done.has(p.id) ? "✓" : "" }),
        h("b", { text: p.label }),
        h("span", { class: "muted", text: p.topic || "" }),
        p.page ? h("span", { class: "muted small num", text: "с. " + p.page + (p.pageEnd ? "–" + p.pageEnd : "") }) : h("span")))),
      mats.length ? h("div", { class: "muted small" }, h("b", {}, "К курсу: "), mats.map((m, i) => [i ? " · " : "", safeUrl(m.url) ? h("a", { href: m.url, target: "_blank", rel: "noopener" }, m.title) : m.title])) : null);
  });
  return h("div", { class: "stack" },
    h("div", { class: "page-head" }, h("h2", { class: "big", text: "Программа" }),
      h("p", { class: "muted" }, "Что проходим и в каком порядке. Главы отмечаются сами, когда выполнен пункт дневного плана с ними. Программу пишет Claude и расписывает на месяц вперёд.")),
    units.length ? units : h("div", { class: "empty" }, "Программа пока не написана."),
    h("details", { class: "panel more" }, h("summary", {}, "Справочник: разбор аргумента и места"),
      h("div", { class: "stack", style: "margin-top:14px" }, methodArgument(), methodPlaces())));
}


function methodArgument() {
  return [
    h("section", { class: "panel" }, h("h2", { text: "Разбор аргумента: пять шагов" }),
      h("ol", { class: "steps" },
        h("li", {}, h("b", {}, "Восстановить. "), "Записать посылки и вывод. Не получается — текст ещё не понят."),
        h("li", {}, h("b", {}, "Сформулировать честно. "), "Так, чтобы автор подписался. Иначе спор идёт с карикатурой."),
        h("li", {}, h("b", {}, "Пройти по местам. "), "Проверить аргумент по двум-трём местам из списка ниже."),
        h("li", {}, h("b", {}, "Искать контрпример. "), "Случай, где посылки верны, а вывод ложен."),
        h("li", {}, h("b", {}, "Вынести вердикт. "), "Смертельно или частное возражение? Отдельно: согласны ли вы с выводом. Плохой аргумент бывает и за верную мысль."))),
  ];
}

function methodPlaces() {
  const usage = {};
  entries.filter(e => e.type === "argument").forEach(e => (e.places || []).forEach(id => usage[id] = (usage[id] || 0) + 1));
  const row = (name, hint, src, uses, extra) => h("li", { class: "prow" },
    h("div", {}, h("b", { text: name }), src ? h("span", { class: "muted small", text: " · " + src }) : null, h("div", { class: "muted small", text: hint || "" })),
    h("div", { class: "btns" }, uses ? h("span", { class: "chip", text: `×${uses}` }) : null, extra || null));

  const tName = h("input", { type: "text", id: "t-name", placeholder: "Например: проверь противоположное" });
  const tHint = h("input", { type: "text", id: "t-hint", placeholder: "Как применять" });
  const tSrc = h("input", { type: "text", id: "t-src", placeholder: "Топика II, 8" });
  const tForm = h("form", { class: "entry", novalidate: true, onsubmit: ev => {
      ev.preventDefault();
      if (!tName.value.trim()) { tName.focus(); return; }
      topoi.push({ id: newId("t"), name: tName.value.trim(), hint: tHint.value.trim(), src: tSrc.value.trim(), createdAt: Date.now() });
      showTopoForm = false; saveTopoi(); render();
    } },
    h("div", { class: "row" },
      h("div", { class: "field" }, h("label", { for: "t-name", text: "Название" }), tName),
      h("div", { class: "field" }, h("label", { for: "t-hint", text: "Подсказка" }), tHint),
      h("div", { class: "field" }, h("label", { for: "t-src", text: "Откуда" }), tSrc)),
    h("div", { class: "btns left" }, h("button", { class: "btn primary", type: "submit" }, "Добавить"), btn("Отмена", () => { showTopoForm = false; render(); }, "ghost")));

  return [
    h("section", { class: "panel" },
      h("h2", { text: "Места, где искать слабость" }),
      h("p", { class: "muted", style: "margin:0" }, "Топос — «место», где ищут довод или опровержение. Из «Аналитик», «Опровержений» и «Топики»."),
      h("ul", { class: "plist" }, PLACES.map(pl => row(pl.name, pl.hint, pl.src, usage[pl.id])))),
    h("section", { class: "panel" },
      h("div", { class: "panel-head" }, h("h2", { text: "Мои места" }),
        showTopoForm ? null : btn("+ Добавить", () => { showTopoForm = true; render(); setTimeout(() => { const el = document.getElementById("t-name"); if (el) el.focus(); }, 0); }, "ghost mini")),
      topoi.length ? h("ul", { class: "plist" }, topoi.map(t => row(t.name, t.hint, t.src, usage["my:" + t.id],
          btn("Убрать", () => { topoi = topoi.filter(x => x.id !== t.id); saveTopoi(); render(); }, "ghost mini")))) :
        (showTopoForm ? null : h("p", { class: "muted", style: "margin:0" }, "Пока пусто. Свои места появятся в форме разбора.")),
      showTopoForm ? tForm : null),
  ];
}

load();
