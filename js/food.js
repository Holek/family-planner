/* Which grocery items are the same thing, in English and Polish. Used by index.html and groceries.html.
   The part between the two marks is copied word for word in google/Groceries.gs: change both together. */
(function(){
'use strict';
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
/* the right form after a number: forms('cebula') -> [cebula, cebule, cebul]; null when the word is not in the list */
const forms=w=>{const k=fold_(w);return Object.prototype.hasOwnProperty.call(FOOD_OF,k)?FOOD_OF[k].forms.slice(0,3):null};
window.FOOD={fold:fold_,key:norm_,forms};
})();
