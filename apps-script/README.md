# The Apps Script: RSVPs, guest photos, song requests and robot gift claims

The site's **RSVP** page, its **Share a photo** and **Songs** pages, and the "I'm getting this"
buttons in the robot room all talk to one small Google Apps Script that lives in the Sheet
**Wedding site: guest photos and songs**. RSVPs and the guest list live in that Sheet's tabs;
photos go into a private Drive folder only you two can see. Nothing guests send is stored in this
public repo.

## Update the script for RSVPs (once, now)

The Sheet already has its RSVP tabs. The script needs the new code:

1. Open the Sheet, then **Extensions → Apps Script**.
2. Replace everything in `Code.gs` with [`Code.gs`](Code.gs), and everything in
   `appsscript.json` with [`appsscript.json`](appsscript.json). Save.
   (If `appsscript.json` isn't listed: **Project Settings** (gear icon) → tick **Show
   "appsscript.json" manifest file in editor**.)
3. **Deploy → Manage deployments →** pencil icon → *Version* **New version** → **Deploy**.
   The web-app URL stays the same, so nothing on the site changes.
4. Approve the two new permissions: pick **`authorize`** in the function list at the top of
   the editor and click **Run**. Google asks you to allow the script to **send email as you**
   (for the schedule and RSVP emails; it can't read your mail) and to **show its menu in the
   Sheet**. Google warns that the app isn't verified, since it's your own: **Advanced → Go to …
   (unsafe)**.
5. Reload the Sheet. A **Wedding** menu appears next to Help.

Then try it: open **markandally.us/rsvp/SAMPLE** (the sample invitation on the first row of
*Invitations*), save your own email, and send a reply. The schedule email and the RSVP email
should arrive, and *Replies*, *Invitations* and *Log* fill in. Delete the sample row (and its
rows on *Replies*) before printing the cards.

## How the RSVP works

**You fill in the *Invitations* tab**, one row per invitation (the darker header columns):

| Column | What goes in it |
|---|---|
| Main guest | The person the invitation is for, as their name should read: *Rosalind Thorne* |
| Others in the party | Everyone else, separated by commas: *Theo Thorne, Ivy Thorne* |
| Invited | How many people it's for. More than the names leaves open places for the party to name (a plus-one). |
| Rehearsal dinner | Tick it if the party is invited to the rehearsal dinner too |
| Notes | Your own notes. Guests never see them. |

As soon as you type a main guest, the row gets its **code** (six letters and numbers, with no
vowels and nothing easy to misread, like 0 and O). A code never changes once made, so fixing a
name or sorting the tab never breaks a printed card. You can also type your own code. If a row
is missing its code (say, after pasting), use **Wedding → Make codes for new invitations**.

**Print the reply cards** at **markandally.us/rsvp/cards/** with the **cards key** from the
*Settings* tab: one card per invitation with the party's name, its own QR code in an engraved
oval, and its own link (*markandally.us/rsvp/CODE*). Print four to a sheet of letter paper or
card stock (in the print dialog, margins **None** or **Default**), or save them as a PDF for a
print shop. Each card also offers its QR code alone as an SVG or PNG, and the page can download
every link as a spreadsheet for a mail merge.

**Guests then**, on their own page:

1. Save an email. The Sheet records it straight away (*Invitations*: Email, Email saved) and
   sends them the schedule, with parking and their link. The RSVP opens once this is done.
2. See the schedule (from the *Schedule* tab; rehearsal-only rows show just for rehearsal
   guests) and the notes from *Settings* (parking, and a dress code once you add one).
3. Tick who's coming to the wedding, name a plus-one if they have an open place, and tick who's
   coming to the rehearsal dinner (one tap copies the wedding list).
4. Add each person's dietary needs (one box per person, for both dinners).
5. Optionally ask for a spot in one of your Airbnbs (the *Airbnbs* tab): a first and second
   choice, who needs a bed, and who has a car to drive to the garden.
6. Correct a misspelled name or leave a note, and send. They get an email with their reply, and
   can change it until the RSVP date on *Settings* (March 27, 2027).

**Where answers land**

- *Replies*: one row per guest, rewritten when their party replies again.
- *Invitations*: Status (No email yet, Email in, no reply, Replied), the email, when they
  replied, how many are coming to each dinner, their Airbnb request and their note.
- *Summary*: counts for the caterer, a list of dietary needs, and who asked for which Airbnb.
- *Log*: every email saved and every reply, in full.

**The Wedding menu**

- **Email RSVP reminders…** to everyone who saved an email but hasn't replied.
- **Email the schedule to everyone coming…** a week or so before the day.
- Both skip anyone sent the same email in the last three days, ask before sending, and stay
  within Gmail's daily allowance (about 100 emails a day for a personal account; run it again
  the next day for the rest).

**What to change, where**

| What | Where |
|---|---|
| The schedule, places and times | *Schedule* tab |
| The RSVP date, parking, dress code, the email for questions, the sender's name | *Settings* tab |
| The Airbnbs: names, nights, how many each sleeps, listing links | *Airbnbs* tab (settle the names before guests choose) |

Changes show on the site and in new emails straight away; no deploy needed.

## Setting it up from scratch

Only if you ever start over in a new Sheet:

1. **Extensions → Apps Script** in the Sheet, paste [`Code.gs`](Code.gs) and
   [`appsscript.json`](appsscript.json) as above, and save.
2. **Deploy → New deployment →** gear icon → **Web app**. *Execute as* **Me**, *Who has access*
   **Anyone**. Deploy, approve the permissions, and copy the **Web app URL**.
3. Paste that URL into `guestEndpoint` in `src/config.ts` and commit.
4. Run **Wedding → Check the RSVP tabs**: it adds any missing tab with its headers (the
   formatting, checkboxes and Summary formulas were built separately, so a new Sheet starts
   plainer).

## What the script can reach

The manifest limits it to this one Sheet (`spreadsheets.currentonly`), to Drive files it made
itself (`drive.file`), to sending email as you (`script.send_mail`, which can't read your mail),
and to its menu in this Sheet (`script.container.ui`). It can't see or change anything else in
your Drive. Visitors can only look up an invitation by its code, save an email and a reply for
that invitation, send a photo or a song, or claim a gift. Wrong codes are counted and slowed down
after 30 a minute, so nobody can guess their way through the guest list; the reply-card list
needs the cards key. Uploads must be real images, at most 10 MB each and 3 GB in all, and the
script takes at most 40 requests a minute.

Photos go to a private Drive folder the script makes on the first upload, called **Wedding site:
guest photos**. Song requests arrive in the `Songs` tab with a "Find on Spotify" link for each.
Robot gift claims land in the `RobotClaims` tab; to undo one, delete its row.

## Trying changes without Google

`npm run rsvp:mock` runs this same `Code.gs` against a made-up guest list in memory, and keeps
the emails it would send as HTML files in `.rsvp-mock/mail/`. Start the site against it with:

```sh
PUBLIC_GUEST_ENDPOINT=http://localhost:8787/exec npm run dev
```

Then open `http://localhost:4321/rsvp/?k=RTHRN4`, or `http://localhost:4321/rsvp/cards/` with
the key `try-the-cards`.
