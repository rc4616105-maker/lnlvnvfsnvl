// Google Apps Script (Code.gs) for Ramanujan Talent Test (SPR School x Learniz)
// Capacity: Designed for 3,000+ registrations with zero login required.
// Deploy as Web App: Execute as "Me" | Who has access: "Anyone"

const SHEET_NAME = 'Registrations';
const ROOM_CAPACITY = 30; // 30 students per room
// Set to false to generate Roll Numbers later by class from the Sheet menu;
// Set to true to assign class-based Roll Numbers (e.g. 600001) immediately on submit.
const ASSIGN_ROLL_ON_SUBMIT = false;

// Custom menu inside Google Sheets to generate Roll Numbers later by Class
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Ramanujan Talent Test')
    .addItem('Generate Roll Numbers by Class (600001, 700001...)', 'generateRollNumbersByClass')
    .addToUi();
}

function getClassPrefix(studentClass) {
  const match = String(studentClass || '').match(/\d+/);
  return match ? match[0] : '99';
}

const ROLL_TOTAL_DIGITS = 6; // Uniform 6-digit Roll Numbers for all classes (e.g., 500001, 600001, 100001)

function formatRollNumber(studentClass, seqNumber) {
  const prefix = getClassPrefix(studentClass);
  const seqDigits = Math.max(1, ROLL_TOTAL_DIGITS - prefix.length);
  return prefix + String(seqNumber).padStart(seqDigits, '0');
}

function generateRollNumbersByClass() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheet = getOrCreateSheet();
    const rows = sheet.getDataRange().getValues();
    if (rows.length <= 1) return;

    const maxSeqByClass = {};
    for (let i = 1; i < rows.length; i++) {
      const cls = String(rows[i][5] || '').trim();
      const roll = String(rows[i][1] || '').trim();
      if (roll && roll !== 'PENDING') {
        const prefix = getClassPrefix(cls);
        if (roll.startsWith(prefix)) {
          const seq = parseInt(roll.slice(prefix.length), 10);
          if (!isNaN(seq)) {
            maxSeqByClass[cls] = Math.max(maxSeqByClass[cls] || 0, seq);
          }
        }
      }
    }

    let updatedCount = 0;
    for (let i = 1; i < rows.length; i++) {
      const roll = String(rows[i][1] || '').trim();
      const cls = String(rows[i][5] || '').trim();
      if (!roll || roll === 'PENDING') {
        const nextSeq = (maxSeqByClass[cls] || 0) + 1;
        maxSeqByClass[cls] = nextSeq;
        const newRoll = formatRollNumber(cls, nextSeq);
        const roomNumber = 'Room ' + (101 + Math.floor((i - 1) / ROOM_CAPACITY));
        sheet.getRange(i + 1, 2).setValue(newRoll);
        if (!rows[i][11]) {
          sheet.getRange(i + 1, 12).setValue(roomNumber);
        }
        updatedCount++;
      }
    }

    SpreadsheetApp.getUi().alert('Assigned class-based Roll Numbers to ' + updatedCount + ' student(s).');
  } finally {
    lock.releaseLock();
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const data = JSON.parse(e.postData.contents);
    if (data.action !== 'register') {
      return jsonResponse({ ok: false, error: 'Invalid action' });
    }

    const sheet = getOrCreateSheet();
    const rows = sheet.getDataRange().getValues();
    const cleanAadhar = String(data.aadhar || '').replace(/\s+/g, '');
    const cleanPhone = String(data.phone || '').trim();
    const cleanName = String(data.name || '').trim().toLowerCase();
    const studentClass = String(data.studentClass || '').trim();

    // Prevent duplicate registration by Aadhar Number or Mobile + Name
    for (let i = 1; i < rows.length; i++) {
      const rowAadhar = String(rows[i][9] || '').replace(/\s+/g, '');
      const rowName = String(rows[i][2] || '').trim().toLowerCase();
      const rowPhone = String(rows[i][7] || '').trim();
      if ((cleanAadhar && rowAadhar === cleanAadhar) || (cleanPhone && rowPhone === cleanPhone && rowName === cleanName)) {
        return jsonResponse({
          ok: true,
          duplicate: true,
          record: rowToRecord(rows[i])
        });
      }
    }

    let rollNumber = 'PENDING';
    if (ASSIGN_ROLL_ON_SUBMIT) {
      let maxSeq = 0;
      const prefix = getClassPrefix(studentClass);
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][5] || '').trim() === studentClass) {
          const r = String(rows[i][1] || '').trim();
          if (r && r !== 'PENDING' && r.startsWith(prefix)) {
            const seq = parseInt(r.slice(prefix.length), 10);
            if (!isNaN(seq)) maxSeq = Math.max(maxSeq, seq);
          }
        }
      }
      rollNumber = formatRollNumber(studentClass, maxSeq + 1);
    }

    const rowIndex = rows.length;
    const roomNumber = 'Room ' + (101 + Math.floor((rowIndex - 1) / ROOM_CAPACITY));
    const timestamp = new Date();
    const photoData = String(data.photoData || '').slice(0, 48000);

    const newRow = [
      timestamp,
      rollNumber,
      data.name || '',
      data.gender || '',
      data.fatherName || '',
      studentClass,
      data.schoolName || '',
      cleanPhone,
      data.address || '',
      cleanAadhar,
      photoData,
      roomNumber
    ];
    sheet.appendRow(newRow);

    return jsonResponse({
      ok: true,
      record: rowToRecord(newRow)
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || '';
    if (action !== 'lookup') {
      return jsonResponse({ ok: true, status: 'Ramanujan Talent Test API is live' });
    }

    const query = String(e.parameter.query || '').replace(/\s+/g, '').toLowerCase();
    if (!query) return jsonResponse({ ok: false, error: 'Enter a Roll Number, Aadhar Number, or Mobile Number.' });

    const sheet = getOrCreateSheet();
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      const roll = String(rows[i][1] || '').trim().toLowerCase();
      const phone = String(rows[i][7] || '').trim().toLowerCase();
      const aadhar = String(rows[i][9] || '').replace(/\s+/g, '').toLowerCase();
      if ((roll && roll !== 'pending' && roll === query) || (phone && phone === query) || (aadhar && aadhar === query)) {
        return jsonResponse({ ok: true, record: rowToRecord(rows[i]) });
      }
    }
    return jsonResponse({ ok: false, error: 'No registration found for that Roll Number, Aadhar, or Mobile Number.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() });
  }
}

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow([
      'Timestamp', 'Roll Number', 'Student Name', 'Gender', "Father's Name",
      'Class Studying', 'Current School Studying', 'Parent Mobile',
      'Address', 'Aadhar Number', 'Photo Data', 'Assigned Room'
    ]);
  }
  return sheet;
}

function rowToRecord(row) {
  return {
    rollNumber: String(row[1] || 'PENDING'),
    name: String(row[2] || ''),
    gender: String(row[3] || ''),
    fatherName: String(row[4] || ''),
    studentClass: String(row[5] || ''),
    schoolName: String(row[6] || ''),
    photoData: String(row[10] || ''),
    room: String(row[11] || 'Room 101')
  };
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
