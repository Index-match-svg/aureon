// Etapa 2: eixo do gráfico sem repetições, texto legível e nome do mês.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

const start = html.indexOf('  function axisLabel(');
const axisLabel = vm.runInNewContext('(' + html.slice(start, html.indexOf('\n  }\n', start) + 4).trim() + ')');

test('eixo não repete valores', () => {
  for (const max of [1, 3, 100, 999, 1000, 1001, 2500, 4321, 10000, 1234567]) {
    const labels = [0, .25, .5, .75, 1].map(f => axisLabel(max * f));
    assert.equal(new Set(labels).size, 5, `max ${max}: ${labels.join(' | ')}`);
  }
  assert.equal(axisLabel(1250), '1,25k');
});

test('gráfico usa a largura do cartão, sem viewBox fixo de 640', () => {
  const chart = html.slice(html.indexOf('  function renderChart('), html.indexOf('  function renderCards('));
  assert.match(chart, /W = chartWidth \|\| 320/);
  for (const [, size] of chart.matchAll(/font-size="([0-9.]+)"/g)) assert.ok(Number(size) >= 11);
});

test('nome do mês capitaliza só a primeira letra', () => {
  assert.doesNotMatch(html, /class="month-label"[^>]*capitalize|style="text-transform:capitalize"/);
  assert.doesNotMatch(html, /\.(month-label|chartlabels)[^{}]*\{[^}]*capitalize/);
});
