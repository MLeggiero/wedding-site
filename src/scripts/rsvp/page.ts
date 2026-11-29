// The RSVP page: find the invitation by its code, save an email (that opens the
// rest), show the schedule, then take the reply and show what was sent.
import { lookup, saveEmail, sendReply, normCode, spell, RsvpError, type Lookup, type Reply, type GuestReply, type DayEvent } from '../../lib/rsvp';

const KEY = 'rsvp-code';
const remembered = {
  get(): string {
    try {
      return localStorage.getItem(KEY) ?? '';
    } catch {
      return '';
    }
  },
  set(code: string) {
    try {
      localStorage.setItem(KEY, code);
    } catch {}
  },
  forget() {
    try {
      localStorage.removeItem(KEY);
    } catch {}
  },
};

/** One place on the invitation: a named guest, or an open place the party names (a plus-one). */
interface Place {
  slot: number;
  named: string;
  wedding: HTMLInputElement;
  rehearsal?: HTMLInputElement;
  rehearsalName?: HTMLElement;
  openName?: HTMLInputElement;
  diet: HTMLElement;
  dietName: HTMLElement;
  dietInput: HTMLInputElement;
  bedRow: HTMLElement;
  bedName: HTMLElement;
  bed: HTMLInputElement;
  car: HTMLInputElement;
}

export function start() {
  const found = document.querySelector<HTMLElement>('[data-rsvp]');
  if (!found) return;
  const root: HTMLElement = found;
  const endpoint = root.dataset.endpoint ?? '';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const q = <T extends HTMLElement = HTMLElement>(sel: string, el: ParentNode = document) => el.querySelector<T>(sel)!;
  const make = (id: string) => (document.getElementById(id) as HTMLTemplateElement).content.firstElementChild!.cloneNode(true) as HTMLElement;

  const title = q('#rsvp-title');
  const lead = q('#rsvp-lead');
  const switcher = q('[data-switch]');
  const steps = {
    find: q('[data-step="find"]', root),
    loading: q('[data-step="loading"]', root),
    email: q('[data-step="email"]', root),
    suite: q('[data-step="suite"]', root),
  };
  const findForm = q<HTMLFormElement>('[data-find]', root);
  const emailForm = q<HTMLFormElement>('[data-email-form]', root);
  const emailSaved = q('[data-email-saved]', root);
  const replyForm = q<HTMLFormElement>('[data-reply]', root);
  const done = q('[data-done]', root);

  let data: Lookup | null = null;
  let places: Place[] = [];

  // ------------------------------------------------------------------ helpers
  const show = (...which: (keyof typeof steps)[]) => {
    for (const [name, el] of Object.entries(steps)) el.hidden = !which.includes(name as keyof typeof steps);
  };
  const setError = (el: HTMLElement, msg: string) => {
    el.textContent = msg;
    el.hidden = !msg;
  };
  const arrive = (el: HTMLElement) => {
    el.classList.remove('is-arriving');
    void el.offsetWidth;
    el.classList.add('is-arriving');
  };
  const bring = (el: HTMLElement) => {
    const target = el.querySelector<HTMLElement>('[data-focus]') ?? el;
    target.focus({ preventScroll: true });
    const top = el.getBoundingClientRect().top + scrollY - 96;
    scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? 'auto' : 'smooth' });
  };
  const busy = (form: HTMLFormElement, on: boolean, label?: string) => {
    const btn = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    if (on) {
      btn.dataset.label = btn.textContent ?? '';
      btn.textContent = label ?? 'Sending…';
    } else if (btn.dataset.label) btn.textContent = btn.dataset.label;
    btn.disabled = on;
    form.setAttribute('aria-busy', String(on));
  };
  const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

  // ------------------------------------------------------------------ the heading
  function greet() {
    if (!data) {
      title.textContent = 'Your invitation';
      lead.textContent = 'Enter the code from your invitation.';
      switcher.hidden = true;
      return;
    }
    const p = data.party;
    title.textContent = p.name;
    const size = p.seats > 1 ? `a party of ${spell(p.seats)}` : 'one guest';
    lead.textContent = capital([size, data.deadline.text ? `kindly reply by ${data.deadline.text}` : ''].filter(Boolean).join(' · '));
    switcher.hidden = false;
  }

  // ------------------------------------------------------------------ 1. find
  async function open(raw: string, focus: boolean) {
    const code = normCode(raw);
    const err = q('[data-error]', findForm);
    if (!code) {
      setError(err, 'Please enter the code from your invitation.');
      return;
    }
    setError(err, '');
    show('loading');
    try {
      data = await lookup(endpoint, code);
    } catch (e) {
      const error = e as RsvpError;
      if (error.notFound) remembered.forget();
      data = null;
      greet();
      show('find');
      q<HTMLInputElement>('#rsvp-code').value = code;
      setError(err, error.message);
      return;
    }
    remembered.set(data.party.code);
    greet();
    renderEmail(false);
    if (data.party.email) openSuite(false);
    else show('email');
    arrive(data.party.email ? steps.suite : steps.email);
    if (focus) title.focus({ preventScroll: true });
  }

  findForm.addEventListener('submit', (e) => {
    e.preventDefault();
    open(q<HTMLInputElement>('#rsvp-code').value, true);
  });

  q('[data-forget]').addEventListener('click', () => {
    remembered.forget();
    data = null;
    greet();
    findForm.reset();
    show('find');
    q<HTMLInputElement>('#rsvp-code').focus();
  });

  // ------------------------------------------------------------------ 2. the email
  function renderEmail(editing: boolean) {
    const email = data?.party.email ?? '';
    const saved = Boolean(email) && !editing;
    emailForm.hidden = saved;
    emailSaved.hidden = !saved;
    q('[data-email-value]', emailSaved).textContent = email;
    q('[data-email-note]', emailSaved).hidden = true;
    q<HTMLInputElement>('#rsvp-email').value = email;
    steps.email.classList.toggle('is-saved', saved);
  }

  emailForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!data) return;
    const input = q<HTMLInputElement>('#rsvp-email');
    const err = q('[data-error]', emailForm);
    const email = input.value.trim();
    if (!email || !input.checkValidity()) {
      setError(err, 'Please check your email address.');
      input.focus();
      return;
    }
    setError(err, '');
    busy(emailForm, true, 'Saving…');
    try {
      const res = await saveEmail(endpoint, data.party.code, email, (emailForm.elements.namedItem('website') as HTMLInputElement).value);
      const first = steps.suite.hidden;
      data.party.email = res.email;
      renderEmail(false);
      q('[data-email-note]', emailSaved).hidden = !res.sent;
      openSuite(false);
      if (first) {
        arrive(steps.suite);
        bring(q('.rsvp-card--day', steps.suite));
      } else q<HTMLButtonElement>('[data-email-change]').focus();
    } catch (e2) {
      setError(err, (e2 as Error).message);
    } finally {
      busy(emailForm, false);
    }
  });

  q('[data-email-change]').addEventListener('click', () => {
    renderEmail(true);
    q<HTMLInputElement>('#rsvp-email').select();
    q<HTMLInputElement>('#rsvp-email').focus();
  });

  // ------------------------------------------------------------------ 3. the schedule and the reply
  function openSuite(editing: boolean) {
    if (!data) return;
    show('email', 'suite');
    renderDays(data.schedule);
    renderNotes();
    if (data.reply && !editing) showDone(data.reply, false);
    else if (!data.deadline.open) showDone(data.reply, false);
    else showForm(data.reply);
  }

  function renderDays(events: DayEvent[]) {
    const box = q('[data-days]', root);
    box.replaceChildren();
    let group: HTMLElement | null = null;
    let day = '\u0000';
    for (const e of events) {
      if (e.day !== day || !group) {
        day = e.day;
        group = make('tpl-day');
        q('.day__name', group).textContent = e.day;
        q('.day__name', group).hidden = !e.day;
        box.append(group);
      }
      const row = make('tpl-event');
      q('.day__time', row).textContent = e.time;
      q('.day__event', row).textContent = e.event;
      const where = q('.day__where', row);
      if (e.where) {
        where.append(e.where);
        // an address gets a link to the map
        if (/\d/.test(e.where)) {
          const a = document.createElement('a');
          a.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.where)}`;
          a.target = '_blank';
          a.rel = 'noopener';
          a.innerHTML = 'Map<span class="visually-hidden"> (opens a new tab)</span>';
          where.append(' ', a);
        }
      }
      q('.day__list', group).append(row);
    }
  }

  function renderNotes() {
    const notes = data?.notes ?? [];
    const box = q('[data-notes]', root);
    box.hidden = !notes.length;
    q('[data-notes-list]', box).replaceChildren(...notes.map((n) => fact(n.label, n.text)));
  }

  function fact(label: string, text: string | Node[]) {
    const el = make('tpl-fact');
    q('dt', el).textContent = label;
    const dd = q('dd', el);
    if (typeof text === 'string') dd.textContent = text;
    else dd.append(...text);
    return el;
  }

  // ---------------------------------------------------------------- the reply form
  function showForm(reply: Reply | null) {
    if (!data) return;
    done.hidden = true;
    replyForm.hidden = false;
    const p = data.party;
    q('[data-reply-by]', replyForm).textContent = data.deadline.text ? `Kindly reply by ${data.deadline.text}` : 'RSVP';
    q('[data-part="rehearsal"]', replyForm).hidden = !p.rehearsal;
    const when = data.schedule.find((e) => e.rehearsal);
    q('[data-rehearsal-when]', replyForm).textContent = [when?.day, when?.time].filter(Boolean).join(', ') || 'The night before';

    const prior = new Map((reply?.guests ?? []).map((g) => [g.slot, g]));
    const weddingList = q('[data-ticks="wedding"]', replyForm);
    const rehearsalList = q('[data-ticks="rehearsal"]', replyForm);
    const diets = q('[data-diets]', replyForm);
    const beds = q('[data-beds]', replyForm);
    weddingList.replaceChildren();
    rehearsalList.replaceChildren();
    diets.replaceChildren();
    beds.replaceChildren();
    places = [];

    for (let slot = 1; slot <= p.seats; slot++) {
      const named = p.guests[slot - 1] ?? '';
      const was = prior.get(slot);
      const id = (part: string) => `rsvp-${part}-${slot}`;
      // the wedding
      const w = make(named ? 'tpl-tick' : 'tpl-open');
      const wBox = q<HTMLInputElement>('input[type="checkbox"]', w);
      wBox.id = id('w');
      wBox.checked = Boolean(was?.wedding);
      let openName: HTMLInputElement | undefined;
      if (named) q('.tick__name', w).textContent = named;
      else {
        openName = q<HTMLInputElement>('input[type="text"]', w);
        openName.id = id('name');
        openName.value = was?.name ?? '';
      }
      weddingList.append(w);
      // the rehearsal dinner
      let rBox: HTMLInputElement | undefined;
      let rName: HTMLElement | undefined;
      if (p.rehearsal) {
        const r = make('tpl-tick');
        rBox = q<HTMLInputElement>('input', r);
        rBox.id = id('r');
        rBox.checked = Boolean(was?.rehearsal);
        rName = q('.tick__name', r);
        rName.textContent = named;
        rehearsalList.append(r);
      }
      // dietary needs and beds, shown for whoever is coming
      const diet = make('tpl-diet');
      const dietInput = q<HTMLInputElement>('input', diet);
      dietInput.id = id('diet');
      dietInput.value = was?.dietary ?? '';
      diets.append(diet);
      const bedRow = make('tpl-bed');
      const bed = q<HTMLInputElement>('[data-bed]', bedRow);
      const car = q<HTMLInputElement>('[data-car]', bedRow);
      bed.id = id('bed');
      car.id = id('car');
      bed.checked = reply ? Boolean(was?.bed) : true;
      car.checked = Boolean(was?.car);
      beds.append(bedRow);
      places.push({ slot, named, wedding: wBox, rehearsal: rBox, rehearsalName: rName, openName, diet, dietName: q('.diet__name', diet), dietInput, bedRow, bedName: q('.bed__name', bedRow), bed, car });
    }

    // a place to stay
    const homes = data.airbnbs;
    const homeList = q('[data-homes]', replyForm);
    homeList.replaceChildren(
      ...homes.map((h, i) => {
        const el = make('tpl-home');
        q('.home__name', el).textContent = h.name;
        q('.home__facts', el).textContent = [h.nights, h.sleeps ? `sleeps ${h.sleeps}` : ''].filter(Boolean).join(' · ');
        q('.home__about', el).textContent = h.about;
        const link = q<HTMLAnchorElement>('.home__link', el);
        if (h.link) link.href = h.link;
        else link.remove();
        const [first, second] = el.querySelectorAll<HTMLInputElement>('input[type="radio"]');
        first.value = second.value = h.name;
        first.id = `rsvp-first-${i}`;
        second.id = `rsvp-second-${i}`;
        first.setAttribute('aria-label', `First choice: ${h.name}`);
        second.setAttribute('aria-label', `Second choice: ${h.name}`);
        first.checked = reply?.stay.first === h.name;
        second.checked = reply?.stay.second === h.name;
        return el;
      }),
    );
    q('[data-stay-count]', replyForm).textContent = homes.length === 1 ? 'an' : spell(homes.length);
    for (const r of replyForm.querySelectorAll<HTMLInputElement>('input[name="stay"]')) r.checked = reply?.stay.answer === r.value;
    q<HTMLTextAreaElement>('#rsvp-comments').value = reply?.comments ?? '';
    for (const el of replyForm.querySelectorAll<HTMLElement>('[data-error], [data-stay-error]')) setError(el, '');
    refresh();
  }

  const placeName = (pl: Place) => pl.named || pl.openName?.value.trim() || '';
  const isComing = (pl: Place) => pl.wedding.checked || Boolean(pl.rehearsal?.checked);

  /** Keep the parts that depend on who's coming in step with the ticks. */
  function refresh() {
    if (!data) return;
    let anyone = false;
    let count = 0;
    for (const pl of places) {
      const name = placeName(pl);
      // an open place can come to the rehearsal dinner once it has a name
      if (pl.rehearsal && pl.rehearsalName && !pl.named) {
        pl.rehearsalName.textContent = name || 'Your guest';
        pl.rehearsal.disabled = !name;
        if (!name) pl.rehearsal.checked = false;
      }
      const coming = isComing(pl);
      anyone ||= coming;
      if (coming) count += 1;
      pl.diet.hidden = !coming;
      pl.dietName.textContent = name || 'Your guest';
      pl.bedRow.hidden = !coming;
      pl.bedName.textContent = name || 'Your guest';
      pl.car.disabled = !pl.bed.checked;
      pl.car.closest('label')!.hidden = !pl.bed.checked;
    }
    q('[data-part="diet"]', replyForm).hidden = !anyone;
    q('[data-diet-sub]', replyForm).textContent = data.party.rehearsal
      ? 'For the wedding and the rehearsal dinner. Leave it blank if none.'
      : 'Anything we should know for dinner? Leave it blank if none.';
    const stay = q('[data-part="stay"]', replyForm);
    stay.hidden = !anyone || !data.airbnbs.length;
    // the answers in the guest's own voice: "I" for one, "we" for more
    const solo = count === 1;
    q('[data-stay-no]', replyForm).textContent = solo ? 'No, I don’t need one' : 'No, we don’t need one';
    q('[data-stay-yes]', replyForm).textContent = solo ? 'Yes, I’d love a spot' : 'Yes, we’d love a spot';
    const wants = replyForm.querySelector<HTMLInputElement>('input[name="stay"]:checked')?.value === 'yes';
    q('[data-stay-more]', replyForm).hidden = !wants;
    for (const home of replyForm.querySelectorAll<HTMLElement>('.home')) {
      home.classList.toggle('is-picked', Boolean(home.querySelector('input:checked')));
    }
  }

  replyForm.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    // one Airbnb can't be both the first and the second choice
    if (t.type === 'radio' && (t.name === 'first' || t.name === 'second')) {
      const other = t.name === 'first' ? 'second' : 'first';
      for (const r of replyForm.querySelectorAll<HTMLInputElement>(`input[name="${other}"]`)) if (r.value === t.value) r.checked = false;
    }
    // ticking a plus-one without a name: ask for the name
    const pl = places.find((x) => x.wedding === t);
    if (pl?.openName && t.checked && !pl.openName.value.trim()) pl.openName.focus();
    refresh();
  });
  replyForm.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    const pl = places.find((x) => x.openName === t);
    if (pl) {
      // naming a plus-one ticks them in
      if (t.value.trim() && !pl.wedding.dataset.touched) pl.wedding.checked = true;
      refresh();
    }
  });
  // a chosen Airbnb can be unchosen with a second tap
  let wasChecked = false;
  replyForm.addEventListener('pointerdown', (e) => {
    const r = (e.target as HTMLElement).closest('.pick')?.querySelector('input');
    wasChecked = Boolean(r?.checked);
  });
  replyForm.addEventListener('click', (e) => {
    const pick = (e.target as HTMLElement).closest('.pick');
    const r = pick?.querySelector('input');
    if (r && wasChecked && e.target === r) {
      r.checked = false;
      wasChecked = false;
      refresh();
    }
    const tick = (e.target as HTMLElement).closest<HTMLInputElement>('input[type="checkbox"]');
    if (tick) tick.dataset.touched = '1';
  });

  q('[data-same]', replyForm).addEventListener('click', () => {
    for (const pl of places) if (pl.rehearsal && !pl.rehearsal.disabled) pl.rehearsal.checked = pl.wedding.checked;
    refresh();
    q('[data-ticks="rehearsal"]', replyForm).querySelector<HTMLInputElement>('input')?.focus();
  });

  function collect(): Reply | string {
    for (const pl of places) {
      if (!pl.named && isComing(pl) && !placeName(pl)) {
        pl.openName?.focus();
        return 'Please add your guest’s name, or untick them.';
      }
    }
    const answer = (replyForm.querySelector<HTMLInputElement>('input[name="stay"]:checked')?.value ?? '') as Reply['stay']['answer'];
    const first = replyForm.querySelector<HTMLInputElement>('input[name="first"]:checked')?.value ?? '';
    const second = replyForm.querySelector<HTMLInputElement>('input[name="second"]:checked')?.value ?? '';
    const stayOpen = !q('[data-part="stay"]', replyForm).hidden;
    if (stayOpen && answer === 'yes') {
      const err = q('[data-stay-error]', replyForm);
      if (!places.some((pl) => isComing(pl) && pl.bed.checked)) {
        const msg = `Tick who needs a bed, or choose “${q('[data-stay-no]', replyForm).textContent}”.`;
        setError(err, msg);
        return msg;
      }
      if (!first) {
        setError(err, 'Please choose your first choice of Airbnb.');
        return 'Please choose your first choice of Airbnb.';
      }
      setError(err, '');
    }
    const guests: GuestReply[] = places
      .filter((pl) => pl.named || placeName(pl))
      .map((pl) => {
        const coming = isComing(pl);
        const bed = stayOpen && answer === 'yes' && coming && pl.bed.checked;
        return {
          slot: pl.slot,
          name: placeName(pl),
          wedding: pl.wedding.checked,
          rehearsal: Boolean(pl.rehearsal?.checked),
          dietary: coming ? pl.dietInput.value.trim() : '',
          bed,
          car: bed && pl.car.checked,
        };
      });
    return {
      guests,
      stay: { answer: stayOpen ? answer : '', first: stayOpen && answer === 'yes' ? first : '', second: stayOpen && answer === 'yes' ? second : '' },
      comments: q<HTMLTextAreaElement>('#rsvp-comments').value.trim(),
    };
  }

  replyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!data) return;
    const err = q('.rsvp-send [data-error]', replyForm);
    const reply = collect();
    if (typeof reply === 'string') {
      setError(err, reply);
      return;
    }
    setError(err, '');
    busy(replyForm, true);
    try {
      const res = await sendReply(endpoint, data.party.code, reply, (replyForm.elements.namedItem('website') as HTMLInputElement).value);
      data.reply = { ...reply, replied: new Date().toISOString() };
      data.party.replied = data.reply.replied!;
      showDone(data.reply, true, Boolean((res as { sent?: boolean }).sent));
      arrive(done);
      bring(done);
    } catch (e2) {
      setError(err, (e2 as Error).message);
    } finally {
      busy(replyForm, false);
    }
  });

  // ---------------------------------------------------------------- what we have
  function showDone(reply: Reply | null, justSent: boolean, mailed = false) {
    if (!data) return;
    const p = data.party;
    replyForm.hidden = true;
    done.hidden = false;
    const closed = !data.deadline.open;
    const names = (test: (g: GuestReply) => boolean) => (reply?.guests ?? []).filter(test).map((g) => g.name);
    const wedding = names((g) => g.wedding);
    const rehearsal = names((g) => g.rehearsal);
    const anyone = wedding.length + rehearsal.length > 0;
    q('[data-thanks]', done).textContent = reply ? 'Thank you!' : 'Replies are closed';
    const leadText = !reply
      ? `Replies closed on ${data.deadline.text}.`
      : anyone
        ? 'We can’t wait to see you. Here’s what we have.'
        : 'We’ll miss you. Here’s what we have.';
    q('[data-done-lead]', done).textContent = leadText + (justSent && mailed ? ' A copy is on its way to your inbox.' : '');

    const facts: HTMLElement[] = [];
    if (reply) {
      facts.push(fact('The wedding', wedding.length ? list(wedding) : 'No one can make it'));
      if (p.rehearsal) facts.push(fact('Rehearsal dinner', rehearsal.length ? list(rehearsal) : 'No one can make it'));
      const diets = reply.guests.filter((g) => g.dietary);
      if (diets.length) facts.push(fact('Dietary needs', diets.flatMap((g, i) => [...(i ? [document.createElement('br')] : []), document.createTextNode(`${g.name}: ${g.dietary}`)])));
      const beds = reply.guests.filter((g) => g.bed);
      if (beds.length) {
        const picks = [reply.stay.first, reply.stay.second].filter(Boolean).join(', then ');
        facts.push(fact('A place to stay', `${beds.length === 1 ? 'One bed' : `${capital(spell(beds.length))} beds`}${picks ? `: ${picks}` : ''}. We’ll be in touch.`));
      } else if (reply.stay.answer === 'no' && anyone) facts.push(fact('A place to stay', 'No Airbnb needed'));
      if (reply.comments) facts.push(fact('Your note', reply.comments));
    }
    q('[data-summary]', done).replaceChildren(...facts);
    q('[data-summary]', done).hidden = !facts.length;
    q('[data-change-wrap]', done).hidden = closed;
    q('[data-change-until]', done).textContent = data.deadline.text ? `You can change it until ${data.deadline.text}.` : '';
    const closedNote = q('[data-closed]', done);
    closedNote.hidden = !closed;
    closedNote.textContent = closed
      ? `Replies closed on ${data.deadline.text}.` + (data.contact ? ` To change yours, write to us at ${data.contact}.` : '')
      : '';
    if (!reply && closed) closedNote.textContent = data.contact ? `To reply now, write to us at ${data.contact}.` : '';
  }

  q('[data-change]', done).addEventListener('click', () => {
    if (!data) return;
    showForm(data.reply);
    arrive(replyForm);
    bring(replyForm.querySelector<HTMLElement>('.rsvp-card')!);
  });

  // ------------------------------------------------------------------ go
  const url = new URL(location.href);
  const fromLink = url.searchParams.get('k') ?? url.searchParams.get('code');
  if (fromLink !== null) {
    url.searchParams.delete('k');
    url.searchParams.delete('code');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  const code = normCode(fromLink ?? '') || remembered.get();
  if (!endpoint) show('find');
  else if (code) open(code, false);
  else show('find');
}
