/* Treezer's brain: reads a table, learns a small yes/no chart, and tests it on rows it never saw.
   Works in the browser and in Node. No dependencies. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Brain = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BLANK = /^(|na|n\/a|nan|null|none|\?|-|--|unknown)$/i;
  const YES = /^(yes|y|true|t)$/i, NO = /^(no|n|false|f)$/i;
  const MAX_ROWS = 50000;

  // ---------- reading the table ----------

  function parseTable(text) {
    text = text.replace(/^\uFEFF/, '');
    const delim = findDelimiter(text);
    const rows = [];
    let row = [], cell = '', quoted = false;
    const endRow = () => {
      row.push(cell.trim()); cell = '';
      if (row.some(c => c !== '')) rows.push(row);
      row = [];
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; }
      else if (c === delim) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n') endRow();
      else if (c === '\r') { if (text[i + 1] !== '\n') endRow(); }
      else cell += c;
    }
    if (cell !== '' || row.length) endRow();
    if (rows.length < 2) throw new Error('That needs a row of column names and some rows under it.');

    const width = rows[0].length;
    if (width < 2) throw new Error('That has only one column. It needs the answer in one column and some clues in others.');
    const seen = {};
    const names = rows[0].map((n, i) => {
      n = n || 'column ' + (i + 1);
      seen[n] = (seen[n] || 0) + 1;
      return seen[n] > 1 ? n + ' (' + seen[n] + ')' : n;
    });
    const total = rows.length - 1;
    let body = rows.slice(1).map(r => names.map((_, i) => r[i] === undefined ? '' : r[i]));
    if (body.length > MAX_ROWS) { // an even spread, in the original order
      const step = body.length / MAX_ROWS;
      body = Array.from({ length: MAX_ROWS }, (_, i) => body[Math.floor(i * step)]);
    }
    return { names, rows: body, total };
  }

  function findDelimiter(text) {
    // count separators outside quotes on the first few lines; the steadiest one wins
    const counts = { ',': [], ';': [], '\t': [], '|': [] };
    let quoted = false, line = 0, now = { ',': 0, ';': 0, '\t': 0, '|': 0 };
    for (let i = 0; i < text.length && line < 10; i++) {
      const c = text[i];
      if (c === '"') quoted = !quoted;
      else if (!quoted && c in now) now[c]++;
      else if (!quoted && c === '\n') {
        for (const d in now) { counts[d].push(now[d]); now[d] = 0; }
        line++;
      }
    }
    let best = ',', score = 0;
    for (const d in counts) {
      const c = counts[d];
      if (!c.length || !c[0]) continue;
      const s = c[0] * c.filter(x => x === c[0]).length / c.length;
      if (s > score) { score = s; best = d; }
    }
    return best;
  }

  const DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function toNumber(s, decimalComma) {
    s = s.replace(/^[^\d.,+-]{1,3}(?=[\d.,+-])/, '').replace(/\s*[%°a-zA-Z]{0,4}$/, '').replace(/[\s\u00a0]/g, '');
    if (decimalComma) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? parseFloat(s) : NaN;
  }

  /* Decides what each column holds. kinds: number, yesno, choice, or skip (with a reason). */
  function readColumns(table) {
    const out = [];
    table.names.forEach((name, i) => {
      const raw = table.rows.map(r => r[i]);
      const filled = raw.filter(v => !BLANK.test(v));
      const missing = raw.length - filled.length;
      const base = { name, missing, id: name };
      if (!filled.length) return out.push({ ...base, kind: 'skip', why: 'empty' });

      if (filled.every(v => DATE.test(v))) {
        const when = raw.map(v => { const m = DATE.exec(v); return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3])) : null; });
        out.push({ ...base, kind: 'skip', why: 'date' });
        out.push(choice({ ...base, id: name + ' · month', name: 'month' }, when.map(d => d && MONTHS[d.getUTCMonth()])));
        out.push(choice({ ...base, id: name + ' · weekday', name: 'weekday' }, when.map(d => d && DAYS[d.getUTCDay()])));
        return;
      }

      const distinct = new Set(filled.map(v => v.toLowerCase()));
      if (distinct.size === 1) return out.push({ ...base, kind: 'skip', why: 'always the same' });
      if (distinct.size === 2) {
        const words = [...distinct];
        const yes = words.find(w => YES.test(w) || w === '1'), no = words.find(w => NO.test(w) || w === '0');
        if (yes && no) return out.push({ ...base, kind: 'yesno', values: raw.map(v => BLANK.test(v) ? null : v.toLowerCase() === yes ? 1 : 0) });
      }

      const commas = filled.every(v => /^\S{0,3}\s?[+-]?[\d.]*(,\d+)?\s*\S{0,3}$/.test(v)) && filled.some(v => /,\d{1,2}(\D|$)/.test(v));
      const nums = filled.map(v => toNumber(v, commas));
      const good = nums.filter(v => !isNaN(v)).length;
      if (good >= filled.length * 0.95) {
        const values = raw.map(v => { const x = BLANK.test(v) ? NaN : toNumber(v, commas); return isNaN(x) ? null : x; });
        const rowNumber = distinct.size === raw.length && raw.length > 10 &&
          values.every((v, k) => v !== null && (k === 0 || v === values[k - 1] + 1));
        if (rowNumber) return out.push({ ...base, kind: 'skip', why: 'row number' });
        return out.push({ ...base, kind: 'number', values });
      }
      if (distinct.size > 12 && distinct.size > filled.length * 0.5) return out.push({ ...base, kind: 'skip', why: 'names or text' });
      out.push(choice(base, raw.map(v => BLANK.test(v) ? null : v)));
    });
    return out;
  }

  function choice(base, raw) {
    const spelled = new Map(); // first spelling of each value wins
    const values = raw.map(v => {
      if (v === null || v === undefined) return null;
      const k = v.toLowerCase();
      if (!spelled.has(k)) spelled.set(k, v);
      return spelled.get(k);
    });
    return { ...base, kind: 'choice', values, options: [...spelled.values()] };
  }

  /* Turns the chosen column into a short list of possible answers. */
  function readAnswer(col, limit) {
    if (col.kind === 'yesno') return { labels: ['No', 'Yes'], y: col.values.map(v => v === null ? -1 : v) };
    if (col.kind === 'number') {
      const vals = col.values.filter(v => v !== null), distinct = [...new Set(vals)].sort((a, b) => a - b);
      if (distinct.length > 6 || limit !== undefined && limit !== null) {
        if (limit === undefined || limit === null) limit = middle(vals);
        return { limit, labels: [say(limit) + ' or less', 'More than ' + say(limit)], y: col.values.map(v => v === null ? -1 : v > limit ? 1 : 0) };
      }
      return { labels: distinct.map(say), y: col.values.map(v => v === null ? -1 : distinct.indexOf(v)) };
    }
    const count = {};
    col.values.forEach(v => { if (v !== null) count[v] = (count[v] || 0) + 1; });
    let labels = Object.keys(count).sort((a, b) => count[b] - count[a]);
    const extra = labels.length > 8;
    if (extra) labels = labels.slice(0, 7).concat('Something else');
    const at = new Map(labels.map((l, i) => [l, i]));
    return { labels, y: col.values.map(v => v === null ? -1 : at.has(v) ? at.get(v) : 7) };
  }

  function middle(vals) {
    const s = vals.slice().sort((a, b) => a - b), d = [...new Set(s)];
    let k = d.indexOf(s[Math.floor(s.length / 2)]);
    if (k === d.length - 1) k--;
    return roundest(d[k], d[k + 1]);
  }

  // ---------- numbers a person would say ----------

  /* The number with the fewest digits in [a, b). "More than 20" beats "more than 19.73". */
  function roundest(a, b) {
    if (a < 0 && b > 0) return 0;
    for (let p = Math.ceil(Math.log10(Math.max(Math.abs(a), Math.abs(b), 1e-12))) + 1; p > -12; p--) {
      for (const m of [1, 0.5]) {
        const step = m * Math.pow(10, p), k = Math.ceil(a / step - 1e-9);
        const v = tidy(k * step);
        if (v >= a && v < b) return v;
      }
    }
    return a;
  }
  const tidy = v => +v.toPrecision(12);
  function say(v) {
    const s = String(tidy(v));
    return Math.abs(v) >= 10000 && !/e/.test(s) ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : s;
  }

  // ---------- questions ----------

  /* Every yes/no question the chart may ask, worked out from the learning rows only. */
  function makeQuestions(cols, rows, most) {
    const qs = [];
    for (const col of cols) {
      if (col.kind === 'yesno') qs.push({ col, type: 'is1' });
      else if (col.kind === 'number') {
        const v = rows.map(r => col.values[r]).filter(x => x !== null).sort((a, b) => a - b);
        const d = [...new Set(v)], cuts = new Set();
        if (d.length <= most) for (let i = 0; i + 1 < d.length; i++) cuts.add(roundest(d[i], d[i + 1]));
        else for (let i = 1; i < most; i++) {
          const a = v[Math.floor(i / most * v.length)], b = v[Math.floor((i + 1) / most * v.length)];
          if (b > a) cuts.add(roundest(a, b));
          else { const j = d.indexOf(a); if (j + 1 < d.length) cuts.add(roundest(a, d[j + 1])); if (j > 0) cuts.add(roundest(d[j - 1], a)); }
        }
        cuts.forEach(cut => { if (cut < d[d.length - 1]) qs.push({ col, type: 'more', cut }); });
      } else {
        const count = {};
        rows.forEach(r => { const v = col.values[r]; if (v !== null) count[v] = (count[v] || 0) + 1; });
        const opts = Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, 40);
        if (opts.length === 2) qs.push({ col, type: 'is', of: [opts[0]] });
        else if (opts.length > 2) opts.forEach(o => qs.push({ col, type: 'is', of: [o] }));
        // runs of months, because seasons are how people think about them
        if (opts.length > 6 && opts.every(o => MONTHS.includes(o)))
          for (let s = 0; s < 12; s++) for (let n = 2; n <= 6; n++)
            qs.push({ col, type: 'is', of: Array.from({ length: n }, (_, k) => MONTHS[(s + k) % 12]), run: true });
      }
    }
    return qs;
  }

  const ask = (q, r) => { // 1 yes, 0 no, -1 not known
    const v = q.col.values[r];
    if (v === null) return -1;
    if (q.type === 'more') return v > q.cut ? 1 : 0;
    if (q.type === 'is') return q.of.includes(v) ? 1 : 0;
    return v;
  };

  // ---------- learning ----------

  const best = c => { let b = 0; for (let i = 1; i < c.length; i++) if (c[i] > c[b]) b = i; return b; };
  const sum = c => c.reduce((a, b) => a + b, 0);
  const gini = c => { const n = sum(c); let s = 0; for (const x of c) s += x * x; return n ? n - s / n : 0; };

  function grow(A, rows, y, k, depth, minLeaf) {
    const count = new Array(k).fill(0);
    rows.forEach(r => count[y[r]]++);
    const node = { count, n: rows.length, answer: best(count) };
    if (depth === 0 || rows.length < 2 * minLeaf || gini(count) === 0) return node;

    const whole = gini(count);
    let top = null;
    const yes = new Array(k), no = new Array(k);
    for (let q = 0; q < A.length; q++) {
      const a = A[q].answers;
      yes.fill(0); no.fill(0);
      let unknown = null;
      for (const r of rows) {
        if (a[r] === 1) yes[y[r]]++;
        else if (a[r] === 0) no[y[r]]++;
        else (unknown = unknown || new Array(k).fill(0))[y[r]]++;
      }
      const ny = sum(yes), nn = sum(no);
      if (ny < minLeaf || nn < minLeaf) continue;
      const other = ny > nn ? yes : no; // "don't know" follows the busier side
      if (unknown) unknown.forEach((x, i) => other[i] += x);
      const gain = whole - gini(yes) - gini(no);
      if (gain > 1e-9 && (!top || gain > top.gain * 1.0001)) top = { q, gain, usual: ny > nn ? 1 : 0 };
    }
    if (!top) return node;
    const L = [], R = [], a = A[top.q].answers;
    for (const r of rows) ((a[r] === -1 ? top.usual : a[r]) ? L : R).push(r);
    node.q = A[top.q]; node.usual = top.usual;
    node.yes = grow(A, L, y, k, depth - 1, minLeaf);
    node.no = grow(A, R, y, k, depth - 1, minLeaf);
    return node;
  }

  /* For every size up to `max` answers, the trimmed chart that gets the most learning rows right. */
  function trims(node, max) {
    const leaf = { right: node.count[node.answer], tree: { count: node.count, n: node.n, answer: node.answer } };
    const out = [null, leaf];
    if (node.q) {
      const a = trims(node.yes, max - 1), b = trims(node.no, max - 1);
      for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length && i + j <= max; j++) {
        const right = a[i].right + b[j].right;
        if (!out[i + j] || right > out[i + j].right)
          out[i + j] = { right, tree: { count: node.count, n: node.n, answer: node.answer, q: node.q, usual: node.usual, yes: a[i].tree, no: b[j].tree } };
      }
    }
    for (let s = 2; s < out.length; s++) if (!out[s] || out[s].right <= out[s - 1].right) out[s] = out[s - 1];
    return out;
  }

  const follow = (node, r) => {
    while (node.q) { const a = node.q.answers[r]; node = (a === -1 ? node.usual : a) ? node.yes : node.no; }
    return node;
  };

  function random(seed) { // mulberry32
    return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* opts: target (column id), use (ids of columns it may ask about), size ('auto' or a number of answers),
           hide ('random' or 'last'), limit (for number answers), seed */
  function learn(table, cols, opts) {
    const target = cols.find(c => c.id === opts.target);
    const { labels, y, limit } = readAnswer(target, opts.limit);
    const clues = cols.filter(c => c.kind !== 'skip' && c.name !== target.name && c.id !== target.id && (!opts.use || opts.use.includes(c.id)));
    const usable = y.map((v, i) => v >= 0 ? i : -1).filter(i => i >= 0);
    if (usable.length < 20) throw new Error('Only ' + usable.length + ' rows have an answer. It needs at least 20, and a few hundred is better.');
    if (labels.length < 2) throw new Error('Every row has the same answer, so there is nothing to learn.');
    if (!clues.length) throw new Error('Tick at least one thing it may ask about.');
    const rnd = random(opts.seed || 1), k = labels.length;

    // Hide 3 rows in 10. Identical rows stay together, so a hidden row can't have a twin in the learning pile.
    let groups;
    if (opts.hide === 'last') groups = usable.map(r => [r]);
    else {
      const twins = new Map();
      usable.forEach(r => { const key = clues.map(c => c.values[r]).join('\u0001') + '\u0001' + y[r]; twins.has(key) ? twins.get(key).push(r) : twins.set(key, [r]); });
      groups = shuffle([...twins.values()], rnd);
    }
    const want = Math.round(usable.length * 0.7), study = [], hidden = [], fold = {};
    groups.forEach((g, i) => { if (study.length < want) { study.push(...g); g.forEach(r => fold[r] = i % 5); } else hidden.push(...g); });
    if (!hidden.length) throw new Error('Nearly every row is a copy of another, so there is nothing left to test on.');

    const qs = makeQuestions(clues, study, study.length > 5000 ? 24 : 40);
    qs.forEach(q => { q.answers = new Int8Array(y.length); usable.forEach(r => q.answers[r] = ask(q, r)); });

    // Choose the size by practising: learn from four fifths of the learning rows, check on the other fifth.
    const MAX = 8, minLeaf = n => Math.max(3, Math.round(n * 0.015));
    let size = opts.size;
    if (!size || size === 'auto') {
      const wins = new Array(MAX + 1).fill(0);
      const rounds = study.length < 600 ? 4 : 1;
      for (let t = 0; t < rounds; t++) {
        if (t) { const ids = shuffle(groups.map((_, i) => i), rnd); groups.forEach((g, i) => g.forEach(r => { if (r in fold) fold[r] = ids[i] % 5; })); }
        for (let f = 0; f < 5; f++) {
          const a = study.filter(r => fold[r] !== f), b = study.filter(r => fold[r] === f);
          const t = trims(grow(qs, a, y, k, 5, minLeaf(a.length)), MAX);
          for (let s = 1; s <= MAX; s++) { const tree = (t[s] || t[t.length - 1]).tree; b.forEach(r => { if (follow(tree, r).answer === y[r]) wins[s]++; }); }
        }
      }
      const acc = wins.map(w => w / rounds / study.length), top = Math.max(...acc);
      const slack = 0.5 * Math.sqrt(top * (1 - top) / study.length); // a smaller chart wins a near tie
      size = 1; while (acc[size] < top - slack) size++;
    }
    const t = trims(grow(qs, study, y, k, 5, minLeaf(study.length)), size);
    const tree = clean((t[size] || t[t.length - 1]).tree);

    // The test. This is the first time the hidden rows are used.
    const usual = tree.answer;
    let right = 0, baseline = 0, onlyChart = 0, onlyBase = 0;
    const paths = hidden.map(r => {
      const steps = []; let node = tree;
      while (node.q) { const a = ask(node.q, r), go = a === -1 ? node.usual : a; steps.push(go); node = go ? node.yes : node.no; }
      const ok = node.answer === y[r], base = usual === y[r];
      node.seen++; if (ok) { node.right++; right++; }
      if (base) baseline++;
      if (ok && !base) onlyChart++;
      if (base && !ok) onlyBase++;
      return { steps, ok, truth: y[r] };
    });
    return {
      tree, labels, paths, limit, target: target.name,
      score: { right, n: hidden.length, baseline, usual, study: study.length, range: wilson(right, hidden.length), better: signTest(onlyChart, onlyBase) < 0.05 }
    };
  }

  /* With few rows, the score depends a lot on which ones got hidden. This hides others and starts again, up to
     20 times (fewer if that would take over a second), and says how the scores spread. */
  function retry(table, cols, opts) {
    const scores = [], began = Date.now(); let ahead = 0;
    for (let seed = 2; seed <= 21 && (scores.length < 5 || Date.now() - began < 1000); seed++) {
      const { right, n, baseline } = learn(table, cols, { ...opts, seed }).score;
      scores.push(right / n); if (right > baseline) ahead++;
    }
    scores.sort((a, b) => a - b);
    const k = scores.length;
    return { tries: k, ahead, low: scores[0], high: scores[k - 1], middle: (scores[k - 1 >> 1] + scores[k >> 1]) / 2 };
  }

  function clean(node) { // a plain copy, without the working-out
    const o = { answer: node.answer, n: node.n, seen: 0, right: 0 };
    if (node.q) { const { col, type, cut, of, run } = node.q; o.q = { col, type, cut, of, run }; o.usual = node.usual; o.yes = clean(node.yes); o.no = clean(node.no); }
    return o;
  }

  function wilson(x, n) {
    const z = 1.96, p = x / n, d = 1 + z * z / n, m = p + z * z / (2 * n), e = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return [Math.max(0, (m - e) / d), Math.min(1, (m + e) / d)];
  }
  /* Chance of the chart beating "always say the usual answer" by this much through luck alone. */
  function signTest(a, b) {
    const n = a + b; if (!n) return 1;
    let logC = -n * Math.LN2, p = 0;
    for (let i = 0; i <= n; i++) { if (i >= a) p += Math.exp(logC); logC += Math.log((n - i) / (i + 1)); }
    return Math.min(1, p);
  }

  /* Default wording for a question. */
  function word(q) {
    const name = q.col.name.replace(/[_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
    if (q.type === 'is1') return cap(name.replace(/\?$/, '')) + '?';
    if (q.type === 'more') return 'Is ' + name + ' more than ' + say(q.cut) + '?';
    if (q.run) return 'Is it ' + q.of[0] + ' to ' + q.of[q.of.length - 1] + '?';
    return 'Is ' + (q.col.name === 'month' || q.col.name === 'weekday' ? 'it' : (/^(a|an|the|my|your) /i.test(name) ? '' : 'the ') + name) + ' ' + q.of[0] + '?';
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  return { parseTable, readColumns, readAnswer, learn, retry, word, say, cap, roundest };
});
