# Cover Desk: booking system spec

A staff booking system for a Royal Mail delivery office. Replaces the weekly
rota spreadsheets and the hand-written TO COVER list on the noticeboard.

Status: design agreed, partly built in Base44. This document is the spec, so the
app can be rebuilt from it if needed.

---

## 1. The one idea

**Everything is a slot, and every slot is either booked or open.**

Nothing else exists. Absence is not a separate concept: someone being off means
their booking is released and the slot goes open. Overtime, scheduled attendance
and agency are not different mechanisms, they are the same act (booking a person
into a slot) with a different reason attached.

There are two kinds of slot, at two zoom levels:

| | What a slot is | Booked by | Planned |
| --- | --- | --- | --- |
| **Duty slot** | One duty, one day | Whoever works it | Days ahead |
| **Leave slot** | One leave place, one week | Whoever is off | A year ahead |

They are chained. Booking a leave slot in November releases that person's duty
bookings for that week, which become open duty slots appearing in TO COVER when
the week arrives. **The year view is where gaps are created. The week view is
where they get filled.**

---

## 2. Data model

Three lists. Everything else is derived.

### Staff
- Name
- Type: core full timer, RDC, SA, reserve, part time, casual, agency
- Contracted hours
- Working pattern (e.g. 30HRS, SAT 8HRS, MON-FRI 25HRS, WEDS-SAT, 4 DAY WEEK 27.5HRS)
- Duties they know
- Driver yes/no
- Mobile number
- Annual leave entitlement in hours, plus hours used and carried over
- Status flags: LTS (long term sick), REHAB (restricted duties), CWU (union duties)

### Slots
- Date
- Duty code (T1, R8, Z16, PHG 1, BOOKROOM, PACKETS, D2D)
- Type: morning duty, SA, leave
- Hours
- Driver needed yes/no
- Group (1 to 9)

### Bookings
- One slot + one person + reason
- Reason: standing, RDC cover, overtime, scheduled attendance, reserve, casual, agency, annual leave
- Status: booked, offered (awaiting reply), open

---

## 3. Office structure

Nine groups of five: four duty holders plus one named Rest Day Cover (RDC 1 to 9).

| Group | Duties | RDC |
| --- | --- | --- |
| 1 | T1, T16, T21/T27, T26 | RDC 1 |
| 2 | T23, T51, T28, T73 | RDC 2 |
| 3 | T15, T33, T7/39, T30 | RDC 3 |
| 4 | T13, T6/T25, T37, T38 | RDC 4 |
| 5 | T58, T36/T42, T45, T46/T47 | RDC 5 |
| 6 | T55, T57, T49/50, Z16 | RDC 6 |
| 7 | R25, R17, R10, R12 | RDC 7 |
| 8 | R1, R2, R7, R8 | RDC 8 |
| 9 | R13, R20, R16, R18 | RDC 9 |

Z16 is VACANT: no holder, so it opens as a gap every single day.

Plus:
- Fixed day duties: T11, T60, PHG 3, PHG 4
- Own duties: BOOKROOM, PHG 1, PHG 2
- SA block of 16 who each hold a duty and work extra days on top:
  T8, PACKETS, T2, T5/T53, T9/17, T24/52, T34, T61, T14, T32, T63, R3, R4, R5, R11, R19
- Reserves on individual patterns, plus casual and agency

Roughly 84 people against 59 named duties.

### Rotation
A **5-week cycle**, RW 1 to RW 5. Rest days move each week. The whole year is
generated from one base week plus the cycle position. Header reads
`WEEK 33  W/C 09/11/2026  RW 2`.

### Saturday
Saturday is a different shape. Duties pair up (T1/T16, R10/R12, T13/T14) so one
person covers two, and some staff do D2D. Saturday generates roughly half the
weekday slots.

---

## 4. Cell codes

| Code | Meaning | Colour |
| --- | --- | --- |
| RD | Rest day | Grey |
| A/L | Annual leave | Pink |
| SA | Scheduled attendance | Yellow weekday, red Saturday |
| D2D | Door to door | |
| LTS | Long term sick | |
| REHAB | Restricted duties | |
| CWU | Union duties | |
| A duty code (T24/52) | Covering that duty that day | |
| VACANT | Unfilled post | Blue |

Unconfirmed: PHG, COLOD, TTC.

---

## 5. Filling an open slot

The order is not a preference, it is agreed with the union. The Royal Mail/CWU
agreement makes regular overtime and scheduled attendance "a clear preference to
agency and casual labour", so the app records that the order was followed.

1. People already in and paid with nothing to do (an RDC spare day, or contracted
   hours not yet used)
2. Part overtime
3. Full overtime, such as rest day working
4. Casual and agency, last

Knowing the duty moves someone up a step. R duties need a driver. Among equals,
whoever has done least overtime this week goes first.

### Offers
Offer down the list by message. One person at a time, 15 minutes to reply, then
it passes to the next. Yes fills the slot. If the list is exhausted, hand back to
the manager. Agency is never messaged, only booked.

Reserves are booked **for the whole week**, not day by day.

---

## 6. Annual leave

### Leave slots
The leave year runs **April to March**. Each week has a set number of leave
slots (the Royal Mail/CWU planning guide's worked example is 13 a week, with
extra slots opened in summer). The manager can change the count on any week. A
week is full when its slots are taken, and the app warns rather than allowing an
overbook.

### Entitlement
Tracked in **hours**, not days, because of the part time contracts. Since April
2025: 5 weeks rising to 5 weeks 2 days after 10 years and 6 weeks after 20 years,
plus bank holidays, pro rata for part timers. Up to one week carried over.

### Booking
Whole weeks by default, single days as the exception. Two routes:
- Staff request a free week from their phone; it sits pending until the manager
  approves or declines
- The manager enters leave directly for anyone

Planning is meant to be complete by the end of October under the national
agreement, which gives the tool a deadline in the office calendar.

---

## 7. Views

### Year
Two modes, switchable.
- **Office capacity** (default): 52 weeks April to March, slots used against
  slots available. Green where there is room, amber nearly full, red full.
- **Full grid**: every person down the side, 52 weeks across, showing booked leave.

### Month
A calendar month. Each day shows who is off and how many duties are uncovered,
so trouble is visible weeks out.

### Week
TO COVER list at the top, duty board below. This is the daily working screen.

### Staff phone view
Their own week, any offer waiting with Yes/No, and their leave balance and requests.

---

## 8. Checks the app should run

- **Reserve ratio** against the national minimum of 1 reserve per 6 staff, flagged
  if the office falls below
- **Leave week full** before accepting a booking
- **Entitlement remaining** before accepting a leave request
- **Driver required** on R duties
- **Preference order followed** before any agency booking

---

## 9. Open questions

- What do PHG, COLOD and TTC stand for?
- How many leave slots a week does this office actually run, and how many extra in summer?
- Is the local reserve ratio higher than the 1:6 national minimum?
- Does the local agreement set the overtime offer order, and does it differ from the above?

---

## 10. Why now

The Optimised Delivery Model (ODM) has been trialled since March 2025, with four
duties covered by three people. That breaks the one-person-one-duty assumption the
paper sheets are built on. A slot-and-booking system absorbs that change without
being redesigned.

---

## Sources

- [CWU and Royal Mail Group Agreement, LTB 112/26](https://cwuse5.org.uk/wp-content/uploads/2026/04/LTB-112.26-CWU-and-Royal-Mail-Group-Agreement.pdf) (1:6 reserve minimum)
- [Rebuilding Royal Mail](https://www.cwu.org/rebuilding-royal-mail-agreement-reached-with-ep-group/) (overtime and SA preferred to agency)
- [Annual Leave Planning Within Deliveries](https://cwue5.org/2022/10/12/annual-leave-planning-within-deliveries-and-linked-documents/) (leave slots per week, 13 in the worked example)
- [CWU/RM Joint Statement on Annual Leave Planning](https://www.cwuscot2.org/post/cwu-royal-mail-joint-statement-covering-annual-leave-planning-april-2022-to-march-2023) (October deadline)
- [CWU South Midlands delivery handbook](https://www.cwusouthmidspostal.org/wp-content/uploads/2018/10/Postal-Members-Handbook-Deliveries-A4-NN.pdf) (April to March leave year, leave in hours)
- [LTB 121/26 mail centre realignment](https://cwuse5.org.uk/wp-content/uploads/2026/04/LTB-121.26-Joint-Statement-between-Royal-Mail-and-the-CWU-on-the-Deployment-of-the-2026-National-Mail-Centre-Realignment-Revisions.pdf) (weekly resourcing meeting, model week)
- [CWU 2026 campaign page](https://www.cwu.org/campaign/royal-mail-campaign-2026/) (ODM trial)

Note: these are CWU-published agreements and branch bulletins, not Royal Mail's
own operating procedures, and local agreements vary by office.
