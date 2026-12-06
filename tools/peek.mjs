import pkg from "/workspace/portfolio/tools/node_modules/playwright-core/index.js";
const { chromium } = pkg;
const base = process.argv[2] || "http://localhost:4520";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto(base + "/"); await p.waitForTimeout(800);
await p.screenshot({ path: "/tmp/avr-a.png" });
await p.click("#vwFab"); 
for (const m of ["What are your opening hours?", "I'd like a teeth whitening appointment", "My name is Farhana Islam", "01700000003", "Saturday 11 am"]) { await p.fill("#vwInput", m); await p.press("#vwInput", "Enter"); await p.waitForFunction(() => !document.querySelector("#vwStatus").textContent.includes("Thinking"), null, {timeout: 30000}); await p.waitForTimeout(400); }
await p.screenshot({ path: "/tmp/avr-b.png" });
await p.goto(base + "/dashboard"); await p.waitForTimeout(1200);
await p.screenshot({ path: "/tmp/avr-c.png" });
await b.close();
