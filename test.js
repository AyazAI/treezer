// node test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const B = require('./brain.js');
const rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(11);
const run = (csv, target, opts) => { const t = B.parseTable(csv), c = B.readColumns(t); return { c, m: B.learn(t, c, { target, ...opts }) }; };
const test = (name, fn) => { fn(); console.log('ok  ' + name); };

test('reads quotes, semicolons, tabs, a byte order mark and Windows line ends', () => {
  assert.deepStrictEqual(B.parseTable('\uFEFFa,b\r\n"x, ""y""\nz",2\r\n').rows, [['x, "y"\nz', '2']]);
  assert.deepStrictEqual(B.parseTable('a;b\n1,5;2\n').rows, [['1,5', '2']]);
  assert.deepStrictEqual(B.parseTable('a\ta\n1\t2\n').names, ['a', 'a (2)']);
});
test('reads money, percent, decimal commas, dates and gaps', () => {
  const col = v => B.readColumns(B.parseTable('k\tv\n' + v.map(x => 'q\t' + x).join('\n')))[1];
  assert.deepStrictEqual(col(['$1,200', '$3.50', 'NA']).values, [1200, 3.5, null]);
  assert.deepStrictEqual(col(['45%', '5%', '7%']).values, [45, 5, 7]);
  assert.deepStrictEqual(col(['1,5', '2,25', '1.000,5']).values, [1.5, 2.25, 1000.5]);
  const d = B.readColumns(B.parseTable('d,v\n2025-12-23,1\n2025-07-04,2\n'));
  assert.deepStrictEqual(d.slice(1, 3).map(c => c.values), [['December', 'July'], ['Tuesday', 'Friday']]);
});
test('leaves out row numbers and names', () => {
  const c = B.readColumns(B.parseTable('id,name,x\n' + Array.from({ length: 30 }, (_, i) => `${i + 1},person ${i},${i % 3}`).join('\n')));
  assert.deepStrictEqual(c.map(x => x.why), ['row number', 'names or text', undefined]);
});
test('picks numbers people say', () => {
  assert.strictEqual(B.roundest(19.73, 20.4), 20); assert.strictEqual(B.roundest(5, 6), 5);
  assert.strictEqual(B.roundest(-3, 4), 0); assert.strictEqual(B.roundest(0.031, 0.044), 0.04);
  for (let i = 0; i < 5000; i++) { const a = (rnd() - 0.5) * 1000, b = a + rnd() * 10 + 1e-6, r = B.roundest(a, b); assert(r >= a && r < b, `${a} ${b} ${r}`); }
});
test('finds a rule it was given', () => {
  const rows = Array.from({ length: 400 }, () => { const t = Math.floor(rnd() * 40), w = rnd() < 0.5 ? 'yes' : 'no'; return `${t},${w},${t > 20 && w === 'yes' ? 'swim' : 'stay'}`; });
  const { m } = run('temp,sunny,plan\n' + rows.join('\n'), 'plan');
  assert.strictEqual(m.score.right, m.score.n); assert(m.score.better);
  const cuts = []; (function w(n) { if (n.q) { if (n.q.cut !== undefined) cuts.push(n.q.cut); w(n.yes); w(n.no); } })(m.tree);
  assert.deepStrictEqual(cuts, [20]);
});
test('pure noise earns the stamp in fewer than 1 table in 20', () => {
  let stamps = 0;
  for (let t = 0; t < 200; t++) {
    const rows = Array.from({ length: 200 }, () => [rnd().toFixed(2), rnd().toFixed(2), 'abc'[Math.floor(rnd() * 3)], rnd() < 0.5 ? 'yes' : 'no'].join(','));
    if (run('a,b,c,y\n' + rows.join('\n'), 'y').m.score.better) stamps++;
  }
  console.log(`    ${stamps} of 200`); assert(stamps < 10);
});
test('the hidden rows never change the chart', () => {
  const rows = Array.from({ length: 300 }, (_, i) => [i % 17, i % 5, (i % 17 > 8) !== (rnd() < 0.2) ? 'yes' : 'no']);
  const csv = r => 'a,b,y\n' + r.map(x => x.join(',')).join('\n');
  const flipped = rows.map((r, i) => i < 210 ? r : [r[0] * 50, r[1], r[2] === 'yes' ? 'no' : 'yes']);
  const shape = m => JSON.stringify(m.tree, (k, v) => ['col', 'seen', 'right'].includes(k) && typeof v !== 'object' || k === 'col' ? undefined : v);
  assert.strictEqual(shape(run(csv(rows), 'y', { hide: 'last' }).m), shape(run(csv(flipped), 'y', { hide: 'last' }).m));
});
test('the examples score what the README says', () => {
  for (const [f, target, hide] of [['seattle', 'rain_tomorrow', 'last'], ['newyork', 'rain_tomorrow', 'last'], ['titanic', 'survived', 'random'], ['penguins', 'species', 'random'], ['candy', 'win_percent', 'random']]) {
    const csv = fs.readFileSync(path.join(__dirname, 'data', f + '.csv'), 'utf8'), t = B.parseTable(csv), c = B.readColumns(t);
    const s = B.learn(t, c, { target, hide }).score, p = x => (100 * x).toFixed(0) + '%';
    const l = hide === 'random' && B.retry(t, c, { target, hide });
    console.log(`    ${f}: ${s.right} of ${s.n} (${p(s.right / s.n)}), always the same answer ${p(s.baseline / s.n)}, beats it: ${s.better}` + (l ? `; ${l.tries} other tries: about ${p(l.middle)}, ${p(l.low)} to ${p(l.high)}, ahead in ${l.ahead}` : ''));
    assert.strictEqual(s.better, f !== 'newyork');
  }
});
