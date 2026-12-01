/**
 * 千變萬相：遊玩資料接收端（Google Apps Script）
 * 1. 建立一份 Google 試算表 → 擴充功能 → Apps Script，貼上本檔。
 * 2. 部署 → 新增部署作業 → 類型「網頁應用程式」→ 執行身分「我」→ 存取權「任何人」。
 * 3. 把部署網址貼到 src/game/telemetry.ts 的 ENDPOINT，重新建置。
 * 資料皆為匿名：不含姓名、暱稱與完整生日。
 */
function doPost(e) {
  var body = JSON.parse(e.postData.contents);
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('events')
    || SpreadsheetApp.getActiveSpreadsheet().insertSheet('events');
  if (sheet.getLastRow() === 0) sheet.appendRow(['received', 'device', 'event', 'time', 'data']);
  var now = new Date();
  var rows = (body.events || []).map(function (ev) {
    return [now, body.device, ev.e, new Date(ev.t), JSON.stringify(ev.d)];
  });
  if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 5).setValues(rows);
  return ContentService.createTextOutput('ok');
}
