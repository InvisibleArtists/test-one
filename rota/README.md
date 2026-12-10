# Cover Desk

A booking system for a delivery office rota. One idea runs through it: **a slot on a day is
either booked or open, and nothing else exists.** Annual leave is the same thing a year out,
so the year view is where the gaps get created and the week view is where they get filled.

## Running it

No build step, no dependencies. Open `rota/index.html` in a browser, or serve the folder:

```
python3 -m http.server -d rota 8000
```

Plain `<script src>` files on globals, deliberately: it runs from `file://`, it can be driven
by a browser test, and it drops into a Base44 app's `public/` folder as files rather than
another builder turn.

## The files

| File | What is in it |
| --- | --- |
| `data.js` | The office: nine groups of five, duty codes, the SA block, reserves and their patterns, casual and agency. **All names are invented.** Duty codes mirror the real sheets. |
| `model.js` | Week generation from the five-week cycle, slot state, the cover order, annual leave, entitlement in hours. No DOM. |
| `ui.js` | Week, month, year and staff views. Render functions and one click handler. |
| `index.html` | Markup and styles. Light and dark. |

## The cover order

When a slot opens, candidates are ranked and offered down in this order, which is the
nationally agreed one rather than a convenience:

1. Already in and paid: the group's rest day cover, scheduled attendance, a reserve inside
   their contracted hours.
2. Part overtime: a part-timer who would go partly over.
3. Overtime: own staff on a rest day.
4. Casual and agency, last.

Within a tier, someone who knows the duty comes first, then whoever has had the least
overtime this week. Non-drivers are ruled out of driving duties and shown as ruled out
rather than hidden, so the manager can see the bench was checked.

Nobody is booked by the system. The manager offers, the answer comes back, and the record
shows who was asked and in what order.

## Annual leave

- Leave year runs April to March; 52 weeks on one grid.
- Weeks have a slot count (13 normally, 18 in July and August) and the year view shows
  how full each week is.
- Entitlement is held in **hours**, not days, pro rata on the contracted week, with bank
  holidays folded in, so part-timers come out right.
- Staff ask, the manager approves. The manager can also book straight on, over the slot
  count if they say so.
- Booking leave releases anything that person was covering that week, which puts the slot
  back on the to-cover list where it belongs.

## The staff portal

Flip the top-right toggle to **Staff** and you are looking at one person's side, on a phone:

- **Extra shifts**: open slots this person could actually do in the next three weeks, with
  whether it is inside their hours or overtime. "Put my name down" tells the manager they
  want it. It does not book it: names down go first *within their step* of the agreed
  order, never past it. Offers waiting on them sit at the top with Yes and No.
- **My availability**: tick the days they would do extra, six weeks ahead. On days they
  have not ticked they are asked last.
- **Leave**: hours left, weeks booked or waiting, and a week to ask for.
- **My week**.
- **Send my messages by** WhatsApp, SMS or portal only. Offers, bookings, "gone to someone
  else" and leave decisions all land on that channel, and a YES or NO reply in WhatsApp or
  SMS answers the offer. The phone beside the portal shows the thread.

Messages are simulated: the model writes them to an inbox per person (`MODEL.inboxOf`).
Going live means sending that inbox through a WhatsApp Business and SMS provider, and
pointing their reply webhook at `MODEL.staffReply`.

## What is not in here yet

- Real WhatsApp and SMS sending (see above), and sign-in so each person only sees their own
  portal.
- PHG, COLOD and TTC are carried through from the sheets but not understood.
- The ODM pattern, where three people cover four duties, breaks one-person-one-duty and
  is not modelled.
