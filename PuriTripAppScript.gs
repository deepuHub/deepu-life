/**
 * deepu-life — Puri yatra tracker, read-only API behind a PIN
 * ===========================================================
 * Paste this into the Apps Script of the private "Puri yatra Jan 2027
 * tracker" Sheet (in the Sheet: Extensions ▸ Apps Script). It serves
 * puri-trip.html to everyone who has the PIN. It only READS the Sheet.
 * Ticking attendance and places is done on the page by Sai (or another
 * editor of the Sheet) signed in with Google, through the Sheets API,
 * so no write URL exists here.
 *
 * Nothing about the members lives in the repo: names and counts stay in
 * the Sheet, and the PIN stays in this script's properties.
 *
 * ONE-TIME SETUP
 *   1. Extensions ▸ Apps Script, replace the code with this file, Save.
 *   2. Project Settings (gear) ▸ Script Properties ▸ Add property:
 *        Property: PIN     Value: the PIN you'll give the group (4 to 8 digits)
 *   3. Deploy ▸ New deployment ▸ type Web app
 *        Execute as: Me      Who has access: Anyone
 *      Authorise when Google asks, then copy the Web app URL.
 *   4. Put that URL in SCRIPT_URL in puri-trip.html.
 *   To change the PIN later, edit the property. No new deployment needed.
 *   After editing THIS code, use Deploy ▸ Manage deployments ▸ edit ▸
 *   Version: New version, so the same URL keeps working.
 *
 * Endpoint (POST, body is JSON text, sent as text/plain so the browser
 * skips the CORS preflight):
 *   {"pin":"1234"}  →  { ok:true, data:{ Families, Days, Places, Attendance }, at }
 *   wrong PIN       →  { ok:false, error:'pin' }
 *   too many tries  →  { ok:false, error:'locked' }
 *
 * Each tab comes back as its displayed values (strings), the same shape
 * the Sheets API gives the page when Sai is signed in, so the page reads
 * both the same way.
 */
const TABS = {
  Families:   'A1:F60',
  Days:       'A1:F10',
  Places:     'A1:E80',
  Attendance: 'A1:D43',
};
const MAX_FAILS = 30;          // wrong PINs allowed per window, from anyone
const FAIL_WINDOW_S = 15 * 60; // window length in seconds
const CACHE_S = 15;            // phones poll; serve one read to many of them

function respond(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    let body = {};
    try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
    const pin = String(body.pin || '').trim();

    const cache = CacheService.getScriptCache();
    const fails = Number(cache.get('fails') || 0);
    if (fails >= MAX_FAILS) return respond({ ok: false, error: 'locked' });

    const want = String(PropertiesService.getScriptProperties().getProperty('PIN') || '').trim();
    if (!want) return respond({ ok: false, error: 'nopin' });
    if (pin !== want) {
      cache.put('fails', String(fails + 1), FAIL_WINDOW_S);
      Utilities.sleep(1200); // slows guessing
      return respond({ ok: false, error: 'pin' });
    }

    const hit = cache.get('data');
    if (hit) return respond(JSON.parse(hit));

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const data = {};
    Object.keys(TABS).forEach(name => {
      const sheet = ss.getSheetByName(name);
      data[name] = sheet ? trimRows(sheet.getRange(TABS[name]).getDisplayValues()) : [];
    });
    const out = { ok: true, data: data, at: new Date().toISOString() };
    const text = JSON.stringify(out);
    if (text.length < 90000) cache.put('data', text, CACHE_S);
    return respond(out);
  } catch (err) {
    return respond({ ok: false, error: 'server', detail: err.message });
  }
}

// A GET (someone opening the URL in a browser) gets no data.
function doGet() {
  return respond({ ok: false, error: 'use POST' });
}

// Drop trailing empty cells and rows, like the Sheets API does.
function trimRows(rows) {
  const out = rows.map(r => {
    let n = r.length;
    while (n > 0 && r[n - 1] === '') n--;
    return r.slice(0, n);
  });
  while (out.length && out[out.length - 1].length === 0) out.pop();
  return out;
}
