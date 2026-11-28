/**
 * Ally & Mark: RSVPs, guest photo uploads, song requests and robot gift claims.
 *
 * Lives in a Google Sheet (Extensions → Apps Script). Setup and updates: apps-script/README.md
 *
 * RSVPs. Each invitation is a row on the "Invitations" tab. When you type a
 * main guest's name, the script gives the row a short code, and the code opens
 * that party's page at markandally.us/rsvp/CODE. Guests save an email first
 * (the script emails them the schedule), then reply. Their reply lands on the
 * "Replies" tab, one row per guest, and the invitation's own row shows where
 * things stand. The "Schedule", "Airbnbs" and "Settings" tabs hold what the
 * page and the emails show, so a change there shows up straight away.
 *
 * Photos are saved to a private Drive folder and logged on the "Photos" tab;
 * song requests go to the "Songs" tab with a ready-made Spotify search link;
 * "I'm getting this" taps in the robot room go to the "RobotClaims" tab.
 *
 * Least privilege: appsscript.json limits the script to this one Sheet
 * (spreadsheets.currentonly), to Drive files it made itself (drive.file), to
 * sending email as you (script.send_mail: it can send, but can't read your
 * mail) and to the "Wedding" menu in this Sheet (script.container.ui).
 * Visitors can only do the things below; nothing they send picks a file,
 * a folder or a row.
 */

const MAX_BYTES = 10 * 1024 * 1024; // one photo (the site shrinks photos to about 1 to 3 MB)
const MAX_TOTAL = 3 * 1024 * 1024 * 1024; // all guest photos together
const MAX_PER_MINUTE = 40; // requests of any kind, from everyone together
const PHOTO_FOLDER_NAME = 'Wedding site: guest photos';
const IMAGE_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic' };
const PHOTOS_HEADER = ['Time', 'Name', 'Email', 'Who is in it', 'Note', 'File'];
const SONGS_HEADER = ['Time', 'Name', 'Song', 'Artist', 'Note', 'Find on Spotify'];
const CLAIMS_HEADER = ['Time', 'Robot', 'Item', 'Item id', 'Name', 'Email'];

// ---------- RSVP settings
const SITE = 'https://markandally.us';
const HEADER_IMAGE = SITE + '/email/header.png'; // the names on the ribbon, over a spray at each tail
const DIVIDER_IMAGE = SITE + '/email/divider.png'; // a dogwood blossom between two leafy sprigs
const TZ = 'America/New_York';
/** Codes use these characters: no vowels (so a code never spells a word), and nothing easy to misread (0/O, 1/I/L, 2/Z, 5/S, 8/B). */
const CODE_CHARS = 'CDFGHJKMNPQRTVWXY34679';
const CODE_LENGTH = 6;
const MAX_MISSES_PER_MINUTE = 30; // wrong codes, from everyone together
const RESEND_AFTER_MINUTES = 10; // saving the same email again re-sends the schedule after this long

const INVITES = 'Invitations';
const REPLIES = 'Replies';
const AIRBNBS = 'Airbnbs';
const SCHEDULE = 'Schedule';
const SETTINGS = 'Settings';
const LOG = 'Log';
const INVITES_HEADER = ['Code', 'Main guest', 'Others in the party', 'Invited', 'Rehearsal dinner', 'Notes', 'Link', 'Status', 'Email', 'Email saved', 'Replied', 'Coming', 'Coming to rehearsal', 'Airbnb', 'Comments'];
const REPLIES_HEADER = ['Main guest', 'Guest', 'Wedding', 'Rehearsal dinner', 'Dietary needs', 'Airbnb bed', 'First choice', 'Second choice', 'Has a car', 'Replied', 'Code', 'Guest no.'];
const AIRBNBS_HEADER = ['Airbnb', 'Nights', 'Sleeps', 'Listing', 'About'];
const SCHEDULE_HEADER = ['Day', 'Time', 'Event', 'Where', 'For'];
const SETTINGS_HEADER = ['Setting', 'Value', 'What it does'];
const LOG_HEADER = ['Time', 'Code', 'Main guest', 'What', 'Details'];
/** In the Schedule tab's "For" column: a row only rehearsal-dinner guests see. */
const REHEARSAL_ONLY = 'Rehearsal dinner guests';
const NOT_FOUND = 'We couldn’t find that code. Check your invitation and try again.';
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    // ?claims=1 → the item ids already claimed in the robot room (no names or emails)
    if (p.claims) return json({ ok: true, claimed: claimedIds() });
    // ?rsvp=CODE → one invitation, for its RSVP page
    if (p.rsvp !== undefined) return json(rsvpLookup(p.rsvp));
    // ?cards=KEY → every invitation, for printing the reply cards (the key is on the Settings tab)
    if (p.cards !== undefined) return json(rsvpCards(p.cards));
    return json({ ok: true, service: 'ally-and-mark-guests' });
  } catch (err) {
    if (err && err.forGuest) return json({ ok: false, error: err.message });
    console.error(err);
    return json({ ok: false, error: 'Something went wrong. Please try again.' });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.hp) return json({ ok: true }); // honeypot field filled → quietly ignore bots
    throttle();
    if (body.action === 'photo') return json(savePhoto(body));
    if (body.action === 'song') return json(saveSong(body));
    if (body.action === 'claim') return json(saveClaim(body));
    if (body.action === 'rsvp-email') return json(rsvpEmail(body));
    if (body.action === 'rsvp') return json(rsvpReply(body));
    return json({ ok: false, error: 'Unknown request.' });
  } catch (err) {
    if (err && err.forGuest) return json({ ok: false, error: err.message });
    console.error(err);
    return json({ ok: false, error: 'Something went wrong. Please try again.' });
  }
}

function savePhoto(b) {
  const name = clean(b.name, 80);
  if (!name) throw guestError('Please add your name.');
  if (typeof b.data !== 'string' || !b.data) throw guestError('No photo arrived. Please try again.');
  if (b.data.length > Math.ceil(MAX_BYTES / 3) * 4) throw guestError('That photo is too large.');
  const bytes = Utilities.base64Decode(b.data);
  if (bytes.length > MAX_BYTES) throw guestError('That photo is too large.');
  const type = imageType(bytes);
  if (!type) throw guestError('That file doesn’t look like a photo.');
  const folderId = photoFolderId();
  reserveSpace(bytes.length);
  const stamp = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HHmm');
  const file = Drive.Files.create(
    {
      name: stamp + ' ' + name.replace(/[\\/:*?"<>|]/g, ' ') + '.' + IMAGE_EXT[type],
      parents: [folderId],
      description: [clean(b.who, 20), clean(b.note, 300)].filter(String).join(' · '),
    },
    Utilities.newBlob(bytes, type),
    { fields: 'id,webViewLink' },
  );
  sheet('Photos', PHOTOS_HEADER).appendRow(
    [new Date(), name, clean(b.email, 120), clean(b.who, 20), clean(b.note, 300), file.webViewLink].map(cell),
  );
  return { ok: true };
}

function saveSong(b) {
  const title = clean(b.title, 120);
  if (!title) throw guestError('Please add a song title.');
  const artist = clean(b.artist, 120);
  const search = 'https://open.spotify.com/search/' + encodeURIComponent([title, artist].filter(String).join(' '));
  sheet('Songs', SONGS_HEADER).appendRow([new Date(), clean(b.name, 80), title, artist, clean(b.note, 200), search].map(cell));
  return { ok: true };
}

function saveClaim(b) {
  const id = clean(b.item, 60);
  if (!/^[a-z0-9-]+$/.test(id)) throw guestError('Unknown gift.');
  sheet('RobotClaims', CLAIMS_HEADER).appendRow(
    [new Date(), clean(b.robot, 60), clean(b.label, 120), id, clean(b.name, 80), clean(b.email, 120)].map(cell),
  );
  return { ok: true };
}

/** Delete a row on the RobotClaims tab to un-claim a gift. */
function claimedIds() {
  const sh = sheet('RobotClaims', CLAIMS_HEADER);
  if (sh.getLastRow() < 2) return [];
  const ids = sh.getRange(2, 4, sh.getLastRow() - 1, 1).getValues().map((r) => String(r[0]));
  return ids.filter((v, i) => v && ids.indexOf(v) === i);
}

// =====================================================================
// RSVP
// =====================================================================

/** Everything one invitation's page needs: the party, any earlier reply, the schedule and the Airbnbs. */
function rsvpLookup(code) {
  if (tooManyMisses()) throw guestError('Too many tries just now. Please wait a minute and try again.');
  const found = findInvitation(code);
  if (!found) {
    countMiss();
    return { ok: false, notFound: true, error: NOT_FOUND };
  }
  const p = found.party;
  const s = readSettings();
  return {
    ok: true,
    party: { code: p.code, name: p.name, guests: p.guests, seats: p.seats, rehearsal: p.rehearsal, email: p.email, replied: p.replied },
    reply: readReply(found),
    schedule: readSchedule(p.rehearsal),
    notes: s.notes,
    airbnbs: readAirbnbs(),
    deadline: s.deadline,
    contact: s.contact,
  };
}

/** Save (or change) the party's email, and send them the schedule. The RSVP opens once this is done. */
function rsvpEmail(b) {
  const email = clean(b.email, 120);
  if (!EMAIL_RE.test(email)) throw guestError('Please check your email address.');
  const saved = withLock(() => {
    const f = findInvitation(b.code);
    if (!f) throw guestError(NOT_FOUND);
    const before = f.party.email;
    const changed = before.toLowerCase() !== email.toLowerCase();
    if (changed) setCells(f, { Email: email, 'Email saved': new Date() });
    log(f.party, changed ? (before ? 'Changed email' : 'Saved email') : 'Saved the same email', changed && before ? before + ' → ' + email : email);
    return { party: Object.assign({}, f.party, { email: email }), changed: changed };
  });
  const cache = CacheService.getScriptCache();
  const key = 'schedule-sent-' + saved.party.code;
  let sent = false;
  if (saved.changed || !cache.get(key)) {
    const s = readSettings();
    sent = sendMail(email, scheduleEmail(saved.party, s, false), s);
    if (sent) {
      cache.put(key, '1', RESEND_AFTER_MINUTES * 60);
      log(saved.party, 'Emailed the schedule', email);
    }
  }
  return { ok: true, email: email, sent: sent };
}

/** Save the party's reply: one row per guest on Replies, and the totals on the invitation's row. */
function rsvpReply(b) {
  const first = findInvitation(b.code);
  if (!first) throw guestError(NOT_FOUND);
  if (!first.party.email) throw guestError('Please save your email first.');
  const s = readSettings();
  if (!s.deadline.open) {
    throw guestError('Replies closed on ' + s.deadline.text + '.' + (s.contact ? ' To change yours, write to us at ' + s.contact + '.' : ''));
  }
  const reply = cleanReply(b, first.party, readAirbnbs().map((a) => a.name));
  const party = withLock(() => {
    const f = findInvitation(b.code); // read again inside the lock, in case rows moved
    if (!f) throw guestError(NOT_FOUND);
    const p = f.party;
    const now = new Date();
    const rt = table(REPLIES, REPLIES_HEADER);
    // take out this invitation's earlier rows (in runs, from the bottom), then add the new ones
    const old = [];
    rt.rows.forEach((r, i) => {
      if (normCode(rt.get(r, 'Code')) === p.code) old.push(i + 2);
    });
    // (Sheets won't delete every row below the header, so keep a few spare rows)
    if (old.length && rt.sh.getMaxRows() - old.length < 3) rt.sh.insertRowsAfter(rt.sh.getMaxRows(), 5);
    for (let i = old.length - 1; i >= 0; ) {
      let j = i;
      while (j > 0 && old[j - 1] === old[j] - 1) j--;
      rt.sh.deleteRows(old[j], i - j + 1);
      i = j - 1;
    }
    const yn = (v) => (v === true ? 'Yes' : v === false ? 'No' : '');
    const rows = reply.guests.map((g) =>
      rt.row({
        'Main guest': p.name,
        Guest: g.name,
        Wedding: yn(g.wedding),
        'Rehearsal dinner': p.rehearsal ? yn(g.rehearsal) : '',
        'Dietary needs': g.dietary,
        'Airbnb bed': g.bed ? 'Yes' : '',
        'First choice': g.bed ? reply.stay.first : '',
        'Second choice': g.bed ? reply.stay.second : '',
        'Has a car': g.bed ? yn(g.car) : '',
        Replied: now,
        Code: p.code,
        'Guest no.': g.slot,
      }),
    );
    if (rows.length) {
      const at = rt.sh.getLastRow() + 1;
      const short = at + rows.length - 1 - rt.sh.getMaxRows();
      if (short > 0) rt.sh.insertRowsAfter(rt.sh.getMaxRows(), short);
      rt.sh.getRange(at, 1, rows.length, rows[0].length).setValues(rows);
    }
    const coming = reply.guests.filter((g) => g.wedding).length;
    const atRehearsal = reply.guests.filter((g) => g.rehearsal === true).length;
    setCells(f, {
      Replied: now,
      Coming: coming,
      'Coming to rehearsal': p.rehearsal ? atRehearsal : '',
      Airbnb: stayText(reply),
      Comments: reply.comments,
    });
    log(p, 'Replied', JSON.stringify(reply));
    return p;
  });
  const sent = sendMail(party.email, replyEmail(party, reply, s), s);
  return { ok: true, sent: sent };
}

/** Every invitation, for the reply-card page. Needs the key from the Settings tab. Makes any missing codes first. */
function rsvpCards(key) {
  if (tooManyMisses()) throw guestError('Too many tries just now. Please wait a minute and try again.');
  const s = readSettings();
  if (!s.cardsKey || String(key).trim() !== s.cardsKey) {
    countMiss();
    return { ok: false, error: 'That key doesn’t match the one on the Settings tab.' };
  }
  withLock(() => fillCodes());
  const t = table(INVITES, INVITES_HEADER);
  const cards = t.rows
    .map((r) => partyOf(t, r))
    .filter((p) => p.name && p.code)
    .map((p) => ({ code: p.code, name: p.name, guests: p.guests, seats: p.seats, rehearsal: p.rehearsal }));
  return { ok: true, cards: cards, deadline: s.deadline };
}

// ---------- reading the tabs

/** A tab as a table: rows, and columns found by their header (so you can add or move columns). */
function table(name, header) {
  const sh = sheet(name, header);
  const values = sh.getDataRange().getValues();
  const head = (values[0] || []).map((h) => String(h).trim());
  const col = {};
  header.forEach((h) => (col[h] = head.indexOf(h)));
  const t = {
    sh: sh,
    head: head,
    col: col,
    rows: values.slice(1),
    get: (r, h) => (col[h] >= 0 ? r[col[h]] : ''),
    /** a new row in this tab's column order */
    row: (o) => {
      const out = head.map(() => '');
      Object.keys(o).forEach((h) => {
        if (col[h] >= 0) out[col[h]] = cell(o[h]);
      });
      return out;
    },
  };
  return t;
}

function findInvitation(code) {
  const c = normCode(code);
  if (!c) return null;
  const t = table(INVITES, INVITES_HEADER);
  for (let i = 0; i < t.rows.length; i++) {
    if (normCode(t.get(t.rows[i], 'Code')) === c && String(t.get(t.rows[i], 'Main guest')).trim()) {
      return { t: t, row: i + 2, values: t.rows[i], party: partyOf(t, t.rows[i]) };
    }
  }
  return null;
}

/** One invitation row as a party: its main guest first, then the others, and how many places it holds. */
function partyOf(t, r) {
  const main = clean(t.get(r, 'Main guest'), 80);
  const guests = main ? [main].concat(splitNames(t.get(r, 'Others in the party'))) : [];
  const invited = Math.floor(Number(t.get(r, 'Invited')) || 0);
  const replied = t.get(r, 'Replied');
  return {
    code: normCode(t.get(r, 'Code')),
    name: main,
    guests: guests,
    seats: Math.min(20, Math.max(guests.length, invited)),
    rehearsal: isTrue(t.get(r, 'Rehearsal dinner')),
    email: clean(t.get(r, 'Email'), 120),
    replied: replied instanceof Date ? replied.toISOString() : clean(replied, 40),
  };
}

/** "Mabel Pratt, Otis and Wren" → three names. Commas, semicolons, new lines, "and" and "&" all separate. */
function splitNames(v) {
  const out = [];
  String(v == null ? '' : v)
    .split(/\s*[,;\n]\s*|\s+(?:and|&)\s+/i)
    .map((s) => s.replace(/^(?:and|&)\s+/i, '').trim())
    .filter(String)
    .forEach((s) => {
      // "John Smith, Jr." stays one name
      if (out.length && /^(jr|sr|ii|iii|iv|md|phd|esq)\.?$/i.test(s)) out[out.length - 1] += ', ' + s;
      else out.push(clean(s, 80));
    });
  return out.slice(0, 19);
}

/** The party's earlier reply, if any, from the Replies tab (so the page can show it and they can change it). */
function readReply(found) {
  const p = found.party;
  const rt = table(REPLIES, REPLIES_HEADER);
  const mine = rt.rows.filter((r) => normCode(rt.get(r, 'Code')) === p.code);
  if (!mine.length) return null;
  const yes = (v) => /^y/i.test(String(v).trim());
  const guests = mine.map((r, i) => ({
    slot: Math.floor(Number(rt.get(r, 'Guest no.'))) || i + 1,
    name: clean(rt.get(r, 'Guest'), 80),
    wedding: yes(rt.get(r, 'Wedding')),
    rehearsal: yes(rt.get(r, 'Rehearsal dinner')),
    dietary: clean(rt.get(r, 'Dietary needs'), 200),
    bed: yes(rt.get(r, 'Airbnb bed')),
    car: yes(rt.get(r, 'Has a car')),
  }));
  const bedRow = mine.filter((r) => yes(rt.get(r, 'Airbnb bed')))[0];
  const stay = clean(found.t.get(found.values, 'Airbnb'), 200);
  return {
    guests: guests,
    stay: {
      answer: bedRow ? 'yes' : stay ? 'no' : '',
      first: bedRow ? clean(rt.get(bedRow, 'First choice'), 120) : '',
      second: bedRow ? clean(rt.get(bedRow, 'Second choice'), 120) : '',
    },
    comments: clean(found.t.get(found.values, 'Comments'), 1000),
    replied: p.replied,
  };
}

/** The day's events, as typed on the Schedule tab (rehearsal-only rows just for rehearsal guests). */
function readSchedule(withRehearsal) {
  const sh = sheet(SCHEDULE, SCHEDULE_HEADER);
  const v = sh.getDataRange().getDisplayValues();
  const head = (v[0] || []).map((h) => String(h).trim());
  const at = (r, h) => (head.indexOf(h) >= 0 ? String(r[head.indexOf(h)]).trim() : '');
  return v
    .slice(1)
    .filter((r) => at(r, 'Event'))
    .map((r) => ({ day: at(r, 'Day'), time: at(r, 'Time'), event: at(r, 'Event'), where: at(r, 'Where'), rehearsal: at(r, 'For') === REHEARSAL_ONLY }))
    .filter((e) => withRehearsal || !e.rehearsal);
}

function readAirbnbs() {
  const sh = sheet(AIRBNBS, AIRBNBS_HEADER);
  const v = sh.getDataRange().getDisplayValues();
  const head = (v[0] || []).map((h) => String(h).trim());
  const at = (r, h) => (head.indexOf(h) >= 0 ? String(r[head.indexOf(h)]).trim() : '');
  return v
    .slice(1)
    .filter((r) => at(r, 'Airbnb'))
    .map((r) => ({
      name: clean(at(r, 'Airbnb'), 120),
      nights: clean(at(r, 'Nights'), 80),
      sleeps: clean(at(r, 'Sleeps'), 40),
      link: /^https:\/\//.test(at(r, 'Listing')) ? at(r, 'Listing').slice(0, 500) : '',
      about: clean(at(r, 'About'), 300),
    }))
    .slice(0, 8);
}

/** The Settings tab: the RSVP deadline, practical notes, the contact email, the sender's name and the cards key. */
function readSettings() {
  const sh = sheet(SETTINGS, SETTINGS_HEADER);
  const values = sh.getDataRange().getValues();
  const shown = sh.getDataRange().getDisplayValues();
  const raw = {};
  const text = {};
  for (let i = 1; i < values.length; i++) {
    const k = String(values[i][0]).trim();
    if (!k) continue;
    raw[k] = values[i][1];
    text[k] = String(shown[i][1]).trim();
  }
  let by = raw['RSVP by'];
  if (!(by instanceof Date) && by) by = new Date(by);
  const ok = by instanceof Date && !isNaN(by.getTime());
  const iso = ok ? Utilities.formatDate(by, TZ, 'yyyy-MM-dd') : '';
  const contact = EMAIL_RE.test(text['Questions to'] || '') ? text['Questions to'] : '';
  return {
    deadline: {
      iso: iso,
      text: ok ? Utilities.formatDate(by, TZ, 'MMMM d') : '',
      long: ok ? Utilities.formatDate(by, TZ, 'MMMM d, yyyy') : '',
      open: !ok || Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd') <= iso,
    },
    notes: ['Parking', 'Dress code']
      .map((k) => ({ label: k, text: clean(text[k], 400) }))
      .filter((n) => n.text),
    contact: contact,
    from: clean(text['Emails from'], 60) || 'Ally & Mark',
    cardsKey: String(text['Cards key'] || '').trim(),
  };
}

/** Check and tidy a reply from the page. Named guests keep the names on the Invitations tab. */
function cleanReply(b, p, airbnbNames) {
  const seen = {};
  const guests = [];
  (Array.isArray(b.guests) ? b.guests : []).slice(0, 20).forEach((g) => {
    const slot = Math.floor(Number(g && g.slot));
    if (!(slot >= 1 && slot <= p.seats) || seen[slot]) return;
    const name = slot <= p.guests.length ? p.guests[slot - 1] : clean(g.name, 80);
    if (!name) return; // an open place left empty
    seen[slot] = true;
    const wedding = g.wedding === true;
    const rehearsal = p.rehearsal ? g.rehearsal === true : null;
    const coming = wedding || rehearsal === true;
    guests.push({ slot: slot, name: name, wedding: wedding, rehearsal: rehearsal, dietary: coming ? clean(g.dietary, 200) : '', bed: coming && g.bed === true, car: g.car === true });
  });
  // every named guest gets a row, even one the page didn't send (counted as not coming)
  p.guests.forEach((name, i) => {
    if (!seen[i + 1]) guests.push({ slot: i + 1, name: name, wedding: false, rehearsal: p.rehearsal ? false : null, dietary: '', bed: false, car: false });
  });
  guests.sort((x, y) => x.slot - y.slot);
  const st = b.stay || {};
  const answer = st.answer === 'yes' || st.answer === 'no' ? st.answer : '';
  const pick = (v) => (airbnbNames.indexOf(String(v || '')) >= 0 ? String(v) : '');
  const wantsBed = answer === 'yes' && guests.some((g) => g.bed);
  guests.forEach((g) => {
    if (!wantsBed) g.bed = false;
    if (!g.bed) g.car = null;
  });
  const firstChoice = wantsBed ? pick(st.first) : '';
  let second = wantsBed ? pick(st.second) : '';
  if (second === firstChoice) second = '';
  const anyone = guests.some((g) => g.wedding || g.rehearsal === true);
  return {
    guests: guests,
    stay: { answer: anyone ? (wantsBed ? 'yes' : answer === 'no' ? 'no' : '') : '', first: firstChoice, second: second },
    comments: clean(b.comments, 1000),
  };
}

/** The Airbnb column on Invitations: "2 beds: Garden cottage, then Boulevard house", or "Has a place". */
function stayText(reply) {
  const beds = reply.guests.filter((g) => g.bed).length;
  if (beds) {
    const choices = [reply.stay.first, reply.stay.second].filter(String).join(', then ');
    return beds + (beds === 1 ? ' bed' : ' beds') + (choices ? ': ' + choices : '');
  }
  return reply.stay.answer === 'no' ? 'Has a place' : '';
}

// ---------- writing

/** Write named cells on an invitation's row, checking first that the row still holds that invitation. */
function setCells(f, o) {
  const t = f.t;
  const codeCol = t.col['Code'];
  if (codeCol >= 0 && normCode(t.sh.getRange(f.row, codeCol + 1).getValue()) !== f.party.code) {
    throw guestError('The guest list was just changed. Please try again.');
  }
  Object.keys(o).forEach((h) => {
    if (t.col[h] < 0) throw new Error('The ' + INVITES + ' tab has no "' + h + '" column.');
    t.sh.getRange(f.row, t.col[h] + 1).setValue(cell(o[h]));
  });
}

function log(p, what, details) {
  sheet(LOG, LOG_HEADER).appendRow([new Date(), p.code, p.name, what, clean(details, 2000)].map(cell));
}

// ---------- codes

function normCode(v) {
  return String(v == null ? '' : v)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

function newCode() {
  let s = '';
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  return s;
}

/**
 * Give every invitation with a main guest a code, if it hasn't one. A code never
 * changes once made, so printed cards keep working when you fix a name or sort
 * the tab. (You can also type your own code: letters and numbers.)
 */
function fillCodes(fromRow, toRow) {
  const t = table(INVITES, INVITES_HEADER);
  const cc = t.col['Code'];
  const mc = t.col['Main guest'];
  if (cc < 0 || mc < 0) return 0;
  const used = {};
  t.rows.forEach((r) => {
    const c = normCode(r[cc]);
    if (c) used[c] = true;
  });
  let made = 0;
  t.rows.forEach((r, i) => {
    const row = i + 2;
    if ((fromRow && row < fromRow) || (toRow && row > toRow)) return;
    if (!String(r[mc]).trim() || normCode(r[cc])) return;
    let code = newCode();
    while (used[code]) code = newCode();
    used[code] = true;
    t.sh.getRange(row, cc + 1).setValue(code);
    made++;
  });
  return made;
}

/** Runs by itself whenever someone edits the Sheet: new invitations get their codes straight away. */
function onEdit(e) {
  try {
    const range = e && e.range;
    if (!range || range.getSheet().getName() !== INVITES || range.getLastRow() < 2) return;
    fillCodes(Math.max(2, range.getRow()), range.getLastRow());
  } catch (err) {
    console.warn(err);
  }
}

// ---------- the Wedding menu

/** Run this once from the editor after an update, to approve the script's permissions. */
function authorize() {
  sheet(INVITES, INVITES_HEADER);
  console.log('All set. Emails left today: ' + MailApp.getRemainingDailyQuota());
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Wedding')
    .addItem('Make codes for new invitations', 'menuMakeCodes')
    .addSeparator()
    .addItem('Email RSVP reminders…', 'menuRemind')
    .addItem('Email the schedule to everyone coming…', 'menuScheduleToAll')
    .addSeparator()
    .addItem('Check the RSVP tabs', 'menuCheckTabs')
    .addToUi();
}

function menuMakeCodes() {
  const n = withLock(() => fillCodes());
  SpreadsheetApp.getUi().alert(n ? 'Made ' + n + (n === 1 ? ' code.' : ' codes.') : 'Every invitation already has a code.');
}

/** Remind everyone who saved an email but hasn't replied (skipping anyone reminded in the last three days). */
function menuRemind() {
  const s = readSettings();
  const list = invitationsWhere((p, t, r) => p.email && !t.get(r, 'Replied'));
  sendFromMenu(list, 'Reminded to RSVP', 'an RSVP reminder', (p) => reminderEmail(p, s), s);
}

/** Send the schedule again to every invitation with someone coming (skipping anyone sent it in the last three days). */
function menuScheduleToAll() {
  const s = readSettings();
  const list = invitationsWhere((p, t, r) => p.email && (Number(t.get(r, 'Coming')) > 0 || Number(t.get(r, 'Coming to rehearsal')) > 0));
  const days = { true: readSchedule(true), false: readSchedule(false) };
  sendFromMenu(list, 'Sent the schedule to everyone coming', 'the schedule', (p) => scheduleEmail(p, s, true, days[p.rehearsal]), s);
}

function menuCheckTabs() {
  [
    [INVITES, INVITES_HEADER],
    [REPLIES, REPLIES_HEADER],
    [AIRBNBS, AIRBNBS_HEADER],
    [SCHEDULE, SCHEDULE_HEADER],
    [SETTINGS, SETTINGS_HEADER],
    [LOG, LOG_HEADER],
  ].forEach((x) => sheet(x[0], x[1]));
  const missing = [];
  [[INVITES, INVITES_HEADER], [REPLIES, REPLIES_HEADER]].forEach((x) => {
    const t = table(x[0], x[1]);
    x[1].forEach((h) => {
      if (t.col[h] < 0) missing.push(x[0] + ': ' + h);
    });
  });
  SpreadsheetApp.getUi().alert(missing.length ? 'These columns are missing (check their headers):\n\n' + missing.join('\n') : 'All the RSVP tabs and columns are in place.');
}

function invitationsWhere(test) {
  const t = table(INVITES, INVITES_HEADER);
  return t.rows.map((r) => ({ p: partyOf(t, r), r: r })).filter((x) => x.p.name && x.p.code && test(x.p, t, x.r)).map((x) => x.p);
}

/** Confirm, then email each invitation on the list, within today's email allowance. */
function sendFromMenu(list, logWhat, what, build, s) {
  const ui = SpreadsheetApp.getUi();
  const recent = recentlyLogged(logWhat, 3);
  const todo = list.filter((p) => !recent[p.code]);
  if (!todo.length) {
    ui.alert(list.length ? 'Everyone on the list was sent ' + what + ' in the last three days.' : 'Nobody to send ' + what + ' to yet.');
    return;
  }
  const quota = MailApp.getRemainingDailyQuota();
  const now = todo.slice(0, quota);
  if (!now.length) {
    ui.alert('Google’s daily email allowance is used up. Try again tomorrow.');
    return;
  }
  const later = todo.length - now.length;
  const ask = 'Send ' + what + ' to ' + now.length + (now.length === 1 ? ' invitation' : ' invitations') + '?' + (later ? '\n\nThat’s today’s email allowance. Run this again tomorrow for the other ' + later + '.' : '');
  if (ui.alert(ask, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  let sent = 0;
  now.forEach((p) => {
    if (sendMail(p.email, build(p), s)) {
      sent++;
      log(p, logWhat, p.email);
    }
  });
  ui.alert('Sent ' + sent + (sent === 1 ? ' email.' : ' emails.'));
}

/** Codes with a Log row saying `what` in the last `days` days. */
function recentlyLogged(what, days) {
  const t = table(LOG, LOG_HEADER);
  const since = Date.now() - days * 86400000;
  const out = {};
  t.rows.forEach((r) => {
    const when = t.get(r, 'Time');
    if (t.get(r, 'What') === what && when instanceof Date && when.getTime() > since) out[normCode(t.get(r, 'Code'))] = true;
  });
  return out;
}

// =====================================================================
// Emails, set like the invitation: olive ink on white card, a double rule,
// the names on an engraved ribbon (an image from the site), spaced capitals.
// =====================================================================

const C = { paper: '#faf9f3', page: '#f1efe4', ink: '#757e3c', heading: '#5c6331', text: '#42462a', soft: '#555b30', rule: '#c9ccae' };
// the site's own fonts where the mail app can load them (Apple Mail), Georgia everywhere else
const SERIF = "'EB Garamond', Georgia, 'Times New Roman', serif";
const CAPS = "'Cormorant Garamond', 'EB Garamond', Georgia, 'Times New Roman', serif";
const FONTS =
  '<style>' +
  "@font-face{font-family:'Cormorant Garamond';font-style:normal;font-weight:300 700;src:url(" + SITE + "/email/fonts/cormorant-garamond.woff2) format('woff2')}" +
  "@font-face{font-family:'Cormorant Garamond';font-style:italic;font-weight:300 700;src:url(" + SITE + "/email/fonts/cormorant-garamond-italic.woff2) format('woff2')}" +
  "@font-face{font-family:'EB Garamond';font-style:normal;font-weight:400 800;src:url(" + SITE + "/email/fonts/eb-garamond.woff2) format('woff2')}" +
  '</style>';

/** The party's own link: opens their page straight away. */
function partyLink(p) {
  return SITE + '/rsvp/?k=' + encodeURIComponent(p.code);
}

/** "Penelope" from "Dr. Penelope Hart" (for a friendly first line). */
function firstName(name) {
  const words = String(name || '').split(/\s+/).filter((w) => !/^(mr|mrs|ms|miss|mx|dr|prof|rev|the)\.?$/i.test(w));
  return words[0] || String(name || '').trim();
}

function scheduleEmail(p, s, again, events) {
  events = events || readSchedule(p.rehearsal);
  const lead = again ? ['We can’t wait to see you, ' + firstName(p.name) + '.', 'Here is the day.'] : ['Thank you, ' + firstName(p.name) + '!', 'Here is the day.'];
  const parts = [
    caps('Saturday · April 24 · 2027'),
    italic(lead, 21, '14px 0 22px'),
    scheduleTable(events),
    notesBlock(s.notes),
  ];
  if (!again && s.deadline.text) {
    parts.push(divider());
    parts.push(italic('Kindly reply by ' + s.deadline.text + '.', 18, '0 0 16px'));
    parts.push(button('RSVP', partyLink(p)));
    parts.push(small('Your code is <b style="letter-spacing:2px;font-variant-numeric:lining-nums;color:' + C.heading + ';">' + esc(p.code) + '</b>', '14px 0 0'));
  } else {
    parts.push(divider());
    parts.push(button('Your invitation', partyLink(p)));
  }
  return {
    subject: again ? 'See you on April 24' : 'The schedule for Ally & Mark’s wedding',
    html: frame('Saturday, April 24, 2027, at the State Botanical Garden of Georgia in Athens.', parts.join('')),
    text: [lead.join(' '), '', 'SATURDAY, APRIL 24, 2027', '']
      .concat(events.map((e) => [e.day && e.rehearsal ? e.day : '', e.time, e.event, e.where].filter(String).join('  ·  ')))
      .concat([''], s.notes.map((n) => n.label + ': ' + n.text))
      .concat(['', (!again && s.deadline.text ? 'Kindly reply by ' + s.deadline.text + ': ' : 'Your invitation: ') + partyLink(p), 'Your code: ' + p.code])
      .join('\n'),
  };
}

function replyEmail(p, reply, s) {
  const names = (f) => reply.guests.filter(f).map((g) => g.name);
  const wedding = names((g) => g.wedding);
  const rehearsal = names((g) => g.rehearsal === true);
  const away = names((g) => !g.wedding && g.rehearsal !== true);
  const anyone = wedding.length + rehearsal.length > 0;
  const lead = anyone ? ['Thank you, ' + firstName(p.name) + '!', 'We have your reply.'] : ['Thank you for letting us know, ' + firstName(p.name) + '.', 'We’ll miss you.'];
  const rows = [];
  if (wedding.length) rows.push(['The wedding', wedding.join('<br>')]);
  if (p.rehearsal && rehearsal.length) rows.push(['Rehearsal dinner', rehearsal.join('<br>')]);
  if (away.length && anyone) rows.push(['Can’t make it', away.join('<br>')]);
  const diet = reply.guests.filter((g) => g.dietary).map((g) => esc(g.name) + ': ' + esc(g.dietary));
  if (diet.length) rows.push(['Dietary needs', diet.join('<br>')]);
  const beds = reply.guests.filter((g) => g.bed);
  if (beds.length) {
    const picks = [reply.stay.first, reply.stay.second].filter(String).map(esc).join(', then ');
    rows.push(['Airbnb', beds.length + (beds.length === 1 ? ' bed' : ' beds') + (picks ? ': ' + picks : '') + '<br><i>We’ll be in touch about who stays where.</i>']);
  }
  if (reply.comments) rows.push(['Your note', esc(reply.comments).replace(/\n/g, '<br>')]);
  const parts = [caps('Saturday · April 24 · 2027'), italic(lead, 21, '14px 0 22px'), detailTable(rows, true)];
  parts.push(divider());
  parts.push(italic(s.deadline.text && s.deadline.open ? ['Need to change something?', 'You can until ' + s.deadline.text + '.'] : ['Need to change something?', 'Write to us.'], 18, '0 0 16px'));
  parts.push(button('Your reply', partyLink(p)));
  return {
    subject: 'Your RSVP for Ally & Mark’s wedding',
    html: frame(anyone ? 'We have your reply. See you on April 24!' : 'We have your reply.', parts.join('')),
    text: [lead.join(' '), '']
      .concat(wedding.length ? ['The wedding: ' + wedding.join(', ')] : [])
      .concat(p.rehearsal && rehearsal.length ? ['Rehearsal dinner: ' + rehearsal.join(', ')] : [])
      .concat(away.length && anyone ? ['Can’t make it: ' + away.join(', ')] : [])
      .concat(reply.guests.filter((g) => g.dietary).map((g) => 'Dietary needs, ' + g.name + ': ' + g.dietary))
      .concat(beds.length ? ['Airbnb: ' + beds.length + (beds.length === 1 ? ' bed' : ' beds') + ([reply.stay.first, reply.stay.second].filter(String).length ? ': ' + [reply.stay.first, reply.stay.second].filter(String).join(', then ') : '')] : [])
      .concat(['', 'Your reply: ' + partyLink(p)])
      .join('\n'),
  };
}

function reminderEmail(p, s) {
  const by = s.deadline.text ? ' by ' + s.deadline.text : '';
  const lead = ['Hello, ' + firstName(p.name) + '.', 'A gentle reminder to reply'].concat(by ? [by.trim() + '.'] : []);
  if (!by) lead[1] += '.';
  const parts = [caps('Saturday · April 24 · 2027'), italic(lead, 21, '14px 0 4px'), divider(), button('RSVP', partyLink(p)), small('Your code is <b style="letter-spacing:2px;font-variant-numeric:lining-nums;color:' + C.heading + ';">' + esc(p.code) + '</b>', '14px 0 0')];
  return {
    subject: 'Kindly reply' + by,
    html: frame('A reminder to RSVP for Ally & Mark’s wedding' + by + '.', parts.join('')),
    text: [lead.join(' '), '', 'RSVP: ' + partyLink(p), 'Your code: ' + p.code].join('\n'),
  };
}

// ---------- email building blocks (tables and inline styles, for every mail app)

function frame(preheader, inner) {
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>Ally &amp; Mark</title>' + FONTS + '</head>' +
    '<body style="margin:0;padding:0;background:' + C.page + ';-webkit-text-size-adjust:100%;">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;">' + esc(preheader) + '</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + C.page + ';"><tr><td align="center" style="padding:28px 14px 36px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:' + C.paper + ';border:1px solid ' + C.ink + ';"><tr><td style="padding:5px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ' + C.rule + ';"><tr><td align="center" style="padding:30px 26px 34px;font-family:' + SERIF + ';color:' + C.text + ';">' +
    '<img src="' + HEADER_IMAGE + '" width="460" alt="Ally &amp; Mark" style="display:block;width:100%;max-width:460px;height:auto;border:0;margin:-6px auto 8px;">' +
    inner +
    '</td></tr></table></td></tr></table>' +
    '<p style="margin:18px 0 0;font-family:' + CAPS + ';font-weight:500;font-size:12px;letter-spacing:3px;text-transform:uppercase;color:' + C.soft + ';">' +
    '<a href="' + SITE + '/" style="color:' + C.soft + ';text-decoration:none;">markandally.us</a></p>' +
    '</td></tr></table></body></html>'
  );
}

function caps(t) {
  return '<p style="margin:0;font-family:' + CAPS + ';font-weight:500;font-size:13px;line-height:1.5;letter-spacing:3.5px;text-transform:uppercase;font-variant-numeric:lining-nums;color:' + C.heading + ';">' + esc(t) + '</p>';
}

/** An italic line; given several, each starts a new line (so a short last word never sits alone). */
function italic(t, size, margin) {
  const html = [].concat(t).map(esc).join('<br>');
  return '<p style="margin:' + margin + ';font-family:' + CAPS + ';font-style:italic;font-weight:500;font-size:' + size + 'px;line-height:1.4;color:' + C.soft + ';">' + html + '</p>';
}

function small(html, margin) {
  return '<p style="margin:' + margin + ';font-family:' + SERIF + ';font-size:15px;line-height:1.5;color:' + C.soft + ';">' + html + '</p>';
}

function divider() {
  return '<img src="' + DIVIDER_IMAGE + '" width="150" alt="" style="display:block;width:150px;max-width:60%;height:auto;border:0;margin:22px auto 16px;">';
}

/** A double-ruled button, like the site's. */
function button(label, href) {
  return (
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;"><tr><td style="border:1px solid ' + C.ink + ';padding:3px;">' +
    '<a href="' + esc(href) + '" style="display:block;border:1px solid ' + C.rule + ';padding:12px 30px 13px;font-family:' + CAPS + ';font-weight:500;font-size:14px;letter-spacing:4px;text-transform:uppercase;color:' + C.heading + ';text-decoration:none;">' + esc(label) + '</a>' +
    '</td></tr></table>'
  );
}

/** The events, an hour to a line, with a fine rule between them. */
function scheduleTable(events) {
  if (!events.length) return '';
  let html = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:440px;margin:0 auto;border-top:1px solid ' + C.rule + ';">';
  let day = '';
  events.forEach((e) => {
    // a rehearsal-dinner row (on another day) carries its day as a small heading
    if (e.day && e.day !== day && (e.rehearsal || day)) {
      html += '<tr><td colspan="2" style="padding:14px 0 2px;font-family:' + CAPS + ';font-weight:500;font-size:11px;letter-spacing:3px;text-transform:uppercase;font-variant-numeric:lining-nums;color:' + C.soft + ';text-align:left;">' + esc(e.day) + '</td></tr>';
    }
    day = e.day;
    const where = e.where ? '<span style="display:block;margin-top:2px;font-family:' + SERIF + ';font-style:normal;font-weight:400;font-size:15px;line-height:1.5;color:' + C.text + ';">' + esc(e.where) + '</span>' : '';
    html +=
      '<tr>' +
      '<td valign="top" width="92" style="padding:13px 10px 13px 0;border-bottom:1px solid ' + C.rule + ';font-family:' + CAPS + ';font-weight:500;font-size:13px;line-height:1.9;letter-spacing:2px;text-transform:uppercase;font-variant-numeric:lining-nums;color:' + C.heading + ';white-space:nowrap;text-align:left;">' + esc(e.time || ' ') + '</td>' +
      '<td valign="top" style="padding:12px 0 12px;border-bottom:1px solid ' + C.rule + ';font-family:' + CAPS + ';font-style:italic;font-weight:500;font-size:20px;line-height:1.4;color:' + C.text + ';text-align:left;">' + esc(e.event) + where + '</td>' +
      '</tr>';
  });
  return html + '</table>';
}

/** Parking and the like, under the schedule. */
function notesBlock(notes) {
  if (!notes.length) return '';
  return '<div style="height:18px;line-height:18px;font-size:0;">&nbsp;</div>' + detailTable(notes.map((n) => [n.label, esc(n.text)]), false);
}

/** Each label in small capitals above its words (fits any screen). `html` cells are already escaped. */
function detailTable(rows, ruled) {
  if (!rows.length) return '';
  let html = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:440px;margin:0 auto;' + (ruled ? 'border-top:1px solid ' + C.rule + ';' : '') + '">';
  rows.forEach((r) => {
    html +=
      '<tr><td style="padding:' + (ruled ? '13px 0 12px' : '7px 0') + ';' + (ruled ? 'border-bottom:1px solid ' + C.rule + ';' : '') + 'text-align:left;">' +
      '<p style="margin:0 0 3px;font-family:' + CAPS + ';font-weight:500;font-size:11px;line-height:1.5;letter-spacing:2.5px;text-transform:uppercase;color:' + C.heading + ';">' + esc(r[0]) + '</p>' +
      '<p style="margin:0;font-family:' + SERIF + ';font-size:16px;line-height:1.55;color:' + C.text + ';">' + r[1] + '</p>' +
      '</td></tr>';
  });
  return html + '</table>';
}

/** Send one email from you, named "Ally & Mark" (Settings), with replies going to the Settings' contact email. */
function sendMail(to, mail, s) {
  if (!to || !EMAIL_RE.test(to)) return false;
  try {
    if (MailApp.getRemainingDailyQuota() < 1) {
      console.warn('The daily email allowance is used up.');
      return false;
    }
    const msg = { to: to, subject: mail.subject, htmlBody: mail.html, body: mail.text, name: s.from };
    if (s.contact) msg.replyTo = s.contact;
    MailApp.sendEmail(msg);
    return true;
  } catch (err) {
    console.error(err);
    return false;
  }
}

function esc(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ---------- limits
/** At most MAX_PER_MINUTE requests a minute, from everyone together. */
function throttle() {
  const cache = CacheService.getScriptCache();
  const key = 'requests-' + Math.floor(Date.now() / 60000);
  withLock(() => {
    const n = Number(cache.get(key) || 0) + 1;
    cache.put(key, String(n), 120);
    if (n > MAX_PER_MINUTE) throw guestError('Lots of people are sending things right now. Please try again in a minute.');
  });
}

/** Wrong codes are counted, so nobody can guess their way through the guest list. */
function countMiss() {
  const cache = CacheService.getScriptCache();
  const key = 'misses-' + Math.floor(Date.now() / 60000);
  cache.put(key, String(Number(cache.get(key) || 0) + 1), 120);
}
function tooManyMisses() {
  return Number(CacheService.getScriptCache().get('misses-' + Math.floor(Date.now() / 60000)) || 0) >= MAX_MISSES_PER_MINUTE;
}

/** Keep a running total of photo storage and stop at MAX_TOTAL. */
function reserveSpace(n) {
  withLock(() => {
    const props = PropertiesService.getScriptProperties();
    const used = Number(props.getProperty('PHOTO_BYTES') || 0);
    if (used + n > MAX_TOTAL) throw guestError('Photo uploads are full for now. Thank you!');
    props.setProperty('PHOTO_BYTES', String(used + n));
  });
}

/** The real type of an image, from its first bytes (not from what the sender claims). */
function imageType(bytes) {
  const b = (i) => (i < bytes.length ? bytes[i] & 0xff : -1);
  const ascii = (from, text) => text.split('').every((c, i) => b(from + i) === c.charCodeAt(0));
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg';
  if (b(0) === 0x89 && ascii(1, 'PNG')) return 'image/png';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'image/webp';
  if (ascii(0, 'GIF8')) return 'image/gif';
  if (ascii(4, 'ftyp') && ['heic', 'heix', 'heif', 'mif1', 'msf1'].some((t) => ascii(8, t))) return 'image/heic';
  return '';
}

// ---------- helpers
/**
 * The private folder for guests' photos, made by this script on the first
 * upload (with drive.file, the script can only use folders it made itself).
 */
function photoFolderId() {
  const props = PropertiesService.getScriptProperties();
  const known = props.getProperty('PHOTO_FOLDER_ID');
  if (known) return known;
  return withLock(() => {
    let id = props.getProperty('PHOTO_FOLDER_ID');
    if (!id) {
      id = Drive.Files.create({ name: PHOTO_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }).id;
      props.setProperty('PHOTO_FOLDER_ID', id);
    }
    return id;
  });
}
function sheet(name, header) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(header);
    sh.setFrozenRows(1);
  }
  return sh;
}
function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}
/** An error whose message is safe and useful to show the guest. */
function guestError(message) {
  const err = new Error(message);
  err.forGuest = true;
  return err;
}
function clean(v, max) {
  if (v instanceof Date) v = Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm');
  return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}
function isTrue(v) {
  return v === true || /^(true|yes|y|x|✓|✔|1)$/i.test(String(v == null ? '' : v).trim());
}
/** Stop guest text from being read as a spreadsheet formula. */
function cell(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
