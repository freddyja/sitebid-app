import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { parseAst } from 'rollup/parseAst';

/**
 * v013: the invoice "h is not a function" bug came from a local variable named `t` hiding the
 * translation function t(). This walks every source file and fails if t(...) is called anywhere
 * a local `t` (variable, parameter, catch or loop binding) is in scope.
 */
function patternNames(p, out) {
  if (!p) return out;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach((q) => patternNames(q.type === 'RestElement' ? q.argument : q.value, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach((q) => patternNames(q, out));
  else if (p.type === 'RestElement') patternNames(p.argument, out);
  else if (p.type === 'AssignmentPattern') patternNames(p.left, out);
  return out;
}
function declared(node) {
  const names = [];
  const fromDecl = (d) => { if (d && d.type === 'VariableDeclaration') d.declarations.forEach((x) => patternNames(x.id, names)); };
  if (/Function/.test(node.type)) node.params.forEach((p) => patternNames(p, names));
  if (node.type === 'BlockStatement' || node.type === 'Program' || node.type === 'StaticBlock') node.body.forEach(fromDecl);
  if (node.type === 'ForStatement') fromDecl(node.init);
  if (node.type === 'ForOfStatement' || node.type === 'ForInStatement') fromDecl(node.left);
  if (node.type === 'CatchClause') patternNames(node.param, names);
  if (node.type === 'SwitchStatement') node.cases.forEach((c) => c.consequent.forEach(fromDecl));
  return names;
}
export function shadowedTCalls(source, file) {
  const ast = parseAst(source);
  const hits = [];
  const lineOf = (pos) => source.slice(0, pos).split('\n').length;
  (function walk(node, shadowDepth, isProgram) {
    if (!node || typeof node.type !== 'string') return;
    let depth = shadowDepth;
    if (!isProgram && declared(node).includes('t')) depth += 1;
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 't' && depth > 0) hits.push(file + ':' + lineOf(node.start));
    for (const key of Object.keys(node)) {
      const v = node[key];
      if (Array.isArray(v)) v.forEach((c) => walk(c, depth, false));
      else if (v && typeof v.type === 'string') walk(v, depth, false);
    }
  })(ast, 0, true);
  return hits;
}

test('v013: t() is never called where a local t hides the translation function', () => {
  const dir = new URL('../src/', import.meta.url);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
  const hits = [];
  for (const f of files) hits.push(...shadowedTCalls(fs.readFileSync(new URL(f, dir), 'utf8'), f));
  assert.deepEqual(hits, []);
});

test('v013: the checker catches the v012 invoice bug pattern', () => {
  const bad = "import { t } from './i18n.js';\nfunction add(){ const v = 1, t = v ? null : 2; showToast(t('inv.created')); }";
  assert.equal(shadowedTCalls(bad, 'x.js').length, 1);
  const good = "import { t } from './i18n.js';\nfunction add(){ const v = 1, target = v ? null : 2; showToast(t('inv.created')); }";
  assert.equal(shadowedTCalls(good, 'x.js').length, 0);
});

test('v013: invoice create uses target, so "Invoice created" can show', () => {
  const rt = fs.readFileSync(new URL('../src/runtime.js', import.meta.url), 'utf8');
  const a = rt.indexOf("document.getElementById('payAddBtn').onclick");
  const block = rt.slice(a, rt.indexOf('};', a));
  assert.match(block, /target = v==='custom' \? null : targets\[\+v\]/);
  assert.match(block, /showToast\(status==='paid' \? t\('inv\.paymentRecorded'\) : t\('inv\.created'\)\)/);
});
