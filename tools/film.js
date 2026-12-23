// Films the demo: node tools/film.js <folder for frames> [part] [parts]   (needs Playwright)
// Every number on screen comes from the page itself; only the captions are added here.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path'), fs = require('fs');
const [out, part = 0, parts = 1] = process.argv.slice(2);
const FPS = 30, END = 28200;

function build() {
  const make = (k, size) => { openTable(TABLES[k], k, k); if (size) { S.size = size; learn(); } cancelAnimationFrame(timer); return chart; };
  const charts = [make('seattle'), make('newyork'), make('titanic', 8)];
  const stage = document.createElement('div'); stage.id = 'film';
  stage.innerHTML = `<style>
    body>*:not(#film){display:none!important}
    #film{position:fixed;inset:0;width:1920px;height:1080px;overflow:hidden;background:linear-gradient(100deg,#25898b,#1b7c7f 30%,#1b7c7f 75%,#12595c)}
    #film .grip{position:absolute;left:44px;width:34px;border-radius:17px;background:linear-gradient(90deg,#fff,#c3cdcd 45%,#8b9a9a);box-shadow:9px 12px 16px #0b3c3c88}
    #film .seal{position:absolute;left:0;right:0;top:70px;height:18px;background:#0f3b3c;border-top:4px solid #12595c;border-bottom:4px solid #58b3b1}
    #film .cap{position:absolute;left:124px;top:200px;width:500px;color:#fff;font:400 66px/1.12 "Titan One";text-shadow:0 3px 8px #0b3c3c;white-space:pre-line}
    #film .paper{position:absolute;left:672px;top:142px;width:1180px;height:834px;background:#fff;box-shadow:0 2px 2px #0003,10px 24px 44px #08333399;transform-origin:50% 0}
    #film svg{width:100%;height:100%;display:block}
    #film pre{margin:0;padding:34px 40px;font:500 23px/1.5 ui-monospace,"DejaVu Sans Mono",monospace;height:100%;overflow:hidden;color:#15201f}
    #film .m{position:absolute;top:-22px;width:52px;height:52px;border-radius:50%;box-shadow:4px 8px 9px #0007}
    #film h1{position:absolute;left:0;right:0;top:300px;justify-content:center;font-size:260px}
    #film .last{position:absolute;left:0;right:0;top:640px;text-align:center;color:#fff;font:800 58px/1.35 Atkinson;text-shadow:0 3px 8px #0b3c3c}
  </style><div class="seal"></div><i class="grip" style="top:-60px;height:112px"></i><i class="grip" style="top:130px;height:420px"></i><div class="cap"></div>`;
  const cap = stage.querySelector('.cap');
  const pins = '<i class="m" style="left:22%;background:radial-gradient(circle at 35% 30%,#ff8d86,#d8262c 45%,#97151a)"></i><i class="m" style="right:22%;background:radial-gradient(circle at 35% 30%,#ffeaa0,#f5b400 45%,#a97700)"></i>';
  document.body.appendChild(stage);
  const sheets = charts.map(c => {
    const d = document.createElement('div'); d.className = 'paper'; d.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg"></svg>' + pins; stage.appendChild(d);
    return { d, v: Sheet.draw(d.firstChild, c, 'A4', 'wide') };
  });
  const table = document.createElement('div'); table.className = 'paper'; table.innerHTML = '<pre></pre>' + pins; stage.appendChild(table);
  const rows = TABLES.seattle.split('\n').slice(1), cells = r => r.split(',').map((c, i) => c.padEnd([13, 9, 9, 8, 8, 10, 8, 4][i])).join('');
  const end = document.createElement('div'); end.append(document.querySelector('h1').cloneNode(true)); end.insertAdjacentHTML('beforeend', '<div class="last">Drop in your own spreadsheet.<br>Free and open source.</div>'); stage.appendChild(end);

  const ease = x => { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); };
  const show = (e, on) => e.style.display = on ? '' : 'none';
  const slide = (d, t, from) => { const k = ease((t - from) / 450); d.style.transform = `translateY(${(1 - k) * 1000}px) rotate(${(1 - k) * 5 - 0.5}deg)`; };
  const SCENES = [
    [0, 'This is an AI.\n\nIt runs on a fridge.', 0], [2900, 'It used to be 3,635 days of Seattle weather.', 't'],
    [6200, 'It learned from 7 years…', 0], [7900, '…then took a test on 3 years it had never seen.', 0],
    [13300, '74% right.\n\nAlways saying “No” gets 68%.', 0], [16100, 'New York?\n\nIt tells you not to bother.', 1], [20600, 'Want more questions? It can grow.', 2], [25300, '', 'e']];
  window.film = t => {
    const i = SCENES.filter(s => t >= s[0]).length - 1, [from, words, what] = SCENES[i];
    cap.textContent = words; show(cap, !!words);
    sheets.forEach((s, k) => show(s.d, what === k)); show(table, what === 't'); show(end, what === 'e');
    if (what === 't') { slide(table, t, from); const n = Math.floor(Math.pow(Math.max(0, t - from - 500) / 2800, 2.4) * (rows.length - 20)); table.firstChild.textContent = cells('month,rain,yest.,high,low,warmer,wind,rain tomorrow') + '\n\n' + rows.slice(Math.max(0, n), n + 21).map(cells).join('\n'); }
    if (what === 0) { const { v, d } = sheets[0]; if (from === 0) v.at(1e9); else v.at(t < 7900 ? -1 : t - 7900); if (from === 6200) slide(d, t, from); else d.style.transform = 'rotate(-0.5deg)'; }
    if (what === 1) { slide(sheets[1].d, t, from); sheets[1].v.at((t - from - 300) * 1.7); }
    if (what === 2) { slide(sheets[2].d, t, from); sheets[2].v.at((t - from - 300) * 1.6); }
  };
}

(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', e => { console.error(e); process.exit(1); });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await p.waitForFunction(() => document.fonts.check('20px "Titan One"') && view);
  await p.evaluate(build);
  fs.mkdirSync(out, { recursive: true });
  if (process.env.STILLS) for (const t of process.env.STILLS.split(',')) { await p.evaluate(t => film(t), +t); await p.screenshot({ path: `${out}/still-${t}.png` }); }
  else for (let f = +part; f < END / 1000 * FPS; f += +parts) { await p.evaluate(t => film(t), f * 1000 / FPS); await p.screenshot({ path: `${out}/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93 }); }
  await b.close();
})();
