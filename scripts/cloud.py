"""Синхронизация data/*.json с облачной базой Supabase.

  python scripts/cloud.py pull              — скачать все документы из базы в data/ (и сделать дневную копию)
  python scripts/cloud.py push              — отправить data/feedback.json (его пишет Claude)
  python scripts/cloud.py push state --force — отправить файл, который пишет сайт (только для переноса данных)

Настройки — в .env в корне проекта: SUPABASE_URL, SUPABASE_KEY, ORGANON_EMAIL, ORGANON_PASSWORD.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from typing import Callable, Dict, List, Optional, Tuple

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")

# Пишет Claude — можно отправлять без флага
CLAUDE_DOCS = {"feedback"}
# Пишет сайт — отправка из локальной копии затрёт свежие записи, поэтому только с --force
SITE_DOCS = {"state", "entries", "topoi", "my-materials"}

Http = Callable[[str, str, Dict[str, str], Optional[bytes]], Tuple[int, bytes]]


class CloudError(Exception):
    pass


def urllib_http(method: str, url: str, headers: Dict[str, str], body: Optional[bytes]) -> Tuple[int, bytes]:
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


class Cloud:
    def __init__(self, url: str, key: str, http: Http) -> None:
        self.url = url.rstrip("/")
        self.key = key
        self.http = http
        self.token: Optional[str] = None

    def _headers(self) -> Dict[str, str]:
        h = {"apikey": self.key, "Content-Type": "application/json"}
        if self.token:
            h["Authorization"] = "Bearer " + self.token
        return h

    def login(self, email: str, password: str) -> None:
        body = json.dumps({"email": email, "password": password}).encode("utf-8")
        status, raw = self.http("POST", self.url + "/auth/v1/token?grant_type=password", self._headers(), body)
        if status != 200:
            raise CloudError(f"вход не удался ({status})")
        self.token = json.loads(raw.decode("utf-8"))["access_token"]

    def get_all(self) -> Dict[str, object]:
        status, raw = self.http("GET", self.url + "/rest/v1/docs?select=name,body", self._headers(), None)
        if status != 200:
            raise CloudError(f"чтение не удалось ({status}): {raw[:200]!r}")
        return {row["name"]: row["body"] for row in json.loads(raw.decode("utf-8"))}

    def put(self, name: str, value: object) -> None:
        headers = {**self._headers(), "Prefer": "resolution=merge-duplicates,return=minimal"}
        body = json.dumps({"name": name, "body": value}, ensure_ascii=False).encode("utf-8")
        status, raw = self.http("POST", self.url + "/rest/v1/docs?on_conflict=owner,name", headers, body)
        if status not in (200, 201, 204):
            raise CloudError(f"запись {name} не удалась ({status}): {raw[:200]!r}")


def write_doc(data_dir: str, name: str, value: object) -> None:
    os.makedirs(data_dir, exist_ok=True)
    path = os.path.join(data_dir, name + ".json")
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(value, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def pull(cloud: Cloud, data_dir: str) -> List[str]:
    docs = cloud.get_all()
    for name, value in docs.items():
        if name not in CLAUDE_DOCS | SITE_DOCS:
            continue  # имя из базы не должно выводить запись за пределы известных файлов
        write_doc(data_dir, name, value)
    return sorted(n for n in docs if n in CLAUDE_DOCS | SITE_DOCS)


def push(cloud: Cloud, data_dir: str, names: List[str], force: bool) -> List[str]:
    for name in names:
        if name not in CLAUDE_DOCS | SITE_DOCS:
            raise CloudError(f"неизвестный документ: {name}")
        if name in SITE_DOCS and not force:
            raise CloudError(f"{name} пишет сайт: отправка затрёт свежие записи. Для переноса данных добавь --force")
    for name in names:
        with open(os.path.join(data_dir, name + ".json"), encoding="utf-8") as f:
            cloud.put(name, json.load(f))
    return names


def read_env(path: str) -> Dict[str, str]:
    env: Dict[str, str] = {}
    if not os.path.exists(path):
        return env
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def main(argv: List[str], env: Optional[Dict[str, str]] = None, http: Http = urllib_http, data_dir: str = DATA) -> int:
    env = env if env is not None else {**read_env(os.path.join(ROOT, ".env")), **os.environ}
    args = [a for a in argv if not a.startswith("--")]
    force = "--force" in argv
    if not args or args[0] not in ("pull", "push"):
        print(__doc__)
        return 2
    missing = [k for k in ("SUPABASE_URL", "SUPABASE_KEY", "ORGANON_EMAIL", "ORGANON_PASSWORD") if not env.get(k)]
    if missing:
        print("Нет настроек в .env:", ", ".join(missing))
        return 2
    cloud = Cloud(env["SUPABASE_URL"], env["SUPABASE_KEY"], http)
    try:
        cloud.login(env["ORGANON_EMAIL"], env["ORGANON_PASSWORD"])
        if args[0] == "pull":
            names = pull(cloud, data_dir)
            if data_dir == DATA:
                sys.path.insert(0, ROOT)
                import server  # дневная копия data/backup/<дата>/ — та же, что делает локальный сервер

                server.daily_backup()
            print("Скачано:", ", ".join(names) or "ничего")
        else:
            print("Отправлено:", ", ".join(push(cloud, data_dir, args[1:] or ["feedback"], force)))
    except (CloudError, OSError, ValueError) as e:
        print("Ошибка:", e)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
