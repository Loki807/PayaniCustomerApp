# Payani mobile apps

The Payani customer app and driver app (Expo, React Native) and the shared packages they are built from.

- **Customers** search buses and shared vans across Sri Lanka, pick seats, hold them for 10 minutes, pay with
  PayHere or cash, get QR e-tickets, cancel with a refund and rate their trip. They request a private van or an
  airport transfer and accept an operator's quote (or a fixed airport price), and follow their vehicle live on a map.
- **Owners and drivers** see the day's trips and hire jobs, start and end them, scan QR tickets, mark no-shows and
  cash, and share the vehicle's GPS with passengers. Owners send quotes for hire requests.
- **New owners** sign in to the driver app and apply: business details, bank account, NIC and other documents
  (camera or file), vehicles and drivers. After approval they manage their schedules and see their earnings and
  weekly payouts.

Both apps speak Tamil, English and Sinhala.

The backend lives in the PayaniBacend repository; this app talks only to its API gateway.

## What is in here

| Path            | What it is                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------- |
| `apps/customer` | The customer app: Expo SDK 57, Expo Router, TanStack Query, Zustand, react-hook-form + zod   |
| `apps/driver`   | The driver and owner app: trips, QR scan, GPS, owner sign-up, schedules, earnings            |
| `packages/core` | App plumbing both apps share: session store, secure storage, errors, formatting, labels      |
| `packages/api`  | Typed API client generated from the backend's OpenAPI documents (openapi-typescript + fetch) |
| `packages/ui`   | Screen, buttons, text, cards, chips, option lists, steppers and the theme shared by the apps |
| `packages/i18n` | i18next set-up and the ta / en / si strings (`locales/*.json`)                               |

pnpm workspaces and Turborepo tie them together.

## Requirements

- Node.js 22.13 or newer, and pnpm 10 (`corepack enable` gives you the pinned version)
- The Payani backend running locally (see PayaniBacend `docs/setup.md`)
- To try the app: **Expo Go** from the App Store or Play Store (SDK 57), or an Android emulator / iOS simulator

## Run it

```bash
pnpm install
pnpm start            # Expo dev server for the customer app, opens in Expo Go
pnpm start:driver     # the same for the driver app (port 8082, so both can run at once)
```

Scan the QR code with the camera (iOS) or Expo Go (Android). Press `a` for an Android emulator or `i` for the iOS
simulator.

### Point the app at the backend

The app calls the API gateway on port **5100**. Without settings it uses port 5100 on the computer that runs
`pnpm start`, which works for emulators and simulators on that computer.

A **phone on the same Wi-Fi** needs the gateway to listen on the network, not only on localhost:

- With Aspire, start the AppHost with the LAN switch:

  ```bash
  cd PayaniBacend/backend
  Payani__GatewayOnLan=true dotnet run --project src/Payani.AppHost
  ```

  (PowerShell: `$env:Payani__GatewayOnLan="true"; dotnet run --project src/Payani.AppHost`.)

- Without Aspire, run the gateway with `ASPNETCORE_URLS=http://0.0.0.0:5100`.

Allow port 5100 through the computer's firewall. The phone then reaches `http://<your computer's IP>:5100`
on its own, because Expo tells it the computer's address.

A **phone on USB (Android)**: `adb reverse tcp:5100 tcp:5100` and start with
`EXPO_PUBLIC_API_URL=http://localhost:5100 pnpm start`.

Any other gateway: `EXPO_PUBLIC_API_URL=https://… pnpm start`.

### Test users

| What          | Value                                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Phone         | `077 000 0010` (+94770000010, the demo customer)                                                                                                       |
| Sign-in code  | `123456` (the Development code; no SMS is sent)                                                                                                        |
| Card payment  | In Development, Payment Service runs the **PayHere simulator**: the pay screen shows a test page with _Pay_ and _Fail_ buttons instead of real PayHere |
| Trips to book | The seeded demo trips: Colombo ↔ Jaffna by bus (Colombo → Jaffna at 9:00 PM) and Jaffna → Colombo by shared van (6:00 AM), for the coming days         |

Any other Sri Lankan mobile number signs up a new customer with the same code.

Driver app (same code `123456`):

| Who         | Phone                         | Sees                                                                                  |
| ----------- | ----------------------------- | ------------------------------------------------------------------------------------- |
| Demo owner  | `077 000 0020` (+94770000020) | Yarl Express: every trip and hire job, the Requests tab to quote, start and end trips |
| Demo driver | `077 000 0030` (+94770000030) | Trips assigned to them or not yet assigned, hire jobs; no quoting                     |

Any other number can sign in to the driver app and apply as an owner (see below).

### Owner sign-up, schedules and earnings

1. Sign in to the driver app with a new number (in development the code is in the Notification Service log,
   `DEV SMS`). The app shows the owner application: fill in the business details and tap **Send application**.
2. The progress screen lists what is missing: upload the NIC (and business registration for a company), add the
   bank account, add a vehicle with its registration, insurance and revenue licence (and route permit for a bus), and optionally drivers with their licence and NIC.
3. In the admin panel (Approvals) accept the documents and approve the owner. In the driver app tap
   **Check again**: the owner tabs appear.
4. **Schedules**: create a schedule on a route (days, departure time, duration, seat price), edit it, switch it
   off, or change one upcoming trip's price. Trips are generated nightly from active schedules.
5. **Earnings**: this week, last week or this month: fares, commission, refunds and cash you collected, your share,
   the open balance, and each weekly payout with its bank reference once Finance has paid it.

### Trying a trip day

1. In the customer app (demo customer), book a seat on today's or tomorrow's demo trip, and pay (simulator) or
   choose cash.
2. In the driver app, open the trip. **Start trip** works from 2 hours before departure. Starting asks for
   location permission and starts sharing GPS.
3. Scan the customer's QR ticket (My trips → booking → ticket) with **Scan**, or type its code. Cash bookings show
   _Collect Rs. … in cash_ with a **Cash received** button.
4. In the customer app, the booking shows **Track your vehicle live** from an hour before departure: the map
   moves as the driver's phone sends positions.
5. **End trip** completes the bookings, so the customer can rate the trip.

Hire and airport transfer: in the customer app tap **Private van or airport transfer** on the search screen. With a
seeded airport, fixed prices show and book at once; otherwise _Ask for quotes_ sends the request. Sign in to the
driver app as the demo owner, open **Requests**, pick a vehicle, enter a price and send. Back in the customer app
(My trips, or the request screen, which refreshes every 15 seconds) accept the quote and pay. The job then shows on
the owner's and driver's Trips tab from the pickup day; start it from 2 hours before pickup.

### Background GPS needs a development build

Expo Go cannot run location in the background. In Expo Go the driver app shares GPS **while the app is open**
(the banner says so). For background sharing, with a notification while the trip runs, use a development build:

```bash
cd apps/driver
eas build --profile development --platform android   # or: npx expo run:android with Android Studio
pnpm --filter @payani/driver start:dev-client
```

Allow location _all the time_ when asked. Positions are sent every 10 to 15 seconds in batches; when the phone is
offline they wait (up to 1,000) and go out when the connection is back.

### Push notifications

After sign-in both apps register the phone's Expo push token with Notification Service (in the app's language,
again whenever the language changes) and remove it on sign-out. The customer app gets booking confirmed or
cancelled, trip reminder, "your trip has started" (tap opens the live map) and "new quote" (tap opens the hire
request) pushes. Pushes need:

- a development or store build: Expo Go on Android cannot receive pushes (Expo Go on iOS can);
- an EAS project id: run `eas init` once in `apps/customer` and `apps/driver` (it adds `extra.eas.projectId`);
- for Android, Firebase credentials in the Expo project: create a Firebase project, add the Android apps
  `lk.payani.customer` and `lk.payani.driver`, then upload the FCM V1 service account key with `eas credentials`.

Without these the apps simply skip registration and everything else works. SMS and e-mail need no app setup.

Cash payment shows only when an admin turns it on in the admin panel (Payment settings) and the booking is under
the cash limit set there.

## Checks

```bash
pnpm check            # type check, lint and tests in every package
pnpm typecheck
pnpm lint
pnpm test
pnpm i18n:check       # every string in ta, en and si, same placeholders, no key used in code is missing
pnpm format:check     # Prettier
```

The tests cover the helpers (money, Colombo dates, phone numbers, seat map, PayHere hand-off, hire form, quotes,
GPS batching, passenger list) and screens: the booking flow (seats, ladies-only rule, the exact booking request for
card or cash), accepting a hire quote and paying, the driver's passenger list and boarding, and sending a quote. The
live-tracking client is tested against a fake hub connection (watch, positions, reconnect, refused access).

### Booking flow against the real backend

With the backend running in Development, this drives the whole flow through the gateway with the app's own API
client: sign in, search, seat map, hold, book two passengers, pay with the PayHere simulator, wait for the
confirmation and QR tickets, then cancel and check the refund.

```bash
PAYANI_API_URL=http://localhost:5100 pnpm --filter @payani/api test:live
```

## When the backend API changes

```bash
pnpm --filter @payani/api download   # saves Identity, Fleet, Trip, Booking, Payment, Tracking and Notification OpenAPI docs (5101-5107)
pnpm api:generate                    # regenerates packages/api/src/generated
pnpm typecheck                       # shows every screen the change touches
```

Other service addresses: `IDENTITY_URL`, `FLEET_URL`, `TRIP_URL`, `BOOKING_URL`, `PAYMENT_URL`, `TRACKING_URL`, `NOTIFICATION_URL`. Admin, simulator
and webhook endpoints are left out of the client; customer, owner and driver endpoints are kept (types only, so they
add nothing to the app bundles). Live tracking uses the SignalR hub `/hubs/tracking` through the gateway
(`watchTrip` in `packages/api`).

## Test APKs on GitHub Releases (no Expo account)

`.github/workflows/android-apk.yml` builds the customer and driver apps as Android APKs on GitHub's runners and
publishes them as a GitHub Release that anyone with access can download and install.

1. Put the backend somewhere public with HTTPS, then set the repository variable `EXPO_PUBLIC_API_URL` to the
   gateway address (Settings > Secrets and variables > Actions > Variables), for example `https://api.payani.lk`.
   Optional: the secret `GOOGLE_MAPS_ANDROID_API_KEY` for the customer app's live map.
2. Actions > **Android APKs (GitHub Releases)** > **Run workflow** (or push a tag such as `v1.0.0`).
3. After about 20 minutes the release `apps-<number>` (or the tag's name) on the Releases page has
   `payani-customer.apk` and `payani-driver.apk`.

The APKs are signed with a test key: good for sideloading, not for Google Play (use EAS production builds for that).

## Builds (EAS)

`apps/customer/eas.json` and `apps/driver/eas.json` have three profiles:

| Profile       | What you get                                                                                | Command                                              |
| ------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `development` | Development build (an APK on Android) for `pnpm --filter @payani/customer start:dev-client` | `eas build --profile development --platform android` |
| `preview`     | An installable test build for the team                                                      | `eas build --profile preview --platform android`     |
| `production`  | Store builds, version numbers kept by EAS                                                   | `eas build --profile production --platform all`      |

Run the commands in `apps/customer` or `apps/driver` after `eas login` and, the first time, `eas init` (which links the app to your
Expo account). Each profile reads its own EAS environment, so set the gateway there, not in code:

```bash
eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://<your gateway> --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<your gateway> --visibility plaintext
```

App ids: `lk.payani.customer` and `lk.payani.driver` (iOS bundle id and Android package).

The customer app's live map uses Google Maps on Android, which needs a key in builds (Expo Go needs none; iOS uses
Apple Maps). Create an Android Maps SDK key in Google Cloud, restricted to `lk.payani.customer`, and store it as an
EAS secret; `app.config.ts` reads it from the environment:

```bash
eas env:create --environment production --name GOOGLE_MAPS_ANDROID_API_KEY --value <key> --visibility secret
```

## Languages

Strings are in `packages/i18n/locales/{en,ta,si}.json`. The app starts in the phone's language when it is Tamil,
Sinhala or English, and the user can switch in Profile (Account in the driver app); the choice is saved on the phone and in their account,
so SMS and emails follow it. Server errors arrive as codes (for example `booking.seat_taken`) and show as
`errors.booking_seat_taken`.
