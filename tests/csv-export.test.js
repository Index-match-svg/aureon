'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = { window: {}, Date, Math, Number, String, Object, Array, RegExp, isNaN, crypto: { randomUUID: () => 'test-uuid' } };
vm.runInNewContext(fs.readFileSync('js/core/utils.js', 'utf8'), context);
const { csvSafe } = context.window.AureonCoreUtils;
test('csvSafe neutraliza prefixos perigosos e largura total', () => {
  for (const v of ['=1+1','+1','-abc','@x','\t=x','\r=x','\n=x',' ＝1','＋1','－x','＠x'])
    assert.ok(csvSafe(v).startsWith("\"'"), v);
});
test('csvSafe preserva valores legítimos e acentos', () => {
  assert.equal(csvSafe('-123,45'), '"-123,45"');
  assert.equal(csvSafe('1.234,56'.replace('.','')), '"1234,56"');
  assert.equal(csvSafe('Alimentação'), '"Alimentação"');
  assert.equal(csvSafe('a"b;c'), '"a""b;c"');
});
