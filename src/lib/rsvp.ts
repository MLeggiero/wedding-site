// The RSVP page's side of apps-script/Code.gs: what a lookup returns, what a
// reply sends, and the calls themselves. Apps Script answers a plain GET, and a
// text/plain POST without a CORS preflight.

export interface Party {
  code: string;
  /** the main guest */
  name: string;
  /** the main guest first, then the others named on the invitation */
  guests: string[];
  /** places on the invitation; more than guests.length leaves open places to name */
  seats: number;
  rehearsal: boolean;
  email: string;
  replied: string;
}

export interface GuestReply {
  /** place on the invitation, from 1 */
  slot: number;
  name: string;
  wedding: boolean;
  rehearsal: boolean;
  dietary: string;
  bed: boolean;
  car: boolean;
}

export interface Stay {
  /** 'yes': they'd like a spot in one of the Airbnbs; 'no': they don't need one; '': not answered */
  answer: 'yes' | 'no' | '';
  first: string;
  second: string;
}

export interface Reply {
  guests: GuestReply[];
  stay: Stay;
  comments: string;
  replied?: string;
}

export interface DayEvent {
  day: string;
  time: string;
  event: string;
  where: string;
  rehearsal: boolean;
}

export interface Airbnb {
  name: string;
  nights: string;
  sleeps: string;
  link: string;
  about: string;
}

export interface Deadline {
  iso: string;
  /** "March 27" */
  text: string;
  /** "March 27, 2027" */
  long: string;
  open: boolean;
}

export interface Lookup {
  party: Party;
  reply: Reply | null;
  schedule: DayEvent[];
  notes: { label: string; text: string }[];
  airbnbs: Airbnb[];
  deadline: Deadline;
  contact: string;
}

export interface Card {
  code: string;
  name: string;
  guests: string[];
  seats: number;
  rehearsal: boolean;
}

/** An error to show the guest as it is. */
export class RsvpError extends Error {
  constructor(
    message: string,
    readonly notFound = false,
  ) {
    super(message);
  }
}

const OFFLINE = 'We couldn’t reach the RSVP book just now. Please try again in a moment.';

async function read<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!data) throw new RsvpError(OFFLINE);
  if (!data.ok) throw new RsvpError(data.error || 'Something went wrong. Please try again.', Boolean(data.notFound));
  return data as T;
}

async function get<T>(endpoint: string, params: Record<string, string>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${endpoint}?${new URLSearchParams(params)}`);
  } catch {
    throw new RsvpError(OFFLINE);
  }
  return read<T>(res);
}

async function post<T>(endpoint: string, body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  } catch {
    throw new RsvpError(OFFLINE);
  }
  return read<T>(res);
}

/** "k7m-3qp " → "K7M3QP" */
export const normCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

export async function lookup(endpoint: string, code: string): Promise<Lookup> {
  const data = await get<Lookup & { ok: true }>(endpoint, { rsvp: code });
  // an older script answers anything with { ok: true } and no party
  if (!data.party) throw new RsvpError(OFFLINE);
  return data;
}

export const saveEmail = (endpoint: string, code: string, email: string, hp: string) =>
  post<{ email: string; sent: boolean }>(endpoint, { action: 'rsvp-email', code, email, hp });

export const sendReply = (endpoint: string, code: string, reply: Reply, hp: string) =>
  post<{ ok: true }>(endpoint, { action: 'rsvp', code, ...reply, hp });

export const cards = (endpoint: string, key: string) => get<{ cards: Card[]; deadline: Deadline }>(endpoint, { cards: key });

/** "two", for "a party of two" */
export function spell(n: number): string {
  return ['no one', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
}

/** The guest's own link, as printed: markandally.us/rsvp/K7M3QP */
export const prettyLink = (origin: string, code: string) => `${origin.replace(/^https?:\/\//, '')}/rsvp/${code}`;
/** The link a QR code carries (no redirect on the way) */
export const scanLink = (origin: string, code: string) => `${origin}/rsvp/?k=${code}`;
