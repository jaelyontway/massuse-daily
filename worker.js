const COOKIE = "daily_session";
const SESSION_DAYS = 30;
const DATE_NAME = /^\d{2}-\d{2}$/;
const BLOCKED = new Set([
  "server.py",
  "wsgi.py",
  "Dockerfile",
  "worker.js",
  "wrangler.toml",
  ".gitignore",
  "secret.txt",
]);

function hex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return hex(sig);
}

async function sha256Bytes(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

async function sessionKey(password) {
  const raw = await hmac(new TextEncoder().encode("masseuse-daily-session"), password);
  return new TextEncoder().encode(raw);
}

function cookieValue(header, name) {
  if (!header) return "";
  const parts = header.split(";");
  for (const part of parts) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

async function validSession(request, password) {
  const value = cookieValue(request.headers.get("Cookie") || "", COOKIE);
  const parts = value.split(".");
  if (parts.length !== 2) return false;
  const [expiry, sig] = parts;
  const expected = await hmac(await sessionKey(password), expiry);
  if (sig.length !== expected.length) return false;
  let same = 0;
  for (let i = 0; i < sig.length; i += 1) same |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  if (same !== 0) return false;
  const exp = Number(expiry);
  return Number.isFinite(exp) && exp >= Math.floor(Date.now() / 1000);
}

async function sessionCookie(password, secure) {
  const expiry = String(Math.floor(Date.now() / 1000) + SESSION_DAYS * 24 * 60 * 60);
  const sig = await hmac(await sessionKey(password), expiry);
  const flags = `HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS * 24 * 60 * 60}`;
  return `${COOKIE}=${expiry}.${sig}; ${flags}${secure ? "; Secure" : ""}`;
}

function clearCookie(secure) {
  const flags = "HttpOnly; Path=/; SameSite=Lax; Max-Age=0";
  return `${COOKIE}=; ${flags}${secure ? "; Secure" : ""}`;
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extra,
    },
  });
}

function redirect(location, cookies) {
  const headers = { Location: location };
  if (cookies) headers["Set-Cookie"] = cookies;
  return new Response(null, { status: 302, headers });
}

async function readDays(env, request) {
  const stored = await env.RECORDS.get("days", "json");
  if (stored && typeof stored === "object") return stored;
  const seedResp = await env.ASSETS.fetch(new URL("/records/manifest.json", request.url));
  if (!seedResp.ok) return {};
  const payload = await seedResp.json();
  const days = payload.days || payload || {};
  await env.RECORDS.put("days", JSON.stringify(days));
  return days;
}

async function writeDays(env, days) {
  await env.RECORDS.put("days", JSON.stringify(days));
}

function blockedPath(path) {
  const name = path.split("/").filter(Boolean).pop() || "";
  return BLOCKED.has(name) || path.startsWith("/.git") || path.startsWith("/__pycache__");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const password = (env.APP_PASSWORD || "").trim();
    const secure = url.protocol === "https:";
    const method = request.method;

    if (!password) {
      return new Response("APP_PASSWORD is not set", { status: 500 });
    }

    if (method === "GET" && path === "/login") {
      return env.ASSETS.fetch(new URL("/login.html", request.url));
    }
    if (method === "POST" && path === "/login") {
      const form = await request.formData();
      const given = hex(await sha256Bytes(String(form.get("password") || "")));
      const expected = hex(await sha256Bytes(password));
      if (given === expected) {
        return redirect("/", await sessionCookie(password, secure));
      }
      return redirect("/login?e=1");
    }
    if (method === "GET" && path === "/logout") {
      return redirect("/login", clearCookie(secure));
    }

    const signedIn = await validSession(request, password);
    if (!signedIn) {
      if (path.startsWith("/api/")) return json({ ok: false, error: "sign in required" }, 401);
      return redirect("/login");
    }

    if (method === "GET" && path === "/api/records") {
      return json({ days: await readDays(env, request) });
    }

    if (method === "POST" && path === "/api/save") {
      let data;
      try {
        data = await request.json();
      } catch {
        return json({ ok: false, error: "invalid json" }, 400);
      }
      const date = String(data.date || "");
      if (!DATE_NAME.test(date)) return json({ ok: false, error: "invalid date" }, 400);
      const days = await readDays(env, request);
      if (data.day && typeof data.day === "object") days[date] = data.day;
      await writeDays(env, days);
      return json({ ok: true, path: `records/${date}.csv` });
    }

    if (method === "DELETE" && path.startsWith("/api/save/")) {
      const date = path.split("/").pop();
      if (!DATE_NAME.test(date)) return json({ ok: false, error: "invalid date" }, 400);
      const days = await readDays(env, request);
      delete days[date];
      await writeDays(env, days);
      return json({ ok: true });
    }

    if (blockedPath(path)) return new Response("Not found", { status: 404 });
    const assetUrl = path === "/" ? new URL("/index.html", request.url) : url;
    const assetRequest = new Request(assetUrl, request);
    return env.ASSETS.fetch(assetRequest);
  },
};
