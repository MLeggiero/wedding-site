#!/usr/bin/env node
// A stand-in for Google, to try the RSVP pages without the real Sheet.
// It runs apps-script/Code.gs as it is, against an in-memory Sheet with made-up
// guests, and keeps the emails it would send as HTML files.
//
//   npm run rsvp:mock                      → http://localhost:8787/exec
//   PUBLIC_GUEST_ENDPOINT=http://localhost:8787/exec npm run dev
//
// Then open http://localhost:4321/rsvp/?k=RTHRN4 (or any code below). Emails
// land in .rsvp-mock/mail/. Nothing here talks to Google.

import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = fileURLToPath(new URL('.', import.meta.url));
const CODE_GS = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');

/** Made-up guests (never real ones: this file is public). */
export const SAMPLE = {
  Invitations: [
    ['Code', 'Main guest', 'Others in the party', 'Invited', 'Rehearsal dinner', 'Notes', 'Link', 'Status', 'Email', 'Email saved', 'Replied', 'Coming', 'Coming to rehearsal', 'Airbnb', 'Comments'],
    ['RTHRN4', 'Rosalind Thorne', 'Theo Thorne', 2, true, '', '', '', '', '', '', '', '', '', ''],
    ['JWFLD7', 'June Whitfield', '', 2, false, 'plus-one', '', '', '', '', '', '', '', '', ''],
    ['HPRTT9', 'Hollis Pratt', 'Mabel Pratt, Otis and Wren Pratt', 4, false, '', '', '', '', '', '', '', '', '', ''],
    ['', 'Clara Bellweather', '', 1, false, '', '', '', '', '', '', '', '', '', ''],
  ],
  Replies: [['Main guest', 'Guest', 'Wedding', 'Rehearsal dinner', 'Dietary needs', 'Airbnb bed', 'First choice', 'Second choice', 'Has a car', 'Replied', 'Code', 'Guest no.']],
  Airbnbs: [
    ['Airbnb', 'Nights', 'Sleeps', 'Listing', 'About'],
    ['The Boulevard house', 'Friday and Saturday', '8', 'https://www.airbnb.com/rooms/1', 'Four bedrooms in Boulevard, ten minutes from the garden.'],
    ['Five Points cottage', 'Saturday', '4', 'https://www.airbnb.com/rooms/2', 'Two bedrooms, a walk from Five Points.'],
    ['Normaltown bungalow', 'Saturday', '6', '', 'Three bedrooms near Normaltown.'],
  ],
  Schedule: [
    ['Day', 'Time', 'Event', 'Where', 'For'],
    ['Friday, April 23', '7:00 PM', 'Rehearsal dinner', 'Details to follow', 'Rehearsal dinner guests'],
    ['Saturday, April 24', '5:30 PM', 'Ceremony', 'The State Botanical Garden of Georgia, 2450 S. Milledge Avenue, Athens', 'Everyone'],
    ['Saturday, April 24', '6:00 PM', 'Cocktail hour', '', 'Everyone'],
    ['Saturday, April 24', '7:00 PM', 'Reception', '', 'Everyone'],
    ['Saturday, April 24', '10:30 PM', 'Send-off', '', 'Everyone'],
  ],
  Settings: [
    ['Setting', 'Value', 'What it does'],
    ['RSVP by', new Date('2027-03-27T00:00:00-04:00'), ''],
    ['Parking', 'Free parking at the garden. An elevator runs from the lot up to the entry plaza.', ''],
    ['Dress code', '', ''],
    ['Questions to', 'hello@example.com', ''],
    ['Emails from', 'Ally & Mark', ''],
    ['Cards key', 'try-the-cards', ''],
  ],
  Log: [['Time', 'Code', 'Main guest', 'What', 'Details']],
};

// ---------------------------------------------------------------- the fake Google services

function fmtDate(d, tz, pattern) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', weekday: 'long', hour12: false,
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  const month = new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'long' }).format(d);
  const H = Number(parts.hour) % 24;
  const pad = (n) => String(n).padStart(2, '0');
  const map = {
    yyyy: parts.year, MMMM: month, MM: pad(parts.month), M: String(Number(parts.month)), dd: pad(parts.day), d: String(Number(parts.day)),
    HH: pad(H), H: String(H), hh: pad(H % 12 || 12), h: String(H % 12 || 12), mm: parts.minute, ss: parts.second, a: H < 12 ? 'AM' : 'PM', EEEE: parts.weekday,
  };
  return pattern.replace(/yyyy|MMMM|MM|M|dd|d|HH|H|hh|h|mm|ss|a|EEEE/g, (t) => map[t]);
}

const isDate = (v) => Object.prototype.toString.call(v) === '[object Date]';
const display = (v) => (isDate(v) ? fmtDate(v, 'America/New_York', 'M/d/yyyy') : v === true ? 'TRUE' : v === false ? 'FALSE' : String(v ?? ''));

class Sheet {
  constructor(name, rows, maxRows = 1000) {
    this.name = name;
    this.rows = rows.map((r) => [...r]);
    this.maxRows = Math.max(maxRows, this.rows.length);
  }
  getName() { return this.name; }
  width() { return Math.max(1, ...this.rows.map((r) => r.length)); }
  getLastRow() {
    for (let i = this.rows.length - 1; i >= 0; i--) if (this.rows[i].some((v) => v !== '' && v != null)) return i + 1;
    return 0;
  }
  getLastColumn() { return this.width(); }
  getMaxRows() { return this.maxRows; }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), this.width()); }
  getRange(row, col, nr = 1, nc = 1) {
    if (row < 1 || col < 1 || row + nr - 1 > this.maxRows) throw new Error(`Range ${row},${col} (${nr}x${nc}) is outside the sheet's ${this.maxRows} rows`);
    return new Range(this, row, col, nr, nc);
  }
  cell(r, c) { return this.rows[r - 1]?.[c - 1] ?? ''; }
  set(r, c, v) {
    while (this.rows.length < r) this.rows.push([]);
    const row = this.rows[r - 1];
    while (row.length < c) row.push('');
    row[c - 1] = v;
  }
  appendRow(values) {
    const r = this.getLastRow() + 1;
    if (r > this.maxRows) this.maxRows = r;
    values.forEach((v, i) => this.set(r, i + 1, v));
    return this;
  }
  deleteRows(start, n) {
    if (this.maxRows - n <= 1) throw new Error('Sorry, it is not possible to delete all non-frozen rows.');
    this.rows.splice(start - 1, n);
    this.maxRows -= n;
  }
  insertRowsAfter(after, n) { this.maxRows += n; }
  setFrozenRows() {}
}

class Range {
  constructor(sh, row, col, nr, nc) { Object.assign(this, { sh, row, col, nr, nc }); }
  getSheet() { return this.sh; }
  getRow() { return this.row; }
  getLastRow() { return this.row + this.nr - 1; }
  getValues() {
    return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.sh.cell(this.row + i, this.col + j)));
  }
  getDisplayValues() { return this.getValues().map((r) => r.map(display)); }
  getValue() { return this.sh.cell(this.row, this.col); }
  setValue(v) { this.sh.set(this.row, this.col, v); return this; }
  setValues(rows) {
    if (rows.length !== this.nr || rows.some((r) => r.length !== this.nc)) throw new Error('The data does not match the range size');
    rows.forEach((r, i) => r.forEach((v, j) => this.sh.set(this.row + i, this.col + j, v)));
    return this;
  }
}

/** A fresh copy of Code.gs with its own Sheet, inbox and clock. */
export function createBackend({ seed = SAMPLE, mailDir = null, quota = 100 } = {}) {
  const sheets = new Map(Object.entries(seed).map(([name, rows]) => [name, new Sheet(name, rows)]));
  const mail = [];
  const cache = new Map();
  const props = new Map();
  const alerts = [];
  let remaining = quota;
  const ss = {
    getSheetByName: (n) => sheets.get(n) ?? null,
    insertSheet: (n) => {
      const sh = new Sheet(n, []);
      sheets.set(n, sh);
      return sh;
    },
  };
  const ui = {
    ButtonSet: { YES_NO: 'YES_NO' },
    Button: { YES: 'YES', NO: 'NO' },
    alert: (msg) => {
      alerts.push(msg);
      return 'YES';
    },
    createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }),
  };
  const context = vm.createContext({
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, getUi: () => ui },
    MailApp: {
      getRemainingDailyQuota: () => remaining,
      sendEmail: (m) => {
        if (remaining < 1) throw new Error('Service invoked too many times for one day: email.');
        remaining--;
        mail.push(m);
        if (mailDir) {
          mkdirSync(mailDir, { recursive: true });
          const file = `${mailDir}/${String(mail.length).padStart(2, '0')}-${m.subject.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.html`;
          writeFileSync(file, m.htmlBody);
          console.log(`  mail → ${m.to}: ${m.subject}  (${file})`);
        }
      },
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => {
          const e = cache.get(k);
          return e && e.until > Date.now() ? e.v : null;
        },
        put: (k, v, s) => cache.set(k, { v, until: Date.now() + s * 1000 }),
      }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (s) => ({ content: s, setMimeType() { return this; } }),
    },
    Utilities: { formatDate: fmtDate },
  });
  vm.runInContext(CODE_GS, context, { filename: 'Code.gs' });
  const call = (fn, ...args) => context[fn](...args);
  return {
    sheets,
    mail,
    alerts,
    context,
    call,
    setQuota: (n) => (remaining = n),
    get: (params) => JSON.parse(call('doGet', { parameter: params }).content),
    post: (body) => JSON.parse(call('doPost', { postData: { contents: JSON.stringify(body) } }).content),
    tab: (name) => sheets.get(name).rows,
    clearCache: () => cache.clear(),
  };
}

// ---------------------------------------------------------------- run as a server

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 8787);
  const delay = Number(process.env.DELAY || 400); // Apps Script takes a moment; so does this
  const fresh = () => createBackend({ mailDir: `${here}../.rsvp-mock/mail` });
  let be = fresh();
  createServer((req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    const send = (o) => {
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify(o));
      }, delay);
    };
    if (url.pathname === '/state') return send(Object.fromEntries([...be.sheets].map(([n, s]) => [n, s.rows])));
    if (url.pathname === '/reset') {
      be = fresh();
      return send({ ok: true });
    }
    if (req.method === 'GET') {
      console.log(`GET ${url.search}`);
      return send(be.get(Object.fromEntries(url.searchParams)));
    }
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      let parsed = {};
      try {
        parsed = JSON.parse(body);
      } catch {}
      console.log(`POST ${parsed.action}`);
      send(JSON.parse(be.call('doPost', { postData: { contents: body } }).content));
    });
  }).listen(port, () => {
    console.log(`RSVP stand-in on http://localhost:${port}/exec`);
    console.log('Codes: RTHRN4 (two, with the rehearsal dinner), JWFLD7 (one and a plus-one), HPRTT9 (four)');
    console.log('Cards key: try-the-cards');
  });
}
