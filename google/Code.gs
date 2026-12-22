/**
 * Family Planner: Google Apps Script backend.
 * Version: dev  (tv\Push-Script.ps1 replaces this with the date, time and git commit when it uploads)
 * Runs as you, reads your Google Calendars and keeps the planner's
 * chores, to dos and notes in one file in your Google Drive.
 *
 * Setup: see README.md, "Connect Google Calendar".
 * 1. Change KEY below to a long random word (letters and numbers).
 * 2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 * 3. Copy the web app URL and add ?k=YOUR_KEY to the end.
 */
const SCRIPT_VERSION = 'dev'; // stamped by tv\Push-Script.ps1, shown in g_status
const KEY = 'change-me-to-a-long-random-word';
const FILE_NAME = 'family-planner-data.json';
// ---- What the TV never sees. Filtering happens here, inside Google, so hidden events never leave your account. ----
// Only show calendars that are ticked in Google Calendar's left-hand list (untick one there to take it off the TV).
const ONLY_TICKED = true;
// Whole calendars to leave out (exact names as shown in Google Calendar).
const SKIP_CALENDARS = ['Wife'];
// Name the calendars to show, e.g. ['Family', 'School']. Empty = every ticked calendar. Calendars that family
// members connect themselves (see ALLOW_JOIN) always show.
const SHOW_CALENDARS = [];
// ---- What the family can change. Anyone with your family link can do this, so only list shared family calendars. ----
// Exact names of calendars where the planner can add, change and delete events. Empty = none of yours.
const EDIT_CALENDARS = [];
// Let family members connect their own Google Calendar from the planner. They share it with this account first.
// Connected calendars can be changed from the planner too.
const ALLOW_JOIN = true;
// Events whose title, description or location contains any of these words are left out (not case sensitive).
const PRIVATE_WORDS = ['surprise', 'secret', 'private', 'confidential', 'gift', 'present for', 'sex', 'sexual',
  'intimate', 'romantic', 'date night', 'adult', 'therapy', 'counselling', 'counseling', 'lawyer', 'divorce',
  'pregnan', 'fertility', 'ovulat', 'period', 'std', 'nsfw', '#private', '#hide', '🔒'];
// Events set to "Private" visibility in Google Calendar are always left out.
const HIDE_PRIVATE_VISIBILITY = true;

function doGet(e) {
  if (!ok_(e)) return json_({ error: 'bad key' });
  const a = e.parameter.a || 'load';
  if (a === 'events') return json_(events_(Math.min(+e.parameter.days || 14, 60), e.parameter.from));
  if (a === 'load') return json_(load_());
  if (a === 'teamsnap') return json_(teamsnap_(Math.min(+e.parameter.days || 21, 60)));
  if (a === 'mpk') return json_(mpk_());
  if (a === 'mpk_text') return json_(mpkText_(e.parameter.id));
  if (a.indexOf('g_') === 0) return json_(groceryGet_(a, e.parameter)); // Groceries.gs
  return json_({ error: 'unknown action' });
}

function doPost(e) {
  if (!ok_(e)) return json_({ error: 'bad key' });
  const body = JSON.parse(e.postData.contents || '{}');
  if (body.a && String(body.a).indexOf('g_') === 0) return json_(groceryPost_(body)); // Groceries.gs
  if (body.a && String(body.a).indexOf('ev_') === 0) return json_(eventPost_(body));
  if (body.a === 'cal_join') return json_(joinCalendar_(body));
  if (!body.data || !body.data.members) return json_({ error: 'nothing to save' });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    // base = the version this screen started from. If another screen saved since, send that version back to be merged.
    if (body.base != null) {
      const cur = load_();
      if (cur.members && (cur.rev || 0) !== +body.base) return json_({ conflict: true, data: cur });
    }
    body.data.rev = body.data.rev || Date.now();
    file_().setContent(JSON.stringify(body.data));
    return json_({ ok: true, rev: body.data.rev });
  } finally { lock.releaseLock(); }
}

function ok_(e) { return KEY && KEY !== 'change-me-to-a-long-random-word' && e && e.parameter && e.parameter.k === KEY; }

function file_() {
  const it = DriveApp.getFilesByName(FILE_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFile(FILE_NAME, '{}', 'application/json');
}

function load_() {
  try { return JSON.parse(file_().getBlob().getDataAsString() || '{}'); } catch (err) { return {}; }
}

/* from (optional, yyyy-mm-dd): a stretch further away, e.g. when the TV is showing February */
function events_(days, from) {
  let start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - 7);
  let end = new Date(start.getTime() + (days + 8) * 864e5);
  if (/^\d{4}-\d\d-\d\d$/.test(from || '')) { const p = from.split('-'); start = new Date(+p[0], +p[1] - 1, +p[2]); end = new Date(start.getTime() + days * 864e5); }
  const joined = joined_(), cals = CalendarApp.getAllCalendars().filter(c => shown_(c, joined)), out = [], edit = [];
  cals.forEach(c => {
    const name = c.getName(), cid = c.getId(), can = canEdit_(c, joined);
    if (can) edit.push({ id: cid, name: name });
    c.getEvents(start, end).forEach(ev => {
      if (hidden_(ev)) return;
      const o = { title: ev.getTitle(), start: ev.getStartTime().toISOString(), end: ev.getEndTime().toISOString(),
        allDay: ev.isAllDayEvent(), cal: name, loc: ev.getLocation() };
      // Every day of a repeating event has the same id, so the start time says which one it is.
      if (can) { o.id = ev.getId(); o.cid = cid; o.at = ev.getStartTime().getTime(); if (ev.isRecurringEvent()) o.rep = true; }
      out.push(o);
    });
  });
  return { calendars: cals.map(c => c.getName()), events: out, edit: edit, hub: ALLOW_JOIN ? CalendarApp.getDefaultCalendar().getId() : '' };
}

/* ---------- Family calendars: which ones show, which ones can be changed ---------- */
function joined_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('JOINED_CALENDARS') || '[]'); } catch (err) { return []; }
}
function shown_(c, joined) {
  const name = c.getName();
  if (c.isHidden() || (ONLY_TICKED && !c.isSelected()) || SKIP_CALENDARS.indexOf(name) >= 0) return false;
  return !SHOW_CALENDARS.length || SHOW_CALENDARS.indexOf(name) >= 0 || EDIT_CALENDARS.indexOf(name) >= 0 || joined.indexOf(c.getId()) >= 0;
}
function canEdit_(c, joined) { return EDIT_CALENDARS.indexOf(c.getName()) >= 0 || (ALLOW_JOIN && joined.indexOf(c.getId()) >= 0); }

/* A family member shared their calendar with this account: subscribe to it and let the planner change it. */
function joinCalendar_(b) {
  if (!ALLOW_JOIN) return { error: 'This planner does not accept new calendars. Ask the person who set it up.' };
  const id = String(b.id || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id)) return { error: 'Type the full address of the calendar, for example name@gmail.com.' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const joined = joined_();
    let c = CalendarApp.getCalendarById(id);
    // A calendar that was already in this account stays under its owner's control. The link alone must not open it.
    if (c && !canEdit_(c, joined)) return { error: 'The family account already has this calendar. The person who set up the planner must add its name to EDIT_CALENDARS in the script.' };
    if (!c) {
      try { c = CalendarApp.subscribeToCalendar(id, { selected: true, hidden: false }); } catch (err) { c = null; }
      if (!c) return { error: 'The planner cannot see this calendar yet. Share it with the address above, wait a minute, then try again.' };
    }
    if (joined.indexOf(c.getId()) < 0) PropertiesService.getScriptProperties().setProperty('JOINED_CALENDARS', JSON.stringify(joined.concat(c.getId())));
    return { ok: true, name: c.getName() };
  } finally { lock.releaseLock(); }
}

/* ev_add, ev_edit, ev_del. Timed events: start, end (ISO). All-day events: day, endDay (yyyy-mm-dd, endDay included). */
function eventPost_(b) {
  const c = CalendarApp.getCalendarById(String(b.cid || '')), joined = joined_();
  if (!c || !shown_(c, joined) || !canEdit_(c, joined)) return { error: 'The planner cannot change this calendar.' };
  let ev = null;
  if (b.a !== 'ev_add') {
    const at = +b.at;
    ev = at ? c.getEvents(new Date(at - 6e4), new Date(at + 6e4)).filter(x => x.getId() === b.id && x.getStartTime().getTime() === at && !hidden_(x))[0] : null;
    if (!ev) return { error: 'This event was moved or deleted. The planner will load the calendar again.', gone: true };
  }
  try {
    if (b.a === 'ev_del') { ev.deleteEvent(); return { ok: true }; }
    if (b.a !== 'ev_add' && b.a !== 'ev_edit') return { error: 'unknown action' };
    const title = String(b.title || '').trim().slice(0, 300), loc = String(b.loc || '').trim().slice(0, 300);
    if (!title) return { error: 'Type a name for the event.' };
    const s = b.allDay ? day_(b.day, 0) : new Date(b.start), e = b.allDay ? day_(b.endDay || b.day, 1) : new Date(b.end);
    if (!(+s < +e)) return { error: 'The event must end after it starts.' };
    if (!ev) ev = b.allDay ? c.createAllDayEvent(title, s, e, { location: loc }) : c.createEvent(title, s, e, { location: loc });
    else {
      if (ev.getTitle() !== title) ev.setTitle(title);
      if ((ev.getLocation() || '') !== loc) ev.setLocation(loc);
      if (b.allDay) ev.setAllDayDates(s, e);
      else if (ev.isAllDayEvent() || +ev.getStartTime() !== +s || +ev.getEndTime() !== +e) ev.setTime(s, e);
    }
    return { ok: true, hidden: hidden_(ev) };
  } catch (err) {
    return { error: 'Google did not accept the change. Check that the calendar is shared with “Make changes to events”. (' + err.message + ')' };
  }
}
/* yyyy-mm-dd plus some days, as midnight in the script's time zone */
function day_(s, plus) {
  const p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || '');
  return p ? new Date(+p[1], +p[2] - 1, +p[3] + plus) : new Date(NaN);
}

function hidden_(ev) {
  if (HIDE_PRIVATE_VISIBILITY) {
    const v = ev.getVisibility();
    if (v === CalendarApp.Visibility.PRIVATE || v === CalendarApp.Visibility.CONFIDENTIAL) return true;
  }
  const text = [ev.getTitle(), ev.getDescription(), ev.getLocation()].join(' ').toLowerCase();
  return PRIVATE_WORDS.some(w => {
    w = w.toLowerCase();
    // short words must match on their own ("std", "sex"), longer ones anywhere ("pregnan" -> pregnancy)
    return w.length <= 4 && /^[a-z]+$/.test(w) ? new RegExp('\\b' + w + '\\b').test(text) : text.indexOf(w) >= 0;
  });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- TeamSnap: team messages and schedule changes, read from the TeamSnap emails in this Gmail ----------
 * Only mail from TeamSnap's own sending address is read. TeamSnap ads, invites and account emails are left out.
 * Kinds: msg (a coach or manager's message), club (association news), new, changed, deleted, assign, remind. */
const TEAMSNAP_QUERY = 'from:email.teamsnap.com';
const TEAMSNAP_SKIP_FROM = ['scout@', 'noreply@', 'noreply-invited@', 'marketing@'];
function teamsnap_(days) {
  const ck = 'ts' + days, cache = CacheService.getScriptCache(), hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  const since = Date.now() - days * 864e5, out = [];
  GmailApp.search(TEAMSNAP_QUERY + ' newer_than:' + days + 'd', 0, 80).forEach(th => th.getMessages().forEach(m => {
    const from = m.getFrom(), at = m.getDate();
    if (+at < since || from.indexOf('teamsnap.com') < 0 || TEAMSNAP_SKIP_FROM.some(x => from.indexOf(x) >= 0)) return;
    const it = tsParse_(m.getSubject(), from.replace(/<.*>/, '').replace(/"/g, '').trim(), m.getPlainBody() || '');
    it.id = m.getId(); it.at = at.toISOString(); it.unread = m.isUnread();
    out.push(it);
  }));
  out.sort((a, b) => a.at < b.at ? 1 : -1);
  const res = { items: out.slice(0, 60) };
  try { cache.put(ck, JSON.stringify(res), 300); } catch (err) {}
  return res;
}
function tsParse_(subject, sender, body) {
  let t = body.replace(/\r/g, '')
    .replace(/\(\s*https?:\/\/[^)]*\)/g, '').replace(/\(\s*\)/g, '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const kidM = t.match(/Add ([A-Z][a-z]+)'s Availability/) || t.match(/^\s*Hi ([A-Z][a-z]+),/m);
  const cut = t.search(/\n\s*(View Message|Get the TeamSnap App|-+\s*\n\s*Availability|-+\s*\n\s*Assignments|Don't want these)/);
  if (cut > 0) t = t.slice(0, cut);
  t = t.replace(/^.*TeamSnap Logo.*$/m, '').replace(/^\s*-{3,}\s*$/gm, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n(\s*\n)+/g, '\n\n').trim();
  let kind = 'other', team = '', title = subject, m;
  if ((m = subject.match(/^\[([^\]]+)\]\s*(.*)$/))) { kind = 'msg'; team = m[1]; title = m[2] || subject;
    t = t.replace(/^\*?[^\n]*\*? has sent a message on TeamSnap\.\s*/, ''); }
  else if (/^Message from /.test(t)) { kind = 'club'; team = sender; t = t.replace(/^Message from [^\n]*\n?/, '').replace(new RegExp('^\\s*' + sender.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*'), ''); }
  else if (/reminder/i.test(subject)) kind = 'remind';
  else if (/^New (game|event)/i.test(subject)) kind = 'new';
  else if (/^(Deleted|Cancel)/i.test(subject) || /event deleted|cancell?ed/i.test(t.slice(0, 80))) kind = 'deleted';
  else if (/^Updated|updated/i.test(subject)) kind = 'changed';
  else if (/assignment/i.test(subject)) kind = 'assign';
  if (!team) { m = subject.match(/(?:for|Updated) (U\d+[^,]*?)(?: Event)?$/i) || t.match(/(?:A new|The new|upcoming) (.+?) (?:game|event)/i); if (m) team = m[1].trim(); }
  if (kind !== 'msg' && kind !== 'club') {  // event emails: "Arrival Time / 7:45 PM" becomes "Arrival Time: 7:45 PM", empty fields go
    const L = ['Arrival Time', 'Location', 'Label', 'Uniform', 'Notes', 'Score', 'Opponent', 'Home or Away'], ln = t.replace(/ View map/g, '').split('\n').map(x => x.trim()).filter(String), o = [];
    for (let i = 0; i < ln.length; i++) {
      if (/^(event (updated|deleted)|The new .* event details are below:|A new .* has been created:)$/i.test(ln[i])) continue;
      if (L.indexOf(ln[i]) >= 0) { if (ln[i + 1] && L.indexOf(ln[i + 1]) < 0) o.push(ln[i] + ': ' + ln[++i]); continue; }
      o.push(ln[i]);
    }
    t = o.join('\n');
    if (kind === 'changed' && o[0]) title = 'Changed: ' + o[0];
    if (kind === 'deleted') title = 'Cancelled: ' + title.replace(/^Deleted (event|game)\s*/i, '');
  }
  return { kind: kind, team: team, from: kind === 'club' ? '' : sender, title: title, kid: kidM ? kidM[1] : '', text: t.slice(0, 1500) };
}

/* ---------- MPK Wrocław: planned changes from MPK's own list, sudden disruptions from the city's transport news (RSS) ----------
 * MPK has no feed, and #AlertMPK posts can't be read without an X or Facebook account. The city's newsroom reports the bigger ones.
 * If MPK's site doesn't answer, the changes come from czynaczas.pl. It copies MPK's list, but can keep old dates and ended notices.
 * changes or alerts is null when no source answered, so the planner can say so instead of "no disruptions". */
const MPK_LIST = 'https://mpk.wroc.pl/strefa-pasazera/zaplanuj-podroz/zmiany-w-komunikacji';
const MPK_NEWS = 'https://www.wroclaw.pl/komunikacja/rss';
const MPK_BACKUP = 'https://czynaczas.pl/api/wroclaw/';
function mpk_() {
  try {
    let via = 'mpk', changes = mpkSource_('mpkList', 600, mpkAll_);
    if (!changes) { via = 'czynaczas'; changes = mpkSource_('mpkCopy', 600, () => mpkCopy_(web_(MPK_BACKUP + 'transport'))); }
    return { v: 2, changes: changes, via: via, alerts: mpkSource_('mpkA', 600, () => mpkAlerts_(web_(MPK_NEWS))) };
  } catch (err) { return { error: err.message }; }
}
/** The full text of one notice. The planner sends only its number, never an address. */
function mpkText_(id) {
  const n = (/^c(\d{1,8})$/.exec(id || '') || [])[1];
  if (!n) return { error: 'no such notice' };
  try {
    return { text: mpkSource_('mpkT' + n, 3600, () => para_(web_('https://mpk.wroc.pl/komunikat/' + n + '/x').split('class="main__inner">')[1].split('</div>')[0]) || null)
      || mpkSource_('mpkU' + n, 3600, () => para_(JSON.parse(web_(MPK_BACKUP + 'alerts/alert?id=' + encodeURIComponent('A/CHANGE/MPK/' + n)))[0].body) || null) || '' };
  } catch (err) { return { error: err.message }; }
}
// Google writes this error in the language of the account, but always names the permission.
const NO_ACCESS = /permission|authori[sz]|external_request|uprawnie|autoryzac/i;
function web_(url) {
  const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Answer ' + r.getResponseCode() + ' from ' + url);
  return r.getContentText('UTF-8');
}
/** Reads a source at most once per `secs`. A source that fails gives null, and is left alone for 10 minutes. */
function mpkSource_(key, secs, read) {
  const cache = CacheService.getScriptCache(), hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  let out = null;
  try { out = read(); } catch (err) { if (NO_ACCESS.test(err.message)) throw err; }
  try { cache.put(key, JSON.stringify(out), out === null ? 600 : secs); } catch (err) {}
  return out;
}
function text_(h) {
  return String(h || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&bdquo;/g, '„').replace(/&rdquo;/g, '”').replace(/&ldquo;/g, '“')
    .replace(/&oacute;/g, 'ó').replace(/&Oacute;/g, 'Ó').replace(/&uuml;/g, 'ü').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&hellip;/g, '…')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}
/** Text with its paragraphs. MPK also breaks lines in the middle of a sentence: those breaks become spaces. */
function para_(h) {
  return String(h || '').replace(/\s+/g, ' ').replace(/<br[^>]*>\s*(?=[a-ząćęłńóśźż(])/g, ' ').split(/<br[^>]*>|<\/(?:p|li|h\d|tr|div)>/i)
    .map(text_).filter(x => x).join('\n').slice(0, 20000);
}
/** All pages of MPK's list. If one page fails, the list is not complete, so this fails too. */
function mpkAll_() {
  const first = web_(MPK_LIST), out = mpkChanges_(first);
  const pages = Math.min(6, Math.max.apply(null, [1].concat((first.match(/zmiany-w-komunikacji\/p\/\d+/g) || []).map(x => +x.split('/').pop()))));
  for (let n = 2; out && n <= pages; n++) {
    const more = mpkChanges_(web_(MPK_LIST + '/p/' + n));
    if (!more) return null;
    more.forEach(x => { if (!out.some(y => y.id === x.id)) out.push(x); });
  }
  return out;
}
function mpkCopy_(json) {
  return JSON.parse(json).alerts.alerts.filter(x => x.is_active && /^A\/CHANGE\/MPK\/\d+$/.test(x.alert_id) && /^https:\/\/mpk\.wroc\.pl\//.test(x.source_url))
    .map(x => ({ id: 'c' + x.alert_id.split('/').pop(), title: text_(x.art_title), url: x.source_url, lines: (x.affected_lines || []).map(l => text_(l[0])).filter(l => /[0-9A-Z]/i.test(l)),
      from: String(x.affected_from || '').slice(0, 10), to: String(x.affected_to || '').slice(0, 10) }));
}
function mpkChanges_(html) {
  const cards = html.split('class="message__card"').slice(1), out = [];
  cards.forEach(c => {
    const a = /<a[^>]+href="(https:\/\/mpk\.wroc\.pl\/komunikat\/(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/.exec(c);
    if (!a) return;
    const d = (/date__value">([^<]*)</.exec(c) || [])[1] || '', ds = (d.match(/\d\d\.\d\d\.\d{4}/g) || []).map(x => x.split('.').reverse().join('-'));
    const lines = (c.match(/message__number">[^<]*/g) || []).map(x => text_(x.split('>')[1])).filter(x => /[0-9A-Z]/i.test(x));
    out.push({ id: 'c' + a[2], title: text_(a[3]), url: a[1], lines: lines, from: ds[0] || '', to: ds[1] || ds[0] || '' });
  });
  // The page was read but holds no notice we recognise: MPK may have changed its layout.
  return out.length || html.indexOf('message__') >= 0 ? out : null;
}
const MPK_URGENT = /alertmpk|brak przejazdu|zderzeni|wykolej|awari|wypad|kolizj|potrąc|zablok|wstrzym|skrócon|nie dojeżdża|nie kursuj|korek|korki/i;
const MPK_OVER = /zakończon|koniec|przywrócon|wraca|wróci/i;
function mpkAlerts_(xml) {
  if (xml.indexOf('<rss') < 0) return null;
  const tag = (x, t) => (new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>').exec(x) || [])[1] || '';
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).map(x => {
    const title = text_(tag(x, 'title')), raw = tag(x, 'description'), at = new Date(text_(tag(x, 'pubDate')));
    // The newsroom puts the same "urgent notice" picture on breaking transport news.
    return { title: title, url: text_(tag(x, 'link')), text: text_(raw).slice(0, 600), at: isNaN(at) ? '' : at.toISOString(),
      urgent: !MPK_OVER.test(title) && (MPK_URGENT.test(title) || raw.indexOf('komunikaty-pilne') >= 0) };
  }).filter(x => x.urgent && /^https:\/\/www\.wroclaw\.pl\//.test(x.url))
    .map(x => ({ id: 'a' + x.url.split('/').pop().slice(0, 60), title: x.title, url: x.url, text: x.text, at: x.at }));
}

/** Run this once from the editor to grant Calendar, Drive, Gmail (TeamSnap emails) and web (MPK notices) access. */
function authorize() {
  // Google asks for a permission only when the code that runs needs it. So this really reads a web page, before anything else.
  ScriptApp.requireScopes(ScriptApp.AuthMode.FULL, ['https://www.googleapis.com/auth/script.external_request']);
  const code = UrlFetchApp.fetch(MPK_NEWS, { muteHttpExceptions: true }).getResponseCode();
  CacheService.getScriptCache().removeAll(['mpkA', 'mpkList', 'mpkCopy']);
  Logger.log('Web pages: allowed (wroclaw.pl answered ' + code + ').');
  CalendarApp.getAllCalendars(); file_();
  Logger.log('Calendar and Drive: allowed.');
  GmailApp.search(TEAMSNAP_QUERY, 0, 1);
  Logger.log('Gmail: allowed. Everything is ready.');
}
