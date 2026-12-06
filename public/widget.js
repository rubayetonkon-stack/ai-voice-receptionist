(() => {
  const $ = (id) => document.getElementById(id);
  const T = {
    en: { greet: "Hi, I'm Mira, the AI receptionist at BrightSmile Dental Care. Ask me about prices, opening hours or booking a visit. Tap the mic and talk, or type below.",
      ph: "Or type your question…", listening: "Listening… speak now", thinking: "Thinking…", speaking: "Speaking… (tap mic to interrupt)", idle: "Tap the mic and talk",
      noStt: "Voice input isn't supported in this browser. Please type, or use Chrome / Edge.", sugg: ["What are your opening hours?", "How much is teeth cleaning?", "I want to book an appointment"],
      cap: { name: "Name", phone: "Phone", email: "Email", need: "Need", preferredTime: "Time" }, noVoice: "No voice for this language on this device; replies are shown as text.", sub: "Mira · Online · EN" },
    bn: { greet: "আসসালামু আলাইকুম! আমি মিরা, ব্রাইটস্মাইল ডেন্টাল কেয়ারের এআই রিসেপশনিস্ট। দাম, খোলার সময় বা অ্যাপয়েন্টমেন্ট নিয়ে জিজ্ঞেস করুন। মাইকে চাপ দিয়ে কথা বলুন, বা নিচে লিখুন।",
      ph: "অথবা এখানে লিখুন…", listening: "শুনছি… এখন বলুন", thinking: "ভাবছি…", speaking: "বলছি… (থামাতে মাইকে চাপুন)", idle: "মাইকে চাপ দিয়ে কথা বলুন",
      noStt: "এই ব্রাউজারে ভয়েস ইনপুট নেই। লিখে পাঠান, বা Chrome / Edge ব্যবহার করুন।", sugg: ["আপনারা কখন খোলা থাকেন?", "স্কেলিং করাতে কত টাকা লাগে?", "আমি অ্যাপয়েন্টমেন্ট নিতে চাই"],
      cap: { name: "নাম", phone: "ফোন", email: "ইমেইল", need: "প্রয়োজন", preferredTime: "সময়" }, noVoice: "এই ডিভাইসে বাংলা ভয়েস নেই; উত্তর লেখা হিসেবে দেখানো হচ্ছে।", sub: "মিরা · অনলাইন · বাংলা" },
  };
  const state = { lang: localStorage.getItem("vw_lang") || "en", sid: sessionStorage.getItem("vw_sid") || "", muted: false, listening: false, busy: false, voiceMode: false, started: false };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, interimEl = null, voices = [];
  const synth = window.speechSynthesis;
  if (synth) { const lv = () => (voices = synth.getVoices()); lv(); synth.onvoiceschanged = lv; }

  const body = $("vwBody");
  function status(t, wave) { $("vwStatus").innerHTML = (wave ? '<span class="wave"><i></i><i></i><i></i><i></i></span>' : "") + (t || ""); }
  function bubble(role, text, via) {
    const d = document.createElement("div"); d.className = "msg " + role; d.textContent = text;
    if (via) { const s = document.createElement("span"); s.className = "via"; s.textContent = via; d.appendChild(s); }
    body.appendChild(d); body.scrollTop = body.scrollHeight; return d;
  }
  function renderSuggest() {
    const box = $("vwSuggest"); box.innerHTML = "";
    T[state.lang].sugg.forEach((q) => { const b = document.createElement("button"); b.textContent = q; b.onclick = () => send(q, "typed"); box.appendChild(b); });
  }
  function setLang(l) {
    state.lang = l; localStorage.setItem("vw_lang", l);
    document.querySelectorAll(".vw-lang button").forEach((b) => b.classList.toggle("on", b.dataset.lang === l));
    $("vwInput").placeholder = T[l].ph; $("vwSub").textContent = T[l].sub; renderSuggest(); status(T[l].idle);
    if (rec) { try { rec.abort(); } catch {} rec = null; }
  }
  function open() {
    $("vwPanel").classList.add("open"); $("vwLaunch").style.display = "none";
    if (!state.started) { state.started = true; bubble("agent", T[state.lang].greet); }
    status(T[state.lang].idle);
  }
  function close() { $("vwPanel").classList.remove("open"); $("vwLaunch").style.display = "flex"; stopAll(); }
  function stopAll() { state.voiceMode = false; if (rec) try { rec.abort(); } catch {} if (synth) synth.cancel(); setListening(false); }
  function setListening(on) { state.listening = on; $("vwMic").classList.toggle("listening", on); }

  function pickVoice(lang) {
    const want = lang === "bn" ? ["bn-BD", "bn-IN", "bn"] : ["en-US", "en-GB", "en"];
    for (const w of want) { const v = voices.find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(w.toLowerCase()) && /google|natural|online/i.test(v.name)) || voices.find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(w.toLowerCase())); if (v) return v; }
    return null;
  }
  function speak(text, lang, done) {
    if (state.muted || !synth) return done && done();
    const v = pickVoice(lang);
    if (!v && lang === "bn") { status(T.bn.noVoice); return done && done(); }
    synth.cancel();
    const parts = text.match(/[^.!?।]+[.!?।]*/g) || [text];
    let i = 0;
    status(T[state.lang].speaking, true);
    const next = () => {
      if (i >= parts.length) { status(T[state.lang].idle); return done && done(); }
      const u = new SpeechSynthesisUtterance(parts[i++].trim()); if (v) u.voice = v; u.lang = v ? v.lang : (lang === "bn" ? "bn-BD" : "en-US"); u.rate = 1.02;
      u.onend = next; u.onerror = () => { status(T[state.lang].idle); done && done(); };
      synth.speak(u);
    };
    next();
  }

  function renderCaptured(c) {
    const keys = Object.keys(T.en.cap).filter((k) => c && c[k]);
    $("vwCap").classList.toggle("show", keys.length > 0);
    $("vwCapRow").innerHTML = "";
    keys.forEach((k) => { const s = document.createElement("span"); s.className = "chip"; s.textContent = T[state.lang].cap[k] + ": " + c[k]; $("vwCapRow").appendChild(s); });
  }

  async function send(text, via) {
    text = String(text || "").trim(); if (!text || state.busy) return;
    $("vwSuggest").innerHTML = "";
    bubble("visitor", text, via === "voice" ? "🎙️ voice" : "⌨️ typed");
    state.busy = true; status(T[state.lang].thinking, true);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang: state.lang, sessionId: state.sid }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Error");
      state.sid = j.sessionId; sessionStorage.setItem("vw_sid", j.sessionId);
      bubble("agent", j.reply, j.source === "ai" ? "AI" : "");
      renderCaptured(j.captured);
      state.busy = false;
      speak(j.reply, /[\u0980-\u09FF]/.test(j.reply) ? "bn" : "en", () => { if (state.voiceMode) listen(); });
    } catch (e) {
      state.busy = false; bubble("agent", state.lang === "bn" ? "দুঃখিত, সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।" : "Sorry, there was a connection problem. Please try again."); status("");
    }
  }

  function listen() {
    if (!SR) { status(T[state.lang].noStt); bubble("agent", T[state.lang].noStt); return; }
    if (synth) synth.cancel();
    rec = new SR(); rec.lang = state.lang === "bn" ? "bn-BD" : "en-US"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let finalText = "";
    rec.onstart = () => { setListening(true); status(T[state.lang].listening, true); };
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript; }
      if (!interimEl) interimEl = bubble("interim", "");
      interimEl.textContent = (finalText + " " + interim).trim() || "…"; body.scrollTop = body.scrollHeight;
    };
    rec.onerror = (e) => { if (e.error === "not-allowed") { state.voiceMode = false; status("Microphone permission was blocked. Allow it in the browser, or type."); } };
    rec.onend = () => {
      setListening(false); if (interimEl) { interimEl.remove(); interimEl = null; }
      if (finalText.trim()) send(finalText, "voice"); else { state.voiceMode = false; status(T[state.lang].idle); }
    };
    try { rec.start(); } catch {}
  }

  $("vwMic").onclick = () => {
    if (state.listening) { stopAll(); status(T[state.lang].idle); return; }
    if (synth && synth.speaking) synth.cancel();
    state.voiceMode = true; listen();
  };
  $("vwFab").onclick = open; $("vwClose").onclick = close;
  document.querySelectorAll("[data-open-widget]").forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); open(); }));
  document.querySelectorAll(".vw-lang button").forEach((b) => (b.onclick = () => setLang(b.dataset.lang)));
  $("vwMute").onclick = () => { state.muted = !state.muted; $("vwMute").textContent = state.muted ? "🔇" : "🔊"; if (state.muted && synth) synth.cancel(); };
  $("vwSend").onclick = () => { const v = $("vwInput").value; $("vwInput").value = ""; send(v, "typed"); };
  $("vwInput").addEventListener("keydown", (e) => { if (e.key === "Enter") $("vwSend").click(); });
  setLang(state.lang);
  window.__vw = { open, send, setLang };
})();
