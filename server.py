from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse
import csv
import hashlib
import hmac
import io
import json
import os
import re
import shutil
import socket
import time
from http.cookies import SimpleCookie

ROOT = Path(__file__).resolve().parent
SEED_RECORDS = ROOT / "records"
DATA_DIR = Path(os.environ.get("DATA_DIR", str(SEED_RECORDS)))
RECORDS = DATA_DIR
RECORDS.mkdir(parents=True, exist_ok=True)
DATE_NAME = re.compile(r"^\d{2}-\d{2}$")
PORT = int(os.environ.get("PORT", "8765"))
ROWS_PER_PERSON = 9
SESSION_DAYS = 30
COOKIE_NAME = "daily_session"
SAFE_STATIC = re.compile(r"^[a-zA-Z0-9._/-]+$")
CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".csv": "text/csv; charset=utf-8",
    ".svg": "image/svg+xml",
}


def app_password():
    env = os.environ.get("APP_PASSWORD", "").strip()
    if env:
        return env
    secret_path = ROOT / "secret.txt"
    if secret_path.exists():
        return secret_path.read_text(encoding="utf-8").splitlines()[0].strip()
    return ""


def password_required():
    return bool(app_password()) or bool(os.environ.get("REQUIRE_PASSWORD"))


def session_key():
    password = app_password() or "local-no-password"
    return hmac.new(b"masseuse-daily-session", password.encode("utf-8"), hashlib.sha256).digest()


def make_session_cookie(secure):
    expiry = str(int(time.time()) + SESSION_DAYS * 24 * 60 * 60)
    sig = hmac.new(session_key(), expiry.encode("utf-8"), hashlib.sha256).hexdigest()
    flags = "HttpOnly; Path=/; SameSite=Lax; Max-Age=%s" % (SESSION_DAYS * 24 * 60 * 60)
    if secure:
        flags += "; Secure"
    return "%s=%s.%s; %s" % (COOKIE_NAME, expiry, sig, flags)


def clear_session_cookie(secure):
    flags = "HttpOnly; Path=/; SameSite=Lax; Max-Age=0"
    if secure:
        flags += "; Secure"
    return "%s=; %s" % (COOKIE_NAME, flags)


def valid_session(header_cookie):
    if not password_required():
        return True
    cookie = SimpleCookie()
    try:
        cookie.load(header_cookie or "")
    except Exception:
        return False
    morsel = cookie.get(COOKIE_NAME)
    if not morsel:
        return False
    parts = morsel.value.split(".", 1)
    if len(parts) != 2:
        return False
    expiry, sig = parts
    expected = hmac.new(session_key(), expiry.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return False
    try:
        return int(expiry) >= int(time.time())
    except ValueError:
        return False


def seed_records_if_empty():
    if RECORDS.resolve() == SEED_RECORDS.resolve():
        return
    has_days = any(DATE_NAME.match(path.stem) for path in RECORDS.glob("*.json"))
    if has_days:
        return
    for path in SEED_RECORDS.glob("*"):
        if path.is_file():
            shutil.copy2(path, RECORDS / path.name)


def cell(row, index):
    if index >= len(row):
        return ""
    return str(row[index]).strip()


def day_from_csv(text):
    text = text.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n")
    rows = list(csv.reader(io.StringIO(text)))
    people = []
    index = 1
    while index < len(rows):
        row = rows[index]
        is_name = (
            not cell(row, 0)
            and cell(row, 1) != "總共"
            and (cell(row, 2) or cell(row, 7) or cell(row, 12))
        )
        if not is_name:
            index += 1
            continue
        names = [cell(row, 2), cell(row, 7), cell(row, 12)]
        index += 2
        block = [{"name": name, "rows": []} for name in names]
        while index < len(rows) and cell(rows[index], 0).isdigit():
            data = rows[index]
            for person_index in range(3):
                base = person_index * 5
                block[person_index]["rows"].append(
                    {
                        "price": cell(data, base + 1),
                        "earn": cell(data, base + 2),
                        "tips": cell(data, base + 3),
                    }
                )
            index += 1
        for person in block:
            while len(person["rows"]) < ROWS_PER_PERSON:
                person["rows"].append({"price": "", "earn": "", "tips": ""})
        for person in block:
            has_data = any(item["price"] or item["earn"] or item["tips"] for item in person["rows"])
            if person["name"] or has_data:
                people.append(person)
    return {"people": people}


def all_saved_days():
    days = {}
    for json_path in sorted(RECORDS.glob("*.json")):
        date = json_path.stem
        if not DATE_NAME.match(date):
            continue
        try:
            parsed = json.loads(json_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict) and parsed.get("people"):
            days[date] = parsed
    for csv_path in sorted(RECORDS.glob("*.csv")):
        date = csv_path.stem
        if not DATE_NAME.match(date) or date in days:
            continue
        days[date] = day_from_csv(csv_path.read_text(encoding="utf-8-sig"))
    return days


def write_records_bundle(days=None):
    days = days if days is not None else all_saved_days()
    payload = {"days": days}
    (RECORDS / "manifest.json").write_text(
        json.dumps(payload, ensure_ascii=False), encoding="utf-8"
    )
    js = "window.SAVED_RECORDS = " + json.dumps(days, ensure_ascii=False) + ";\n"
    (RECORDS / "records-data.js").write_text(js, encoding="utf-8")
    return days


def json_bytes(payload):
    return json.dumps(payload, ensure_ascii=False).encode("utf-8")


def redirect(location, extra_headers=None):
    headers = [("Location", location)]
    if extra_headers:
        headers.extend(extra_headers)
    return 302, headers, b""


def file_response(rel_path):
    rel = unquote(rel_path).lstrip("/")
    if rel in ("",):
        rel = "index.html"
    if not SAFE_STATIC.match(rel) or ".." in rel:
        return 404, [("Content-Type", "text/plain; charset=utf-8")], b"Not found"
    if rel.startswith("records/"):
        base = RECORDS
        path = (RECORDS / rel[len("records/") :]).resolve()
    else:
        base = ROOT
        path = (ROOT / rel).resolve()
    try:
        path.relative_to(base)
    except ValueError:
        return 404, [("Content-Type", "text/plain; charset=utf-8")], b"Not found"
    if path.is_dir():
        path = path / "index.html"
    if not path.is_file():
        return 404, [("Content-Type", "text/plain; charset=utf-8")], b"Not found"
    data = path.read_bytes()
    content_type = CONTENT_TYPES.get(path.suffix.lower(), "application/octet-stream")
    headers = [("Content-Type", content_type), ("Content-Length", str(len(data)))]
    if path.suffix.lower() in {".html", ".js", ".css", ".json"} or rel in {"index.html"}:
        headers.append(("Cache-Control", "no-store"))
    return 200, headers, data


def parse_form(body):
    text = body.decode("utf-8", errors="replace")
    parsed = parse_qs(text, keep_blank_values=True)
    return {key: values[-1] if values else "" for key, values in parsed.items()}


def handle(method, raw_path, headers, body, secure):
    parsed = urlparse(raw_path)
    path = parsed.path or "/"
    cookie = headers.get("Cookie") or headers.get("cookie") or ""
    signed_in = valid_session(cookie)

    if method == "GET" and path == "/login":
        if not password_required():
            return redirect("/")
        return file_response("login.html")
    if method == "POST" and path == "/login":
        if not password_required():
            return redirect("/")
        form = parse_form(body)
        password = app_password()
        given = hashlib.sha256(form.get("password", "").encode("utf-8")).digest()
        expected = hashlib.sha256(password.encode("utf-8")).digest()
        if password and hmac.compare_digest(given, expected):
            return redirect("/", [("Set-Cookie", make_session_cookie(secure))])
        return redirect("/login?e=1")
    if method == "GET" and path == "/logout":
        return redirect("/login", [("Set-Cookie", clear_session_cookie(secure))])

    if password_required() and not signed_in:
        if path.startswith("/api/"):
            return 401, [("Content-Type", "application/json; charset=utf-8")], json_bytes(
                {"ok": False, "error": "sign in required"}
            )
        return redirect("/login")

    if method == "GET" and path == "/api/records":
        payload = json_bytes({"days": write_records_bundle()})
        return (
            200,
            [
                ("Content-Type", "application/json; charset=utf-8"),
                ("Cache-Control", "no-store"),
                ("Content-Length", str(len(payload))),
            ],
            payload,
        )

    if method == "POST" and path == "/api/save":
        try:
            data = json.loads(body.decode("utf-8"))
            date = str(data.get("date", ""))
            csv_text = str(data.get("csv", ""))
        except (json.JSONDecodeError, UnicodeDecodeError):
            return 400, [("Content-Type", "application/json; charset=utf-8")], json_bytes(
                {"ok": False, "error": "invalid json"}
            )
        if not DATE_NAME.match(date):
            return 400, [("Content-Type", "application/json; charset=utf-8")], json_bytes(
                {"ok": False, "error": "invalid date"}
            )
        (RECORDS / f"{date}.csv").write_text(csv_text, encoding="utf-8-sig")
        day = data.get("day")
        if isinstance(day, dict):
            (RECORDS / f"{date}.json").write_text(
                json.dumps(day, ensure_ascii=False), encoding="utf-8"
            )
        write_records_bundle()
        payload = json_bytes({"ok": True, "path": "records/%s.csv" % date})
        return 200, [("Content-Type", "application/json; charset=utf-8")], payload

    if method == "DELETE" and path.startswith("/api/save/"):
        date = path.rsplit("/", 1)[-1]
        if not DATE_NAME.match(date):
            return 400, [("Content-Type", "application/json; charset=utf-8")], json_bytes(
                {"ok": False, "error": "invalid date"}
            )
        for suffix in (".csv", ".json"):
            file_path = RECORDS / f"{date}{suffix}"
            if file_path.exists():
                file_path.unlink()
        write_records_bundle()
        return 200, [("Content-Type", "application/json; charset=utf-8")], json_bytes({"ok": True})

    if method in {"GET", "HEAD"}:
        status, resp_headers, data = file_response(path)
        if method == "HEAD":
            return status, resp_headers, b""
        return status, resp_headers, data

    return 404, [("Content-Type", "text/plain; charset=utf-8")], b"Not found"


def header_map(environ):
    headers = {}
    for key, value in environ.items():
        if key.startswith("HTTP_"):
            name = key[5:].replace("_", "-").title()
            headers[name] = value
    if "CONTENT_TYPE" in environ:
        headers["Content-Type"] = environ["CONTENT_TYPE"]
    if "CONTENT_LENGTH" in environ:
        headers["Content-Length"] = environ["CONTENT_LENGTH"]
    return headers


def is_https(environ):
    proto = (
        environ.get("HTTP_X_FORWARDED_PROTO")
        or environ.get("wsgi.url_scheme")
        or ""
    )
    return proto.split(",")[0].strip().lower() == "https"


def application(environ, start_response):
    method = environ.get("REQUEST_METHOD", "GET")
    path = environ.get("PATH_INFO") or "/"
    query = environ.get("QUERY_STRING") or ""
    raw_path = path + (("?" + query) if query else "")
    try:
        length = int(environ.get("CONTENT_LENGTH") or 0)
    except ValueError:
        length = 0
    body = environ["wsgi.input"].read(length) if length else b""
    status_code, headers, data = handle(method, raw_path, header_map(environ), body, is_https(environ))
    start_response("%s %s" % (status_code, {200: "OK", 302: "Found", 400: "Bad Request", 401: "Unauthorized", 404: "Not Found"}.get(status_code, "OK")), headers)
    return [data]


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        print("[%s] %s" % (self.log_date_time_string(), format % args))

    def _dispatch(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else b""
        forwarded = (self.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip().lower()
        secure = forwarded == "https"
        status, headers, data = handle(self.command, self.path, self.headers, body, secure)
        self.send_response(status)
        sent = set()
        for key, value in headers:
            self.send_header(key, value)
            sent.add(key.lower())
        if "content-length" not in sent:
            self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    do_GET = _dispatch
    do_POST = _dispatch
    do_DELETE = _dispatch
    do_HEAD = _dispatch


class ReuseHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = False


def lan_urls():
    urls = [f"http://127.0.0.1:{PORT}/"]
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip.startswith("127.") or ip.startswith("169.254."):
                continue
            url = f"http://{ip}:{PORT}/"
            if url not in urls:
                urls.append(url)
    except OSError:
        pass
    return urls


if __name__ == "__main__":
    seed_records_if_empty()
    days = write_records_bundle()
    print("This computer:")
    print(f"  {lan_urls()[0]}")
    phone_urls = lan_urls()[1:]
    if phone_urls:
        print("Phone/tablet Safari (same Wi-Fi):")
        for url in phone_urls:
            print(f"  {url}")
    else:
        print("Phone/tablet: connect this PC to Wi-Fi, then reopen the printed address.")
    if password_required():
        print("Password protection: on")
    else:
        print("Password protection: off (set APP_PASSWORD or secret.txt to turn on)")
    print("Loaded days:", ", ".join(days.keys()) or "(none)")
    server = ReuseHTTPServer(("0.0.0.0", PORT), Handler)
    server.serve_forever()
