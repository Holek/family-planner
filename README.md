# Family Planner

A big-screen family planner for the TV: Google Calendar, chores, to dos and notes in one column per family member. Readable from the couch and driven by the TV remote. Same page works on a phone for quick edits.

Built the same way as Snowglass: one static web page (`index.html`), no build step, hosted on GitHub Pages and opened full screen on the TV.

## Screens

| Tab | What it shows |
|---|---|
| Today | Weather strip (chance of rain hour by hour for 24 hours, 8-day forecast), then a column per person (plus Family): today's events, today's chores with stars and a done ring, open to dos |
| Week | Seven days of calendar events, coloured by person, with each day's forecast |
| Meals | Breakfast, lunch and dinner for each day of the week. Dinner also shows on Week, and today's meals in the Family column |
| Chores | Weekly chore chart with a tick per day and a star score per person. A chore can have several people: each does it for full stars, or they do it together and split them. Press a filled box to take someone off, or to pick another person and Add (full stars each), Split or Change; plus last week's totals: press a person to tick off that they were paid (press again to undo), or ‹ Earlier for a week you missed |
| Tasks | Every to do, per person, with due dates |
| Notes | Sticky notes for the whole family |
| 📣 Team | TeamSnap messages and schedule changes from the last 30 days, per child (see "TeamSnap messages") |
| 🛒 Groceries | Your grocery list from Google Tasks or Microsoft To Do (OK ticks an item off). For a fridge photo and dinner ideas, scan the “Scan me” code at the top and tap 🛒 Grocery list |
| 📷 Cams · 🚋 MPK | Wrocław webcams, and MPK Wrocław line changes and disruptions |
| ⚙ | Family members, Google connection, which calendar belongs to whom, phone QR code |

Add `?view=week` (or `chores`, `tasks`, `notes`) to the address to start on another tab.

## Remote control

Arrow keys move between items, OK ticks a chore or to do, Back closes a window and then returns to the tabs. On the tab row, Left/Right switch tabs. Number keys 1 to 6 jump straight to a tab. On the Tasks tab, ✎ edits a to do.

### Phone remote

⚙ → Phone remote shows a QR code. Scan it and the phone becomes a remote (`remote.html`): arrows, OK, Back, jump to a screen, change the week, show or hide people, and type into the selected text box on the TV. Like Snowglass, the TV and phone talk through a private random channel on ntfy.sh, so nothing needs to be set up and it works on any network. The channel name is made once per screen and kept on it.

The top of the phone remote is **＋ Add to the planner**: pick To do, Chore, Meal or Note, type it (or use the 🎤 on your phone keyboard to talk), pick who and when, and tap Add. The TV saves it and the phone shows what was added.

## Languages

English and Polish. Change it in ⚙ → 🌐 Język / Language, on the sign-in screen, or with the button at the top of the phone pages. Each screen keeps its own choice, like the theme. The QR codes and invites of a Polish screen open in Polish on a phone that has not chosen a language yet.

In Polish, times are 24-hour (19:20), dates and decimals follow Polish rules, and money shows in zł. The amount itself is not converted: 2.50 per ⭐ is $2.50 in English and 2,50 zł in Polish.

Some text stays as it was written: events, chores, notes, recipes, MPK notices and TeamSnap messages. The notes on grocery items ("For: Tacos (Tue dinner)") are saved in English, because every screen reads them back. The planner shows them in Polish, the Google Tasks and Microsoft To Do apps show them in English.

To add or change text, see `js/i18n.js`. In the code, both languages sit together: `tr('English','Polski')`.

Weather comes from Open-Meteo (free, no key). The town is set in ⚙ (Tsawwassen by default).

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
6. On the TV planner open ⚙ > **Connect Google script** and paste the URL with `?k=YOUR_KEY` added to the end, for example
   `https://script.google.com/macros/s/AKfy…/exec?k=YOUR_KEY`
7. In ⚙ > **Edit from your phone**, scan the QR code with each phone. The phone gets the same connection.

**Privacy filter (script only):** only calendars ticked in Google Calendar's left-hand list are shown (`ONLY_TICKED`; untick one there and it leaves the TV within 10 minutes). At the top of `Code.gs`, `SKIP_CALENDARS` leaves whole calendars out (the *Wife* calendar is listed), `PRIVATE_WORDS` hides any event whose title, description or location contains one of those words (surprise, secret, gift, private and similar), and events set to *Private* in Google Calendar are always hidden. Add `#private` or 🔒 to any event to hide it. This happens inside Google, so hidden events never reach the TV or phones. After editing, deploy a new version.

For both options: events are put in a person's column by calendar (⚙ > Whose calendar is whose), or by their name appearing in the event title, otherwise under Family. Calendar events refresh every 10 minutes and lists every minute.

Keep the URL with the key private: anyone with it can read the calendar events and lists. To cut access, change `KEY` and deploy a new version.

If you change `Code.gs` later: Deploy > Manage deployments > Edit > Version: New version, so the same URL keeps working.

## Family calendars: connect, add and change events

Needs Option B (the Google script). With Option A, calendars stay read-only.

**What the family can change** is set at the top of `Code.gs` (`setup.html` fills these in for you):

- `SHOW_CALENDARS`: names of your calendars to show. Empty means every ticked calendar.
- `EDIT_CALENDARS`: names of your calendars where the planner can add, change and delete events. Empty means none.
- `ALLOW_JOIN`: whether family members can connect their own Google Calendar. On by default.

**To add someone:**

1. Send them the invite: ⚙ → 📨 Invite family. It opens the planner on their phone, already signed in, and asks who they are.
2. If they use Google Calendar, the next screen shows how to share it with the family account (*Make changes to events*) and checks that it worked. Their events then show in their column. This is also in ⚙ → 🤝 Connect my calendar.
3. If they don't, they press Cancel. They can still add events to a shared calendar and use chores, to dos, meals, notes and groceries.

**Events:** press **+ Add event** on Today or Week, or ＋ Add new → Event. Press an event to change or delete it. For a repeating event, only that day changes. Someone without their own calendar (a child, for example) gets events in their column when their name is in the title.

To disconnect a calendar, its owner stops sharing it in Google Calendar, or you untick it in the family account.

**Good to know:** everyone uses the same family link, so anyone who has it can change these calendars. The planner doesn't record who made a change. If two people change lists at the same moment, both changes are kept. If they change the same thing, the last one saved wins.

Already using the planner? Paste the new `Code.gs` over the old one, keep your `KEY`, fill in the lists and deploy a new version.

## Groceries: shopping list, fridge photo, recipes

The 🛒 Groceries tab shows your grocery list on the TV. The list lives in Google Tasks or Microsoft To Do; you choose one. On a phone, `groceries.html` (scan the “Scan me” code at the top of the TV, then tap 🛒 Grocery list) lets you photograph the fridge, see what's there, pick recipes of yours that use it, and add what's missing to the list, with the recipe name on each item.

Everything goes through your Google script, so passwords and keys stay in your Google account. None of them are in this repo or on the TV.

**1. Add the code (5 minutes)**
1. Open your Family Planner script at [script.google.com](https://script.google.com). Replace `Code.gs` with the new version from this repo (keep your own `KEY` line).
2. Click **+** next to Files, choose **Script**, name it `Groceries`, and paste in `google/Groceries.gs`.
3. Choose `authorizeGroceries` in the function menu, click **Run**, and allow the new permissions.

**2. The list: Google Tasks or Microsoft To Do**

Google Tasks is quicker to set up. The list belongs to the Google account that runs the script, so other people see it in the planner, not in their own Google Tasks app. With Microsoft To Do you can share the list, and everyone sees it in their own app.

*Google Tasks (about 3 minutes)*
1. In the script editor, click **+** next to **Services**, choose **Google Tasks API**, and click **Add**. Keep the name `Tasks`.
2. If your list isn't called `Groceries`, open ⚙ **Project Settings** and add the script property `TODO_LIST` with its exact name.
3. Choose `useGoogleTasks` in the function menu, click **Run**, and allow the new permission. It uses that list, or makes it if there isn't one.

Do this before step 5 (Redeploy). To go back to Microsoft To Do later, run `useMicrosoftToDo`. Switching takes effect at once and doesn't move items from one app to the other.

*Microsoft To Do (about 15 minutes, once)*
1. Go to [portal.azure.com](https://portal.azure.com) and sign in with your Microsoft account. If it asks, create a free Azure account (it asks for a card to check you're a person; this costs nothing).
2. Search for **App registrations**, then **New registration**. Name: `Family Planner`. Supported account types: **Accounts in any organizational directory and personal Microsoft accounts**. Redirect URI: choose **Web** and paste the address you get by running `connectMicrosoft` in the script now (it looks like `https://script.google.com/macros/d/…/usercallback`). Click **Register**.
3. Copy the **Application (client) ID**.
4. Go to **Certificates & secrets**, then **New client secret**, choose the longest expiry, and copy the **Value** (not the ID). It is only shown once.
5. Back in the script, click ⚙ **Project Settings**, then **Add script property** for each: `MS_CLIENT_ID` (step 3), `MS_CLIENT_SECRET` (step 4), and `TODO_LIST` (your list's exact name, e.g. `Groceries`). Run `connectMicrosoft`, open the link in the log, sign in with the account that has the grocery list, and click **Accept**. You should see "Microsoft To Do is connected" with your lists.

If you add the Redirect URI after registering: **Authentication**, then **Add a platform**, then **Web**. The client secret expires (up to 2 years); when it does, make a new one and update `MS_CLIENT_SECRET`.

**3. Recipes: Paprika or RecipeSage**

Choose one. The planner copies the recipes into `family-planner-recipes.json` in your Drive.

*[RecipeSage](https://recipesage.com), synced every night (3 minutes)*
1. Add script properties `RECIPESAGE_EMAIL` and `RECIPESAGE_PASSWORD`. If you sign in to RecipeSage with Google or Apple, set a password there first.
2. Run `connectRecipeSage`. It signs in, keeps a token, deletes the password from the script properties, copies your recipes and turns on the nightly sync. If a large collection doesn't finish in one run, the script copies the rest by itself.

*RecipeSage, from a file (no password)*
1. In RecipeSage, open **Settings**, then **Export**, and export as **JSON-LD**. Save the `.json` file in Google Drive.
2. In the script editor, run `importRecipeSage`. It uses the newest export in your Drive.
3. Run `installRecipeSync`. When you put a newer export in Drive, the planner reads it the next night.

The script only reads recipes, but RecipeSage has no read-only sign-in: whoever has the token can also change or delete recipes and change the account. To limit that, you can try a second RecipeSage account that is friends with yours, share your recipes with friends only, connect the second account, and set `RECIPESAGE_FRIENDS` to `yes`. The nightly sync follows RecipeSage's public API description, but it hasn't been tried with a real account yet. If it fails, use the file.

RecipeSage has no favourites, so give a recipe the label `Ulubione` or `Favourites` (or set another one in `FAVOURITE_LABEL`). Other labels become categories. `disconnectRecipeSage` deletes the token from the script, and `usePaprika` switches back.

*Paprika (2 minutes)*
1. In Paprika, make sure cloud sync is on.
2. Add script properties `PAPRIKA_EMAIL` and `PAPRIKA_PASSWORD`.
3. Run `syncRecipes`. It copies recipe names and ingredients into `family-planner-recipes.json` in your Drive, a few at a time. If the log says some are still left, run it again. Then run `installRecipeSync` so it refreshes every night.

**Restock list (phone page):** keep an "Always in stock" list (eggs, milk, bread…), choose how many days of planned meals to shop for, optionally take fridge photos, and tap **Make my shopping list**. Claude marks stock items as out or low (an egg carton with 2 left counts as low) and turns each planned recipe's ingredients into shopping items, ticking off what's in the photo or in `STAPLES`. Untick or tick anything, then add it all to the list with notes like "For: Tacos (Thu dinner)". Without the Claude key it still works: you tick things by hand.

**Browsing recipes:** on the Meals tab, press OK on a breakfast, lunch or dinner box to pick a recipe by category or search (or type the meal instead). A 📖 box opens the recipe: tick ingredients to add them to the grocery list. The 📖 Recipes button on Meals and Shop opens the same browser. If you clear or change a recipe meal (today or later), the planner asks whether to take the groceries it added off the list too. Things another planned meal also needs stay, and removed items are ticked off, so they're still under Completed in the list app. If an ingredient is already on the list, a new meal adds its amount to it (2 onions + 3 onions = 5 onions). Clearing a meal doesn't lower an amount other things still need.

**Merging duplicates:** 🔀 **Merge duplicate groceries** on the Meals tab finds items that are the same thing ("2 onions" and "3 onions"), shows what they would become ("5 onions"), and lets you untick any that shouldn't be merged. Afterwards it shows a report of what was merged. Amounts that can't be added up are kept side by side, like "onions (2 + 1 cup)". The old items are ticked off, so they're under Completed in the list app. If a merged item is for several meals, clearing one meal leaves it on the list.

After updating `Groceries.gs` from a version without categories, run `syncRecipes` once (it re-copies every recipe to pick up categories and steps).

**Polish ingredients:** the planner knows that "1 cebula", "2 cebule" and "pół cebuli" are the same thing, and adds up Polish units (łyżka, szklanka, ząbek, dag). It has a list of about a hundred common foods. Words outside it match only when they are written the same way. A screen in Polish also asks Claude for Polish shopping items, and gets Polish starting lists for "Always in stock" and `STAPLES` until you make your own.

Paprika has no official way in, so this uses the same sync its apps use, read only. If Paprika ever changes that and it stops working: in Paprika, export all recipes, put the `.paprikarecipes` file in Google Drive, and run `importPaprikaExport`.

**4. Claude, for reading photos and picking recipes (5 minutes)**
1. Sign up at [console.anthropic.com](https://console.anthropic.com), add a little credit under Billing (a few dollars to start), and set a monthly limit there if you like.
2. Create an API key and add it as script property `ANTHROPIC_API_KEY`.
3. Optional: `CLAUDE_MODEL` = `claude-haiku-5-5` is much cheaper (the default is `claude-opus-5-5`, the most accurate). `STAPLES` = things you always have, comma separated, so they never land on the list.

**5. Redeploy**: **Deploy**, then **Manage deployments**, edit (pencil), **Version: New version**, **Deploy**. The address stays the same.

Photos are sent to Claude to be read and are not saved anywhere.

## Wrocław: webcams and MPK notices

**Webcams** (Rynek, Grabiszyńska, Borek water tower) show from the Cams menu, and by themselves when nobody has used the planner for a while. Change the list in ⚙ → 📷 Webcams. The Rynek picture is webcamera.pl's own embed, which it allows for personal use. The other two come from Windy's public webcams. The city's traffic cameras and the GDDKiA road cameras are not public.

**MPK notices** need the Google script. They come from two places:

- *Changes to lines*: MPK's own list at [mpk.wroc.pl](https://mpk.wroc.pl/strefa-pasazera/zaplanuj-podroz/zmiany-w-komunikacji), with the affected lines (🚋 tram, 🚌 bus), dates and the full text. If MPK's site doesn't answer, the list comes from [czynaczas.pl](https://czynaczas.pl/wroclaw/komunikaty) and says so. That copy can keep old dates and ended notices. Its address is not a documented public service, so it may stop working.
- *Disruptions*: breaking news in the city's [transport RSS feed](https://www.wroclaw.pl/komunikacja/rss).

Both show in an MPK column on Today. To turn it off on one screen, open 📷 Cams · 🚋 MPK → MPK notices → *Hide the column on Today*. New disruptions then show in the Family column for 12 hours.

MPK posts #AlertMPK on X and Facebook only, and neither can be read without an account. The city news can be later and leaves out small delays. The script checks these places at most every 10 minutes.

After updating `Code.gs`, run **authorize** once in the Apps Script editor (the script now reads web pages), then deploy a new version: **Deploy > Manage deployments > ✏️ Edit > Version: New version > Deploy**. Saving the code is not enough, and *New deployment* makes a different link.

If something doesn't load, ⚙ → 🔗 Google sync → **🩺 Check the script** says what is wrong: an old version, a wrong key, or a missing permission.

## TeamSnap messages

The 📣 **Team** tab shows the last 30 days of TeamSnap: coach and manager messages, new, changed and cancelled games and events, volunteer sign-ups, reminders and association news. On **Today**, each child's column shows their team's messages and changes from the last 3 days. Press OK on one to read it.

How it works: TeamSnap emails every message and schedule change. The Google script (Code.gs) reads only the emails from TeamSnap's sending address in the Gmail of the Google account the script runs as, and leaves out TeamSnap's ads, invites and account emails. Nothing is stored; the TV asks every 2 minutes and the script keeps the answer for 5 minutes.

To turn it on:
1. Update Code.gs in Apps Script (or run `tv\Push-Script.ps1`) and deploy a new version.
2. In the Apps Script editor, pick **authorize** in the function list and press **Run**. Google asks you to allow Gmail access: allow it. This is a one-time step.
3. The TeamSnap emails must arrive in that Google account's Gmail. If they go to another address, set that address to forward TeamSnap mail to this Gmail.

Each team goes to the child named in TeamSnap's emails ("Add Sam's Availability"). To change it, open ⚙ → 📣 TeamSnap teams. "Hide association news" there takes club announcements off the Team tab.

TeamSnap's team chat doesn't send emails, so chat messages can't show.

## Putting it on a TV

### Family Planner TV app (Android TV, Google TV, Fire TV with Fire OS)

The app opens this fork's planner, `https://holek.github.io/family-planner/`. If you fork it again, change that address and the package name in `tv/app`, then build your own.

**From Linux or a Mac:** turn on USB debugging on the TV (steps 1 and 2 below), then run:

```bash
tv/planner-tv.sh install 192.168.1.50 --boot   # the TV's address; --boot opens the planner when the TV starts
```

`tv/planner-tv.sh open` opens it again, and `remove` removes it. Then sign the TV in: scan the code on its sign-in screen with a phone that already has the planner open.

**From a Windows PC:**

The `tv/` folder works like Snowglass's: it installs a small Family Planner app that shows the planner full screen, keeps the screen on, and passes the remote's buttons to the planner.

1. On the TV: Settings > System > About > click *Android TV OS build* 7 times (Fire TV: Settings > My Fire TV > About, click the device name 7 times). Then in Developer options turn on *USB debugging* (and *Network debugging* or *Wireless debugging* if listed).
2. Find the TV's IP: Settings > Network & Internet > your network > IP address.
3. On the PC double-click `tv/Planner-TV.cmd`, type the IP, and accept *Always allow* on the TV. It downloads adb from Google, installs the app, and asks whether the planner should open by itself when the TV starts.
4. Connect Google (Option B above). Easiest: put the full script link (`…/exec?k=YOUR_KEY`) on one line in `tv/planner-link.txt` before running the installer, and it hands the link to the TV for you (the file stays on your PC, git ignores it). Or open ⚙ in the planner on the TV and choose Connect Google script.

Later:
- `tv/Open-Planner-on-TV.cmd` reopens it from the PC in one click.
- `tv/Install-Planner-App.cmd` installs the newest app from GitHub (also to change the open-on-start choice).
- `tv/Remove-Planner-App.cmd` removes it. `tv/TV-Diagnose.cmd` saves a screenshot and log from the TV.
- Several TVs: list them in `tv/tvs.txt`, one per line, as `Living room = 192.168.1.50`.

On the TV: arrows move, OK ticks, Back closes a window and then returns to the tabs, and Back on the Today tab goes to the TV's home screen. Google sign-in (Option A) doesn't work inside the TV app, because Google blocks sign-in in embedded browsers. Use the Google script there.

The app's source is in `tv/app` (build with `tv/app/build.sh`, same method as Snowglass). Its signing key is kept outside the repo; every update must be signed with the same key.

### Other ways

- **Smart TV browser** (LG, Samsung, Android/Google TV): open the planner address and bookmark it.
- **Fire TV / Google TV:** a kiosk browser such as *Fully Kiosk Browser* or *TV Bro*, with the planner address as the start page.
- **Chromecast:** open the address in Chrome on a computer, then Cast tab.
- **Small PC on the TV:** `msedge --kiosk <planner address> --edge-kiosk-type=fullscreen`

## Files

- `index.html`: the whole app
- `remote.html`: the phone remote
- `js/i18n.js`: languages, dates and number formats for every page
- `js/food.js`: which grocery items are the same thing, in English and Polish
- `js/qrcode.js`: QR code generator (MIT, Kazuhiko Arase), same file as Snowglass
- `google/Code.gs`: the Google Apps Script backend
- `google/Groceries.gs`: the groceries part of the backend (Google Tasks or Microsoft To Do, Paprika or RecipeSage, Claude)
- `groceries.html`: the phone page for the grocery list and fridge-photo dinner ideas
- `test/`: tests for the RecipeSage setup, with Google and RecipeSage simulated. Run them with `node --test test/*.test.js`.
- `tv/`: install scripts (Windows, Linux and Mac) and the Android TV app (`FamilyPlannerTV.apk`, source in `tv/app`)
