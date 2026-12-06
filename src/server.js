import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { respond, llmProvider } from "./agent.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, "..", "public");
const PORT = Number(process.env.PORT || 3000);
const FIELDS = ["name", "phone", "email", "need", "preferredTime"];

// In-memory demo store (free hosting: resets on restart). Seeded with fictional sample leads.
const sessions = new Map();
const leads = new Map();
const now = Date.now();
for (const s of [
  { name: "Nusrat Jahan", phone: "01700000001", email: "", need: "Teeth whitening", preferredTime: "Saturday 5 PM", lang: "en", summary: "Asked about whitening price (৳6,000) and wants a Saturday evening visit.", source: "sample", ago: 95 },
  { name: "তানভীর আহমেদ", phone: "01800000002", email: "", need: "Toothache (urgent)", preferredTime: "আজ সন্ধ্যা", lang: "bn", summary: "Has tooth pain, asked for a same-day slot; call-back requested.", source: "sample", ago: 40 },
]) {
  const id = randomUUID();
  const { ago, ...rest } = s;
  leads.set(id, { id, ...rest, status: "New lead", transcript: [], createdAt: new Date(now - ago * 60000).toISOString(), updatedAt: new Date(now - ago * 60000).toISOString() });
}

function leadStatus(l) {
  return l.name && (l.phone || l.email) && l.need ? "New lead" : "Partial";
}

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readJson(req) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > 64 * 1024) throw new Error("too large"); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };

// Simple per-IP rate limit to protect the free AI quota.
const hits = new Map();
function limited(ip) {
  const t = Date.now(); const arr = (hits.get(ip) || []).filter((x) => t - x < 60000);
  arr.push(t); hits.set(ip, arr); return arr.length > 30;
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname === "/health") return send(res, 200, { ok: true, ai: llmProvider() });

    if (req.method === "POST" && url.pathname === "/api/chat") {
      const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
      if (limited(ip)) return send(res, 429, { error: "Too many messages, please wait a minute." });
      const body = await readJson(req);
      const text = String(body.text || "").trim().slice(0, 500);
      if (!text) return send(res, 400, { error: "Empty message" });
      let sid = String(body.sessionId || "").slice(0, 64) || randomUUID();
      let session = sessions.get(sid);
      if (!session) { session = { id: sid, messages: [], lead: {}, askedFor: null, createdAt: new Date().toISOString() }; sessions.set(sid, session); }
      session.lang = body.lang === "bn" ? "bn" : "en";
      const out = await respond(session, text);
      session.messages.push({ role: "visitor", text }, { role: "agent", text: out.reply });
      session.messages = session.messages.slice(-40);
      for (const k of FIELDS) if (out.lead?.[k]) session.lead[k] = out.lead[k];
      const pub = Object.fromEntries(FIELDS.map((k) => [k, session.lead[k] || ""]));
      let lead = null;
      if (pub.name || pub.phone || pub.email) {
        lead = leads.get(sid) || { id: sid, createdAt: new Date().toISOString(), source: "website voice widget" };
        const langs = [...new Set([...(lead.langs || []), session.lang])];
        Object.assign(lead, pub, { lang: session.lang, langs, summary: out.summary || lead.summary || "", status: leadStatus(pub), transcript: session.messages.slice(-20), updatedAt: new Date().toISOString() });
        leads.set(sid, lead);
      }
      if (sessions.size > 2000) sessions.delete(sessions.keys().next().value);
      if (leads.size > 500) leads.delete(leads.keys().next().value);
      return send(res, 200, { sessionId: sid, reply: out.reply, source: out.source, captured: pub, summary: out.summary, leadSaved: !!lead });
    }

    if (req.method === "GET" && url.pathname === "/api/leads") {
      const list = [...leads.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return send(res, 200, { leads: list });
    }

    // static
    let p = url.pathname === "/" ? "/index.html" : url.pathname === "/dashboard" ? "/dashboard.html" : url.pathname;
    const file = path.normalize(path.join(PUBLIC, p));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, "Not found", "text/plain");
    return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || "application/octet-stream");
  } catch (err) {
    console.error("Request error:", err.message);
    return send(res, 500, { error: "Something went wrong" });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`AI Voice Receptionist on :${PORT} (ai=${llmProvider()})`));
}
