# Family meals

A small phone app (in French) that plans lunches and dinners for the next 7 days from your own list of meals.

- Starts today, tomorrow, or after the last planned day. You choose which meals you need.
- Fixed meals, such as pasta on Monday evening and pizza on Saturday evening.
- Balance rules: carbs at one meal and vegetables at the other, no meat at dinner, long cooking on weekends only. Each can be off, "if possible" or "always".
- Avoids repeats, and lets you change, lock or pick any meal by hand.
- A planned slot can get a second meal by hand, for example one for the parents and one for the kids.

It runs for free on your Google account and keeps its data in a Google Sheet that only you can open.

# Setup

## 1. Try it on your computer

Double-click `index.html`. Everything works, but data stays in that browser only.
To see the phone layout, press F12, then Ctrl+Shift+M.

## 2. Put it on Google (once, about 10 minutes, on a computer)

Use your **personal** Google account. A private browser window avoids mixing accounts.

1. Go to https://sheets.new and name the new sheet `Family meals`.
2. Menu **Extensions > Apps Script**. A code editor opens.
3. Open `Code.gs` in the editor, delete what is there, and paste the content of your `Code.gs` file.
4. Click **+** next to Files, choose **HTML**, and name it exactly `index` (no `.html`). Delete what is there and paste the content of your `index.html` file.
5. Click the **Save** icon.
6. Click **Deploy > New deployment**. Click the gear and choose **Web app**. Set:
   - Execute as: **Me**
   - Who has access: **Only myself**
7. Click **Deploy**, then **Authorize access**, and choose your account.
8. Google warns that it has not verified this app. That is normal for a script you installed yourself. Click the small **Advanced** link at the bottom left (**Paramètres avancés** in French), then **Go to (project name)**, then **Allow**. The script asks for access to this spreadsheet only.
9. Copy the **Web app URL** (it ends with `/exec`).

Google sometimes renames these buttons, so the wording may differ a little.

## 3. Put it on your phone

1. Send yourself the URL and open it in the phone's browser, signed in with the same Google account.
2. iPhone (Safari): **Share > Add to Home Screen**. Android (Chrome): **menu > Add to Home screen**.

If Google says the page cannot be opened, the browser is probably using another Google account. Switch to the right one, or use a browser where only that account is signed in.

## Move your test data to Google

Local page: **Règles > Exporter > Télécharger le fichier**. Google page: **Règles > Importer**. Import replaces everything there.

## Edit meals in the Sheet

You can edit the `Meals` tab directly. Reload the app afterwards, before changing anything in it.

| Column | Values |
|---|---|
| name | any text |
| when | `lunch`, `dinner`, `both` |
| type | `carbs`, `veg`, `balanced` |
| protein | `meat`, `fish`, `none` |
| group | any word, e.g. `pâtes` |
| long, active | `yes`, `no` |
| freq | `rare`, `normal`, `often` |
| id | leave empty for a new meal, never change an existing one |

Keep the column titles as they are.

Planned meals are in the `Planning` tab, one row per lunch or dinner. `meal2` is the optional second meal.

## If something goes wrong

- **Data:** in the Sheet, **File > Version history** restores an earlier state.
- **Extra safety:** use **Règles > Exporter** from time to time and keep the file.

## Update the app later

Paste the new code (**both** `Code.gs` and `index.html`), save, then **Deploy > Manage deployments > pencil icon > Version: New version > Deploy**. The URL stays the same. Do not use "New deployment", which creates another URL.

## Files

- `index.html`: the app
- `Code.gs`: storage in the Sheet
- `test.js`: automatic checks, only needed if you change the code (`node test.js`)
