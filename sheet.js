/* Draws the printed sheet as one SVG. chart: {tree, labels, colors, title, noun, score, words, caution, unsure} */
const Sheet = (() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#15201f';
  const SIZES = { A4: [794, 1123], Letter: [816, 1056] };
  const pen = document.createElement('canvas').getContext('2d');
  const Q = '800 20px Atkinson, system-ui, sans-serif', T = '400 25px "Titan One", Impact, sans-serif';

  const el = (parent, tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };
  const width = (s, font) => { pen.font = font; return pen.measureText(s).width; };

  function wrap(text, font, max) {
    const lines = []; let line = '';
    for (let w of String(text).split(/\s+/)) {
      while (width(w, font) > max && w.length > 1) { // a very long word gets cut
        let n = w.length; while (n > 1 && width(w.slice(0, n), font) > max) n--;
        if (line) { lines.push(line); line = ''; }
        lines.push(w.slice(0, n)); w = w.slice(n);
      }
      const longer = line ? line + ' ' + w : w;
      if (width(longer, font) <= max) line = longer; else { lines.push(line); line = w; }
    }
    lines.push(line);
    // even the lines out, so the last one isn't a lone word
    if (lines.length > 1 && max > 90) { const tighter = wrap(text, font, max - 12); if (tighter.length === lines.length) return tighter; }
    return lines;
  }
  const paint = (parent, lines, x, y, step, attrs) => {
    const t = el(parent, 'text', { 'text-anchor': 'middle', ...attrs });
    lines.forEach((l, i) => el(t, 'tspan', { x, y: y + i * step }, l));
    return t;
  };

  const PIP = 11, COLS = 12, GAP = 30;

  function measure(node, chart, per, path, depth) {
    const b = { node, path, depth };
    if (node.q) {
      b.lines = wrap(chart.words[path], Q, 178);
      b.w = Math.max(96, ...b.lines.map(l => width(l, Q))) + 34;
      b.h = b.lines.length * 24 + 24;
      b.kids = [measure(node.yes, chart, per, path + 'y', depth + 1), measure(node.no, chart, per, path + 'n', depth + 1)];
    } else {
      b.lines = wrap(chart.labels[node.answer], T, 158);
      b.w = Math.max(COLS * PIP, ...b.lines.map(l => width(l, T) + 34));
      b.h = b.lines.length * 28 + 22;
      b.good = Math.round(node.right / per); b.bad = Math.round((node.seen - node.right) / per);
      b.below = 28 + Math.ceil((b.good + b.bad) / COLS) * PIP;
    }
    return b;
  }

  /* Places a subtree around x = 0 and returns how far it reaches on each level. */
  function place(b) {
    const own = [[-b.w / 2, b.w / 2]];
    if (!b.kids) { own.push([-b.w / 2, b.w / 2]); return own; } // the dots hang into the next level
    const [L, R] = b.kids.map(place);
    let apart = 0;
    for (let i = 0; i < Math.min(L.length, R.length); i++) apart = Math.max(apart, L[i][1] - R[i][0] + GAP);
    apart = Math.max(apart, 130);
    b.kids[0].dx = -apart / 2; b.kids[1].dx = apart / 2;
    for (let i = 0; i < Math.max(L.length, R.length); i++) own.push([
      Math.min(L[i] ? L[i][0] - apart / 2 : Infinity, R[i] ? R[i][0] + apart / 2 : Infinity),
      Math.max(L[i] ? L[i][1] - apart / 2 : -Infinity, R[i] ? R[i][1] + apart / 2 : -Infinity)]);
    return own;
  }

  const each = (b, fn) => { fn(b); if (b.kids) b.kids.forEach(k => each(k, fn)); };

  function draw(svg, chart, paper, turn) {
    svg.textContent = '';
    let [W, H] = SIZES[paper];
    const { score } = chart;
    const per = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(p => score.n / p <= 150);
    const top = measure(chart.tree, chart, per, '', 0);
    const reach = place(top);
    const left = Math.min(...reach.map(r => r[0])), wide = Math.max(...reach.map(r => r[1])) - left;
    let levels = 0; each(top, b => levels = Math.max(levels, b.depth + 1));
    if (turn === 'wide' || turn === 'auto' && !(wide < W - 90 && (levels > 4 || innerWidth < 760))) [W, H] = [H, W];

    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    el(svg, 'rect', { width: W, height: H, fill: '#fff' });
    const M = 46;

    // title
    let big = 50, title;
    const font = () => `400 ${big}px "Titan One", Impact, sans-serif`;
    while ((title = wrap(chart.title, font(), W - 2 * M)).length > (W > H ? 1 : 2) && big > 26) big -= 2;
    const head = el(svg, 'g', { class: 'edit', 'data-edit': 'title', tabindex: 0, role: 'button', 'aria-label': 'Change the title' });
    paint(head, title, W / 2, M + big * 0.86, big * 1.06, { 'font-family': '"Titan One", Impact, sans-serif', 'font-size': big, fill: INK });
    const under = M + title.length * big * 1.06 + 20;

    // chart
    const footTall = W > H ? 130 : 172, bottom = H - footTall - 36;
    const tall = Array(levels).fill(0); let hang = 0;
    each(top, b => tall[b.depth] = Math.max(tall[b.depth], b.h));
    const sumTall = tall.reduce((a, b) => a + b, 0);
    each(top, b => { if (b.below) hang = Math.max(hang, tall.slice(0, b.depth).reduce((a, x) => a + x, 0) + b.h + b.below - sumTall); });
    const scale = Math.min((W - 2 * M) / wide, (bottom - under) / (sumTall + hang + (levels - 1) * 50), 1.5);
    const room = (bottom - under) / scale;
    const gap = levels > 1 ? Math.min(120, (room - sumTall - hang) / (levels - 1)) : 0;
    const used = sumTall + hang + gap * (levels - 1);
    const g = el(svg, 'g');
    const ox = W / 2 - (left + wide / 2) * scale, oy = under + (bottom - under - used * scale) / 2;
    g.setAttribute('transform', `translate(${ox} ${oy}) scale(${scale})`);

    const lines = el(g, 'g', { fill: 'none', 'stroke-linejoin': 'round' }), dots = el(g, 'g'), tags = el(g, 'g'), boxes = el(g, 'g');
    const routes = {}, leaves = [];
    (function put(b, x, trail) {
      b.x = x; b.y = tall.slice(0, b.depth).reduce((a, h) => a + h, 0) + b.depth * gap;
      const { node } = b;
      if (b.kids) {
        const from = b.y + b.h;
        b.kids.forEach((k, i) => {
          const kx = x + k.dx, ky = b.y + tall[b.depth] + gap, mid = ky - Math.max(22, gap * 0.5), s = i ? 1 : -1;
          const thick = 2.5 + 11 * k.node.n / chart.tree.n;
          const r = Math.min(12, Math.abs(k.dx) / 2);
          const d = `M${x} ${from}V${mid - r}Q${x} ${mid} ${x + s * r} ${mid}H${kx - s * r}Q${kx} ${mid} ${kx} ${mid + r}V${ky}`;
          routes[k.path] = el(lines, 'path', { d, stroke: INK, 'stroke-width': thick.toFixed(1) });
          const tx = x + k.dx * 0.55, t = el(tags, 'g');
          el(t, 'rect', { x: tx - 23, y: mid - 14, width: 46, height: 28, rx: 14, fill: '#fff', stroke: INK, 'stroke-width': 2.5 });
          el(t, 'text', { x: tx, y: mid + 6, 'text-anchor': 'middle', 'font-family': 'Atkinson, system-ui, sans-serif', 'font-weight': 800, 'font-size': 17, fill: INK }, i ? 'No' : 'Yes');
          put(k, kx, trail.concat([[x, from], [x, mid], [kx, mid], [kx, ky]]));
        });
        const q = el(boxes, 'g', { class: 'edit', 'data-edit': 'q' + b.path, tabindex: 0, role: 'button', 'aria-label': 'Change the wording: ' + chart.words[b.path] });
        el(q, 'rect', { class: 'plate', x: x - b.w / 2, y: b.y, width: b.w, height: b.h, rx: 8, fill: '#fff', stroke: INK, 'stroke-width': 3 });
        paint(q, b.lines, x, b.y + 31, 24, { 'font-family': 'Atkinson, system-ui, sans-serif', 'font-weight': 800, 'font-size': 20, fill: INK });
      } else {
        const [fill, on] = chart.colors[node.answer];
        const w = Math.max(...b.lines.map(l => width(l, T))) + 34;
        const a = el(boxes, 'g', { class: 'edit', 'data-edit': 'a' + node.answer, tabindex: 0, role: 'button', 'aria-label': 'Change this answer: ' + chart.labels[node.answer] });
        el(a, 'rect', { class: 'plate', x: x - w / 2, y: b.y, width: w, height: b.h, rx: 14, fill, stroke: INK, 'stroke-width': 3 });
        paint(a, b.lines, x, b.y + 34, 28, { 'font-family': '"Titan One", Impact, sans-serif', 'font-size': 25, fill: on });
        const say = el(boxes, 'text', { x, y: b.y + b.h + 19, 'text-anchor': 'middle', 'font-family': 'Atkinson, system-ui, sans-serif', 'font-weight': 500, 'font-size': 15, fill: INK });
        leaves.push({ b, say, trail: trail.concat([[x, b.y + b.h]]), fill, right: 0, seen: 0 });
      }
    })(top, 0, [[0, -26]]);

    // foot: the score, what it was up against, and the stamp
    const foot = H - footTall;
    el(svg, 'path', { d: `M${M} ${foot}H${W - M}`, stroke: INK, 'stroke-width': 3 });
    const mark = el(svg, 'text', { x: M, y: foot + 62, 'font-family': '"Titan One", Impact, sans-serif', 'font-size': 58, fill: INK });
    const markWidth = width(scoreText(score.right, score.n), '400 58px "Titan One", Impact, sans-serif');
    const usual = chart.labels[score.usual], always = score.n >= 100 ? scoreText(score.baseline, score.n) : score.baseline;
    const small = { 'font-family': 'Atkinson, system-ui, sans-serif', 'font-size': 16.5, fill: INK };
    const tx = M + markWidth + 18, tw = W - M - 236 - tx;
    const words = [[`right on ${score.n.toLocaleString('en')} ${chart.noun} it had never seen.`, 800],
      [`Always answering “${usual}” gets ${always}.`, 500]];
    const p = x => Math.round(100 * x) + '%', { luck } = score;
    const spread = luck && `${luck.tries} other tries: usually about ${p(luck.middle)}, from ${p(luck.low)} to ${p(luck.high)}.`;
    if (spread && W > H) words.push([spread, 500]);
    let y = foot + 27;
    for (const [s, w] of words) for (const l of wrap(s, `${w} 16.5px Atkinson, system-ui, sans-serif`, tw)) { el(svg, 'text', { ...small, x: tx, y, 'font-weight': w }, l); y += 20; }
    const tiny = [`Learned from ${score.study.toLocaleString('en')} ${chart.noun}. Not for health, hiring, money or safety decisions.`,
      (per > 1 ? `Each dot is about ${per} hidden ${chart.noun}` : `Each dot is one hidden ${chart.noun.replace(/ies$/, 'y').replace(/s$/, '')}`) + ', crossed out if the chart got it wrong.' + (chart.unsure ? ' Not sure? Take the thicker line.' : '')];
    tiny.forEach((s, i) => el(svg, 'text', { ...small, 'font-size': 13, x: M, y: H - 36 + i * 17, 'font-weight': 500 }, s));

    if (!top.kids) paint(boxes, ['No question helped. Just say:'], 0, -18, 0, { 'font-family': 'Atkinson, system-ui, sans-serif', 'font-weight': 800, 'font-size': 20, fill: INK });

    if (spread && W < H) el(svg, 'text', { ...small, x: M, y: H - 56, 'font-weight': 500 }, spread);
    const [stampA, stampB, hue] = chart.caution ? ['FOR', 'LEARNING ONLY', '#b3560b'] : score.better ? ['', 'FRIDGE-WORTHY', '#18773a'] : ['NOT', 'FRIDGE-WORTHY', '#c81e24'];
    const st = el(svg, 'g', { transform: `translate(${W - M - 112} ${foot + 48}) rotate(-4)`, class: 'stamp' });
    el(st, 'rect', { x: -112, y: -29, width: 224, height: 58, rx: 8, fill: '#fff', stroke: hue, 'stroke-width': 4.5 });
    el(st, 'text', { x: 0, y: stampA ? 19 : 8, 'text-anchor': 'middle', 'font-family': '"Titan One", Impact, sans-serif', 'font-size': 23, fill: hue }, stampB);
    if (stampA) el(st, 'text', { x: 0, y: -6, 'text-anchor': 'middle', 'font-family': '"Titan One", Impact, sans-serif', 'font-size': 18, fill: hue }, stampA);

    // the hidden rows, one dot each (or one per 2, 5, 10...)
    const drops = [];
    for (const L of leaves) {
      const { b } = L, all = b.good + b.bad;
      L.drops = [];
      for (let i = 0; i < all; i++) {
        const row = Math.floor(i / COLS), inRow = Math.min(COLS, all - row * COLS);
        const cx = b.x + (i % COLS - (inRow - 1) / 2) * PIP, cy = b.y + b.h + 32 + row * PIP;
        const ok = i < b.good, dot = el(dots, 'g');
        const c = el(dot, 'circle', { r: 4.3, fill: ok ? L.fill : '#fff', stroke: INK, 'stroke-width': 1.3 });
        const x = ok ? null : el(dot, 'path', { d: 'M-3-3L3 3M3-3L-3 3', stroke: INK, 'stroke-width': 1.5 });
        const pts = L.trail.concat([[cx, cy]]);
        const len = pts.slice(1).map((p, j) => Math.hypot(p[0] - pts[j][0], p[1] - pts[j][1]));
        drops.push({ dot, c, x, ok, L, pts, len, far: len.reduce((a, v) => a + v, 0) });
      }
    }
    // a fixed shuffle, so rows arrive from all branches at once
    let s = 7; for (let i = drops.length - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [drops[i], drops[j]] = [drops[j], drops[i]]; }
    const pour = Math.min(3600, drops.length * 90), SPEED = 0.5;
    drops.forEach((d, i) => { d.start = 250 + pour * i / Math.max(1, drops.length); d.end = d.start + d.far / SPEED; d.L.drops.push(d); });
    const length = Math.max(0, ...drops.map(d => d.end)) + 60;

    /* Shows the test at time t in milliseconds. At `length` or later it is finished. */
    function at(t) {
      let landed = 0, good = 0;
      const done = t >= length;
      for (const d of drops) {
        const p = (t - d.start) * SPEED;
        if (p <= 0 && !done) { d.dot.setAttribute('visibility', 'hidden'); continue; }
        d.dot.removeAttribute('visibility');
        let i = 0, rest = p;
        while (i < d.len.length && rest > d.len[i]) rest -= d.len[i++];
        const home = done || i >= d.len.length;
        const a = d.pts[i], z = d.pts[i + 1], f = home ? 0 : rest / d.len[i];
        const [x, y] = home ? d.pts[d.pts.length - 1] : [a[0] + (z[0] - a[0]) * f, a[1] + (z[1] - a[1]) * f];
        d.dot.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})${home ? '' : ' scale(1.7)'}`);
        d.c.setAttribute('fill', home ? d.ok ? d.L.fill : '#fff' : '#ffd23e');
        if (d.x) home ? d.x.removeAttribute('visibility') : d.x.setAttribute('visibility', 'hidden');
        if (home) { landed++; if (d.ok) good++; }
      }
      for (const L of leaves) {
        const here = L.drops.filter(d => done || t >= d.end), n = L.b.node;
        L.say.textContent = done ? n.seen ? `${n.right.toLocaleString('en')} of ${n.seen.toLocaleString('en')} right` : 'none landed here' : here.length ? `${here.filter(d => d.ok).length * per} of ${here.length * per} right` : '';
      }
      mark.textContent = done ? scoreText(score.right, score.n) : landed ? scoreText(good * per, landed * per, score.n >= 100) : '';
      svg.querySelector('.stamp').setAttribute('opacity', done ? 1 : 0);
    }
    at(length);
    const last = `${chart.title} Chart with ${leaves.length} answers. Right on ${score.right} of ${score.n} ${chart.noun} it had never seen.`;
    svg.setAttribute('aria-label', last);
    return { at, length, W, H, routes, leaves };
  }

  function scoreText(right, n, percent) {
    return n >= 100 || percent && n ? Math.round(100 * right / n) + '%' : right + ' of ' + n;
  }
  return { draw, scoreText };
})();
