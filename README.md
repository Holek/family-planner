# Family Planner

A big-screen family planner for the TV: Google Calendar, chores, to dos and notes in one column per family member. Readable from the couch and driven by the TV remote. Same page works on a phone for quick edits.

Built the same way as Snowglass: one static web page (`index.html`), no build step, hosted on GitHub Pages and opened full screen on the TV.

## Screens

| Tab | What it shows |
|---|---|
| Today | A column per person (plus Family): today's events, today's chores with stars, open to dos |
| Week | Seven days of calendar events, coloured by person |
| Chores | Weekly chore chart with a tick per day and a star score per person |
| Tasks | Every to do, per person, with due dates |
| Notes | Sticky notes for the whole family |
| ⚙ | Family members, Google connection, which calendar belongs to whom, phone QR code |

Add `?view=week` (or `chores`, `tasks`, `notes`) to the address to start on another tab.

## Remote control

Arrow keys move between items, OK ticks a chore or to do, Back closes a window and then returns to the tabs. On the tab row, Left/Right switch tabs. Number keys 1 to 6 jump straight to a tab. On the Tasks tab, ✎ edits a to do.

## Connect Google: two ways

Until you connect Google, everything is stored on the one screen and the calendar shows sample events. Pick one of these.

### Option A: Sign in with Google (web version)

Each screen (TV, phone, laptop) signs in with the family's Google account. Calendar events are read from that account, and chores, to dos and notes are kept in a hidden planner file in its Google Drive, so every screen signed in to the **same account** shares them. Needs the planner hosted at a real web address (GitHub Pages), not the claude.ai preview.

One-time setup in Google Cloud (about 10 minutes, free):

1. Go to https://console.cloud.google.com, create a project called *Family Planner*.
2. **APIs & Services > Library**: enable **Google Calendar API** and **Google Drive API**.
3. **Google Auth Platform** (or *OAuth consent screen*): app name *Family Planner*, audience **External**, your email as support and contact. Under **Audience > Test users**, add the Google account the family will sign in with. Leave it in *Testing*.
4. **Data access** (scopes): add `.../auth/calendar.readonly` and `.../auth/drive.appdata`.
5. **Clients > Create client**: type **Web application**. Under *Authorized JavaScript origins* add the planner's address origin, for example `https://outlandishdal.github.io`.
6. Copy the **Client ID** (ends in `.apps.googleusercontent.com`). Either paste it into `GOOGLE_CLIENT_ID` near the top of the script in `index.html` (then every screen has it), or enter it on each screen in ⚙ > *Set Google Client ID*.
7. On the planner: ⚙ > **Sign in with Google**. Google will warn that the app isn't verified, because it's your own private app: choose *Continue*.

Good to know:
- Google's web sign-in lasts about an hour. The planner renews it quietly whenever someone presses a remote button or taps the screen; if it has expired, the top corner says *Press OK to reconnect Google* and one press fixes it. Events already on screen stay visible meanwhile.
- The TV browser has to allow the Google sign-in pop-up. Chrome, Edge, Silk and TV Bro do; if yours doesn't, use option B on the TV.

### Option B: Google script (best for an always-on TV)

A small Google Apps Script, running in your own Google account, reads your calendars and keeps the lists in one file in your Google Drive. It never needs signing in again, so it suits a TV left on all day.

1. Go to https://script.google.com and choose **New project**.
2. Replace the code with the contents of `google/Code.gs`.
3. Change `KEY` at the top to a long random word (letters and numbers only).
4. Choose the `authorize` function in the toolbar and press **Run**. Allow access to Calendar and Drive.
5. **Deploy > New deployment**, type **Web app**, Execute as **Me**, Who has access **Anyone**. Press Deploy and copy the Web app URL.
6. On the TV planner open ⚙ > **Use a Google script instead** and paste the URL with `?k=YOUR_KEY` added to the end, for example
   `https://script.google.com/macros/s/AKfy…/exec?k=YOUR_KEY`
7. In ⚙ > **Edit from your phone**, scan the QR code with each phone. The phone gets the same connection.

For both options: events are put in a person's column by calendar (⚙ > Whose calendar is whose), or by their name appearing in the event title, otherwise under Family. Calendar events refresh every 10 minutes and lists every minute.

Keep the URL with the key private: anyone with it can read the calendar events and lists. To cut access, change `KEY` and deploy a new version.

If you change `Code.gs` later: Deploy > Manage deployments > Edit > Version: New version, so the same URL keeps working.

## Putting it on a TV

Same options as Snowglass:

- **Smart TV browser** (LG, Samsung, Android/Google TV): open the planner address and bookmark it.
- **Fire TV / Google TV:** a kiosk browser such as *Fully Kiosk Browser* or *TV Bro*, with the planner address as the start page.
- **Chromecast:** open the address in Chrome on a computer, then Cast tab.
- **Small PC on the TV:** `msedge --kiosk <planner address> --edge-kiosk-type=fullscreen`

## Files

- `index.html`: the whole app
- `js/qrcode.js`: QR code generator (MIT, Kazuhiko Arase), same file as Snowglass
- `google/Code.gs`: the Google Apps Script backend
