import { test } from 'node:test';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(id, context, next) {
    if (id === './types' && context.parentURL?.includes('/studio/')) id += '.ts';
    return next(id, context);
  },
});
const {
  actions: [paths, energy, meal],
} = await import('../src/modules/studio/supplements.ts');
const read = (path) =>
  JSON.parse(paths.run('{"a":[{"x":0},{"x":null},{"x":false}],"b":{"a.b":3},"*":4}', [path]).text);
test('JSONPath local', () => {
  assert.deepEqual(read('$.a[*].x'), [0, null, false]);
  assert.deepEqual(read('$..x'), [0, null, false]);
  assert.deepEqual(read('$..a[-1].x'), [false]);
  assert.deepEqual(read('$[\'b\']["a.b"]'), [3]);
  assert.deepEqual(read("$['*']"), [4]);
  assert.deepEqual(read('$..[0].x'), [0]);
  assert.deepEqual(read('$.constructor'), []);
  assert.throws(() => read('$.a[?(@.x)]'));
  assert.throws(() => read('$.x()'));
});
test('dépense journalière indicative', () => {
  assert.match(energy.run('', ['Femme', '30', '70', '170', '1.5']), /2177 kcal/);
  assert.match(energy.run('', ['Homme', '30', '70', '170', '1.5']), /2426 kcal/);
  assert.throws(() => energy.run('', ['Femme', '16', '70', '170', '1.5']));
});
test('énergie par portion', () => {
  assert.match(meal.run(meal.sample, ['2']), /159 kcal/);
  assert.throws(() => meal.run(meal.sample, ['0']));
});
