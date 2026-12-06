import { BUSINESS, businessBlock } from "./business.js";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export const toAsciiDigits = (s) => String(s || "").replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
const hasBangla = (s) => /[\u0980-\u09FF]/.test(s || "");

export function llmProvider() {
  return (process.env.LLM_PROVIDER || (process.env.OPENAI_API_KEY ? "openai" : "mock")).toLowerCase();
}

/**
 * session: { lang, messages:[{role,text}], lead:{...}, askedFor }
 * returns { reply, lead, summary, source }
 */
export async function respond(session, text) {
  if (llmProvider() === "openai") {
    try {
      const out = await llmRespond(session, text);
      return { ...out, source: "ai" };
    } catch (err) {
      console.error("LLM failed, using rule-based fallback:", sanitize(err.message));
    }
  }
  return { ...ruleRespond(session, text), source: "rules" };
}

function sanitize(msg) {
  let t = String(msg || "").replace(/\s+/g, " ").trim();
  for (const k of [process.env.OPENAI_API_KEY, process.env.LLM_PROXY_SECRET]) if (k) t = t.split(k).join("[redacted]");
  return t.slice(0, 300);
}

// ---------------- AI (OpenAI-compatible endpoint; Gemini via the same proxy as PageBot) ----------------
async function llmRespond(session, text) {
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const langName = session.lang === "bn" ? "Bangla (বাংলা)" : "English";
  const system = `You are "Mira", the friendly voice receptionist on the website of ${BUSINESS.name}.
Your replies are SPOKEN ALOUD, so keep them short: 1 to 3 short sentences, no lists, no markdown, no emojis.
Reply in ${langName} unless the visitor clearly writes in the other language; then match the visitor.
In Bangla, write prices like "৫০০ টাকা".
Answer questions ONLY from the business facts below. If something is not covered, say a team member will confirm it.
Never give medical diagnoses; for pain or emergencies, suggest a visit or a quick call-back.

Your second job: politely collect the visitor's details during the conversation, one question at a time:
1) what they need (service, question, or appointment), 2) their name, 3) a phone number or email, 4) preferred day/time if they want an appointment.
Do not ask for something they already gave. When you have name + contact + need, read back a short confirmation and say the clinic team will contact them to confirm.
Phone numbers must be Bangladeshi mobile style (01XXXXXXXXX) or international; convert Bangla digits to 0-9.

BUSINESS FACTS:
${businessBlock()}

Details already collected (JSON): ${JSON.stringify(session.lead || {})}

Return ONLY a JSON object, no code fences, with exactly these keys:
{"reply":"what you say to the visitor","lead":{"name":"","phone":"","email":"","need":"","preferredTime":""},"summary":"one English sentence summarising the visitor's request so far"}
In "lead", fill only values the visitor actually stated (in any message so far); use "" for unknown. Write "need" in short English.`;

  const history = (session.messages || []).slice(-12).map((m) => ({ role: m.role === "visitor" ? "user" : "assistant", content: m.text }));
  const headers = { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" };
  if (process.env.LLM_PROXY_SECRET) headers["x-llm-proxy-secret"] = process.env.LLM_PROXY_SECRET.trim();

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  let res;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({ model, temperature: 0.3, messages: [{ role: "system", content: system }, ...history, { role: "user", content: text }] }),
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content || "";
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("LLM returned no JSON");
  const j = JSON.parse(m[0]);
  if (!j.reply) throw new Error("LLM JSON missing reply");
  const lead = cleanLead(j.lead || {});
  return { reply: String(j.reply).replace(/[*#_`]/g, "").trim(), lead, summary: String(j.summary || "").trim() };
}

export function cleanLead(l) {
  const out = {};
  for (const k of ["name", "phone", "email", "need", "preferredTime"]) {
    let v = String(l[k] ?? "").trim();
    if (!v || /^(unknown|n\/a|none|null)$/i.test(v)) continue;
    if (k === "phone") v = toAsciiDigits(v).replace(/[^\d+]/g, "");
    out[k] = v.slice(0, 120);
  }
  return out;
}

// ---------------- Rule-based fallback (no API key needed) ----------------
const SERVICE_WORDS = [
  [/clean|scal|polish|স্কেলিং|পরিষ্কার/i, 1],
  [/fill|ফিলিং/i, 2],
  [/root|canal|রুট/i, 3],
  [/whit|সাদা|হোয়াইট/i, 4],
  [/extract|pull|তোলা|তুলতে|ফেলতে/i, 5],
  [/brace|ব্রেস/i, 6],
  [/kid|child|শিশু|বাচ্চা/i, 7],
  [/consult|check|কনসাল|চেক/i, 0],
];

function extract(text, askedFor) {
  const t = toAsciiDigits(text);
  const lead = {};
  const phone = t.match(/(?:\+?88)?0?1[3-9][\d\s-]{8,10}/);
  if (phone) { const p = phone[0].replace(/[^\d+]/g, ""); if (p.length >= 11) lead.phone = p; }
  const email = t.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (email) lead.email = email[0];
  const name = t.match(/(?:my name is|this is|i am|i'm|name's)\s+([A-Za-z][A-Za-z .'-]{1,40})/i) || t.match(/আমার নাম\s+([\u0980-\u09FFA-Za-z .]{2,40}?)(?:\s*(?:।|,|$))/);
  if (name) lead.name = name[1].replace(/\b(and|my|phone|number|email)\b.*$/i, "").trim();
  else if (askedFor === "name" && !lead.phone && !lead.email && t.trim().split(/\s+/).length <= 4) lead.name = t.trim().replace(/[.।!]+$/, "");
  for (const [re, i] of SERVICE_WORDS) if (re.test(t)) { lead.need = BUSINESS.services[i].name; break; }
  if (!lead.need && /appoint|book|slot|অ্যাপয়েন্টমেন্ট|এপয়েন্টমেন্ট|সিরিয়াল|বুক/i.test(t)) lead.need = "Appointment";
  if (!lead.need && /pain|hurt|ache|ব্যথা|ব্যাথা/i.test(t)) lead.need = "Toothache (urgent)";
  const time = t.match(/\b(today|tomorrow|saturday|sunday|monday|tuesday|wednesday|thursday)\b(?:[^.?!,]{0,25}?\d{1,2}(?::\d{2})?\s*(?:am|pm))?/i)
    || t.match(/(আজ|কাল|আগামীকাল|শনিবার|রবিবার|সোমবার|মঙ্গলবার|বুধবার|বৃহস্পতিবার)[^।?!,]*/);
  if (time) lead.preferredTime = time[0].trim();
  if (askedFor === "preferredTime" && !lead.preferredTime && /\d|morning|evening|afternoon|সকাল|বিকাল|বিকেল|সন্ধ্যা/i.test(t)) lead.preferredTime = text.trim();
  return lead;
}

function needBn(need) {
  const s = BUSINESS.services.find((x) => x.name === need);
  if (s) return s.nameBn;
  return { Appointment: "অ্যাপয়েন্টমেন্ট", "Toothache (urgent)": "দাঁতে ব্যথা (জরুরি)" }[need] || need;
}

function ruleRespond(session, text) {
  const bn = session.lang === "bn" || hasBangla(text);
  const t = toAsciiDigits(text).toLowerCase();
  const prev = session.lead || {};
  const got = extract(text, session.askedFor);
  if (got.need === "Appointment" && prev.need && prev.need !== "Appointment") delete got.need;
  // A later price question should not replace the need the visitor already asked for, unless they ask to book it.
  if (got.need && prev.need && prev.need !== "Appointment" && !/appoint|book|instead|change|অ্যাপয়েন্টমেন্ট|বুক|বদল/i.test(text)) delete got.need;
  const lead = { ...prev, ...got };
  const parts = [];

  const svc = BUSINESS.services;
  if (/hour|open|close|time|when|কখন|খোলা|বন্ধ|সময়/.test(t) && !got.preferredTime) parts.push(bn ? `আমরা ${BUSINESS.hoursBn}` : `We are open ${BUSINESS.hours}`);
  if (/price|cost|fee|charge|how much|দাম|খরচ|কত|টাকা|ফি/.test(t)) {
    const hit = SERVICE_WORDS.find(([re]) => re.test(t));
    if (hit) { const s = svc[hit[1]]; parts.push(bn ? `${s.nameBn} এর খরচ ${s.price.replace("from", "শুরু")}।` : `${s.name} costs ${s.price}.`); }
    else parts.push(bn ? `কনসালটেশন ৫০০ টাকা, স্কেলিং ১৫০০ টাকা, ফিলিং ২০০০ টাকা থেকে, রুট ক্যানেল ৮০০০ টাকা থেকে।` : `A consultation is ৳500, cleaning ৳1,500, fillings from ৳2,000 and root canal from ৳8,000.`);
  } else if (/service|treatment|what do you (offer|do)|সেবা|চিকিৎসা|কি কি/.test(t)) {
    parts.push(bn ? "আমরা চেক-আপ, স্কেলিং, ফিলিং, রুট ক্যানেল, হোয়াইটেনিং, দাঁত তোলা, ব্রেসেস আর শিশুদের চিকিৎসা করি।" : "We offer check-ups, cleaning, fillings, root canal, whitening, extractions, braces and kids care.");
  }
  if (/where|location|address|কোথায়|ঠিকানা/.test(t)) parts.push(bn ? `আমাদের ক্লিনিক ${BUSINESS.areaBn}।` : `We are in ${BUSINESS.area}.`);
  if (/pay|bkash|nagad|card|পেমেন্ট|বিকাশ|নগদ/.test(t)) parts.push(bn ? "ক্যাশ, কার্ড, বিকাশ আর নগদ নেওয়া হয়।" : "We accept cash, card, bKash and Nagad.");
  if (/doctor|dentist|ডাক্তার/.test(t)) parts.push(bn ? "আমাদের ডাক্তার ড. এ. রহমান আর ড. এস. আক্তার।" : "Our dentists are Dr. A. Rahman and Dr. S. Akter.");
  if (/pain|hurt|ache|ব্যথা|ব্যাথা/.test(t)) parts.push(bn ? "দুঃখিত শুনে। জরুরি হলে খোলার সময়ে ৩০ মিনিটের মধ্যে আমরা কল করি।" : "Sorry to hear that. For urgent pain we call back within 30 minutes during opening hours.");
  if (/thank|ধন্যবাদ/.test(t) && !parts.length && !got.name && !got.phone) parts.push(bn ? "আপনাকেও ধন্যবাদ! আর কিছু জানতে চাইলে বলুন।" : "You're welcome! Anything else I can help with?");
  if (/^(hi|hello|hey|salam|assalam)|হ্যালো|সালাম|আসসালাম/.test(t) && !parts.length) parts.push(bn ? `${BUSINESS.nameBn}-এ স্বাগতম!` : `Welcome to ${BUSINESS.name}!`);

  // Slot filling
  const wantsHelp = lead.need || /appoint|book|অ্যাপয়েন্টমেন্ট|সিরিয়াল|বুক/.test(t);
  let askedFor = null;
  let ask = "";
  if (wantsHelp) {
    if (!lead.need) { askedFor = "need"; ask = bn ? "কোন সেবার জন্য আসতে চান?" : "Which treatment do you need?"; }
    else if (!lead.name) { askedFor = "name"; ask = bn ? "আপনার নামটা বলবেন?" : "May I have your name?"; }
    else if (!lead.phone && !lead.email) { askedFor = "contact"; ask = bn ? "আপনার ফোন নম্বর বা ইমেইল বলবেন?" : "What phone number or email can we reach you on?"; }
    else if (!lead.preferredTime && !prev.askedTime) { askedFor = "preferredTime"; lead.askedTime = true; ask = bn ? "কোন দিন আর কয়টায় আসতে চান?" : "Which day and time suits you?"; }
    else if (!prev.confirmed) {
      lead.confirmed = true;
      ask = bn
        ? `ধন্যবাদ ${lead.name}! ${needBn(lead.need)}${lead.preferredTime ? ", " + lead.preferredTime : ""}। আমাদের টিম শিগগির যোগাযোগ করে কনফার্ম করবে।`
        : `Thank you, ${lead.name}! I've noted ${lead.need}${lead.preferredTime ? " for " + lead.preferredTime : ""}. Our team will contact you shortly to confirm.`;
    }
  }
  if (ask && !parts.length && askedFor === "name") parts.push(bn ? "অবশ্যই!" : "Sure!");
  if (ask) parts.push(ask);
  if (!parts.length) parts.push(bn ? "আমি সময়, দাম, সেবা বা অ্যাপয়েন্টমেন্ট নিয়ে সাহায্য করতে পারি। কী জানতে চান?" : "I can help with opening hours, prices, services or an appointment. What would you like to know?");
  session.askedFor = askedFor;
  const { askedTime, confirmed, ...pub } = lead;
  session.lead = { ...session.lead, askedTime: lead.askedTime, confirmed: lead.confirmed };
  const summary = pub.need ? `Visitor wants ${pub.need}${pub.preferredTime ? " (" + pub.preferredTime + ")" : ""}.` : "Visitor asked general questions.";
  return { reply: parts.join(" "), lead: pub, summary };
}
