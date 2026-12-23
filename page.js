'use strict';
const $ = id => document.getElementById(id);
document.head.appendChild(document.createElement('style')).textContent = FONTS;
const pageRule = document.head.appendChild(document.createElement('style'));

const RED = ['#d8262c', '#fff'], BLUE = ['#1c56c4', '#fff'], YELLOW = ['#ffc21a', '#15201f'], GREEN = ['#1c8a45', '#fff'],
  PURPLE = ['#7b3fb5', '#fff'], ORANGE = ['#f0781e', '#15201f'], SKY = ['#8fd6ee', '#15201f'], PINK = ['#f59ac0', '#15201f'];
const PALETTE = [RED, BLUE, YELLOW, GREEN, PURPLE, ORANGE, SKY, PINK];

'TREEZER'.split('').forEach((c, i) => {
  const s = document.createElement('span');
  s.textContent = c; s.style.color = [RED, YELLOW, SKY, ORANGE, PINK, YELLOW, RED][i][0];
  s.style.transform = `rotate(${[-7, 4, -3, 8, -5, 3, 9][i]}deg) translateY(${[2, -4, 3, -1, 5, -3, 2][i]}px)`;
  document.querySelector('h1').appendChild(s);
});

const weather = city => ({
  name: 'Umbrella, ' + city, target: 'rain_tomorrow', hide: 'last', title: 'Do I need an umbrella tomorrow?', noun: 'days',
  labels: ['No', 'Umbrella'], colors: [YELLOW, BLUE],
  ask: { rain_today: 'Did it rain today?', rain_yesterday: 'Did it rain yesterday?', high_c: 'Did today get above {x}°C?', low_c: 'Did last night stay above {x}°C?', warmer_than_yesterday: 'Was today warmer than yesterday?', wind_kmh: 'Was the wind above {x} km/h?' },
  about: `Ten years of daily weather in ${city} (2016 to 2025, NOAA). “Rain” means at least 1 mm. The hidden rows are the newest three years.`
});
const EXAMPLES = {
  seattle: weather('Seattle'),
  newyork: weather('New York'),
  titanic: { name: 'Titanic', target: 'survived', title: 'Would you have survived the Titanic?', noun: 'passengers', labels: ['No', 'Yes'],
    ask: { sex: 'Are you {x}?', age: 'Are you over {x}?', class: 'Is your ticket {x} class?', siblings_or_spouse_aboard: 'Are more than {x} siblings or a spouse with you?', parents_or_children_aboard: 'Are more than {x} parents or children with you?' },
    about: '891 real passengers.' },
  penguins: { name: 'Penguins', target: 'species', title: 'Which penguin is that?', noun: 'penguins', colors: [ORANGE, BLUE, PURPLE],
    ask: { island: 'Are you on {x} island?', bill_length_mm: 'Is its bill longer than {x} mm?', bill_depth_mm: 'Is its bill deeper than {x} mm?', flipper_length_mm: 'Is its flipper longer than {x} mm?', body_mass_g: 'Does it weigh more than {x} g?', sex: 'Is it {x}?' },
    about: '344 penguins measured near Palmer Station, Antarctica.' },
  candy: { name: 'Candy', target: 'win_percent', title: 'Will people like this candy?', noun: 'candies', labels: ['Not much', 'Yes'], colors: [PURPLE, ORANGE],
    ask: { chocolate: 'Is there chocolate in it?', fruity: 'Is it fruity?', caramel: 'Is there caramel in it?', nutty: 'Are there nuts in it?', nougat: 'Is there nougat in it?', crispy: 'Is there wafer in it?', hard: 'Is it a hard candy?', bar: 'Is it a bar?', many_in_a_bag: 'Do many come in one bag?' },
    about: '85 candies, from a FiveThirtyEight vote. “Yes” means it won more than the middle candy did.' }
};
const RISKY = /diagnos|disease|cancer|tumou?r|patient|symptom|diabet|stroke|cardi|cholest|glucose|insulin|medic|dose|hire|hiring|applicant|candidate|resume|loan|credit|mortgage|arrest|crime|recidiv|edible|poison|mushroom|suicid/i;

let S = null;      // the open table and settings
let chart = null;  // the chart on the sheet
let view = null;   // its drawing
let timer = 0;

// ---------- opening tables ----------

function openTable(text, name, example) {
  try {
    const table = Brain.parseTable(text), cols = Brain.readColumns(table);
    const ex = EXAMPLES[example], open = cols.filter(c => c.kind !== 'skip');
    if (open.length < 2) throw new Error('It needs one column with the answer and at least one with a clue. Columns of names, free text or a single repeated value can\'t be used.');
    // guess the answer column: the last one with only a few different values, otherwise the last one
    const few = open.filter(c => c.kind === 'yesno' || c.kind === 'choice' && c.options.length <= 8);
    const target = ex ? ex.target : (few.length ? few[few.length - 1] : open[open.length - 1]).id;
    S = { table, cols, ex, example, name, target, off: new Set(), size: 'auto', hide: ex && ex.hide || 'random', edits: {}, limit: null };
  } catch (e) { return complain(e.message); }
  history.replaceState(null, '', location.pathname + location.search);
  $('settings').hidden = false; $('received').hidden = true;
  document.querySelectorAll('#samples button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === example));
  settings(); learn();
}

function complain(msg) { $('problem').textContent = msg; $('problem').hidden = !msg; }

function settings() {
  const open = S.cols.filter(c => c.kind !== 'skip');
  $('target').replaceChildren(...open.map(c => new Option(c.id.replace(/_/g, ' '), c.id, false, c.id === S.target)));
  $('clues').replaceChildren(...open.filter(c => c.id !== S.target).map(c => {
    const l = document.createElement('label'), i = document.createElement('input');
    i.type = 'checkbox'; i.checked = !S.off.has(c.id);
    i.onchange = () => { i.checked ? S.off.delete(c.id) : S.off.add(c.id); learn(); };
    l.append(i, c.id.replace(/_/g, ' '));
    return l;
  }));
  const left = S.cols.filter(c => c.kind === 'skip' && c.why !== 'date');
  $('skipped').textContent = left.length ? 'Left out: ' + left.map(c => `${c.name} (${c.why})`).join(', ') + '.' : '';
  $('size').value = S.size; $('hide').value = S.hide;
}

// ---------- learning ----------

const usedBy = () => S.cols.filter(c => c.kind !== 'skip' && c.id !== S.target && !S.off.has(c.id)).map(c => c.id);
const nice = s => s.replace(/_/g, ' ').trim();

function learn() {
  let m;
  try {
    const opts = { target: S.target, use: usedBy(), size: S.size, hide: S.hide, limit: S.limit };
    m = Brain.learn(S.table, S.cols, opts);
    if (S.hide === 'random' && m.score.n + m.score.study < 2000) {
      const luck = m.score.luck = Brain.retry(S.table, S.cols, opts);
      if (luck.ahead < 0.8 * luck.tries) m.score.better = false; // one good split isn't enough
    }
  }
  catch (e) { return complain(e.message); }
  complain('');
  const ex = S.ex && S.ex.target === S.target && S.ex, col = S.cols.find(c => c.id === S.target);
  $('limitrow').style.display = m.limit === undefined ? 'none' : ''; $('limit').value = m.limit;

  const words = {}, wordKey = {}, defaults = {};
  let unsure = false;
  (function walk(n, path) {
    if (!n.q) return;
    const q = n.q, t = ex && ex.ask && ex.ask[q.col.name];
    wordKey[path] = ['q', q.col.id, q.type, q.cut, q.of].join('|');
    defaults[path] = t && !q.run ? t.replace('{x}', q.type === 'more' ? Brain.say(q.cut) : q.of ? q.of[0] : '') : Brain.word(q);
    words[path] = S.edits[wordKey[path]] || defaults[path];
    if (q.col.missing) unsure = true;
    walk(n.yes, path + 'y'); walk(n.no, path + 'n');
  })(m.tree, '');

  const labels = (ex && ex.labels || m.labels).map((l, i) => S.edits['a|' + S.target + '|' + i] || Brain.cap(String(l)));
  const ask = nice(S.target).replace(/\?$/, '');
  const title = S.edits['title|' + S.target] || (ex ? ex.title : col.kind === 'yesno' ? Brain.cap(ask) + '?' : col.kind === 'number' && m.limit !== undefined ? 'How much ' + ask + '?' : 'Which ' + ask + '?');
  const colors = ex && ex.colors || PALETTE;
  const risky = !S.ex && [S.name, ...S.cols.map(c => c.name)].find(n => RISKY.test(n));
  chart = { tree: m.tree, labels, title, words, wordKey, colors, noun: ex ? ex.noun : 'rows', score: m.score, unsure, caution: !!risky };
  render(true); notes(m, risky);
}

function notes(m, risky) {
  const out = [], p = (t, c) => { const e = document.createElement('p'); e.textContent = t; if (c) e.className = c; out.push(e); return e; };
  const s = m.score, pct = x => Math.round(100 * x) + '%', leaves = (function n(t) { return t.q ? n(t.yes) + n(t.no) : 1; })(m.tree);
  if (risky) p('This looks like it could affect someone\'s health, job, money or safety. Use the chart to learn about the data, not to decide about people.', 'warn');
  if (!m.tree.q) p('Nothing it was allowed to ask beat always giving the same answer. Better clues or more rows might help.', 'warn');
  else if (!s.better) p('It didn\'t clearly beat always giving the same answer, so don\'t trust it yet.', 'warn');
  if (m.tree.q && s.right / s.n >= 0.985 && leaves <= m.labels.length) p(`Almost perfect from very few questions. Check that “${nice(m.tree.q.col.name)}” isn't the answer in disguise.`, 'warn');
  if (S.ex && S.ex.target === S.target) p(S.ex.about);
  const hid = `${s.n.toLocaleString('en')} rows were hidden before learning started.`;
  p(s.luck ? `${hid} With a table this small, which rows get hidden matters a lot, so it also hid different ones and started over ${s.luck.tries} times. Trust the “usually about” number more than the big one.`
    : `${hid} If new rows are like these, expect ${pct(s.range[0])} to ${pct(s.range[1])} right.`);
  if (S.table.total > S.table.rows.length) p(`The file has ${S.table.total.toLocaleString('en')} rows. It used ${S.table.rows.length.toLocaleString('en')}, evenly spread.`);
  p('Click any words on the sheet to change them.');
  $('notes').replaceChildren(...out);
}

// ---------- the sheet ----------

function render(animate) {
  cancelAnimationFrame(timer);
  view = Sheet.draw($('sheet'), chart, $('paper').value, $('turn').value);
  document.querySelector('.hung').style.maxWidth = view.W > view.H ? 'max(840px, min(1180px, calc((100vh - 270px) * 1.41)))' : '760px';
  pageRule.textContent = `@page{size:${$('paper').value} ${view.W > view.H ? 'landscape' : 'portrait'};margin:0}`;
  $('asker').hidden = true;
  if (animate) play();
}
function play() {
  cancelAnimationFrame(timer);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return view.at(view.length);
  const t0 = performance.now(), v = view;
  (function tick(now) { const t = Math.max(0, now - t0); v.at(t); if (t < v.length) timer = requestAnimationFrame(tick); })(t0);
}
const finish = () => { cancelAnimationFrame(timer); view.at(view.length); light(null); };
function light(path) { // marks the way taken, on top of the other lines
  for (const p in view.routes) {
    const on = path !== null && path.startsWith(p);
    view.routes[p].setAttribute('stroke', on ? '#f08a00' : '#15201f');
    if (on) view.routes[p].parentNode.appendChild(view.routes[p]);
  }
}

// change the wording by clicking it
function edit(g) {
  finish();
  const key = g.dataset.edit, box = g.getBoundingClientRect(), hung = document.querySelector('.hung'), h = hung.getBoundingClientRect();
  const was = key === 'title' ? chart.title : key[0] === 'q' ? chart.words[key.slice(1)] : chart.labels[+key.slice(1)];
  const t = document.createElement('textarea'); t.className = 'editor'; t.value = was; t.maxLength = 120; t.setAttribute('aria-label', 'New wording');
  const w = Math.max(box.width, 170);
  Object.assign(t.style, { left: Math.max(0, Math.min(h.width - w, box.left + box.width / 2 - h.left - w / 2)) + 'px', top: box.top - h.top + 'px', width: w + 'px', height: Math.max(box.height, 60) + 'px' });
  hung.appendChild(t); t.focus(); t.select();
  let over = false;
  const close = save => {
    if (over) return; over = true;
    const v = t.value.trim().replace(/\s+/g, ' '); t.remove();
    if (!save || !v || v === was) return;
    if (key === 'title') { chart.title = v; if (S) S.edits['title|' + S.target] = v; }
    else if (key[0] === 'q') { const p = key.slice(1); chart.words[p] = v; if (S) S.edits[chart.wordKey[p]] = v; }
    else { chart.labels[+key.slice(1)] = v; if (S) S.edits['a|' + S.target + '|' + key.slice(1)] = v; }
    render(false);
  };
  t.onblur = () => close(true);
  t.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); close(true); } if (e.key === 'Escape') close(false); };
}
$('sheet').addEventListener('click', e => { const g = e.target.closest('.edit'); if (g) edit(g); });
$('sheet').addEventListener('keydown', e => { const g = e.target.closest('.edit'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); edit(g); } });

// ask the questions one at a time
function ask(path) {
  finish();
  let node = chart.tree; for (const c of path) node = c === 'y' ? node.yes : node.no;
  light(path);
  const box = $('asker'), b = document.createElement('b'), btn = (t, f) => { const x = document.createElement('button'); x.textContent = t; x.onclick = f; return x; };
  const close = btn('Close', () => { box.hidden = true; light(null); $('ask').focus(); });
  let kids;
  if (node.q) {
    b.textContent = chart.words[path];
    kids = [b, btn('Yes', () => ask(path + 'y')), btn('No', () => ask(path + 'n')), btn('Not sure', () => ask(path + (node.usual ? 'y' : 'n'))), close];
  } else {
    b.className = 'says'; b.textContent = chart.labels[node.answer];
    const how = document.createElement('span'); how.textContent = node.seen ? `${node.right} of the ${node.seen} hidden ${chart.noun} that ended here were right.` : 'No hidden rows ended here.';
    kids = [b, how, btn('Start again', () => ask('')), close];
  }
  box.replaceChildren(...kids); box.hidden = false; kids[node.q ? 1 : 2].focus({ preventScroll: true });
}

// ---------- taking it away ----------

$('print').onclick = () => { finish(); window.print(); };
addEventListener('beforeprint', () => view && finish());
$('ask').onclick = () => ask('');
$('test').onclick = play;
$('paper').onchange = $('turn').onchange = () => render(false);

function flash(b, text) { const was = b.dataset.was || b.textContent; b.dataset.was = was; b.textContent = text; setTimeout(() => b.textContent = was, 1800); }

async function picture() {
  finish();
  const copy = $('sheet').cloneNode(true), st = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  st.textContent = FONTS; copy.prepend(st); copy.setAttribute('width', view.W); copy.setAttribute('height', view.H);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  await img.decode();
  const c = document.createElement('canvas'); c.width = view.W * 2; c.height = view.H * 2;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/png'));
}
$('png').onclick = async () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(await picture());
  a.download = (chart.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'chart') + '.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

// A link carries the chart itself: wording, answers, counts and score. It never carries rows.
const pump = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
async function toLink() {
  const slim = n => n.q ? [n.answer, n.n, n.usual, slim(n.yes), slim(n.no)] : [n.answer, n.n, n.seen, n.right];
  const { labels, title, words, colors, noun, score, unsure, caution } = chart;
  const json = JSON.stringify({ t: slim(chart.tree), l: labels, h: title, w: words, c: labels.map((_, i) => PALETTE.indexOf(colors[i])), o: noun, s: score, u: unsure, x: caution });
  const z = await pump(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  return location.href.split('#')[0] + '#c=' + btoa(String.fromCharCode(...z)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function fromLink(hash) {
  const bytes = Uint8Array.from(atob(hash.slice(3).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const d = JSON.parse(new TextDecoder().decode(await pump(bytes, new DecompressionStream('deflate-raw'))));
  const str = s => String(s).slice(0, 120), int = x => { if (!Number.isInteger(x) || x < 0) throw 0; return x; };
  const labels = d.l.slice(0, 8).map(str), words = {}; let unsure = !!d.u;
  const grow = (a, path) => {
    if (path.length > 5 || !labels[a[0]]) throw 0;
    if (!Array.isArray(a[3])) { if (a[3] > a[2]) throw 0; return { answer: a[0], n: int(a[1]), seen: int(a[2]), right: int(a[3]) }; }
    words[path] = str(d.w[path]);
    return { answer: a[0], n: int(a[1]), q: true, usual: a[2] ? 1 : 0, yes: grow(a[3], path + 'y'), no: grow(a[4], path + 'n') };
  };
  const tree = grow(d.t, ''), s = d.s;
  ['right', 'n', 'baseline', 'usual', 'study'].forEach(k => int(s[k]));
  S = null;
  chart = { tree, labels, words, title: str(d.h), colors: labels.map((_, i) => PALETTE[d.c[i]] || PALETTE[i]), noun: str(d.o), score: { ...s, better: !!s.better, luck: s.luck && Number.isFinite(s.luck.middle) ? s.luck : null }, unsure, caution: !!d.x };
  $('settings').hidden = true; $('received').hidden = false; $('notes').replaceChildren(); complain('');
  document.querySelectorAll('#samples button').forEach(b => b.setAttribute('aria-pressed', false));
  render(true);
}
$('share').onclick = async e => {
  const link = await toLink();
  try { await navigator.clipboard.writeText(link); flash(e.target, 'Copied'); } catch { prompt('Copy this link:', link); }
};

// ---------- wiring ----------

for (const k in EXAMPLES) {
  const b = document.createElement('button'); b.textContent = EXAMPLES[k].name; b.dataset.k = k;
  b.onclick = () => openTable(TABLES[k], k, k); $('samples').appendChild(b);
}
for (let i = 2; i <= 8; i++) $('size').add(new Option(`Up to ${i} endings`, i));
$('target').onchange = e => { S.target = e.target.value; S.limit = null; settings(); learn(); };
$('limit').onchange = e => { const v = parseFloat(e.target.value); S.limit = isNaN(v) ? null : v; learn(); };
$('size').onchange = e => { S.size = e.target.value === 'auto' ? 'auto' : +e.target.value; learn(); };
$('hide').onchange = e => { S.hide = e.target.value; learn(); };

const readFile = async f => {
  if (!f) return;
  if (/\.(xlsx?|ods|numbers)$/i.test(f.name)) return complain('That is a spreadsheet file. Save it as CSV first, or copy the cells and use “Paste a table”.');
  openTable(await f.text(), f.name);
};
$('open').onclick = () => $('file').click();
$('file').onchange = e => { readFile(e.target.files[0]); e.target.value = ''; };
$('paste').onclick = () => { $('pasted').value = ''; $('pastebox').returnValue = ''; $('pastebox').showModal(); };
$('pastebox').onclose = () => { if ($('pastebox').returnValue === 'ok' && $('pasted').value.trim()) openTable($('pasted').value, 'pasted table'); };
addEventListener('paste', e => {
  if (/TEXTAREA|INPUT/.test(e.target.tagName)) return;
  const t = e.clipboardData.getData('text'); if (t.includes('\n')) openTable(t, 'pasted table');
});
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('dropping'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('dropping'); readFile(e.dataTransfer.files[0]); });

const start = () => location.hash.startsWith('#c=')
  ? fromLink(location.hash).catch(() => { openTable(TABLES.seattle, 'seattle', 'seattle'); complain('That link is damaged or cut short, so here is an example instead.'); })
  : openTable(TABLES.seattle, 'seattle', 'seattle');
addEventListener('hashchange', () => { if (location.hash.startsWith('#c=')) start(); });
Promise.all(['400 20px "Titan One"', '500 20px Atkinson', '800 20px Atkinson'].map(f => document.fonts.load(f))).then(start, start);
