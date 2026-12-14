/**
 * Family Planner: Google Apps Script backend.
 * Runs as you, reads your Google Calendars and keeps the planner's
 * chores, to dos and notes in one file in your Google Drive.
 *
 * Setup: see README.md, "Connect Google Calendar".
 * 1. Change KEY below to a long random word (letters and numbers).
 * 2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 * 3. Copy the web app URL and add ?k=YOUR_KEY to the end.
 */
const KEY = 'change-me-to-a-long-random-word';
const FILE_NAME = 'family-planner-data.json';
const SKIP_CALENDARS = [];           // calendar names to leave out, e.g. ['Holidays in Canada']

function doGet(e) {
  if (!ok_(e)) return json_({ error: 'bad key' });
  const a = e.parameter.a || 'load';
  if (a === 'events') return json_(events_(Math.min(+e.parameter.days || 14, 60)));
  if (a === 'load') return json_(load_());
  return json_({ error: 'unknown action' });
}

function doPost(e) {
  if (!ok_(e)) return json_({ error: 'bad key' });
  const body = JSON.parse(e.postData.contents || '{}');
  if (!body.data || !body.data.members) return json_({ error: 'nothing to save' });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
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

function events_(days) {
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - 7);
  const end = new Date(start.getTime() + (days + 8) * 864e5);
  const cals = CalendarApp.getAllCalendars().filter(c => !c.isHidden() && SKIP_CALENDARS.indexOf(c.getName()) < 0);
  const out = [];
  cals.forEach(c => c.getEvents(start, end).forEach(ev => out.push({
    title: ev.getTitle(),
    start: ev.getStartTime().toISOString(),
    end: ev.getEndTime().toISOString(),
    allDay: ev.isAllDayEvent(),
    cal: c.getName(),
    loc: ev.getLocation()
  })));
  return { calendars: cals.map(c => c.getName()), events: out };
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Run this once from the editor to grant Calendar and Drive access. */
function authorize() { CalendarApp.getAllCalendars(); file_(); }
