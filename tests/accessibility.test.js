// Etapa 2 P3: acessibilidade — progressbar do Orçamento e nome do botão de tema.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('barra do Orçamento é progressbar com categoria e valuetext real', () => {
  assert.match(html, /role="progressbar" aria-label="Orçamento de/);
  assert.match(html, /aria-valuenow="\$\{Math\.min\(100, Math\.round\(r\.pct\)\)\}"/);
  assert.match(html, /aria-valuetext="\$\{Math\.round\(r\.pct\)\}% do limite"/);
});
test('botão de tema nomeia a ação, sem aria-pressed', () => {
  assert.match(html, /id="themeBtn" aria-label="Tema: mudar para claro"/);
  assert.match(html, /Tema: mudar para escuro/);
  assert.doesNotMatch(html, /id="themeBtn"[^>]*aria-pressed/);
});
test('piso de legibilidade: nenhum texto abaixo de 11px (exceto marcador decorativo)', () => {
  const sizes = [...html.matchAll(/font-size:\s*([0-9.]+)px/g)].map(m => Number(m[1]));
  const small = sizes.filter(s => s < 11);
  assert.deepEqual(small, [10]); // apenas o "■" decorativo dos títulos
});
test('taxa de economia sem receita mostra —, não 0%', () => {
  assert.match(html, /rate === null \? '—'/);
  assert.match(html, /savingRate === null \? '— \(sem receita no mês\)'/);
  assert.match(html, /mês da competência/);
});
