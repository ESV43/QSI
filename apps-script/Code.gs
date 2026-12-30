/** Quizchella 2.0 spreadsheet-bound backend. Run setupQuizchella once. */
const SCHEMAS = {
  Settings: ['key','value'],
  Admins: ['email'],
  Schedule: ['quizId','name','date','time','venue','description','status','countsForBonus'],
  Participants: ['registerNumber','name','batch','needsReview'],
  Attendance: ['registerNumber','quizId','submittedAt','source'],
  Results: ['registerNumber','quizId','finalist','placement','setter','volunteer'],
  Rules: ['rule','points','active'],
  Gallery: ['caption','imageUrl'],
  Verification: ['status','approvedBy','approvedAt'],
  Audit: ['timestamp','actor','sheet','cell','action']
};
function setupQuizchella() {
  const ss = SpreadsheetApp.getActive();
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());
  Object.keys(SCHEMAS).forEach(name => {
    let sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sheet.getLastRow() === 0) { sheet.appendRow(SCHEMAS[name]); sheet.setFrozenRows(1); }
  });
  const rules = ss.getSheetByName('Rules');
  if (rules.getLastRow() === 1) rules.getRange(2,1,7,3).setValues([['attendance',2,true],['all_quizzes',10,true],['finalist',2,true],['first',6,true],['second',5,true],['third',4,true],['setter',3,true]]);
  if (!rows_('Rules').some(r => r.rule === 'volunteer')) rules.appendRow(['volunteer',2,true]);
  const settings = ss.getSheetByName('Settings');
  if (settings.getLastRow() === 1) settings.getRange(2,1,2,2).setValues([['formUrl',''],['archiveUrl','']]);
  const v = ss.getSheetByName('Verification');
  if (v.getLastRow() === 1) v.appendRow(['TO BE VERIFIED','','']);
  const triggers = ScriptApp.getProjectTriggers();
  if (!triggers.some(t => t.getHandlerFunction() === 'onFormResponse')) ScriptApp.newTrigger('onFormResponse').forSpreadsheet(ss).onFormSubmit().create();
  if (!triggers.some(t => t.getHandlerFunction() === 'onDataEdit')) ScriptApp.newTrigger('onDataEdit').forSpreadsheet(ss).onEdit().create();
  refreshAdminDashboard();
}
function rows_(name) {
  const book = SpreadsheetApp.getActive() ||
    SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  const s = book.getSheetByName(name); if (!s || s.getLastRow() < 2) return [];
  const values = s.getDataRange().getValues(), headers = values.shift();
  return values.filter(row => row.some(v => v !== '')).map(row => Object.fromEntries(headers.map((h,i) => [h,row[i]])));
}
function norm_(v) { return String(v || '').trim().toUpperCase(); }
function truth_(v) { return v === true || /^(true|yes|1)$/i.test(String(v).trim()); }
// Values correspond to Results columns finalist, placement, setter, volunteer.
const RESULT_TITLE = 'What was your result or role?';
const VOLUNTEER_TITLE = 'Did you volunteer for this quiz?';
const RESULT_CHOICES = {
  'Participated (prelims only)': [false, '', false, false],
  'Finalist (outside the top 3)': [true, '', false, false],
  '1st place': [true, 1, false, false],
  '2nd place': [true, 2, false, false],
  '3rd place': [true, 3, false, false],
  'Set the quiz': [false, '', true, false],
  'Volunteered': [false, '', false, true]
};

// Run once after linking the registration form to this spreadsheet.
function addResultDropdown() {
  const url = SpreadsheetApp.getActive().getFormUrl();
  if (!url) throw new Error('Link the registration form to this spreadsheet first.');
  const form = FormApp.openByUrl(url);
  const items = form.getItems();
  for (const title of ['Name', 'Register number', 'Batch', 'Quiz']) {
    if (!items.some(item => item.getTitle() === title)) {
      throw new Error('Check the linked form. Missing question: ' + title);
    }
  }
  const matches = items.filter(item => item.getTitle() === RESULT_TITLE);
  if (matches.length > 1) throw new Error('Remove duplicate result questions first.');
  const dropdown = matches.length ? matches[0].asListItem() : form.addListItem();
  dropdown.setTitle(RESULT_TITLE)
    .setChoiceValues(Object.keys(RESULT_CHOICES))
    .setHelpText('Submit after results are announced. Each teammate selects the same placement.')
    .setRequired(true);
  const volunteerItems = items.filter(item => item.getTitle() === VOLUNTEER_TITLE);
  if (volunteerItems.length > 1) throw new Error('Remove duplicate volunteering questions first.');
  const volunteer = volunteerItems.length ? volunteerItems[0].asMultipleChoiceItem() : form.addMultipleChoiceItem();
  volunteer.setTitle(VOLUNTEER_TITLE).setChoiceValues(['Yes', 'No']).setRequired(true);
  syncQuizDropdown();
}

// Copy display names from Schedule into the form.
function syncQuizDropdown() {
  const ss = SpreadsheetApp.getActive();
  const url = ss.getFormUrl();
  if (!url) throw new Error('Link the form to this spreadsheet first.');
  const quizzes = rows_('Schedule').filter(q => String(q.quizId || '').trim());
  if (!quizzes.length) throw new Error('Add at least one quizId and name to Schedule.');
  const ids = quizzes.map(q => String(q.quizId).trim());
  const names = quizzes.map(q => String(q.name || '').trim());
  if (names.some(name => !name)) throw new Error('Every quiz needs a name in Schedule.');
  if (new Set(ids).size !== ids.length) throw new Error('Each quizId must be unique.');
  if (new Set(names.map(norm_)).size !== names.length) throw new Error('Each quiz name must be unique.');
  const form = FormApp.openByUrl(url);
  const items = form.getItems().filter(item => item.getTitle() === 'Quiz');
  if (items.length !== 1) throw new Error('The form must have exactly one dropdown titled Quiz.');
  items[0].asListItem().setChoiceValues(names).setRequired(true);
}

function onFormResponse(e) {
  const v = e.namedValues || {};
  const get = name => (v[name] || [''])[0];
  const register = norm_(get('Register number')), name = String(get('Name')).trim(), batch = String(get('Batch')).trim(), quizChoice = String(get('Quiz')).trim();
  if (!register || !name || !batch || !quizChoice) throw new Error('Form requires Name, Register number, Batch and Quiz.');
  const choice = String(get(RESULT_TITLE)).trim();
  // Forms without the new question can still record attendance.
  if (RESULT_TITLE in v && !Object.prototype.hasOwnProperty.call(RESULT_CHOICES, choice)) {
    throw new Error('Invalid quiz result. Check the original form response.');
  }
  const volunteerAnswer = String(get(VOLUNTEER_TITLE)).trim();
  if (VOLUNTEER_TITLE in v && !['Yes', 'No'].includes(volunteerAnswer)) throw new Error('Invalid volunteer response.');
  const lock = LockService.getDocumentLock(); lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActive(), quizzes = rows_('Schedule');
    const matchesByName = quizzes.filter(q => norm_(q.name) === norm_(quizChoice) && String(q.quizId || '').trim());
    if (matchesByName.length !== 1) throw new Error('Unknown or ambiguous quiz name: ' + quizChoice + '. Check Schedule and the original response.');
    const quizId = String(matchesByName[0].quizId).trim();
    const participants = rows_('Participants'), existing = participants.find(p => norm_(p.registerNumber) === register);
    if (!existing) ss.getSheetByName('Participants').appendRow([register,name,batch,false]);
    else if (norm_(existing.name) !== norm_(name) || norm_(existing.batch) !== norm_(batch)) {
      const index = participants.indexOf(existing) + 2; ss.getSheetByName('Participants').getRange(index,4).setValue(true);
    }
    const matches = row => norm_(row.registerNumber) === register && String(row.quizId).trim() === quizId;
    const attended = rows_('Attendance').some(matches);
    // Never replace a manually corrected result or award a second submission.
    if (!attended && choice && !rows_('Results').some(matches)) {
      const result = RESULT_CHOICES[choice].slice();
      result[3] = result[3] || volunteerAnswer === 'Yes';
      ss.getSheetByName('Results').appendRow([register, quizId, ...result]);
    }
    if (!attended) {
      ss.getSheetByName('Attendance').appendRow([register,quizId,new Date(),'form']);
      markUnverified_();
      try { refreshAdminDashboard(); } catch (error) { console.error('Dashboard refresh failed: ' + error.message); }
    }
  } finally { lock.releaseLock(); }
}
function markUnverified_() { SpreadsheetApp.getActive().getSheetByName('Verification').getRange(2,1,1,3).setValues([['TO BE VERIFIED','','']]); }
function onDataEdit(e) {
  const sheet = e.range.getSheet().getName();
  if (!['Schedule','Participants','Attendance','Results','Rules'].includes(sheet) || e.range.getRow() === 1) return;
  markUnverified_();
  SpreadsheetApp.getActive().getSheetByName('Audit').appendRow([new Date(),Session.getActiveUser().getEmail() || 'unavailable',sheet,e.range.getA1Notation(),'edited']);
  if (['Schedule','Participants','Attendance','Results','Rules'].includes(sheet)) {
    try { refreshAdminDashboard(); } catch (error) { console.error('Dashboard refresh failed: ' + error.message); }
  }
  if (sheet === 'Schedule') {
    try { syncQuizDropdown(); } catch (error) { console.error('Quiz dropdown sync failed: ' + error.message); }
  }
}
function approveLeaderboard() {
  const email = Session.getActiveUser().getEmail().toLowerCase();
  if (!email || !rows_('Admins').some(a => String(a.email).trim().toLowerCase() === email)) throw new Error('Your account is not listed in Admins, or Google did not provide your email.');
  SpreadsheetApp.getActive().getSheetByName('Verification').getRange(2,1,1,3).setValues([['VERIFIED',email,new Date()]]);
  try { refreshAdminDashboard(); } catch (error) { console.error('Dashboard refresh failed: ' + error.message); }
}
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Quizchella')
    .addItem('Set up result and volunteering questions', 'addResultDropdown')
    .addItem('Sync quiz dropdown', 'syncQuizDropdown')
    .addItem('Refresh admin dashboard', 'refreshAdminDashboard')
    .addItem('Approve leaderboard', 'approveLeaderboard')
    .addToUi();
}
// Summary only. Results and Participants remain the editable source records.
function buildDashboard_(schedule, participants, results) {
  const people = new Map();
  participants.forEach(p => { const id = norm_(p.registerNumber); if (id && !people.has(id)) people.set(id, p); });
  const lines = [['QUIZCHELLA 2.0 — ADMIN DASHBOARD', '', '', ''],
    ['Read-only summary. Correct entries in Results or Participants, then refresh.', '', '', ''],
    ['Finalists include top-three finishers. Multiple names can share a placement.', '', '', ''],
    ['Quiz', 'Category', 'Participants (batch · register number)', 'Count']];
  const headers = [1];
  schedule.forEach(quiz => {
    const quizId = String(quiz.quizId || '').trim();
    if (!quizId) return;
    const all = results.filter(r => String(r.quizId || '').trim() === quizId);
    const seen = new Set();
    const unique = all.filter(r => { const id = norm_(r.registerNumber); if (seen.has(id)) return false; seen.add(id); return true; });
    const categories = [
      ['1st place', r => Number(r.placement) === 1],
      ['2nd place', r => Number(r.placement) === 2],
      ['3rd place', r => Number(r.placement) === 3],
      ['All finalists', r => truth_(r.finalist) || [1, 2, 3].includes(Number(r.placement))],
      ['Setters', r => truth_(r.setter)],
      ['Volunteers', r => truth_(r.volunteer)]
    ];
    headers.push(lines.length + 1);
    lines.push(["'" + String(quiz.name || quizId) + ' (' + quizId + ')', '', '', '']);
    categories.forEach(([label, predicate]) => {
      const matches = unique.filter(predicate);
      const names = matches.map(r => {
        const id = norm_(r.registerNumber), p = people.get(id);
        return p ? String(p.name || '(missing name)') + ' (' + String(p.batch || 'batch missing') + ' · ' + id + ')' : 'Unknown participant (' + (id || 'missing register number') + ')';
      });
      // A leading apostrophe prevents a participant name being evaluated as a formula.
      lines.push(['', label, names.length ? "'" + names.join('\n') : '—', matches.length]);
    });
    const duplicates = all.length - unique.length;
    if (duplicates) lines.push(['', 'Check duplicate result rows', duplicates + ' duplicate row(s) ignored in this summary and scoring.', duplicates]);
  });
  if (!schedule.some(q => String(q.quizId || '').trim())) lines.push(['Add quizzes to Schedule to populate this dashboard.', '', '', '']);
  return {lines, headers};
}
function refreshAdminDashboard() {
  const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName('Admin Dashboard');
  if (!sheet) sheet = ss.insertSheet('Admin Dashboard');
  const {lines, headers} = buildDashboard_(rows_('Schedule'), rows_('Participants'), rows_('Results'));
  const verification = rows_('Verification')[0] || {};
  lines[2][2] = 'Leaderboard: ' + (verification.status === 'VERIFIED' ? 'VERIFIED' : 'TO BE VERIFIED');
  // This tab is generated. Store corrections in the source sheets.
  sheet.clear();
  sheet.getRange(1, 1, lines.length, 4).setValues(lines).setWrap(true).setVerticalAlignment('middle');
  sheet.getRange(1, 1, 1, 4).setBackground('#214339').setFontColor('#ffffff').setFontWeight('bold').setFontSize(16);
  sheet.getRange(4, 1, 1, 4).setBackground('#e8e5d9').setFontColor('#182920').setFontWeight('bold');
  headers.slice(1).forEach(row => sheet.getRange(row, 1, 1, 4).setBackground('#d4e4d4').setFontColor('#182920').setFontWeight('bold'));
  sheet.setFrozenRows(4);
  sheet.setColumnWidth(1, 240); sheet.setColumnWidth(2, 180); sheet.setColumnWidth(3, 440); sheet.setColumnWidth(4, 70);
  sheet.autoResizeRows(1, lines.length);
}
function doGet() {
  const schedule = rows_('Schedule'), participants = rows_('Participants'), attendance = rows_('Attendance'), results = rows_('Results'), rules = rows_('Rules');
  const rule = key => { const r = rules.find(x => x.rule === key && truth_(x.active)); return r ? Number(r.points) || 0 : 0; };
  const validIds = new Set(schedule.map(q => String(q.quizId).trim()).filter(Boolean));
  const bonusIds = schedule.filter(q => truth_(q.countsForBonus)).map(q => String(q.quizId).trim()).filter(Boolean);
  const leaderboard = participants.filter(p => norm_(p.registerNumber)).map(p => {
    const id = norm_(p.registerNumber);
    const attended = new Set(attendance.filter(a => norm_(a.registerNumber) === id && validIds.has(String(a.quizId).trim())).map(a => String(a.quizId).trim()));
    let points = attended.size * rule('attendance');
    if (bonusIds.length && bonusIds.every(q => attended.has(q))) points += rule('all_quizzes');
    const seen = new Set();
    results.filter(r => norm_(r.registerNumber) === id && validIds.has(String(r.quizId).trim())).forEach(r => {
      const quiz = String(r.quizId).trim(); if (seen.has(quiz)) return; seen.add(quiz);
      if (truth_(r.finalist) && ![1, 2, 3].includes(Number(r.placement))) points += rule('finalist');
      points += ({1:rule('first'),2:rule('second'),3:rule('third')})[Number(r.placement)] || 0;
      if (truth_(r.setter)) points += rule('setter'); if (truth_(r.volunteer)) points += rule('volunteer');
    });
    return {name:String(p.name),batch:String(p.batch),quizzes:attended.size,points:points};
  }).sort((a,b) => b.points-a.points || a.name.localeCompare(b.name));
  leaderboard.forEach((p,i) => p.rank = i && p.points === leaderboard[i-1].points ? leaderboard[i-1].rank : i+1);
  const settings = {}; rows_('Settings').forEach(x => settings[x.key] = x.value);
  const verification = rows_('Verification')[0] || {};
  const data = {instagram: instagramPosts_(), events:schedule.map(q => ({name:q.name,date:q.date instanceof Date ? Utilities.formatDate(q.date,Session.getScriptTimeZone(),'yyyy-MM-dd') : q.date,time:q.time instanceof Date ? Utilities.formatDate(q.time,Session.getScriptTimeZone(),'h:mm a') : q.time,venue:q.venue,description:q.description,status:q.status})), leaderboard:leaderboard, gallery:rows_('Gallery').map(g => ({caption:g.caption,url:g.imageUrl})), settings:{formUrl:settings.formUrl || '',archiveUrl:settings.archiveUrl || ''}, verified:verification.status === 'VERIFIED',updatedAt:new Date().toISOString()};
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// Keep account credentials server-side. Cache failures briefly to avoid retrying on every poll.
function instagramPosts_() {
  try {
    const properties = PropertiesService.getScriptProperties();
    const token = properties.getProperty('IG_TOKEN');
    const account = properties.getProperty('IG_USER_ID');
    if (!token || !account || !/^\d+$/.test(account)) return [];

    const cache = CacheService.getScriptCache();
    const key = 'instagram:' + account;
    const cached = cache.get(key);
    if (cached) return JSON.parse(cached);

    cache.put(key, '[]', 120);
    const fields = 'media_type,media_url,thumbnail_url,permalink,caption,username';
    const response = UrlFetchApp.fetch(
      'https://graph.instagram.com/' + account + '/media?limit=6&fields=' + fields,
      {headers: {Authorization: 'Bearer ' + token}, muteHttpExceptions: true}
    );
    if (response.getResponseCode() !== 200) {
      console.warn('Instagram returned HTTP ' + response.getResponseCode());
      return [];
    }
    const posts = JSON.parse(response.getContentText()).data
      .filter(post => post.username === 'qsi_iisertvm')
      .map(post => ({
        link: post.permalink,
        image: post.media_type === 'VIDEO' ? post.thumbnail_url : post.media_url,
        caption: String(post.caption || '').slice(0, 160)
      }))
      .filter(post => post.image && post.link);
    cache.put(key, JSON.stringify(posts), 1800);
    return posts;
  } catch (error) {
    console.warn('Instagram feed unavailable');
    return [];
  }
}
