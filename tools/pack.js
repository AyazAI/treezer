// Packs the example tables and the fonts into packed.js, so index.html also works opened straight from disk.
const fs = require('fs'), path = require('path');
const at = p => path.join(__dirname, '..', p);
const tables = {};
for (const n of ['seattle', 'newyork', 'penguins', 'titanic', 'candy']) tables[n] = fs.readFileSync(at('data/' + n + '.csv'), 'utf8');
const font = (family, weight, file) => `@font-face{font-family:'${family}';font-weight:${weight};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(at('font/' + file)).toString('base64')}) format('woff2')}`;
const fonts = font('Titan One', 400, 'titan-one.woff2') + font('Atkinson', 500, 'atkinson-500.woff2') + font('Atkinson', 800, 'atkinson-800.woff2');
fs.writeFileSync(at('packed.js'), '// Made by tools/pack.js from data/ and font/. Edit those instead.\nconst TABLES = ' + JSON.stringify(tables) + ';\nconst FONTS = ' + JSON.stringify(fonts) + ';\n');
