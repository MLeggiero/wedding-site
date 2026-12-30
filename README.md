# Ally & Mark: wedding website

Saturday, April 24, 2027 · State Botanical Garden of Georgia, Athens

**Live at https://markandally.us/** (the old address, mleggiero.github.io/wedding-site/, forwards there)
Plan & design system: [`docs/PLAN.md`](docs/PLAN.md). House rules for design (style, native plants,
photos, and the grading rubric): [`CLAUDE.md`](CLAUDE.md).

## Publishing

GitHub Pages publishes the site from this repo's **default branch**, which should be `main`
(set under **Settings → General → Default branch**). Every push to it republishes the site in
about two minutes, and a nightly run keeps the countdown fresh. Pushes to other branches only
build, as a check. The custom domain, markandally.us, is set under **Settings → Pages**.
If a deploy ever says the branch isn't allowed, add it under **Settings → Environments →
github-pages → Deployment branches**.

## Edit the site

Everything is plain text: edit on GitHub's web editor and commit, and the site rebuilds itself.

| What | Where |
|---|---|
| Names, date, venue, contact email, photo credit | `src/config.ts` |
| The guest list, RSVP codes, the schedule, the RSVP date, parking notes, the Airbnbs | The RSVP Sheet (see [RSVP](#rsvp)) |
| RSVP, guest uploads & song requests endpoint, Spotify playlist link | `src/config.ts` (`guestEndpoint`, `spotifyPlaylistUrl`) |
| Our Story text | `src/content/chapters.yaml` |
| The Secret Registry's robots, kits, parts and prices | `src/content/robots/*.yaml` |
| Secret Registry chip-in handles (Venmo, PayPal) | `src/config.ts` (`venmoHandle`, `paypalHandle`) |
| FAQ | `src/content/faq.yaml` |
| Athens field guide | `src/content/places.yaml` |
| Zola registry link | `src/config.ts` (`zolaUrl`) |
| What the Registry page lists from Zola (funds, gift lists) | `src/content/registry.yaml` |
| Charities | `src/content/charities.yaml` |
| Photo alt text and crop focus | `src/lib/photos.ts` |

List files show entries in id order, so keep the two-digit prefixes (`01-…`, `02-…`).
`[links](/travel/)`, `*italics*` and `**bold**` work in YAML text.

## RSVP

Each invitation gets its own code, and the code opens that party's own page:
**markandally.us/rsvp/CODE**, or scan the QR code on their reply card, or type the code at
markandally.us/rsvp. The page greets the main guest with the size of their party, asks for an
email first (which emails them the schedule), then shows the schedule and takes the reply: who's
coming, the rehearsal dinner for parties invited to it, dietary needs, a spot in one of the
Airbnbs (with who needs a bed and who has a car) and a note for spelling fixes. Guests can change
their reply until the RSVP date. "Details & RSVP" in the menu goes there; the old `/details/`
address forwards to it.

Everything about the guests lives in the Google Sheet **Wedding site: guest photos and songs**,
never in this repo:

- **Invitations:** you type one row per invitation (main guest, the others, how many are
  invited, whether they're asked to the rehearsal dinner); the code appears by itself, and the
  site fills in emails, replies and counts.
- **Replies** (one row per guest), **Summary** (counts, dietary needs, Airbnb requests) and
  **Log** fill in by themselves.
- **Schedule**, **Settings** and **Airbnbs** hold what the page and the emails show.

**Reply cards to print:** **markandally.us/rsvp/cards/** with the cards key from the Settings
tab: one card per invitation, four to a sheet, each with its QR code in an engraved oval.
(See them with made-up guests at `/rsvp/cards/?demo`.)

**Reminders:** the Sheet's **Wedding** menu emails RSVP reminders to everyone who saved an
email but hasn't replied, and the schedule to everyone coming.

Setup, the Sheet's tabs and the menu: [`apps-script/README.md`](apps-script/README.md).

## Guest photos and song requests

Guests can send a photo of the two of you, or of themselves with you (**Share a photo**), and request songs (**Request a song**).
Both post to a small Google Apps Script web app that saves photos to a private Drive folder and logs
everything to a Google Sheet. Nothing lands in this repo. Until it's set up, both pages say
"Opening soon".

1. Follow the six steps in [`apps-script/README.md`](apps-script/README.md).
2. Paste the web-app URL into `guestEndpoint` in `src/config.ts`.
3. Optional: paste your Spotify playlist link into `spotifyPlaylistUrl` to show it on the Songs page.
   Requests arrive in the Sheet with a Spotify search link, ready to add.

## The Secret Registry

A secret page of robots and robot parts, set in a 3D conservatory drawn like the rest of the site.
The only way in is the little **duck** that waddles along the line at the foot of the Registry page
(or the direct link, `/secret-registry/`, for robot friends). It's unlisted and `noindex`.

- **The robots:** the makers' own 3D models of Microduck, Open Duck Mini v2 and the reBot Arm
  B601-DM, simplified for the web and moving on their real joints. The ducks walk the brick path
  and the arm repots a fern. Microduck can be steered (joystick on phones, arrow keys or WASD on a
  computer). The Hiwonder NexArm, watering a seedling at the other end of the bench, is drawn in
  code (`src/scripts/secret-registry/nexarm.ts`) from the maker's own joint layout and photos.
- **Model files:** `public/models/*.glb`, made by `npm run models -- <dir>` from clones of the three
  source repositories; credits and licences are in `public/models/LICENSES.md`.
- **Gift cards:** tapping a robot opens its card, with store links and prices from
  `src/content/robots/*.yaml`. The reBot Arm lists just its two kits (Body Motor Kit and Body
  Structure Kit), and the NexArm just its Standard Kit.
- **Claims:** "I'm getting this" buttons appear once `guestEndpoint` is set; claims land in the
  Sheet's `RobotClaims` tab.
- **Chip-in:** Venmo and PayPal buttons appear once you fill in `venmoHandle` / `paypalHandle`.
- **Fallbacks:** with no WebGL the page shows the cards as a list; with reduced motion the scene
  holds still (and the duck stands still).

## QR codes

`print/` holds the save-the-date QR code (vector SVG, 2400px PNG, and a print PDF). It points at
the old address, which forwards to markandally.us, so printed save-the-dates keep working. Make
a QR code for any other page with:

```sh
npm run qr -- "https://markandally.us/travel/" travel
```

Each invitation's own QR code is on its reply card (see [RSVP](#rsvp)). Keep the domain, this
repo's name and the GitHub account once anything is printed.

## Run it locally

```sh
npm install
npm run dev       # http://localhost:4321/
npm run build     # static site in dist/
npm run check     # type check
```

To try the RSVP pages without the real Sheet, run `npm run rsvp:mock` (a stand-in for Google
with made-up guests), then start the site with
`PUBLIC_GUEST_ENDPOINT=http://localhost:8787/exec npm run dev` and open
`http://localhost:4321/rsvp/?k=RTHRN4`.

## Photos

The site uses just five photos: two engagement photos (#35, #20), two of the garden's own (the
conservatory for Travel, a redbud in bloom for the Registry), and an openly licensed photo of
downtown Athens on Travel (by GAgayle on Wikimedia Commons, CC BY-SA 3.0, cropped; credited in the
footer). See `docs/PLAN.md` §11 and the photo rules in `CLAUDE.md`. Web-ready versions live in `src/assets/photos/`; their alt text, crop focus and
credits are in `src/lib/photos.ts`. To swap an engagement photo, download the original from Drive and
run `npm run photos -- /path/to/originals` (originals are never committed).

## Look

Olive line engravings on white paper, after the printed invitation: the home page is set as its
face (a grapevine frame, the names on a ribbon, the date between rules) with the photo in an oval
wreath below, like the reply card. Colours and type live in `src/styles/global.css`: olive ink
`#757e3c` on paper `#faf9f3`, Corinthia for the script, Cormorant Garamond for spaced capitals,
italics and the names on the ribbon, and EB Garamond for reading text.

## Plant art

The native plants are engraved in code: drawing tools and species (magnolia, dogwood, azalea,
Christmas fern, jessamine, maypop, trillium) in `src/lib/engrave.ts`; stems that carry them
(curving vines, twigs, each leaf and flower set where it grows) in `src/lib/stems.ts`; the
muscadine grape in `src/lib/muscadine.ts`; the invitation's ribbon and oval wreath in
`src/lib/ornament.ts`; arrangements in `src/lib/flora.ts`, `src/lib/hero-art.ts` and
`src/lib/invite-art.ts` (the home page's frame and photo panel), written to cached files under
`/flora/*.svg` at build time (`src/lib/art.ts`). Each file leaves out its shading when it is
shown small (a media query inside the SVG measures the image), so the drawings stay light on
phones.

Native mushrooms and insects live among them, drawn the same way: chanterelles and turkey tail
on a mossy log (`src/lib/fungi.ts`; open, rounded shapes only, no morels); a tiger swallowtail, a gulf fritillary and its
caterpillar, a luna moth, a bumblebee and a lady beetle (`src/lib/insects.ts`). They are placed
in `src/lib/woodland.ts`: the mushrooms come up at the foot of each page (a different mix each
side), and one butterfly or moth perches on each page, now and then slowly moving its wings
(`Butterfly.astro`; still for anyone who prefers less motion).

> RSVP answers and the guest list live in a Google Sheet, never in this public repo.
