/**
 * Family Planner: groceries.
 * Version: dev  (tv\Push-Script.ps1 replaces this with the date, time and git commit when it uploads)
 * Shows your grocery list (Google Tasks or Microsoft To Do) on the TV, reads fridge photos with Claude,
 * suggests recipes of yours (from Paprika or RecipeSage) that use what you have, and adds what's missing to the list.
 *
 * Add this as a second file in the same Apps Script project as Code.gs (+ next to Files > Script).
 * Your passwords and keys go in Project Settings > Script properties, never in this file:
 *
 *   TODO_LIST          Name of the list to use, in Google Tasks or Microsoft To Do (default: Groceries)
 *   LIST_APP           google or microsoft (default). useGoogleTasks and connectMicrosoft set it for you.
 *   MS_CLIENT_ID       Microsoft To Do only. Application (client) ID of your Azure app registration
 *   MS_CLIENT_SECRET   Microsoft To Do only. Client secret "Value" from that app registration
 *   RECIPE_APP         paprika (default) or recipesage. The functions that connect or import set it for you.
 *   PAPRIKA_EMAIL      Paprika only. Your Paprika cloud sync email
 *   PAPRIKA_PASSWORD   Paprika only. Your Paprika cloud sync password
 *   RECIPESAGE_EMAIL, RECIPESAGE_PASSWORD   RecipeSage nightly sync only. connectRecipeSage deletes the password after it signs in.
 *   RECIPESAGE_FRIENDS Optional. yes = also copy the recipes that friends share with that RecipeSage account
 *   FAVOURITE_LABEL    Optional. RecipeSage label that marks favourites (default: Ulubione, Favourites or Favorites)
 *   ANTHROPIC_API_KEY  API key from console.anthropic.com
 *   STAPLES            Optional. Things you always have, comma separated (salt, pepper, oil...)
 *   CLAUDE_MODEL       Optional. Default claude-opus-5-5. claude-haiku-5-5 is much cheaper.
 *
 * Then run, from the editor: useGoogleTasks (add the Tasks service first) or connectMicrosoft (open the link it logs),
 * then connectRecipeSage, which does the rest itself. Or syncRecipes (Paprika) or importRecipeSage (a RecipeSage export file in Drive), and then installRecipeSync.
 * Full steps: README.md, "Groceries".
 */
const MS_SCOPE = 'offline_access Tasks.ReadWrite';
const RECIPE_FILE = 'family-planner-recipes.json';
const PAPRIKA = 'https://www.paprikaapp.com/api/';
const RECIPESAGE = 'https://api.recipesage.com/compat/v2/';
const DEFAULT_STAPLES = 'salt, pepper, cooking oil, olive oil, butter, flour, sugar, brown sugar, baking soda, baking powder, ' +
  'vinegar, soy sauce, garlic powder, onion powder, dried herbs, spices, ketchup, mustard, mayonnaise, rice, pasta, water';
const DEFAULT_STAPLES_PL = 'sól, pieprz, olej, oliwa, masło, mąka, cukier, soda oczyszczona, proszek do pieczenia, ocet, sos sojowy, ' +
  'czosnek granulowany, suszone zioła, przyprawy, ketchup, musztarda, majonez, ryż, makaron, woda';

function prop_(k, d) { return PropertiesService.getScriptProperties().getProperty(k) || d || ''; }
function setProp_(k, v) { PropertiesService.getScriptProperties().setProperty(k, v); }
function qs_(o) { return Object.keys(o).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(o[k])).join('&'); }

/* ---------- web app actions (called from Code.gs doGet / doPost) ---------- */
function groceryGet_(a, p) {
  try {
    if (a === 'g_list') return grocList_();
    if (a === 'g_status') return grocStatus_();
    if (a === 'g_recipes') return recipeList_();
    if (a === 'g_stock') return { items: stock_(p.lang) };
    if (a === 'g_recipe') return recipeOne_(p.id);
    return { error: 'unknown action' };
  } catch (err) { return { error: String(err.message || err) }; }
}

function groceryPost_(b) {
  try {
    if (b.a === 'g_add') return grocAdd_(b.items || []);
    if (b.a === 'g_done') return grocDone_(b.id);
    if (b.a === 'g_photo') return fridgePhoto_(b.images || [], b.lang);
    if (b.a === 'g_suggest') return suggest_(b.have || [], b.wish || '', b.skip || [], b.lang);
    if (b.a === 'g_stock_set') { setProp_('STOCK_LIST', JSON.stringify((b.items || []).map(String).filter(String).slice(0, 80))); return { ok: true, items: stock_() }; }
    if (b.a === 'g_restock') return restock_(b.images || [], b.stock || stock_(b.lang), b.meals || [], b.lang);
    if (b.a === 'g_sync') { const left = syncRecipes(); return Object.assign({ ok: true, left: left }, recipeList_()); }
    return { error: 'unknown action' };
  } catch (err) { return { error: String(err.message || err) }; }
}

function grocStatus_() {
  const r = recipesLoad_();
  return {
    version: typeof SCRIPT_VERSION === 'string' ? SCRIPT_VERSION : '',
    app: google_() ? 'google' : 'microsoft', microsoft: !!prop_('MS_REFRESH'), list: prop_('TODO_LIST', 'Groceries'),
    paprika: !!prop_('PAPRIKA_EMAIL'), recipeApp: recipeSage_() ? 'recipesage' : 'paprika', recipes: Object.keys(r.recipes).length, synced: r.synced || '',
    claude: !!prop_('ANTHROPIC_API_KEY'), staples: staples_()
  };
}

/* Things the family always wants in the house (edited on the phone page). */
const DEFAULT_STOCK = ['eggs', 'milk', 'butter', 'bread', 'cheddar cheese', 'yogurt', 'orange juice', 'apples', 'bananas', 'carrots', 'lettuce', 'coffee'];
const DEFAULT_STOCK_PL = ['jajka', 'mleko', 'masło', 'chleb', 'ser żółty', 'jogurt naturalny', 'sok pomarańczowy', 'jabłka', 'banany', 'marchewki', 'sałata', 'kawa'];
/* lang: 'pl' when the screen that asks is in Polish. It only chooses the defaults. */
function stock_(lang) { try { const j = JSON.parse(prop_('STOCK_LIST')); if (Array.isArray(j)) return j; } catch (e) {} return (lang === 'pl' ? DEFAULT_STOCK_PL : DEFAULT_STOCK).slice(); }

function staples_(lang) { return prop_('STAPLES', lang === 'pl' ? DEFAULT_STAPLES_PL : DEFAULT_STAPLES).split(',').map(s => s.trim()).filter(String); }

/* ---------- Google Tasks ---------- */
function google_() { return prop_('LIST_APP').trim().toLowerCase() === 'google'; }

/** Run from the editor, after you add the Tasks service (+ next to Services). Uses the list named in TODO_LIST, or makes it. */
function useGoogleTasks() {
  const name = prop_('TODO_LIST', 'Groceries').trim(), lists = gLists_();
  const l = findList_(lists, name) || gCall_(() => Tasks.Tasklists.insert({ title: name }));
  setProp_('G_LIST_ID', l.id); setProp_('G_LIST_NAME', prop_('TODO_LIST', 'Groceries')); setProp_('LIST_APP', 'google');
  Logger.log('The planner now uses the Google Tasks list "' + l.title + '". Redeploy the script to finish: Deploy > Manage deployments > Edit > New version.');
}

/** Run from the editor to go back to Microsoft To Do, if you connected it before. */
function useMicrosoftToDo() {
  setProp_('LIST_APP', 'microsoft');
  Logger.log(prop_('MS_REFRESH') ? 'The planner now uses Microsoft To Do.' : 'Microsoft To Do is not connected yet. Run connectMicrosoft.');
}

function gCall_(fn) {
  if (typeof Tasks === 'undefined') throw new Error('Google Tasks is not turned on in the script. Add the Tasks service, then run useGoogleTasks in the script editor.');
  try { return fn(); } catch (err) { throw new Error('Google Tasks said: ' + String(err.message || err).slice(0, 200)); }
}

/* get(pageToken) -> one page of the API */
function gAll_(get) {
  let out = [], page;
  do { const j = gCall_(() => get(page)); out = out.concat(j.items || []); page = j.nextPageToken; } while (page && out.length < 1000);
  return out;
}

function gLists_() { return gAll_(page => Tasks.Tasklists.list(page ? { maxResults: 100, pageToken: page } : { maxResults: 100 })); }

function findList_(lists, name) {
  const want = name.trim().toLowerCase(), t = l => String(l.title || '').trim().toLowerCase();
  return lists.find(l => t(l) === want) || lists.find(l => t(l).indexOf(want) >= 0);
}

function gListId_(fresh) {
  const id = prop_('G_LIST_ID'), name = prop_('TODO_LIST', 'Groceries');
  if (id && !fresh && prop_('G_LIST_NAME') === name) return id;
  const lists = gLists_(), l = findList_(lists, name);
  if (!l) throw new Error('No Google Tasks list called "' + name + '". Lists found: ' + lists.map(x => x.title).join(', '));
  setProp_('G_LIST_ID', l.id); setProp_('G_LIST_NAME', name);
  return l.id;
}

/* Tries again only when the list has a new id (deleted and made again). */
function gWithList_(fn) {
  const id = gListId_();
  try { return fn(id); } catch (err) { const now = gListId_(true); if (now !== id) return fn(now); throw err; }
}

/* ---------- Microsoft To Do ---------- */
function msRedirect_() { return 'https://script.google.com/macros/d/' + ScriptApp.getScriptId() + '/usercallback'; }

/** Run from the editor. Open the link it logs, sign in with the Microsoft account that has the grocery list, and Accept. */
function connectMicrosoft() {
  Logger.log('Redirect URI for your Azure app (Web platform):\n' + msRedirect_());
  if (!prop_('MS_CLIENT_ID') || !prop_('MS_CLIENT_SECRET')) { Logger.log('Next: add MS_CLIENT_ID and MS_CLIENT_SECRET in Project Settings > Script properties, then run connectMicrosoft again.'); return ''; }
  const state = ScriptApp.newStateToken().withMethod('msCallback').withTimeout(900).createToken();
  const url = 'https://login.microsoftonline.com/' + prop_('MS_TENANT', 'common') + '/oauth2/v2.0/authorize?' + qs_({
    client_id: prop_('MS_CLIENT_ID'), response_type: 'code', response_mode: 'query',
    redirect_uri: msRedirect_(), scope: MS_SCOPE, state: state, prompt: 'select_account'
  });
  Logger.log('Now open this link, sign in and click Accept:\n' + url);
  return url;
}

/** Microsoft sends you back here after sign-in. */
function msCallback(req) {
  const p = req.parameter || {};
  if (p.error) return HtmlService.createHtmlOutput('<h2>Microsoft said no</h2><p>' + esc_(p.error_description || p.error) + '</p>');
  try {
    msToken_({ grant_type: 'authorization_code', code: p.code });
    setProp_('LIST_APP', 'microsoft');
    const lists = msLists_().map(l => l.displayName);
    return HtmlService.createHtmlOutput('<h2>✅ Microsoft To Do is connected</h2><p>Lists found: ' + esc_(lists.join(', ')) +
      '</p><p>The planner will use <b>' + esc_(prop_('TODO_LIST', 'Groceries')) + '</b>. You can close this tab.</p>');
  } catch (err) {
    return HtmlService.createHtmlOutput('<h2>Could not connect</h2><p>' + esc_(err.message) + '</p>');
  }
}

function esc_(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function msToken_(extra) {
  const r = UrlFetchApp.fetch('https://login.microsoftonline.com/' + prop_('MS_TENANT', 'common') + '/oauth2/v2.0/token', {
    method: 'post', muteHttpExceptions: true,
    payload: Object.assign({ client_id: prop_('MS_CLIENT_ID'), client_secret: prop_('MS_CLIENT_SECRET'), scope: MS_SCOPE },
      extra.code ? { redirect_uri: msRedirect_() } : {}, extra)
  });
  const j = JSON.parse(r.getContentText());
  if (!j.access_token) throw new Error('Microsoft sign-in failed: ' + (j.error_description || j.error || r.getResponseCode()));
  if (j.refresh_token) setProp_('MS_REFRESH', j.refresh_token);
  CacheService.getScriptCache().put('ms_at', j.access_token, Math.max(60, (+j.expires_in || 3600) - 300));
  return j.access_token;
}

function msAccess_() {
  const c = CacheService.getScriptCache().get('ms_at');
  if (c) return c;
  const rt = prop_('MS_REFRESH');
  if (!rt) throw new Error('Microsoft To Do is not connected yet. Run connectMicrosoft in the script editor.');
  return msToken_({ grant_type: 'refresh_token', refresh_token: rt });
}

function graph_(path, method, body) {
  const url = path.indexOf('https://') === 0 ? path : 'https://graph.microsoft.com/v1.0' + path;
  const opt = { method: method || 'get', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + msAccess_() } };
  if (body) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  const r = UrlFetchApp.fetch(url, opt);
  const code = r.getResponseCode(), t = r.getContentText();
  if (code >= 300) { const e = new Error('Microsoft To Do said ' + code + ': ' + t.slice(0, 200)); e.code = code; throw e; }
  return t ? JSON.parse(t) : {};
}

function graphAll_(path, max) {
  let out = [], next = path;
  while (next && out.length < (max || 1000)) { const j = graph_(next); out = out.concat(j.value || []); next = j['@odata.nextLink']; }
  return out;
}

function msLists_() { return graphAll_('/me/todo/lists'); }

function listId_(fresh) {
  let id = prop_('MS_LIST_ID');
  const name = prop_('TODO_LIST', 'Groceries');
  if (id && !fresh && prop_('MS_LIST_NAME') === name) return id;
  const lists = msLists_(), want = name.trim().toLowerCase();
  const l = lists.find(x => x.displayName.trim().toLowerCase() === want) || lists.find(x => x.displayName.toLowerCase().indexOf(want) >= 0);
  if (!l) throw new Error('No To Do list called "' + name + '". Lists found: ' + lists.map(x => x.displayName).join(', '));
  setProp_('MS_LIST_ID', l.id); setProp_('MS_LIST_NAME', name);
  return l.id;
}

function withList_(fn) {
  if (google_()) return gWithList_(fn);
  try { return fn(listId_()); } catch (err) { if (err.code === 404) return fn(listId_(true)); throw err; }
}

/* The three things the planner does with a list, in either app. Newest first. */
function openTasks_(id) {
  if (google_()) return gAll_(page => Tasks.Tasks.list(id, Object.assign({ maxResults: 100, showCompleted: false }, page ? { pageToken: page } : {})))
    .filter(t => String(t.title || '').trim()).sort((a, b) => a.position < b.position ? -1 : 1)
    .map(t => ({ id: t.id, title: t.title, note: t.notes || '' }));
  return graphAll_('/me/todo/lists/' + id + "/tasks?$top=100&$filter=" + encodeURIComponent("status ne 'completed'"), 500)
    .sort((a, b) => a.createdDateTime < b.createdDateTime ? 1 : -1)
    .map(t => ({ id: t.id, title: t.title, note: t.body && t.body.content || '' }));
}

function addTask_(id, title, note) {
  if (google_()) { gCall_(() => Tasks.Tasks.insert(note ? { title: title, notes: note } : { title: title }, id)); return; }
  const body = { title: title };
  if (note) body.body = { content: note, contentType: 'text' };
  graph_('/me/todo/lists/' + id + '/tasks', 'post', body);
}

function finishTask_(id, taskId) {
  if (google_()) { gCall_(() => Tasks.Tasks.patch({ status: 'completed' }, id, taskId)); return; }
  graph_('/me/todo/lists/' + id + '/tasks/' + encodeURIComponent(taskId), 'patch', { status: 'completed' });
}

function grocList_() {
  return withList_(id => ({
    app: google_() ? 'google' : 'microsoft', list: prop_('TODO_LIST', 'Groceries'),
    items: openTasks_(id).map(t => ({ id: t.id, title: t.title, note: t.note.trim().slice(0, 200) }))
  }));
}

/* Matching of food names. The same block is in js/food.js: change both together. */
/* food-start */
/* Polish food words: 1 cebula, 2 cebule, 5 cebul, then other forms. The first word (or the one before "=") stands for them all. */
const FOOD_PL = ('cebula cebule cebul cebuli cebulę|cebulka cebulki cebulek cebulkę|czosnek czosnki czosnków czosnku|marchewka marchewki marchewek marchewkę marchew marchwi|' +
  'ziemniak ziemniaki ziemniaków ziemniaka|batat bataty batatów batata|pomidor pomidory pomidorów pomidora|pomidorek pomidorki pomidorków pomidorka|ogórek ogórki ogórków ogórka|' +
  'papryka papryki papryk paprykę|pietruszka pietruszki pietruszek pietruszkę|seler selery selerów selera|por pory porów pora|burak buraki buraków buraka|kapusta kapusty kapust kapustę|' +
  'kalafior kalafiory kalafiorów kalafiora|brokuł brokuły brokułów brokuła brokułu|cukinia cukinie cukinii cukinię|bakłażan bakłażany bakłażanów bakłażana|dynia dynie dyń dyni dynię|' +
  'sałata sałaty sałat sałatę|szpinak szpinaki szpinaków szpinaku|rukola rukole rukoli rukolę|pieczarka pieczarki pieczarek pieczarkę|grzyb grzyby grzybów grzyba|rzodkiewka rzodkiewki rzodkiewek rzodkiewkę|' +
  'szparag szparagi szparagów szparaga|fasola fasole fasoli fasolę|fasolka fasolki fasolek fasolkę|groszek groszki groszków groszku|groch grochy grochów grochu|soczewica soczewice soczewic soczewicy soczewicę|' +
  'ciecierzyca ciecierzyce ciecierzyc ciecierzycy ciecierzycę|kukurydza kukurydze kukurydz kukurydzy kukurydzę|oliwka oliwki oliwek oliwkę|jabłko jabłka jabłek|gruszka gruszki gruszek gruszkę|' +
  'śliwka śliwki śliwek śliwkę|banana=banan banany bananów|cytryna cytryny cytryn cytrynę|limonka limonki limonek limonkę|pomarańcza pomarańcze pomarańczy pomarańczę|mandarynka mandarynki mandarynek mandarynkę|' +
  'truskawka truskawki truskawek truskawkę|malina maliny malin malinę|borówka borówki borówek borówkę|jagoda jagody jagód jagodę|wiśnia wiśnie wiśni wiśnię|winogrono winogrona winogron|ananas ananasy ananasów ananasa|' +
  'rodzynek rodzynki rodzynków rodzynka|orzech orzechy orzechów orzecha|migdał migdały migdałów migdała|jajko jajka jajek jajo jaja jaj|mleko mleka mlek|masło masła maseł|śmietana śmietany śmietan śmietanę|' +
  'śmietanka śmietanki śmietanek śmietankę|jogurt jogurty jogurtów jogurtu|kefir kefiry kefirów kefiru|ser sery serów sera|serek serki serków serka|twaróg twarogi twarogów twarogu|parmezan parmezany parmezanów parmezanu|' +
  'mąka mąki mąk mąkę|cukier cukry cukrów cukru|sól sól soli|pieprz pieprze pieprzy pieprzu|drożdże drożdże drożdży|proszek proszki proszków proszku|miód miody miodów miodu|olej oleje olejów oleju|oliwa oliwy oliw oliwę|' +
  'ocet octy octów octu|musztarda musztardy musztard musztardę|majonez majonezy majonezów majonezu|ketchup ketchupy ketchupów ketchupu|ryż ryże ryżów ryżu|makaron makarony makaronów makaronu|kasza kasze kasz kaszy kaszę|' +
  'płatek płatki płatków płatka|chleb chleby chlebów chleba|bułka bułki bułek bułkę|mięso mięsa mięs|kurczak kurczaki kurczaków kurczaka|pierś piersi piersi|udko udka udek|wołowina wołowiny wołowin wołowinę|' +
  'wieprzowina wieprzowiny wieprzowin wieprzowinę|indyk indyki indyków indyka|szynka szynki szynek szynkę|boczek boczki boczków boczku|kiełbasa kiełbasy kiełbas kiełbasę|parówka parówki parówek parówkę|filet filety filetów fileta|' +
  'łosoś łososie łososi łososia|dorsz dorsze dorszy dorsza|tuńczyk tuńczyki tuńczyków tuńczyka|śledź śledzie śledzi śledzia|krewetka krewetki krewetek krewetkę|bulion buliony bulionów bulionu|przecier przeciery przecierów przecieru|' +
  'koncentrat koncentraty koncentratów koncentratu|passata passaty passat passatę|sos sosy sosów sosu|dżem dżemy dżemów dżemu|woda wody wód wodę|sok soki soków soku|wino wina win|piwo piwa piw|kawa kawy kaw kawę|' +
  'herbata herbaty herbat herbatę|czekolada czekolady czekolad czekoladę|koperek koperki koperków koperku|natka natki natek natkę|bazylia bazylie bazylii bazylię|szczypiorek szczypiorki szczypiorków szczypiorku|' +
  'kolendra kolendry kolendr kolendrę|imbir imbiry imbirów imbiru|cynamon cynamony cynamonów cynamonu|tymianek tymianki tymianków tymianku|majeranek majeranki majeranków majeranku|liść liście liści liścia|przyprawa przyprawy przypraw przyprawę')
  .split('|').map(l => l.split('=')).map(p => ({ key: fold_(p[0].split(' ')[0]), forms: p[p.length - 1].split(' ') }));
const FOOD_OF = {};
FOOD_PL.forEach(f => f.forms.forEach(w => FOOD_OF[fold_(w)] = f));
/* adjectives lose their ending: czerwona cebula, 2 czerwone cebule, pół czerwonej cebuli */
const FOOD_ADJ = /\b(czerwon|bial|zolt|zielon|czarn|slodk|ostr|kwasn|kiszon|pszenn|zytni|kukurydzian|ziemniaczan|mielon|wedzon|suszon|mrozon|pelnoziarnist|brazow|waniliow|roslinn|rzepakow|sojow|kokosow|jablkow|winn|balsamiczn|laurow|cytrynow|wolow|wieprzow|drobiow|koktajlow|naturaln|chud|tlust)(iego|iej|ego|ich|ych|ej|ie|a|e|y|i)\b/g;
const FOOD_UNITS = new RegExp('\\b(cups?|tbsp|tsp|tablespoons?|teaspoons?|lbs?|pounds?|oz|ounces?|grams?|g|kg|ml|l|packs?|packages?|cans?|bunch(es)?|cloves?|of|fresh|large|small|medium|' +
  '(szklan|lyz|lyzecz|pusz|kost|krom|butel|toreb|glow)(ka|ki|ke|ek)|szczypt[aye]?|zab(ek|ki|ka|kow)|opakowa(nie|nia|n)|op|szt|sztuk[aie]?|pecz(ek|ki|ka|kow)|sloik(i|a|ow)?|garsc(i|ie)?|plastr(y|a|ow)|plaster(ek|ki|ka|kow)?|' +
  'karton(y|u|ow)?|dag|dkg|deko|kilo|(kilogram|mililitr|litr|gram)(y|a|ow)?|pol|poltor(a|ej)|cwierc|ok|okolo|do smaku|opcjonalnie|(duz|mal|swiez)(a|e|y|ej|ego|ych)|sredni(a|e|ej|ego|ch)?)\\b', 'g');
/* "Mąki" -> "maki". Plain English text stays as it is, only in lower case. */
function fold_(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l'); }
/* "2 large onions" and "3 onions" are the same thing, and so are "1 cebula" and "2 duże cebule" */
function norm_(s) {
  const k = fold_(s).replace(/\(.*?\)/g, ' ').replace(/^[\d\s.,/½¼¾x×-]+/, '').replace(FOOD_UNITS, ' ')
    .replace(/[^a-z ]/g, ' ').replace(FOOD_ADJ, '$1').replace(/\s+/g, ' ').trim()
    .split(' ').map(w => Object.prototype.hasOwnProperty.call(FOOD_OF, w) ? FOOD_OF[w].key : w).join(' ').replace(/(es|s)$/, '');
  return k || fold_(s).replace(/[^a-z0-9]+/g, ' ').trim(); // only a unit word, like "plastry": keep it
}
/* food-end */

/** items: [{title, note}] or strings. Skips anything already on the list. */
function grocAdd_(items) {
  return withList_(id => {
    const have = {};
    openTasks_(id).forEach(t => have[norm_(t.title)] = 1);
    const added = [], skipped = [];
    items.slice(0, 60).forEach(it => {
      if (typeof it === 'string') it = { title: it };
      const title = String(it.title || '').trim().slice(0, 200);
      if (!title) return;
      const k = norm_(title);
      if (have[k]) { skipped.push(title); return; }
      have[k] = 1;
      addTask_(id, title, String(it.note || '').slice(0, 1000));
      added.push(title);
    });
    return { ok: true, added: added, skipped: skipped };
  });
}

function grocDone_(taskId) {
  if (!taskId) return { error: 'no item' };
  return withList_(id => { finishTask_(id, taskId); return { ok: true }; });
}

/* ---------- where the recipes come from ---------- */
function recipeSage_() { return prop_('RECIPE_APP').trim().toLowerCase() === 'recipesage'; }
function recipeApp_() { return recipeSage_() ? 'RecipeSage' : 'Paprika'; }

/** Run from the editor to go back to Paprika. The next sync replaces the RecipeSage recipes. */
function usePaprika() {
  setProp_('RECIPE_APP', 'paprika');
  Logger.log('The planner now uses Paprika. Run syncRecipes to copy the recipes.');
}

/* ---------- Paprika (unofficial sync link, read only) ---------- */
function paprikaToken_(fresh) {
  const cache = CacheService.getScriptCache();
  const c = !fresh && cache.get('pap_tok');
  if (c) return c;
  const email = prop_('PAPRIKA_EMAIL'), pw = prop_('PAPRIKA_PASSWORD');
  if (!email || !pw) throw new Error('Add PAPRIKA_EMAIL and PAPRIKA_PASSWORD in Project Settings > Script properties.');
  const r = UrlFetchApp.fetch(PAPRIKA + 'v1/account/login/', {
    method: 'post', muteHttpExceptions: true, payload: { email: email, password: pw },
    headers: { Authorization: 'Basic ' + Utilities.base64Encode(email + ':' + pw) }
  });
  let j = {};
  try { j = JSON.parse(r.getContentText()); } catch (e) {}
  const tok = j.result && j.result.token;
  if (!tok) throw new Error('Paprika login failed (' + r.getResponseCode() + '): ' + r.getContentText().slice(0, 150));
  cache.put('pap_tok', tok, 6 * 3600);
  return tok;
}

function paprika_(path) {
  const go = tok => UrlFetchApp.fetch(PAPRIKA + 'v2/sync/' + path, { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tok } });
  let r = go(paprikaToken_());
  if (r.getResponseCode() === 401) r = go(paprikaToken_(true));
  if (r.getResponseCode() !== 200) throw new Error('Paprika said ' + r.getResponseCode());
  return JSON.parse(r.getContentText()).result;
}

function recipeFile_() {
  const it = DriveApp.getFilesByName(RECIPE_FILE);
  return it.hasNext() ? it.next() : DriveApp.createFile(RECIPE_FILE, '{"recipes":{}}', 'application/json');
}
function recipesLoad_() {
  try { const j = JSON.parse(recipeFile_().getBlob().getDataAsString()); j.recipes = j.recipes || {}; return j; } catch (e) { return { recipes: {} }; }
}
function recipesSave_(s) { recipeFile_().setContent(JSON.stringify(s)); }

const STORE_V = 2; // 2 = with categories and directions
function slim_(r) {
  return { name: r.name, hash: r.hash || '', ing: String(r.ingredients || '').slice(0, 3000), rating: r.rating || 0,
    time: r.total_time || r.cook_time || '', fav: !!r.on_favorites, cats: r.categories || [],
    dir: String(r.directions || '').slice(0, 6000), serv: r.servings || '', src: r.source_url || '' };
}

/* category ids -> names (an export file already has names) */
function catNames_(store, r) {
  const map = {};
  (store.cats || []).forEach(c => map[c.uid] = c.name);
  return (r.cats || []).map(c => map[c] || (/^[0-9A-F-]{30,}$/i.test(c) ? '' : c)).filter(String);
}

/** Light list for browsing: every recipe's name, categories and time. */
function recipeList_() {
  const store = recipesLoad_(), out = [], count = {};
  Object.keys(store.recipes).forEach(u => {
    const r = store.recipes[u], cats = catNames_(store, r);
    cats.forEach(c => count[c] = (count[c] || 0) + 1);
    out.push({ id: u, name: r.name, cats: cats, time: r.time || '', fav: !!r.fav, rating: +r.rating || 0 });
  });
  out.sort((a, b) => a.name.localeCompare(b.name));
  return { app: recipeSage_() ? 'recipesage' : 'paprika', recipes: out, cats: Object.keys(count).sort().map(c => ({ name: c, n: count[c] })),
    synced: store.synced || '', old: store.v !== STORE_V };
}

function recipeOne_(id) {
  const store = recipesLoad_(), r = store.recipes[id];
  if (!r) return { error: 'Recipe not found. It may have been deleted in ' + recipeApp_() + '.' };
  return { id: id, name: r.name, ing: r.ing, dir: r.dir || '', time: r.time || '', serv: r.serv || '', src: r.src || '',
    cats: catNames_(store, r), rating: +r.rating || 0 };
}

/**
 * Copies your recipes (name, ingredients, steps) into a file in your Drive, from the app chosen in RECIPE_APP.
 * Only changed recipes are fetched, slowly, so the service isn't hammered. Run it once by hand, then installRecipeSync.
 */
function syncRecipes() {
  if (recipeSage_()) return prop_('RS_TOKEN') ? syncRecipeSage_() : readRecipeSageFile_(true);
  const t0 = Date.now(), store = recipesLoad_();
  const list = paprika_('recipes/') || [];
  const seen = {}, todo = [];
  const all = store.v !== STORE_V; // first run of this version: fetch everything again to get categories
  try { store.cats = paprika_('categories/') || store.cats || []; } catch (e) {}
  list.forEach(r => { seen[r.uid] = 1; const old = store.recipes[r.uid]; if (all ? !(old && old.v2) : (!old || old.hash !== r.hash)) todo.push(r.uid); });
  Object.keys(store.recipes).forEach(u => { if (!seen[u]) delete store.recipes[u]; });
  let done = 0;
  for (let i = 0; i < todo.length && Date.now() - t0 < 240e3; i += 8) {
    const tok = paprikaToken_();
    const batch = todo.slice(i, i + 8);
    UrlFetchApp.fetchAll(batch.map(u => ({ url: PAPRIKA + 'v2/sync/recipe/' + u + '/', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tok } })))
      .forEach((resp, k) => {
        if (resp.getResponseCode() !== 200) return;
        const r = JSON.parse(resp.getContentText()).result || {};
        done++;
        if (r.in_trash) delete store.recipes[batch[k]]; else { store.recipes[batch[k]] = slim_(r); if (all) store.recipes[batch[k]].v2 = 1; }
      });
    Utilities.sleep(1200);
  }
  store.synced = new Date().toISOString();
  store.left = Math.max(0, todo.length - done);
  if (!store.left) { store.v = STORE_V; Object.keys(store.recipes).forEach(u => delete store.recipes[u].v2); }
  recipesSave_(store);
  Logger.log('Recipes saved: ' + Object.keys(store.recipes).length + '. Updated now: ' + done + (store.left ? '. Still to fetch: ' + store.left + ' (run syncRecipes again)' : ''));
  return store.left;
}

/** Fallback if the Paprika link stops working: in Paprika, export all recipes, put the .paprikarecipes file in Google Drive, run this. */
function importPaprikaExport() {
  const it = DriveApp.searchFiles("title contains '.paprikarecipes' and trashed = false");
  if (!it.hasNext()) throw new Error('No .paprikarecipes file found in your Google Drive.');
  const f = it.next(), store = { recipes: {} };
  Utilities.unzip(f.getBlob().setContentType('application/zip')).forEach(b => {
    try {
      const r = JSON.parse(Utilities.ungzip(b.setContentType('application/x-gzip')).getDataAsString());
      if (r && r.name) store.recipes[r.uid || Utilities.getUuid()] = slim_(r);
    } catch (e) {}
  });
  store.synced = new Date().toISOString(); store.from = f.getName(); store.v = STORE_V;
  recipesSave_(store);
  setProp_('RECIPE_APP', 'paprika');
  Logger.log('Imported ' + Object.keys(store.recipes).length + ' recipes from ' + f.getName());
}

/* ---------- RecipeSage ---------- */
/** Run from the editor after you put a RecipeSage export (Settings > Export > JSON-LD) in Google Drive. Uses the newest one. No password needed. */
function importRecipeSage() { readRecipeSageFile_(false); }

/* quiet = the nightly run: does nothing when the file is gone or was already read */
function readRecipeSageFile_(quiet) {
  const it = DriveApp.searchFiles("(mimeType = 'application/json' or title contains 'recipesage') and trashed = false"), files = [];
  while (it.hasNext() && files.length < 500) { const f = it.next(); if (f.getName() !== RECIPE_FILE) files.push(f); }
  files.sort((a, b) => b.getLastUpdated() - a.getLastUpdated());
  const old = recipesLoad_(), stamp = f => f.getId() + ' ' + f.getLastUpdated().getTime();
  for (let i = 0; i < files.length && i < 30; i++) {
    if (quiet && old.stamp === stamp(files[i])) return 0;
    let list = null;
    try { list = JSON.parse(files[i].getBlob().getDataAsString()).recipes; } catch (e) {}
    list = Array.isArray(list) ? list.filter(r => r && r['@type'] === 'Recipe' && r.identifier && r.name) : [];
    if (!list.length) continue;
    const store = { recipes: {}, app: 'recipesage', synced: new Date().toISOString(), from: files[i].getName(), stamp: stamp(files[i]), v: STORE_V };
    list.forEach(r => store.recipes[r.identifier] = fromJsonLd_(r));
    recipesSave_(store);
    setProp_('RECIPE_APP', 'recipesage');
    Logger.log('Imported ' + Object.keys(store.recipes).length + ' recipes from ' + store.from);
    return 0;
  }
  if (quiet && Object.keys(old.recipes).length) return 0;
  throw new Error('No RecipeSage export found in your Google Drive. In RecipeSage, open Settings > Export, choose JSON-LD, and put the file in Drive.');
}

/* a section header "[Farsz]" becomes "Farsz:", which the planner shows as a heading and never buys */
function sections_(s) { return String(s || '').split(/\r?\n/).map(l => l.trim().replace(/^\[(.+)\]$/, (m, x) => x.trim().replace(/:$/, '').slice(0, 38) + ':')).filter(String).join('\n'); }

/* "PT1H30M" -> "1 h 30 min". Other text stays as it is. */
function readTime_(t) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:[\d.]+S)?)?$/.exec(String(t || '').trim());
  if (!m) return String(t || '').trim();
  const min = (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0), h = Math.floor(min / 60);
  return [h ? h + ' h' : '', min % 60 ? min % 60 + ' min' : ''].filter(String).join(' ');
}

/* RecipeSage has no favourites, so a label marks them. That label is not shown as a category. */
function sageLabels_(r, labels) {
  const want = prop_('FAVOURITE_LABEL').trim().toLowerCase(), fav = l => want ? l.toLowerCase() === want : /^(ulubione|favou?rites?)$/i.test(l);
  labels = labels.map(l => String(l || '').trim()).filter(String);
  r.fav = labels.some(fav); r.cats = labels.filter(l => !fav(l));
  return r;
}

function fromJsonLd_(r) {
  const arr = x => Array.isArray(x) ? x : x ? [x] : [];
  return sageLabels_({ name: r.name, hash: '', ing: sections_(arr(r.recipeIngredient).join('\n')).slice(0, 3000), rating: +(r.aggregateRating && r.aggregateRating.ratingValue) || 0,
    time: readTime_(r.totalTime || r.prepTime), dir: sections_(arr(r.recipeInstructions).map(s => typeof s === 'string' ? s : s['@type'] === 'HowToSection' ? '[' + s.name + ']' : s.text).join('\n')).slice(0, 6000),
    serv: String(arr(r.recipeYield)[0] || ''), src: r.isBasedOn || '' }, arr(r.recipeCategory));
}

function fromSage_(r) {
  return sageLabels_({ name: r.title, hash: r.updatedAt, ing: sections_(r.ingredients).slice(0, 3000), rating: +r.rating || 0, time: readTime_(r.totalTime || r.activeTime),
    dir: sections_(r.instructions).slice(0, 6000), serv: r.yield || '', src: r.url || '' }, (r.recipeLabels || []).map(l => l.label && l.label.title));
}

/** Add RECIPESAGE_EMAIL and RECIPESAGE_PASSWORD to the script properties, then run this once. It keeps a sign-in token, deletes the password, copies the recipes and turns on the nightly sync. */
function connectRecipeSage() {
  const email = prop_('RECIPESAGE_EMAIL'), pw = prop_('RECIPESAGE_PASSWORD');
  if (!email || !pw) throw new Error('Add RECIPESAGE_EMAIL and RECIPESAGE_PASSWORD in Project Settings > Script properties.');
  const r = UrlFetchApp.fetch(RECIPESAGE + 'users/login', { method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify({ email: email, password: pw }) });
  let j = {};
  try { j = JSON.parse(r.getContentText()); } catch (e) {}
  if (r.getResponseCode() !== 200 || !j.token) throw new Error('RecipeSage login failed (' + r.getResponseCode() + '): ' + String(j.message || '').slice(0, 150));
  setProp_('RS_TOKEN', j.token);
  PropertiesService.getScriptProperties().deleteProperty('RECIPESAGE_PASSWORD');
  setProp_('RECIPE_APP', 'recipesage');
  Logger.log('RecipeSage is connected and the password is deleted from the script properties.');
  installRecipeSync();
  try { continueRecipeSync(); } catch (err) {
    throw new Error('RecipeSage is connected, but the first copy failed: ' + String(err.message || err) + '. The planner tries again tonight. To try now, run syncRecipes.');
  }
}

/** Run from the editor to forget the sign-in token. The recipes stay, and importRecipeSage still works. */
function disconnectRecipeSage() {
  PropertiesService.getScriptProperties().deleteProperty('RS_TOKEN');
  Logger.log('The RecipeSage token is deleted from this script. To end the session in RecipeSage too, change your RecipeSage password.');
}

/* Reads only. The token can do more than that, so nothing else in this file may use it. */
function sage_(path, body) {
  const opt = { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + prop_('RS_TOKEN') } };
  if (body) { opt.method = 'post'; opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  const r = UrlFetchApp.fetch(RECIPESAGE + path, opt), code = r.getResponseCode();
  if (code === 401) throw new Error('RecipeSage signed the planner out. Run connectRecipeSage in the script editor.');
  if (code !== 200) { const e = new Error('RecipeSage said ' + code); e.code = code; throw e; }
  return JSON.parse(r.getContentText());
}

function syncRecipeSage_() {
  const t0 = Date.now(), old = recipesLoad_(), store = old.app === 'recipesage' ? old : { recipes: {}, app: 'recipesage' };
  let list = [], total = 0;
  do {
    const j = sage_('recipes/getRecipes', { folder: 'main', orderBy: 'createdAt', orderDirection: 'asc', offset: list.length, limit: 200, includeAllFriends: /^(yes|true|1)$/i.test(prop_('RECIPESAGE_FRIENDS')) });
    if (!j.recipes.length) { total = j.totalCount; break; }
    list = list.concat(j.recipes); total = j.totalCount;
  } while (list.length < total);
  // An empty or short answer must not delete the copy.
  if (!list.length) throw new Error('RecipeSage has no recipes for this account. The old copy is kept.');
  const seen = {}, todo = [];
  list.forEach(r => {
    seen[r.id] = 1;
    const have = store.recipes[r.id];
    if (!have || have.hash !== r.updatedAt) todo.push(r.id);
    else sageLabels_(have, (r.recipeLabels || []).map(l => l.label.title)); // a label change does not touch updatedAt
  });
  if (list.length >= total) Object.keys(store.recipes).forEach(u => { if (!seen[u]) delete store.recipes[u]; });
  let done = 0;
  for (let i = 0; i < todo.length && Date.now() - t0 < 240e3; i += 40) { // 40 ids fit in the 2 KB limit of a link
    if (i) Utilities.sleep(1200);
    let got;
    try { got = sage_('recipes/getRecipesByIds?' + todo.slice(i, i + 40).map(u => 'ids=' + encodeURIComponent(u)).join('&')); }
    catch (err) { if (err.code === 429 && done) break; throw err; } // too many requests: the rest comes next time
    got.forEach(r => { store.recipes[r.id] = fromSage_(r); });
    done = Math.min(todo.length, i + 40);
  }
  store.synced = new Date().toISOString(); store.left = Math.max(0, todo.length - done); store.v = STORE_V;
  delete store.stamp; delete store.cats;
  recipesSave_(store);
  Logger.log('Recipes saved: ' + Object.keys(store.recipes).length + '. Updated now: ' + done + (store.left ? '. Still to fetch in the next run: ' + store.left : ''));
  return store.left;
}

/** Keeps the recipe copy fresh: once a night around 3am. */
function installRecipeSync() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'syncRecipes').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncRecipes').timeBased().everyDays(1).atHour(3).create();
  Logger.log('Recipes will refresh every night.');
}

/** Copies recipes, and runs itself again 10 minutes later while some are still left. connectRecipeSage starts it. */
function continueRecipeSync() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'continueRecipeSync').forEach(t => ScriptApp.deleteTrigger(t));
  if (!syncRecipes()) return;
  ScriptApp.newTrigger('continueRecipeSync').timeBased().after(10 * 60e3).create();
  Logger.log('The planner copies the rest by itself, starting in about 10 minutes.');
}

/* ---------- Claude ---------- */
function claude_(content, schema, maxTokens) {
  const key = prop_('ANTHROPIC_API_KEY');
  if (!key) throw new Error('Add ANTHROPIC_API_KEY in Project Settings > Script properties.');
  const model = prop_('CLAUDE_MODEL', 'claude-opus-5-5');
  const body = { model: model, max_tokens: maxTokens || 16000, messages: [{ role: 'user', content: content }],
    output_config: { format: { type: 'json_schema', schema: schema } } };
  const headers = { 'x-api-key': key, 'anthropic-version': '2026-10-21' };
  // If a safety check ever declines, let the API retry on a suitable model instead of failing.
  if (/^claude-(opus-5|sonnet-5-5|fable)/.test(model)) { body.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
  const r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: headers, payload: JSON.stringify(body)
  });
  const j = JSON.parse(r.getContentText());
  if (r.getResponseCode() !== 200) throw new Error('Claude: ' + (j.error && j.error.message || r.getResponseCode()));
  if (j.stop_reason === 'refusal') throw new Error('Claude could not help with that one. Try another photo.');
  if (j.stop_reason === 'max_tokens') throw new Error('Claude ran out of room. Try fewer photos.');
  return JSON.parse((j.content || []).filter(b => b.type === 'text').map(b => b.text).join(''));
}

/* Added to a request from a screen in Polish. Without it the request is in English, as before. */
function inPolish_(lang) {
  return lang !== 'pl' ? '' : '\n\nWrite every food name, shopping item, reason and note in natural Polish, the way a Polish family writes a shopping list, ' +
    'for example "2 cebule", "500 g mąki pszennej", "śmietana 18%". Use metric amounts. Copy IDs, recipe names and the names of things we always keep in stock exactly as given.';
}

/** images: [{data: base64 jpeg, type: 'image/jpeg'}], up to 4. */
function fridgePhoto_(images, lang) {
  images = images.filter(i => i && i.data).slice(0, 4);
  if (!images.length) return { error: 'no photo' };
  const content = images.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.type || 'image/jpeg', data: i.data } }));
  content.push({ type: 'text', text:
    'These are photos of our fridge (and maybe pantry or freezer). List the food you can see, as short grocery names ' +
    'like "milk", "cheddar cheese", "eggs", "baby spinach", "chicken thighs". One line per kind of food, no quantities, ' +
    'no brands unless the brand is the food (e.g. "Nutella"). Skip drinks like water and things you cannot identify. ' +
    'If unsure, include it with a "?" at the end so we can untick it.' + inPolish_(lang) });
  const out = claude_(content, {
    type: 'object', additionalProperties: false, required: ['items'],
    properties: { items: { type: 'array', items: { type: 'string' } } }
  }, 4000);
  return { items: out.items || [] };
}

/** have: foods we have. wish: optional note like "quick weeknight". skip: recipe ids to leave out (for "show me others"). */
function suggest_(have, wish, skip, lang) {
  const store = recipesLoad_(), all = store.recipes, ids = Object.keys(all).filter(u => skip.indexOf(u) < 0);
  if (!ids.length) throw new Error('No recipes copied from ' + recipeApp_() + ' yet. Run ' + (recipeSage_() && !prop_('RS_TOKEN') ? 'importRecipeSage' : 'syncRecipes') + ' in the script editor.');
  // Score locally so only the most promising recipes go to Claude (cheaper, faster).
  const words = [];
  have.forEach(h => norm_(h).split(' ').forEach(w => { if (w.length >= 3 && words.indexOf(w) < 0) words.push(w); }));
  const scored = ids.map(u => {
    const lines = all[u].ing.split('\n').filter(l => l.trim()).map(l => fold_(l) + ' ' + norm_(l));
    const hits = lines.filter(l => words.some(w => l.indexOf(w) >= 0)).length;
    return { u: u, s: hits * 2 - lines.length * 0.25 + (all[u].fav ? 1 : 0) + (+all[u].rating || 0) * 0.3 + Math.random() };
  }).sort((a, b) => b.s - a.s).slice(0, 60);
  const index = scored.map(x => {
    const r = all[x.u];
    return 'ID ' + x.u + ' | ' + r.name + (r.time ? ' | time ' + r.time : '') + '\n' + r.ing.split('\n').map(l => l.trim()).filter(String).join('; ');
  }).join('\n\n');
  const out = claude_([{ type: 'text', text:
    'We want to cook from our own recipe collection.\n\nFood we have right now:\n' + have.join(', ') +
    '\n\nThings we always have (never put these on the shopping list): ' + staples_(lang).join(', ') +
    (wish ? '\n\nWhat we are in the mood for: ' + wish : '') +
    '\n\nOur recipes:\n\n' + index +
    '\n\nPick up to 6 recipes that make the best use of what we have, favouring ones that use up fresh food and need the fewest extra ' +
    'things. For each give its ID exactly as shown, its name, a short friendly reason (under 15 words), the ingredients from our list ' +
    'that it uses, and what we would need to buy. Shopping items are short grocery names with a rough amount where helpful, ' +
    'like "2 onions", "sour cream", "1 lb ground beef". Leave out anything we have or always have.' + inPolish_(lang) }], {
    type: 'object', additionalProperties: false, required: ['recipes'],
    properties: { recipes: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['id', 'name', 'why', 'uses', 'buy'],
      properties: { id: { type: 'string' }, name: { type: 'string' }, why: { type: 'string' },
        uses: { type: 'array', items: { type: 'string' } }, buy: { type: 'array', items: { type: 'string' } } }
    } } }
  }, 8000);
  return { recipes: (out.recipes || []).filter(r => all[r.id]).map(r => Object.assign(r, { time: all[r.id].time })), total: Object.keys(all).length, app: recipeSage_() ? 'recipesage' : 'paprika' };
}

/** Run once from the editor to grant the extra permissions (external requests, triggers). */
function authorizeGroceries() { UrlFetchApp.getRequest('https://graph.microsoft.com/v1.0/'); ScriptApp.getProjectTriggers(); recipeFile_(); }

/**
 * Restock: what's out or low from the always-stocked list, and what the planned meals need.
 * images: fridge/pantry photos (optional). meals: [{id, label}] recipe ids from the Meals tab.
 */
function restock_(images, stock, meals, lang) {
  const store = recipesLoad_();
  const ms = meals.filter(m => m && store.recipes[m.id]).slice(0, 21);
  const ing = m => store.recipes[m.id].ing.split('\n').map(l => l.trim()).filter(l => l && !(/:$/.test(l) && l.length < 40));
  images = images.filter(i => i && i.data).slice(0, 4);
  if (!prop_('ANTHROPIC_API_KEY')) {
    if (images.length) return { error: 'Add ANTHROPIC_API_KEY in the Google script (Script properties) so photos can be read.' };
    // No Claude: the family ticks things off by hand.
    return { noai: true, seen: [], stock: stock.map(x => ({ item: x, status: 'unsure', note: '' })),
      meals: ms.map(m => ({ id: m.id, need: ing(m).map(l => ({ item: l, have: false })) })) };
  }
  const content = images.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.type || 'image/jpeg', data: i.data } }));
  content.push({ type: 'text', text:
    (images.length ? 'These are photos of our fridge (and maybe pantry or freezer).\n\n' : 'We have no photo this time.\n\n') +
    '1) Things we always keep in stock:\n' + stock.map(x => '- ' + x).join('\n') +
    '\nFor each one give a status: "have" (clearly there and not nearly used up), "low" (there but nearly gone, e.g. a carton with 1 or 2 eggs, an almost empty milk jug), ' +
    '"missing" (not there although you can see where it would be), or "unsure" (you cannot tell, e.g. it would be in a cupboard not in the photos' + (images.length ? '' : '; with no photo everything is unsure') + '). Add a few words of note when helpful.\n\n' +
    '2) Meals we plan to cook:\n' + ms.map(m => 'RECIPE ' + m.id + ' | ' + store.recipes[m.id].name + '\n' + ing(m).join('\n')).join('\n\n') +
    '\n\nFor each recipe, turn every ingredient into a short shopping item with the amount (e.g. "2 onions", "1 can diced tomatoes", "500 g ground beef"). ' +
    'Set have=true if it is clearly in the photos or is one of these staples we always have: ' + staples_(lang).join(', ') + '. Otherwise have=false. Skip water.\n\n' +
    '3) List the food you can see in the photos as short grocery names.' + inPolish_(lang) });
  const out = claude_(content, {
    type: 'object', additionalProperties: false, required: ['seen', 'stock', 'meals'],
    properties: {
      seen: { type: 'array', items: { type: 'string' } },
      stock: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['item', 'status', 'note'],
        properties: { item: { type: 'string' }, status: { type: 'string', enum: ['have', 'low', 'missing', 'unsure'] }, note: { type: 'string' } } } },
      meals: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'need'],
        properties: { id: { type: 'string' }, need: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['item', 'have'],
          properties: { item: { type: 'string' }, have: { type: 'boolean' } } } } } } }
    }
  }, 16000);
  return out;
}
