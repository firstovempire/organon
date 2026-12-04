/* Адрес проекта Supabase и публичный ключ (publishable / anon). Ключ не секретный: данные защищает вход и RLS.
   Пустой url — локальный режим: данные через server.py в data/. */
window.ORGANON_CONFIG = {
  url: "https://lbyqowyyvrbyhphaavap.supabase.co",
  key: "sb_publishable_u8g-5evJoTToTsI4OF4iKg_UNxV1lZV",
  // id владельца: его записи видит наблюдатель (правило в supabase/observer.sql)
  owner: "1d765755-fb49-4c97-9876-0b2ebcebc37c",
};
