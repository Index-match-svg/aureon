// Aureon v14 — teste de integração HTML <-> módulos (Fase 2)
// Fecha a lacuna que deixou passar o bug do `CB` não declarado:
// as suítes isoladas testam cada módulo, mas nada conferia se o
// index.html declara as referências que usa.
//
// Uso (na raiz do repositório, com este arquivo em tests/):
//   node tests/html-modules-integration.test.js
// Ou apontando para outra cópia:
//   node tests/html-modules-integration.test.js /caminho/do/repo
//
// O que ele confere, sem navegador e sem dependências:
//  1. Todo <script src> local do index.html existe no disco.
//  2. Todo módulo carregado está citado no sw.js (precache offline).
//  3. Os módulos carregam num sandbox e exportam window.Aureon*.
//  4. Todo window.Aureon* citado no HTML inline é exportado por
//     algum módulo carregado (nada de referência a módulo ausente).
//  5. Todo alias curto em maiúsculas usado como `ALIAS.` no inline
//     (ex.: CB.) está declarado (const/let/var/function) no inline
//     ou é um global conhecido. É este item que pega o bug do CB.
//  6. Os módulos vêm antes do script inline principal no HTML.

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
const htmlPath = path.join(root, 'index.html');
const swPath = path.join(root, 'sw.js');

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log('  ok   ' + name); }
  else { failed++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

if (!fs.existsSync(htmlPath)) {
  console.error('index.html não encontrado em ' + root);
  process.exit(2);
}
const html = fs.readFileSync(htmlPath, 'utf8');
const sw = fs.existsSync(swPath) ? fs.readFileSync(swPath, 'utf8') : '';

// --- scripts do HTML, na ordem em que aparecem ---
const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const externals = []; // {src, index}
const inlines = [];   // {code, index}
let m;
while ((m = scriptRe.exec(html)) !== null) {
  const srcMatch = m[1].match(/\bsrc\s*=\s*["']([^"']+)["']/i);
  if (srcMatch) externals.push({ src: srcMatch[1], index: m.index });
  else if (m[2].trim()) inlines.push({ code: m[2], index: m.index });
}
const localExternals = externals.filter(e => !/^(https?:)?\/\//i.test(e.src));
const inlineCode = inlines.map(i => i.code).join('\n');
const mainInline = inlines.reduce((a, b) => (b.code.length > (a ? a.code.length : 0) ? b : a), null);

console.log('Integração HTML <-> módulos em ' + root);
console.log(localExternals.length + ' módulo(s) externo(s), ' + inlines.length + ' script(s) inline\n');

// 1 + 2: existência e precache
for (const e of localExternals) {
  const rel = e.src.replace(/^\.\//, '').split('?')[0];
  check('existe no disco: ' + rel, fs.existsSync(path.join(root, rel)));
  check('está no precache do sw.js: ' + rel, sw.includes(rel) || sw.includes('./' + rel),
    'módulo fora do sw.js quebra o app instalado offline');
}

// 6: ordem de carregamento
if (mainInline && localExternals.length) {
  const late = localExternals.filter(e => e.index > mainInline.index).map(e => e.src);
  check('módulos carregam antes do script principal', late.length === 0,
    'depois do inline principal: ' + late.join(', '));
}

// 3: carregar módulos num sandbox e coletar exports window.Aureon*
const sandbox = { console };
sandbox.window = sandbox;
sandbox.self = sandbox;
vm.createContext(sandbox);
const exported = new Set();
for (const e of localExternals) {
  const rel = e.src.replace(/^\.\//, '').split('?')[0];
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) continue;
  try {
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: rel });
    check('carrega sem erro: ' + rel, true);
  } catch (err) {
    check('carrega sem erro: ' + rel, false, String(err && err.message || err));
  }
}
for (const key of Object.keys(sandbox)) {
  if (/^Aureon/.test(key)) exported.add(key);
}
console.log('\nExports window.Aureon* encontrados: ' + ([...exported].join(', ') || '(nenhum)') + '\n');

// 4: window.Aureon* citados no inline precisam existir
const cited = new Set();
for (const hit of inlineCode.matchAll(/\bwindow\.(Aureon[A-Za-z0-9_]*)/g)) cited.add(hit[1]);
for (const name of cited) {
  check('window.' + name + ' citado no HTML é exportado por um módulo', exported.has(name),
    'referência a módulo não carregado ou renomeado');
}

// 5: aliases curtos em maiúsculas usados como ALIAS. precisam estar declarados
const declared = new Set();
for (const hit of inlineCode.matchAll(/\b(?:const|let|var|function|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g)) declared.add(hit[1]);
for (const hit of inlineCode.matchAll(/\b(?:const|let|var)\s*\{([^}]*)\}/g)) {
  for (const part of hit[1].split(',')) {
    const name = part.split(':').pop().split('=')[0].trim();
    if (name) declared.add(name);
  }
}
const KNOWN_GLOBALS = new Set(['JSON', 'Math', 'Date', 'Intl', 'URL', 'IDBKeyRange', 'CSS', 'HTML', 'PWA', 'SW', 'DOM', 'API', 'CSV', 'OFX', 'PDF', 'UUID']);
const aliases = new Set();
for (const hit of inlineCode.matchAll(/(?<![A-Za-z0-9_$.])([A-Z]{2,4})\s*\./g)) aliases.add(hit[1]);
for (const alias of aliases) {
  if (KNOWN_GLOBALS.has(alias)) continue;
  check('alias ' + alias + '. declarado no inline', declared.has(alias),
    'usado como ' + alias + '. sem declaração — mesmo padrão do bug do CB');
}

console.log('\n' + passed + ' passaram, ' + failed + ' falharam');
process.exit(failed ? 1 : 0);
