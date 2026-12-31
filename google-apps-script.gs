/**
 * Google Apps Script backend for "বাগানীদের মেজবান ২০২৭" (BGS — Green Shelter Society UK)
 *
 * SETUP (takes 2 minutes):
 * 1. Create a new Google Sheet (e.g. "Baganider Mezban 2027 Registrations").
 * 2. Go to Extensions -> Apps Script.
 * 3. Paste this entire file and click Save.
 * 4. Click Deploy -> New deployment -> Type: Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the Web App URL (ends with /exec) and put it in:
 *    src/config.ts (appsScriptUrl) OR .env (VITE_APPS_SCRIPT_URL).
 */

const TOTAL_SEATS = 200;
const SHEET_NAME = 'Registrations';

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow([
      'Timestamp',
      'Booking ID',
      'Full Name',
      'Town',
      'Facebook ID',
      'Phone / WhatsApp',
      'BGS Facebook Member',
      'Guests (5+ yrs)',
      'Children (Under 5)',
      'Total Seats',
      'Total Fee (£)',
      'Payment Status',
      'Payment Reference',
      'Notes',
    ]);
    sheet.getRange(1, 1, 1, 14).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getSeatSummary(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return {
      totalSeats: TOTAL_SEATS,
      seatsBooked: 0,
      seatsRemaining: TOTAL_SEATS,
      registrationsCount: 0,
    };
  }
  // Column 10 (J) = Total Seats per registration
  const values = sheet.getRange(2, 10, lastRow - 1, 1).getValues();
  let seatsBooked = 0;
  for (let i = 0; i < values.length; i++) {
    const n = Number(values[i][0]);
    if (!isNaN(n) && n > 0) seatsBooked += n;
  }
  return {
    totalSeats: TOTAL_SEATS,
    seatsBooked: seatsBooked,
    seatsRemaining: Math.max(0, TOTAL_SEATS - seatsBooked),
    registrationsCount: lastRow - 1,
  };
}

function jsonOutput(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet() {
  const sheet = getOrCreateSheet();
  const summary = getSeatSummary(sheet);
  return jsonOutput(summary);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = getOrCreateSheet();
    const payload = JSON.parse(e.postData.contents);

    const guests5Plus = Math.max(1, Number(payload.guestsAge5Plus || 1));
    const guestsUnder5 = Math.max(0, Number(payload.guestsUnder5 || 0));
    const requestedSeats = guests5Plus + guestsUnder5;

    const current = getSeatSummary(sheet);
    if (current.seatsBooked + requestedSeats > TOTAL_SEATS) {
      return jsonOutput({
        ok: false,
        error:
          current.seatsRemaining === 0
            ? 'Sorry, all 200 seats are now full.'
            : 'Only ' + current.seatsRemaining + ' seats remaining.',
      });
    }

    const bookingId = 'BGS-' + Math.floor(1000 + Math.random() * 9000);
    const totalFee = guests5Plus * 5;

    sheet.appendRow([
      new Date(),
      bookingId,
      String(payload.fullName || '').trim(),
      String(payload.town || '').trim(),
      String(payload.facebookId || '').trim(),
      String(payload.phone || '').trim(),
      String(payload.isBgsMember || 'Yes'),
      guests5Plus,
      guestsUnder5,
      requestedSeats,
      totalFee,
      String(payload.paymentStatus || 'Pending'),
      String(payload.paymentReference || '').trim(),
      String(payload.notes || '').trim(),
    ]);

    const updated = getSeatSummary(sheet);
    return jsonOutput({
      ok: true,
      bookingId: bookingId,
      seatsBooked: updated.seatsBooked,
      seatsRemaining: updated.seatsRemaining,
    });
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
