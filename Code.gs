/**
 * Family meals: serves the page (index.html) and stores its data in this Google Sheet.
 * The next line limits the script to this one spreadsheet, not your whole Drive.
 * @OnlyCurrentDoc
 */

var MEAL_COLUMNS = ['name', 'when', 'type', 'protein', 'group', 'long', 'freq', 'active', 'id'];
var PLAN_COLUMNS = ['date', 'slot', 'meal', 'locked', 'mealId', 'meal2', 'meal2Id'];
// Columns added after the first release: a Sheet without them still loads, and gets them at the next save.
var OPTIONAL_COLUMNS = ['meal2', 'meal2Id'];
var SETTING_COLUMNS = ['setting', 'value'];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Repas de la famille')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Returns all data as JSON. "meals" is missing on first use, so the page adds its examples. */
function loadData() {
  var data = { days: {} };
  var meals = readTab_('Meals', MEAL_COLUMNS);
  if (meals) data.meals = meals;

  var settings = readTab_('Settings', SETTING_COLUMNS);
  if (settings) {
    data.settings = {};
    settings.forEach(function (r) {
      if (r.setting) data.settings[r.setting] = JSON.parse(r.value);
    });
  }

  (readTab_('Planning', PLAN_COLUMNS) || []).forEach(function (r) {
    if (!r.date) return;
    var day = data.days[r.date] = data.days[r.date] || {};
    day[r.slot === 'Lunch' ? 'L' : 'D'] = { mealId: r.mealId, name: r.meal, locked: r.locked, alt: { mealId: r.meal2Id, name: r.meal2 } };
  });
  return JSON.stringify(data);
}

/** Saves only the parts that changed. */
function saveChanges(json) {
  var changes = JSON.parse(json);
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (changes.settings) {
      writeTab_('Settings', SETTING_COLUMNS, Object.keys(changes.settings).map(function (k) {
        return { setting: k, value: JSON.stringify(changes.settings[k]) };
      }));
    }
    if (changes.days) {
      var rows = changes.replaceDays ? [] : (readTab_('Planning', PLAN_COLUMNS) || []).filter(function (r) { return !(r.date in changes.days); });
      Object.keys(changes.days).forEach(function (d) { rows = rows.concat(dayRows_(d, changes.days[d])); });
      rows.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.slot < b.slot ? 1 : -1; });
      writeTab_('Planning', PLAN_COLUMNS, rows);
    }
    if (changes.meals) {
      writeTab_('Meals', MEAL_COLUMNS, changes.meals.map(function (m) {
        return Object.assign({}, m, { long: m.long ? 'yes' : 'no', active: m.active ? 'yes' : 'no' });
      }));
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return true;
}

function dayRows_(date, day) {
  return Object.keys(day).map(function (k) {
    var alt = day[k].alt || {};
    return {
      date: date, slot: k === 'L' ? 'Lunch' : 'Dinner', meal: day[k].name, locked: day[k].locked ? 'yes' : 'no',
      mealId: day[k].mealId, meal2: alt.name, meal2Id: alt.mealId
    };
  });
}

/** Rows as objects, or null when the tab does not exist yet. Columns are found by their title. */
function readTab_(name, columns) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet || sheet.getLastRow() === 0) return null;
  var values = sheet.getDataRange().getDisplayValues();
  var titles = values.shift();
  columns.forEach(function (c) {
    if (titles.indexOf(c) < 0 && OPTIONAL_COLUMNS.indexOf(c) < 0) throw new Error('Column "' + c + '" is missing in tab "' + name + '"');
  });
  return values.map(function (v) {
    var row = {};
    columns.forEach(function (c) { row[c] = titles.indexOf(c) < 0 ? '' : v[titles.indexOf(c)]; });
    return row;
  });
}

/** Writes new rows first and clears leftovers after, so a failure never leaves an empty tab. */
function writeTab_(name, columns, rows) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(name) || book.insertSheet(name);
  var before = sheet.getLastRow();
  var values = [columns].concat(rows.map(function (r) {
    return columns.map(function (c) { return r[c] == null ? '' : String(r[c]); });
  }));
  if (values.length > sheet.getMaxRows()) {
    sheet.insertRowsAfter(sheet.getMaxRows(), values.length - sheet.getMaxRows() + 100);
  }
  // Plain text format: keeps dates as typed and stops a name starting with "=" from becoming a formula.
  sheet.getRange(1, 1, values.length, columns.length).setNumberFormat('@').setValues(values);
  if (before > values.length) {
    sheet.getRange(values.length + 1, 1, before - values.length, columns.length).clearContent();
  }
  sheet.setFrozenRows(1);
}
