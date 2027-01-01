# ZF ADMIN: build plan (React Native + Expo)

Called ShutterFlow until version 1.2.0. The package name, the database file, the Expo project and the mark inside backup files keep the old name. Changing them would make phones treat it as a different app, or lose the saved data.

A personal work tracker for a photographer. Dark UI only. All data is saved on the phone. No login and no server.

**First UI design (the layout still holds, the colours and shapes are now in section 4):** https://claude.ai/artifact/4ycqHXfj5xMVQemWwzYozk

Press Play on "Full app" to tap through every screen. The link is private to your Claude account, so a coding agent may not be able to open it. Export the screens (Share > Export > PNG) into `docs/ui/` for the agent. Section 4 has the colours, sizes and rules in text.

This plan replaces the Flutter plan.

## 1. Decisions

| Topic | Decision |
|---|---|
| Framework | React Native with Expo, TypeScript, Expo Router |
| Theme | Dark only. No theme or colour settings |
| Storage | SQLite on the phone (`expo-sqlite`) |
| Money | Whole rupees, stored as integers |
| Totals | Always calculated, never saved |
| Crew pay | Separate pay for each event and each item to deliver. A person's total is the sum of both |
| People who only deliver | Added to a work like anyone else, with items like the album switched on in place of events. One person can do both, with more than one role |
| Quote PDF | Made on the phone from your real template. Download and share |
| Backup | Included, Phase 9 |
| Date already booked | A message under the date. It can still be saved |
| Phone notifications, payment summary PDF | Later, not in this plan |

Example: a photographer who works Save the date (₹4,000) and Wedding eve (₹5,000) is owed ₹9,000. You can pay it in one go or in parts.

## 2. Set up the project

You need Node.js LTS, Git and VS Code. You do not need Android Studio to start.

```bash
npx create-expo-app@latest shutterflow
cd shutterflow
npm run reset-project
```

When it asks about keeping the example files, answer `n`. Then install the packages:

```bash
npx expo install expo-sqlite expo-file-system expo-sharing expo-asset expo-crypto expo-document-picker react-native-svg @react-native-community/datetimepicker
npm install @cantoo/pdf-lib @pdf-lib/fontkit @expo-google-fonts/manrope @expo-google-fonts/gloock @expo-google-fonts/poppins
```

Copy the starter `src` and `assets` folders and this `PLAN.md` into the project. Replace files when asked.

In `app.json`, set `name` to `ZF ADMIN`, `userInterfaceStyle` to `dark`, the splash `backgroundColor` to `#281917`, and add `"package": "com.yourname.shutterflow"` inside `android`. The package name is permanent once the app is on the Play Store.

Start it:

```bash
npx expo start
```

Install **Expo Go** from the Play Store, keep the phone and laptop on the same Wi-Fi, and scan the QR code. If Expo Go says the project needs a different version, make your own test app instead (section 7).

The starter was checked with Expo SDK 58. If you use a newer SDK, run `npx tsc --noEmit` after copying the files.

## 3. Folder structure

Files marked * are in the starter.

```text
assets/quote/quote_template.pdf *   your template, page 2 emptied
src/
  app/
    _layout.tsx *            fonts, database, dark background
    index.tsx *              test screen, replaced in Phase 5
    (tabs)/                  index, calendar, quotes, settings
    types.tsx                work types, opened from Settings
    work/new.tsx             two-step form
    work/[id]/               index, edit, payments, crew, crew-edit, items, expenses
    owed/                    clients, crew (who owes what)
    quote/[id]/              index (edit), preview
  components/                TabBar, Card, PaidRing, Meter, HeroPanel, PillButton,
                             ChoicePill, RemovableChip, FormSheet, SearchField,
                             Selection, TabList, settle
  data/
    db.ts *                  tables, first run, useRows hook
    seed.ts *                starting work types and quote items
    crewPay.ts *             crew totals and event lines for a work
    repository.ts            every insert, update and delete
    totals.ts                due, crew pay, share, next event
    backup.ts                Phase 9, makes and checks the file
    restore.ts               puts a backup file together with the app's data
  quote/
    types.ts *               quote types, total, 1,20,000 format
    buildQuotePdf.ts *       writes page 2 of the template
    quoteFile.ts *           download and share
  theme/colors.ts *
```

## 4. Design reference

### Colours

| Name | Hex | Used for |
|---|---|---|
| bg | `#281917` | Brand brown. Screen background, icon, splash |
| card | `#342523` | Cards, inputs, bottom bar |
| line | `#463936` | Card borders, dividers, unlit ticks |
| edge | `#897E79` | Input borders, empty checks |
| ink | `rgba(255, 250, 241, 0.86)` | Brand cream. Main text |
| muted | `#B2A9A3` | Secondary text |
| primary | `#D6B77A` | Brand gold. Main buttons, selected state, lit ticks |
| onPrimary | `#281917` | Text on primary |
| soft | `#473529` | Chips, quiet buttons, selected tab |
| knob | `#FFFAF1` | The knob of a switch |
| ok | `#9CCB9B` | Received, paid, done |
| due | `#F29C7E` | Money still due, form errors |

### Sizes

- Screen side padding 20. Gap between cards 16, between list rows 10.
- Card: radius 16, 1 px `line` border, padding 14 to 16. Hero panel: radius 8, padding 20.
- Input: height 48, radius 14. Main button: height 54, radius 16, full width. One gold button on each screen.
- Every tap target at least 48 high on Android.
- Tab title 28 / w800. Sub-screen title 23 / w800. Hero amount 40 / w800. Card title 16 to 17 / w700. Secondary text 14 / w500.

### Shared components

- **Hero panel:** the main amount of a screen, framed by four gold corners like a viewfinder. The corners close in once when the screen opens, unless the phone is set to reduce motion.
- **Meter:** a row of ticks under an amount, lit up to `received / budget`.
- **Logo:** `assets/images/logo.svg` is the source. The icons and `logo.png` are made from it.
- **Bottom bar:** over the whole width, 64 high plus the phone's own bar. Five equal places: Works, Calendar, the `+` button, Quotes, Settings. Icons are 24, names 12. A `soft` mark slides behind the icon of the selected tab. The round 68 px `+` button, drawn like a shutter button, stands 14 above the bar and starts a new work, or a new quote when the Quotes tab is open. Keep it at four tabs: a screen that is not opened every day goes into Settings.
- **Paid ring:** 24 ticks around the work type icon, like a lens dial. The lit part is `received / budget`, capped at 1. All are lit only when it is paid in full.
- **Form sheet:** one reusable bottom sheet with a title, up to three fields, an error line and Save. Every "Add" button uses it.
- **Scrolling Works and Quotes:** the title and search stay at the top. On Works the totals and next event shrink and fade as the list goes up, and the filters stop under the search box. Scrolling back to the top, or tapping the open tab again, brings them back. With reduced motion they only fade.
- **Calendar:** one month fills the screen, weeks from Sunday. Today has a gold circle. An event is a label with the client's name: gold when it is still to come, `soft` when it is done or the work is finished. "+2" when a day has no room for all.
- **Selecting rows:** press and hold a row, then tap others. "3 selected" covers the title, and the actions take the place of the footer or bottom bar. The back button stops selecting. Search and filters are dimmed and locked meanwhile, so only rows in the list can be selected.

In code, use the colours from `src/theme/colors.ts` and the font names `Manrope_500Medium`, `Manrope_600SemiBold`, `Manrope_700Bold` and `Manrope_800ExtraBold`. Set the font name on each text style instead of `fontWeight`.

## 5. Data

The tables are in `src/data/db.ts`. Ids come from `Crypto.randomUUID()` in `expo-crypto`.

| Table | Holds |
|---|---|
| `work_types` | Name, icon, events with quote prices and crew lines, items, quote items |
| `works` | Type, client, phone, budget, extra fields, notes, finished or not |
| `events` | Work, name, date, place, done or not |
| `payments` | Work, name, amount, date, method (Cash, UPI, Bank) |
| `expenses` | Work, type (Travel, Food, Stay, Rent, Printing, Other), note, amount, date |
| `people` | Name, phone, role |
| `crew_work` | Work, person, role. One entry per person per work |
| `crew_events` | Which events that person worked, and the pay for each |
| `crew_items` | Which items that person is responsible for, and the pay for each. 0 means it is part of their other pay |
| `payouts` | Each payment to a person for a work |
| `items` | Work, name, promised date, delivered date |
| `quotes` | Client, type, events, items, note, discount, status, linked work |
| `settings` | Crew roles, extra fields, last backup date |

- Deleting a work also deletes its events, payments, expenses, crew entries, payouts and items. People stay, and its quote stays without the link.
- Deleting an event or item also removes its crew pay. If anyone is assigned to it, ask first and show who.
- Works and quotes keep their own copy of names and prices, so changing a type later never alters old ones.
- Always pass values as `?` parameters. Never join text into SQL.
- To change a table later, add a `version < 5` step in `openStorage`. Never edit the earlier versions once real data exists.

Screens read with one hook and update by themselves when data changes:

```tsx
const works = useRows<WorkRow>('SELECT * FROM works ORDER BY created_at DESC');
```

### Calculations (`src/data/totals.ts`)

| Value | Rule |
|---|---|
| Received | sum of the work's payments |
| Balance due | budget minus received, never below 0 |
| Crew agreed | pay for every event worked and every item delivered, added up |
| Crew paid | sum of all payouts |
| Crew to pay | for each person, agreed minus paid, never below 0, then added up |
| Expenses | sum of the work's other expenses |
| Your share | budget minus crew agreed minus expenses |
| Quote total | prices of events and items that are on, minus discount, never below 0 |
| Next event | earliest event, today or later, that is not done |
| Home: Clients owe you | balance due added across all works |
| Home: You owe crew | crew to pay added across all works |
| Settle | one normal payment of exactly what is left, read at the moment of saving. Nothing is added when nothing is left |
| Date already booked | another work, not finished, has an event that day that is not done |

Use `formatIndian()` from `src/quote/types.ts` and put ₹ in front: ₹1,20,000. Show dates as `9 Jan`, plus the year when it is not the current year.

## 6. Build steps

Finish one phase, test it on your phone, commit, then start the next.

A tick means built and checked on the computer (`npm test`, and the screens in a browser). Still to try on a real phone: the open boxes, the "Done when" lines, and everything that uses the phone itself: PDF download and share, backup export and restore, the date picker and the keyboard.

### Phase 0: Set up and test the hard parts
- [x] Do section 2
- [ ] Open the test screen on your phone. It should list Wedding, Baptism, Baby shower, Birthday and Engagement
- [ ] Tap **Download test quote**, choose a folder and open the PDF
- [ ] Tap **Share test quote** and send it to yourself on WhatsApp
- [ ] Tap the links on page 4 of the PDF

**Done when:** the PDF looks like your template and its links open. If this fails on your phone, fix it before building anything else.

### Phase 1: Storage
- [x] Write `repository.ts`: add, update and delete for each table, using transactions when more than one row changes
- [x] Write `totals.ts` as plain functions, with tests
- [x] Confirm the starting types are not duplicated after reopening the app

**Done when:** tests pass, and data is still there after closing the app fully.

### Phase 2: Navigation and shared widgets
- [x] Move the tab screens into `src/app/(tabs)/` and add `Tabs` from Expo Router for Works, Quotes, Types and Settings
- [x] Build the bottom bar as a custom `tabBar` with the selected highlight and the `+` button
- [x] Build the other shared widgets from section 4

**Done when:** tabs switch, the selected tab is highlighted, and the last row of a long list scrolls clear of the bar.

### Phase 3: Work types
- [x] List the types. Tap one to open its events and items as removable chips
- [x] Add type, add event, add item
- [x] Set a quote price and crew lines for each event
- [x] Block empty and repeated names

**Done when:** a custom type and its events survive an app restart.

### Phase 4: Create a work
- [x] Step 1: pick a type or add one, then client name (required), phone, budget and any extra fields
- [x] Step 2: that type's events, each with an on/off switch, a date and a place
- [x] Add "+ Own event" and "Same place for all"
- [x] Save needs at least one event switched on, and a date and place for each of those
- [x] Save the work, its events and its starting items, then open the work
- [x] Ask before closing a half-filled form

**Done when:** you can create a wedding and a baptism, and missing dates or places show a clear message.

### Phase 5: Home and work page
- [x] Home: totals panel, next event, type filter, list of works with the paid ring
- [x] Empty state for when there are no works yet
- [x] Work page: money card, events in date order with a done check, People and Items tiles
- [x] Menu on the work page: edit, mark finished, delete with a confirm message

**Done when:** ticking an event updates Home straight away.

### Phase 6: Money and crew
- [x] Payments: balance panel, installments list, your share, add installment
- [x] Crew: totals, and a card for each person with every event they worked and its pay
- [x] Add person: choose a saved person or a new one, pick the role, switch on each event and type its pay. The total updates at once
- [x] Edit events: change the events or pay later. The total cannot go below what is already paid
- [x] Record payment: starts with the full amount left, and can be changed to a part payment. It cannot be more than what is left
- [x] Edit and delete for installments, crew entries and payouts

**Done when:** a ₹1,20,000 budget with ₹40,000 and ₹35,000 received shows ₹45,000 due on Home, the work page and Payments. A person with ₹4,000 and ₹5,000 events, paid ₹3,000, shows ₹6,000 left.

### Phase 7: Items and settings
- [x] Items: tick to mark delivered and save today's date. Untick to clear it. Add, edit, delete
- [x] Settings: crew roles, and extra fields for a new work

**Done when:** a new extra field appears in step 1 of New work, and its value shows on the work page.

### Phase 8: Quote PDF
The PDF, download and share code is already in the starter. This phase builds the screens around it.

- [x] Quotes tab: list with client, type, date, total and status
- [x] New quote: client name, work type, heading on the PDF. Picking a type copies in its events, items and prices
- [x] Switch events and items on or off, edit prices and crew lines, add your own. The total updates at once
- [x] Complimentary line (hidden when empty) and discount
- [x] Block the preview without a client name or without any event switched on
- [x] Preview screen: show page 2 with the chosen events, then **Download PDF** and **Share**
- [x] If the user closes the folder picker, stay on the screen without an error
- [x] After sharing, ask "Mark as sent?"
- [x] Turn into work: open New work step 2 with the client, budget and chosen events filled in. When the work is saved, mark the quote accepted and link it
- [x] Edit, copy and delete a quote

**Done when:** switching an event on or off changes the total, and the PDF is right with 1, 3 and 6 events in airplane mode.

**Download on Android:** the phone asks which folder to use. Android does not allow the main Downloads folder itself, so make a folder inside it, such as `Downloads/Quotes`. On iPhone, Download opens the share sheet, which has Save to Files.

**Changing the template:** `quote_template.pdf` is your own PDF with page 2 emptied and its pictures made smaller. If you change a page in Canva, page 2 has to be emptied again.

### Phase 9: Backup
- [x] Export every table to one JSON file with a `version` number, then open the share sheet
- [x] Restore with `expo-document-picker`: check the whole file first, confirm, then add it in one transaction (see Phase 15)
- [x] Show the last backup date in Settings

**Done when:** you can export, uninstall, reinstall and restore with every total unchanged. A broken file must leave current data untouched.

### Phase 10: Release
- [ ] Test on a small phone, with large system text, and with 100 or more works
- [x] App icon and splash screen in the app colours
- [x] Run `npx tsc --noEmit` and `npx expo-doctor`
- [ ] Build the app (section 7)

**Done when:** the installed app works on a real phone in airplane mode.

### Phase 11: Updates after using the app
- [x] Say so when a picked event date already has an event of another work, and still allow it
- [x] Search works (client, phone, type, event, place) and quotes (client, phone, type, event, status)
- [x] Tap "Clients owe you" or "You owe crew" on Home for the breakdown, with Record payment, Settle and Settle everything
- [x] Settle all in People, Settle balance in Budget and payments
- [x] Select many: works, quotes, events, items, people, installments and expenses

**Done when:** after Settle everything on both breakdown screens, Home shows ₹0 for both, and each settled payment can be edited or deleted.

### Phase 12: ZF ADMIN
- [x] New name, app icon, splash screen and colours. The icon is drawn again from the logo as clean shapes
- [x] Viewfinder panel, ticks for what is paid, names on every tab
- [x] Home: today's date, received out of all budgets, and how many days until the next event
- [x] Work page: Call and Record payment right under the money
- [x] Settings: the installed version

**Done when:** version 1.2.0 installs over 1.1.0, shows the new icon and name, and every work is still there.

### Phase 13: People who deliver items
- [x] Add a person to a work for events, for items, or for both, with pay for each
- [x] More than one role for a person, and "+ Role" and "+ Item" on the same screen
- [x] Pay for items counts in every total, Settle, your share and the backup file
- [x] Items show who is responsible. Deleting an item says whose pay goes with it

**Done when:** an album designer with no event and ₹8,000 for the album shows ₹8,000 left in People and in You owe crew.

### Phase 14: Scrolling on Works
- [x] Title and search stay, totals and next event fold away and come back
- [x] Tap the open tab again to go back to the top

**Done when:** with one work or many, the cards never stop half hidden on the phone.

### Phase 15: Restore adds, never replaces
- [x] Works and quotes are matched by id. Those the app does not have are added, and nothing is there twice
- [x] Nothing in the app is deleted. Only an app where nothing was ever added takes the file as it is
- [x] A work, quote or type that is in both but not the same: ask which side to keep. A work is kept whole, with its money and crew
- [x] People and types with the same name are not added twice. A quote that became a work keeps that work

**Done when:** restoring an old file into an app with new works shows both, and restoring it again says there is nothing to add.

### Phase 16: Calendar
- [x] Calendar tab with a month at a time. Swipe or use the arrows, and go back to this month with one tap
- [x] Every event of every work is on its date, with the client's name
- [x] Tap a day for its events, and tap one to open the work
- [x] The tab opens on the month of today. Fast taps on the arrows all count, as the month is kept apart from what slides

**Done when:** an event added to a work shows on its day straight away, and turns `soft` when it is marked done.

## 7. Build an installable app

Expo builds it in the cloud, so Android Studio is not needed. You need a free Expo account.

```bash
npm install --global eas-cli
eas login
eas build:configure
eas build --platform android --profile preview
```

Open the link it gives you on the phone and install the app. Use `--profile development` for a test app that reloads your code, and `--profile production` for the Play Store.

## 8. Not in the design yet

The phases include these, but the screens do not show them:

- Edit and delete for works, installments, people and items
- Marking a work as finished
- Payment method on an installment
- Crew lines for each event in Work types
- Copy and delete for quotes
- Export and restore buttons in Settings

Use the same cards, form sheet and buttons for all of them.

## 9. Using an AI agent in VS Code

Build one phase per prompt:

> Read PLAN.md and AGENTS.md. Build Phase 1 only. Follow the design reference, data tables and folder structure exactly. Check the Expo docs for the SDK version in package.json before using an Expo API. Do not add packages that are not listed. Run `npx tsc --noEmit`, fix any problems, tick the finished boxes in PLAN.md, then stop and tell me what to check on my phone.
