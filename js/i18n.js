/* Languages for every page: English (default) and Polish.
   Texts sit next to each other in the code: tr('English','Polski'). Fixed HTML uses data-pl (content), data-pl-ph (placeholder)
   and data-pl-al (aria-label). Each screen keeps its own choice in localStorage 'fp-lang', like the theme.
   A link with &l=pl (the QR codes and invites of a Polish screen) sets it on a device that has not chosen yet. */
(function(){
'use strict';
let lang='';try{lang=localStorage.getItem('fp-lang')||''}catch(e){}
const h=(location.hash.match(/[#&]l=(en|pl)(?=&|$)/)||[])[1];
if(!lang&&h){lang=h;try{localStorage.setItem('fp-lang',h)}catch(e){}}
const PL=lang==='pl',dev=(()=>{try{return Intl.DateTimeFormat().resolvedOptions().locale}catch(e){return 'en-US'}})();
/* English keeps the English variant of the device (en-US, en-GB…) */
const locOf=l=>l==='pl'?'pl-PL':/^en/i.test(dev)?undefined:'en-US',LOC=locOf(PL?'pl':'en');
document.documentElement.lang=PL?'pl':'en';
const tr=(en,pl)=>PL?pl:en;
/* Polish plurals: 1 produkt, 2 produkty, 5 produktów, 22 produkty, 1,5 gwiazdki */
const plu=(n,one,few,many)=>n===1?one:!Number.isInteger(n)||(n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14))?few:many;
const num=n=>PL?String(n).replace('.',','):String(n);
const dfmt=(d,o,l)=>d.toLocaleDateString(l?locOf(l):LOC,o);
/* "December 21 – December 27, 2026" or "21–27 grudnia 2026" */
function drange(a,b,o,oEnd){if(PL)try{return new Intl.DateTimeFormat(LOC,oEnd||o).formatRange(a,b)}catch(e){}
  return dfmt(a,o)+' – '+dfmt(b,oEnd||o)}
/* The browser draws its own date and time boxes in the language of the device, not of the page. In Polish on such a device,
   a time box becomes a 24-hour text box, and a date box gets the date in Polish under it. */
const T24=PL&&(()=>{try{return !!Intl.DateTimeFormat(undefined,{hour:'numeric'}).resolvedOptions().hour12}catch(e){return false}})();
/* "7:20", "19.20", "1920", "19" -> "19:20"; '' stays ''; null = not a time */
function ptime(s){s=String(s||'').trim();if(!s)return '';const m=/^(\d{1,2})(?:[:. ]?(\d\d))?$/.exec(s);
  return m&&+m[1]<24&&+(m[2]||0)<60?m[1].padStart(2,'0')+':'+(m[2]||'00'):null}
function dates(root){if(!PL||/^pl/i.test(dev))return;root.querySelectorAll('input[type=date]').forEach(i=>{let s=i.nextElementSibling;
  if(!s||!s.hasAttribute('data-dh')){s=document.createElement('small');s.setAttribute('data-dh','');s.style.cssText='display:block;margin-top:.2em';i.after(s);i.addEventListener('input',()=>dates(root))}
  const d=i.value?new Date(i.value+'T12:00'):null;s.textContent=d&&!isNaN(d)?dfmt(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'}):''})}
/* Notes on grocery items are stored in English on every screen, because the planner reads them back
   ("For: Tacos (Tue dinner)"). Only what is shown is translated. */
const ND={today:'dzisiaj',tomorrow:'jutro',sun:'nd.',mon:'pon.',tue:'wt.',wed:'śr.',thu:'czw.',fri:'pt.',sat:'sob.'},NM={breakfast:'śniadanie',lunch:'obiad',dinner:'kolacja'};
const noteTxt=n=>!PL?String(n||''):String(n||'').replace(/(^|· )For: /g,'$1Na: ').replace(/^Out(?= ·|$)/,'Brak').replace(/^Running low(?= ·|$)/,'Kończy się').replace(/\badded by hand$/,'dodane ręcznie')
  .replace(/\b(today|tomorrow|sun|mon|tue|wed|thu|fri|sat) (breakfast|lunch|dinner)\b/gi,(m,d,k)=>NM[k.toLowerCase()]+', '+ND[d.toLowerCase()]);
/* Answers of the Google script (Code.gs, Groceries.gs) are in English. The planner compares some of them, so the script keeps them. */
const SRV={
'bad key':'Zły klucz.','unknown action':'Skrypt nie zna tego polecenia. Zaktualizuj go.','nothing to save':'Nie ma czego zapisać.','no such notice':'Nie ma takiego komunikatu.','no item':'Nie ma takiego produktu.','no photo':'Brak zdjęcia.',
'This planner does not accept new calendars. Ask the person who set it up.':'Ten planer nie przyjmuje nowych kalendarzy. Zapytaj osobę, która go skonfigurowała.',
'Type the full address of the calendar, for example name@gmail.com.':'Wpisz pełny adres kalendarza, na przykład imie@gmail.com.',
'The family account already has this calendar. The person who set up the planner must add its name to EDIT_CALENDARS in the script.':'Konto rodzinne ma już ten kalendarz. Osoba, która skonfigurowała planer, musi dopisać jego nazwę do EDIT_CALENDARS w skrypcie.',
'The planner cannot see this calendar yet. Share it with the address above, wait a minute, then try again.':'Planer jeszcze nie widzi tego kalendarza. Udostępnij go na adres podany wyżej, odczekaj minutę i spróbuj ponownie.',
'The planner cannot change this calendar.':'Planer nie może zmieniać tego kalendarza.',
'This event was moved or deleted. The planner will load the calendar again.':'To wydarzenie zostało przeniesione lub usunięte. Planer wczyta kalendarz ponownie.',
'Type a name for the event.':'Wpisz nazwę wydarzenia.','The event must end after it starts.':'Koniec wydarzenia musi być późniejszy niż początek.',
'Google Tasks is not turned on in the script. Add the Tasks service, then run useGoogleTasks in the script editor.':'Usługa Google Tasks nie jest włączona w skrypcie. Dodaj usługę Tasks, a potem uruchom useGoogleTasks w edytorze skryptu.',
'Microsoft To Do is not connected yet. Run connectMicrosoft in the script editor.':'Microsoft To Do nie jest jeszcze połączone. Uruchom connectMicrosoft w edytorze skryptu.',
'Add PAPRIKA_EMAIL and PAPRIKA_PASSWORD in Project Settings > Script properties.':'Dodaj PAPRIKA_EMAIL i PAPRIKA_PASSWORD we właściwościach skryptu (Project Settings > Script properties).',
'Add ANTHROPIC_API_KEY in Project Settings > Script properties.':'Dodaj ANTHROPIC_API_KEY we właściwościach skryptu (Project Settings > Script properties).',
'Add ANTHROPIC_API_KEY in the Google script (Script properties) so photos can be read.':'Aby odczytywać zdjęcia, dodaj ANTHROPIC_API_KEY w skrypcie Google (Script properties).',
'Claude could not help with that one. Try another photo.':'Claude nie poradził sobie z tym zdjęciem. Spróbuj z innym.','Claude ran out of room. Try fewer photos.':'Za dużo danych dla Claude. Spróbuj z mniejszą liczbą zdjęć.',
'No RecipeSage export found in your Google Drive. In RecipeSage, open Settings > Export, choose JSON-LD, and put the file in Drive.':'Na Dysku Google nie ma pliku z RecipeSage. W RecipeSage otwórz ustawienia, wybierz eksport w formacie JSON-LD i zapisz plik na Dysku.',
'RecipeSage signed the planner out. Run connectRecipeSage in the script editor.':'RecipeSage wylogowało planer. Uruchom connectRecipeSage w edytorze skryptu.',
'RecipeSage has no recipes for this account. The old copy is kept.':'Na tym koncie RecipeSage nie ma przepisów. Planer zachował poprzednią kopię.'};
const SRX=[[/^Google did not accept the change\. Check that the calendar is shared with “Make changes to events”\. \((.*)\)$/,'Google nie przyjęło zmiany. Sprawdź, czy kalendarz udostępniono z prawem do zmieniania wydarzeń (Make changes to events). ($1)'],
[/^Microsoft sign-in failed: /,'Logowanie do Microsoft nie powiodło się: '],[/^Microsoft To Do said (\d+): /,'Microsoft To Do odpowiedziało błędem $1: '],
[/^Google Tasks said: /,'Google Tasks odpowiedziało błędem: '],[/^No Google Tasks list called "(.*)"\. Lists found: /,'Nie ma listy Google Tasks o nazwie „$1”. Znalezione listy: '],[/^No To Do list called "(.*)"\. Lists found: /,'Nie ma listy To Do o nazwie „$1”. Znalezione listy: '],[/^Paprika login failed \((\d+)\): /,'Logowanie do aplikacji Paprika nie powiodło się ($1): '],[/^Paprika said (\d+)$/,'Paprika odpowiedziała błędem $1'],[/^RecipeSage said (\d+)$/,'RecipeSage odpowiedziało błędem $1'],
[/^Recipe not found\. It may have been deleted in (\w+)\.$/,'Nie ma takiego przepisu. Być może usunięto go w aplikacji $1.'],
[/^No recipes copied from (\w+) yet\. Run (\w+) in the script editor\.$/,'Nie skopiowano jeszcze przepisów z aplikacji $1. Uruchom $2 w edytorze skryptu.'],
[/^Answer (\d+) from /,'Odpowiedź $1 z adresu ']];
function srvMsg(m){m=String(m||'');if(!PL)return m;if(SRV[m])return SRV[m];const r=SRX.find(x=>x[0].test(m));return r?m.replace(r[0],r[1]):m}
function setLang(l){try{localStorage.setItem('fp-lang',l)}catch(e){}location.reload()}
/* fixed HTML, and the button that switches to the other language ([data-lang-switch]) */
function apply(){
  if(PL){const all=(a,f)=>document.querySelectorAll('['+a+']').forEach(e=>f(e,e.getAttribute(a)));
    all('data-pl',(e,v)=>{e.innerHTML=v});all('data-pl-ph',(e,v)=>{e.placeholder=v});all('data-pl-al',(e,v)=>e.setAttribute('aria-label',v))}
  document.querySelectorAll('[data-lang-switch]').forEach(b=>{b.textContent=PL?'English':'Polski';b.lang=PL?'en':'pl';b.addEventListener('click',()=>setLang(PL?'en':'pl'))})}
window.I18N={PL,LOC,T24,tr,plu,num,dfmt,drange,ptime,dates,noteTxt,srvMsg,setLang,apply};
})();
