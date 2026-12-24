const test = require('node:test'), assert = require('node:assert/strict');
const { google, recipeSage, recipe } = require('./fake-google');

const signIn = () => ({ RECIPESAGE_EMAIL: 'cook@example.com', RECIPESAGE_PASSWORD: 'secret' });
const names = g => g.ask('g_recipes').recipes.map(r => r.name).sort();

test('one run of connectRecipeSage lists the recipes and sets up one nightly sync', () => {
  const g = google({ props: signIn(), site: recipeSage([recipe('a', 'Pierogi'), recipe('b', 'Bigos')]) });
  g.run('connectRecipeSage');
  assert.deepEqual(names(g), ['Bigos', 'Pierogi']);
  assert.equal(g.nightly().length, 1);
  assert.equal(g.props.RECIPESAGE_PASSWORD, undefined);
});

test('a collection too large for one run finishes by itself', () => {
  const site = recipeSage(Array.from({ length: 100 }, (_, i) => recipe('id' + i, 'Danie ' + i)));
  const g = google({ props: signIn(), site });
  site.refuseAfter = 1;
  g.run('connectRecipeSage');
  assert.equal(names(g).length, 40);
  site.refuseAfter = 1;
  g.later();
  assert.equal(names(g).length, 80);
  site.refuseAfter = Infinity;
  g.later();
  assert.equal(names(g).length, 100);
  assert.equal(g.later(), 0, 'nothing more is planned');
  assert.equal(g.oneOff().length, 0, 'no used triggers are left behind');
  assert.equal(g.nightly().length, 1);
});

test('when RecipeSage fails after the sign-in, the message says so and the nightly sync still copies the recipes', () => {
  const site = recipeSage([recipe('a', 'Pierogi')]);
  const g = google({ props: signIn(), site });
  site.down = true;
  assert.throws(() => g.run('connectRecipeSage'), /RecipeSage is connected, but the first copy failed.*503/);
  site.down = false;
  assert.deepEqual(g.nightly().map(t => t.fn), ['syncRecipes']);
  g.run('syncRecipes');
  assert.deepEqual(names(g), ['Pierogi']);
});

test('running connectRecipeSage again keeps one nightly sync', () => {
  const g = google({ props: signIn(), site: recipeSage([recipe('a', 'Pierogi')]) });
  g.run('connectRecipeSage');
  Object.assign(g.props, signIn());
  g.run('connectRecipeSage');
  assert.equal(g.nightly().length, 1);
  assert.deepEqual(names(g), ['Pierogi']);
});

test('a wrong password sets nothing up, and stays in place so you can correct it', () => {
  const g = google({ props: { ...signIn(), RECIPESAGE_PASSWORD: 'typo' }, site: recipeSage([recipe('a', 'Pierogi')]) });
  assert.throws(() => g.run('connectRecipeSage'), /login failed \(401\): Password is incorrect/);
  assert.equal(g.nightly().length, 0);
  assert.equal(g.props.RECIPESAGE_PASSWORD, 'typo');
  assert.equal(g.props.RS_TOKEN, undefined);
});

test('a copied recipe opens with its ingredients, label, time and servings', () => {
  const pierogi = recipe('a', 'Pierogi', { ingredients: '[Farsz]\r\n2 cebule', totalTime: '45 minut', recipeLabels: [{ label: { title: 'Obiad' } }] });
  const g = google({ props: signIn(), site: recipeSage([pierogi]) });
  g.run('connectRecipeSage');
  assert.deepEqual(g.ask('g_recipe', { id: 'a' }), { id: 'a', name: 'Pierogi', ing: 'Farsz:\n2 cebule', dir: 'Gotuj.', time: '45 minut', serv: '4', src: '', cats: ['Obiad'], rating: 0 });
});
