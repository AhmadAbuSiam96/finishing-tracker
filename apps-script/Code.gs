/**
 * Personal tool backend: Google Drive backups + Gmail reports.
 * 1) Create a new Google Apps Script at https://script.google.com
 * 2) Paste this file, set SECRET below to the same value as Netlify's APPS_SCRIPT_SECRET.
 * 3) Deploy -> New deployment -> Web app -> Execute as: me -> Who has access: Anyone.
 * 4) Copy the /exec URL into Netlify's APPS_SCRIPT_URL.
 * 5) Run `setup()` once manually to authorize Drive and Gmail and create the folder.
 */

var SECRET = 'CHANGE_ME_MATCH_NETLIFY';
var NOTIFY_EMAIL = 'ahmad.abu.siam.pro@gmail.com';
var FOLDER_NAME = 'Finishing Tracker Backups';
var MAX_MAILS_PER_DAY = 20;

function doGet(e) {
  return output({ ok: true, service: 'finishing-tracker', now: new Date().toISOString() });
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    if (!req || req.secret !== SECRET) return output({ ok: false, error: 'unauthorized' });

    switch (req.action) {
      case 'ping':
        return output({ ok: true, pong: true });
      case 'save':
        return saveBackup(req.data, req.change);
      case 'list':
        return output({ ok: true, backups: listBackups() });
      case 'get':
        return getBackup(req.id);
      default:
        return output({ ok: false, error: 'unknown action: ' + req.action });
    }
  } catch (err) {
    return output({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function output(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function setup() {
  getFolder();
  Logger.log('Ready. Folder: ' + FOLDER_NAME + ', email: ' + NOTIFY_EMAIL);
}

function getFolder() {
  var folders = DriveApp.getFoldersByName(FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(FOLDER_NAME);
}

function timestamp() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
}

function saveBackup(data, change) {
  if (!data) return output({ ok: false, error: 'missing data' });
  var folder = getFolder();
  var name = 'finishing-tracker-' + timestamp() + '.json';
  var file = folder.createFile(name, JSON.stringify(data), MimeType.PLAIN_TEXT);
  var emailed = false;
  var emailError = '';
  try {
    emailed = sendReport(data, change, file.getUrl());
  } catch (err) {
    emailError = String(err && err.message ? err.message : err);
  }
  return output({ ok: true, fileId: file.getId(), url: file.getUrl(), emailed: emailed, emailError: emailError });
}

function listBackups() {
  var folder = getFolder();
  var files = folder.getFiles();
  var result = [];
  while (files.hasNext()) {
    var f = files.next();
    var name = f.getName();
    if (name.indexOf('finishing-tracker-') === 0) {
      result.push({ id: f.getId(), name: name, date: f.getLastUpdated().toISOString(), url: f.getUrl() });
    }
  }
  result.sort(function (a, b) { return a.name < b.name ? 1 : -1; });
  return result.slice(0, 50);
}

function getBackup(id) {
  var file = DriveApp.getFileById(id);
  var data = JSON.parse(file.getBlob().getDataAsString());
  return output({ ok: true, data: data });
}

function shouldEmail(settings) {
  var props = PropertiesService.getScriptProperties();
  var key = 'mail_count_' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
  var count = Number(props.getProperty(key) || 0);
  if (settings && settings.emailCap === false) return true;
  if (count >= MAX_MAILS_PER_DAY) return false;
  props.setProperty(key, String(count + 1));
  return true;
}

function esc(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sumFor(tabs, items, kind) {
  var ids = {};
  for (var i = 0; i < tabs.length; i++) {
    if (!kind || tabs[i].kind === kind) ids[tabs[i].id] = true;
  }
  var total = 0;
  for (var j = 0; j < items.length; j++) {
    if (ids[items[j].tabId]) total += Number(items[j].cost) || 0;
  }
  return total;
}

function money(n) {
  return Number(n || 0).toFixed(2);
}

function sendReport(data, change, backupUrl) {
  if (!shouldEmail(data.settings)) return false;
  var tabs = data.tabs || [];
  var items = data.items || [];
  var regular = sumFor(tabs, items, 'normal');
  var sent = sumFor(tabs, items, 'aliSent');
  var paid = sumFor(tabs, items, 'aliPayouts');
  var balance = sent - regular;
  var time = new Date().toLocaleString('ar-JO');

  var plain = 'تقرير متتبع تكاليف التشطيب\nالوقت: ' + time + '\n';
  plain += 'إجمالي التكاليف: ' + money(regular) + '\nالمرسل لعلي: ' + money(sent) + '\n';
  plain += 'مدفوعات علي: ' + money(paid) + '\nرصيد علي: ' + money(balance) + '\n';
  plain += 'آخر تغيير: ' + ((change && change.summary) || '—') + '\n';

  var html = '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;color:#0f172a">';
  html += '<h2>تقرير تكاليف التشطيب</h2><p>الوقت: ' + esc(time) + '</p>';
  html += '<table border="1" cellpadding="5" style="border-collapse:collapse">';
  html += '<tr><th>البند</th><th>القيمة</th></tr>';
  html += '<tr><td>إجمالي التكاليف</td><td>' + money(regular) + '</td></tr>';
  html += '<tr><td>المرسل لعلي</td><td>' + money(sent) + '</td></tr>';
  html += '<tr><td>مدفوعات علي</td><td>' + money(paid) + '</td></tr>';
  html += '<tr><td>رصيد علي</td><td>' + money(balance) + '</td></tr>';
  html += '<tr><td>آخر تغيير</td><td>' + esc(change && change.summary) + '</td></tr>';
  html += '</table>';

  html += '<h3>التبويبات</h3><table border="1" cellpadding="5" style="border-collapse:collapse">';
  html += '<tr><th>التبويب</th><th>عدد العناصر</th><th>المجموع</th></tr>';
  for (var t = 0; t < tabs.length; t++) {
    var tab = tabs[t];
    var count = 0;
    var sum = 0;
    for (var c = 0; c < items.length; c++) {
      if (items[c].tabId === tab.id) { count++; sum += Number(items[c].cost) || 0; }
    }
    html += '<tr><td>' + esc(tab.name) + '</td><td>' + count + '</td><td>' + money(sum) + '</td></tr>';
  }
  html += '</table>';

  for (var k = 0; k < tabs.length; k++) {
    var tb = tabs[k];
    html += '<h3>' + esc(tb.name) + '</h3><table border="1" cellpadding="5" style="border-collapse:collapse">';
    html += '<tr><th>التاريخ</th><th>المبلغ</th><th>الملاحظة</th></tr>';
    for (var m = 0; m < items.length; m++) {
      if (items[m].tabId !== tb.id) continue;
      html += '<tr><td>' + esc(items[m].date) + '</td><td>' + money(items[m].cost) + '</td><td>' + esc(items[m].note) + '</td></tr>';
    }
    html += '</table>';
  }

  html += '<p>نسخة احتياطية: <a href="' + esc(backupUrl) + '">Google Drive</a></p></div>';
  GmailApp.sendEmail(NOTIFY_EMAIL, 'تقرير التشطيب - ' + money(balance) + ' د.أ', plain, { htmlBody: html, name: 'Finishing Tracker' });
  return true;
}
