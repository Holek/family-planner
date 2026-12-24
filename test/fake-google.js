// Stand-ins for the Google services and for RecipeSage, so google/Groceries.gs runs in plain Node.
// Only the outside world is simulated. Everything in Groceries.gs is the real code.
const fs = require('fs'), path = require('path'), vm = require('vm');
const CODE = fs.readFileSync(path.join(__dirname, '../google/Groceries.gs'), 'utf8');
const answer = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body) });

/** A RecipeSage account. Change .recipes, .refuseAfter (recipe downloads allowed before "too many requests") or .down between runs. */
function recipeSage(recipes, { email = 'cook@example.com', password = 'secret' } = {}) {
  const site = { recipes, refuseAfter: Infinity, down: false };
  site.answer = (url, q = {}) => {
    const u = new URL(url), call = u.pathname.replace('/compat/v2/', '');
    if (u.host !== 'api.recipesage.com') throw new Error('Unexpected address: ' + url);
    if (call === 'users/login') {
      const b = JSON.parse(q.payload);
      return b.email === email && b.password === password ? answer(200, { token: 'TOKEN' }) : answer(401, { message: 'Password is incorrect' });
    }
    if (site.down) return answer(503, {});
    if (q.headers.Authorization !== 'Bearer TOKEN') return answer(401, {});
    if (call === 'recipes/getRecipes') {
      const b = JSON.parse(q.payload);
      return answer(200, { totalCount: site.recipes.length, recipes: site.recipes.slice(b.offset, b.offset + b.limit).map(({ ingredients, instructions, ...r }) => r) });
    }
    if (call === 'recipes/getRecipesByIds') {
      if (site.refuseAfter-- <= 0) return answer(429, {});
      return answer(200, u.searchParams.getAll('ids').map(id => site.recipes.find(r => r.id === id)).filter(Boolean));
    }
    throw new Error('Unexpected RecipeSage call: ' + call);
  };
  return site;
}

const recipe = (id, title, more) => ({ id, title, updatedAt: '2026-01-01', ingredients: '1 cebula', instructions: 'Gotuj.', yield: '4', activeTime: '', totalTime: '', url: '', rating: null, recipeLabels: [], ...more });

/** A Google account with the script in it. run() is the Run button in the script editor, ask() is a request from the planner page. */
function google({ props = {}, site } = {}) {
  let file = null, triggers = [];
  const log = [];
  const driveFile = { getName: () => 'family-planner-recipes.json', getId: () => 'STORE', getBlob: () => ({ getDataAsString: () => file }), setContent: t => { file = t; } };
  const list = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
  const trigger = fn => {
    const t = { fn, getHandlerFunction: () => fn };
    const b = { timeBased: () => b, everyDays: d => { t.days = d; return b; }, atHour: h => { t.hour = h; return b; }, after: ms => { t.after = ms; return b; }, create: () => { triggers.push(t); return t; } };
    return b;
  };
  const c = vm.createContext({
    console, Logger: { log: x => log.push(String(x)) }, Utilities: { sleep() {} },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
    DriveApp: { getFilesByName: () => list(file === null ? [] : [driveFile]), createFile: (n, t) => { file = t; return driveFile; }, searchFiles: () => list([]) },
    ScriptApp: { getProjectTriggers: () => triggers.slice(), deleteTrigger: t => { triggers = triggers.filter(x => x !== t); }, newTrigger: trigger },
    UrlFetchApp: { fetch: (u, q) => site.answer(u, q) },
  });
  vm.runInContext(CODE, c);
  const plain = x => x === undefined ? x : JSON.parse(JSON.stringify(x));
  return {
    props, log,
    run: fn => c[fn](),
    ask: (a, p = {}) => plain(c.groceryGet_(a, p)),
    nightly: () => triggers.filter(t => t.days === 1),
    oneOff: () => triggers.filter(t => t.after),
    /** Time passes: every one-off trigger that waits now runs once. Google keeps a used trigger in the list, so this does too. */
    later: () => triggers.filter(t => t.after && !t.used).map(t => { t.used = true; c[t.fn](); }).length,
  };
}
module.exports = { google, recipeSage, recipe };
