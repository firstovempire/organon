"""Локальный сервер для «Органона чтения».

Запуск: двойной щелчок по «Запуск.bat» (или `python server.py`).
Сайт открывается на http://localhost:8770 (или следующем свободном порту). Окно с сервером не закрывать, пока пользуетесь сайтом.

Данные лежат в папке data/ обычными JSON-файлами. Раз в день делается копия в data/backup/<дата>/.
"""
import datetime
import http.server
import json
import os
import shutil
import socket
import sys
import threading
import webbrowser

PORT = 8770  # если занят или зарезервирован Windows, берётся следующий, а в крайнем случае любой свободный
ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "data")
BACKUPS = os.path.join(DATA, "backup")
KEEP_BACKUPS = 90

# Файлы, которые пишет сайт, и их пустое значение
WRITABLE = {"state": {}, "entries": [], "topoi": [], "my-materials": []}
# Файлы, которые сайт только читает (их пишет Claude при проверке)
READONLY = {"feedback": {}}

lock = threading.Lock()


def data_path(name):
    return os.path.join(DATA, name + ".json")


def read_json(name, default):
    try:
        with open(data_path(name), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def write_json(name, value):
    os.makedirs(DATA, exist_ok=True)
    tmp = data_path(name) + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(value, f, ensure_ascii=False, indent=1)
    os.replace(tmp, data_path(name))


def daily_backup():
    today = datetime.date.today().isoformat()
    target = os.path.join(BACKUPS, today)
    if os.path.isdir(target):
        return
    files = [f for f in os.listdir(DATA) if f.endswith(".json")] if os.path.isdir(DATA) else []
    if not files:
        return
    os.makedirs(target)
    for f in files:
        shutil.copy2(os.path.join(DATA, f), os.path.join(target, f))
    days = sorted(d for d in os.listdir(BACKUPS) if os.path.isdir(os.path.join(BACKUPS, d)))
    for old in days[:-KEEP_BACKUPS]:
        shutil.rmtree(os.path.join(BACKUPS, old), ignore_errors=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass

    def send_json(self, code, value):
        body = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def api_name(self):
        if not self.path.startswith("/api/"):
            return None
        return self.path[5:].split("?")[0].strip("/")

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self.send_response(302)
            self.send_header("Location", "/site/")
            self.end_headers()
            return
        name = self.api_name()
        if name is None:
            return super().do_GET()
        if name == "whoami":
            return self.send_json(200, {"app": "organon"})
        defaults = {**WRITABLE, **READONLY}
        if name not in defaults:
            return self.send_json(404, {"error": "unknown file"})
        with lock:
            self.send_json(200, read_json(name, defaults[name]))

    def do_PUT(self):
        name = self.api_name()
        if name not in WRITABLE:
            return self.send_json(403, {"error": "read-only or unknown"})
        try:
            length = int(self.headers.get("Content-Length", 0))
            value = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            return self.send_json(400, {"error": "bad json"})
        if type(value) is not type(WRITABLE[name]):
            return self.send_json(400, {"error": "wrong shape"})
        with lock:
            daily_backup()
            write_json(name, value)
        self.send_json(200, {"ok": True})


def port_busy(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.3)  # зарезервированный Windows порт не отвечает, а не отказывает
        return s.connect_ex(("127.0.0.1", port)) == 0


def is_ours(port):
    """Отвечает ли на порту именно этот сервер (а не другая программа)."""
    import urllib.request
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/whoami", timeout=1) as r:
            return json.loads(r.read().decode("utf-8")).get("app") == "organon"
    except Exception:
        return False


def main():
    no_browser = "--no-browser" in sys.argv
    server = None
    for candidate in [*range(PORT, PORT + 20), *range(3770, 3780), *range(27770, 27780)]:
        if port_busy(candidate):
            if is_ours(candidate):
                url = f"http://localhost:{candidate}/site/"
                print("Сервер уже запущен. Открываю сайт:", url)
                if not no_browser:
                    webbrowser.open(url)
                return
            continue
        try:
            server = http.server.ThreadingHTTPServer(("127.0.0.1", candidate), Handler)
            break
        except OSError:
            # порт свободен, но Windows его зарезервировала (Hyper-V/WSL после перезагрузки)
            continue
    if server is None:
        # все запасные порты недоступны: берём любой, который даст система
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    url = f"http://localhost:{port}/site/"
    os.makedirs(DATA, exist_ok=True)
    with lock:
        daily_backup()
    print("Органон чтения работает:", url)
    print("Не закрывайте это окно, пока пользуетесь сайтом. Остановить: Ctrl+C или закрыть окно.")
    if not no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
