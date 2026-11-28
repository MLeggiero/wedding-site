// The reply-card page: fetch every invitation with the cards key (or use the
// samples with ?demo), draw a card for each, and offer printing and downloads.
import { cards as fetchCards, spell, prettyLink, scanLink, RsvpError, type Card, type Deadline } from '../../lib/rsvp';
import { qrArt, qrSvg } from '../../lib/qr-art';

const KEY = 'rsvp-cards-key';
const SAMPLES: Card[] = [
  { code: 'RTHRN4', name: 'Rosalind Thorne', guests: ['Rosalind Thorne', 'Theo Thorne'], seats: 2, rehearsal: true },
  { code: 'JWFLD7', name: 'June Whitfield', guests: ['June Whitfield'], seats: 2, rehearsal: false },
  { code: 'HPRTT9', name: 'Hollis Pratt', guests: ['Hollis Pratt', 'Mabel Pratt', 'Otis', 'Wren Pratt'], seats: 4, rehearsal: false },
  { code: 'CBLLW3', name: 'Clara Bellweather', guests: ['Clara Bellweather'], seats: 1, rehearsal: false },
  { code: 'KMXQPT', name: 'Bartholomew Fitzwilliam-Hughes', guests: ['Bartholomew Fitzwilliam-Hughes'], seats: 2, rehearsal: false },
];

export function startCards() {
  const found = document.querySelector<HTMLElement>('[data-cards]');
  if (!found) return;
  const root: HTMLElement = found;
  const endpoint = root.dataset.endpoint ?? '';
  const origin = root.dataset.origin ?? 'https://markandally.us';
  const win = JSON.parse(root.dataset.window ?? '{}') as { cx: number; cy: number; rx: number; ry: number; w: number; h: number };
  const q = <T extends HTMLElement = HTMLElement>(sel: string, el: ParentNode = root) => el.querySelector<T>(sel)!;
  const form = q<HTMLFormElement>('[data-key-form]');
  const error = q('[data-key-error]');
  const bar = q('[data-bar]');
  const sheets = q('[data-sheets]');
  const tpl = document.getElementById('tpl-card') as HTMLTemplateElement;
  let list: Card[] = [];

  const store = {
    get: () => {
      try {
        return localStorage.getItem(KEY) ?? '';
      } catch {
        return '';
      }
    },
    set: (v: string) => {
      try {
        localStorage.setItem(KEY, v);
      } catch {}
    },
    forget: () => {
      try {
        localStorage.removeItem(KEY);
      } catch {}
    },
  };

  /** One card: the name, the party, the code in its oval and the link. */
  function card(c: Card, by: string): HTMLElement {
    const el = tpl.content.firstElementChild!.cloneNode(true) as HTMLElement;
    q('.card__by', el).textContent = by;
    q('.card__name', el).textContent = c.name;
    q('.card__party', el).textContent = c.seats > 1 ? `A party of ${spell(c.seats)}` : 'One guest';
    const link = q('.card__link', el);
    const pretty = prettyLink(origin, '');
    link.append(pretty);
    const b = document.createElement('b');
    b.textContent = c.code;
    link.append(b);
    // the QR code, as large as the oval allows with a clear margin round it
    const art = qrArt(scanLink(origin, c.code));
    const svg = el.querySelector('svg')!;
    const margin = 2.2; // modules between the code's corners and the oval
    const u = 1 / Math.sqrt((art.n / 2 + margin) ** 2 * (1 / win.rx ** 2 + 1 / win.ry ** 2));
    const side = art.n * u;
    svg.setAttribute('viewBox', `0 0 ${art.n} ${art.n}`);
    svg.setAttribute('aria-label', `QR code for ${c.name}’s RSVP page`);
    Object.assign(svg.style, {
      left: `${((win.cx - side / 2) / win.w) * 100}%`,
      top: `${((win.cy - side / 2) / win.h) * 100}%`,
      width: `${(side / win.w) * 100}%`,
      height: `${(side / win.h) * 100}%`,
    });
    svg.querySelector('path')!.setAttribute('d', art.d);
    const file = `reply-card-${c.code}`;
    q('[data-svg]', el).addEventListener('click', () => download(`${file}.svg`, new Blob([qrSvg(art)], { type: 'image/svg+xml' })));
    q('[data-png]', el).addEventListener('click', async () => download(`${file}.png`, await png(qrSvg(art), 1200)));
    q('[data-svg]', el).setAttribute('aria-label', `QR code for ${c.name} as SVG`);
    q('[data-png]', el).setAttribute('aria-label', `QR code for ${c.name} as PNG`);
    return el;
  }

  /** Shrink a long name until it fits the card. */
  function fit(el: HTMLElement) {
    const name = q('.card__name', el);
    let size = 30;
    while (name.scrollWidth > name.clientWidth + 1 && size > 16) {
      size -= 1;
      name.style.fontSize = `${size}pt`;
    }
  }

  function render(cards: Card[], deadline: Deadline | null) {
    list = cards;
    const by = deadline?.text ? `kindly reply by ${deadline.text}` : 'kindly reply';
    sheets.replaceChildren();
    for (let i = 0; i < cards.length; i += 4) {
      const sheet = document.createElement('div');
      sheet.className = 'sheet';
      for (const c of cards.slice(i, i + 4)) sheet.append(card(c, by));
      sheets.append(sheet);
    }
    for (const el of sheets.querySelectorAll<HTMLElement>('.card')) fit(el);
    const pages = Math.ceil(cards.length / 4);
    q('[data-count]').textContent = `${cards.length} ${cards.length === 1 ? 'card' : 'cards'} · ${pages} ${pages === 1 ? 'sheet' : 'sheets'}`;
    bar.hidden = false;
    form.hidden = true;
  }

  async function open(key: string) {
    error.hidden = true;
    const button = form.querySelector('button')!;
    button.disabled = true;
    try {
      const res = await fetchCards(endpoint, key);
      store.set(key);
      render(res.cards, res.deadline);
    } catch (e) {
      error.textContent = (e as RsvpError).message;
      error.hidden = false;
    } finally {
      button.disabled = false;
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = (new FormData(form).get('key') as string).trim();
    if (key) open(key);
  });
  q('[data-print]').addEventListener('click', () => window.print());
  q('[data-forget]').addEventListener('click', () => {
    store.forget();
    location.reload();
  });
  q('[data-csv]').addEventListener('click', () => {
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [['Code', 'Main guest', 'Party size', 'Link', 'QR link']].concat(
      list.map((c) => [c.code, c.name, String(c.seats), `https://${prettyLink(origin, c.code)}`, scanLink(origin, c.code)]),
    );
    download('reply-card-links.csv', new Blob([rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  });

  if (new URLSearchParams(location.search).has('demo')) render(SAMPLES, { iso: '2027-03-27', text: 'March 27', long: 'March 27, 2027', open: true });
  else if (store.get()) open(store.get());
}

function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** The SVG drawn to a square PNG. */
function png(svg: string, size: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d')!.drawImage(img, 0, 0, size, size);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG failed'))), 'image/png');
    };
    img.onerror = () => reject(new Error('PNG failed'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}
