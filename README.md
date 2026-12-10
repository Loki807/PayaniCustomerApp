# Payani mobile apps

The Payani customer app (Expo, React Native) and the shared packages it is built from. Customers search buses and
shared vans across Sri Lanka, pick seats, hold them for 10 minutes, pay with PayHere or cash, get QR e-tickets,
cancel with a refund and rate their trip, in Tamil, English or Sinhala.

The backend lives in the PayaniBacend repository; this app talks only to its API gateway.

## What is in here

| Path            | What it is                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------- |
| `apps/customer` | The customer app: Expo SDK 57, Expo Router, TanStack Query, Zustand, react-hook-form + zod   |
| `packages/api`  | Typed API client generated from the backend's OpenAPI documents (openapi-typescript + fetch) |
| `packages/ui`   | Buttons, text, cards, chips and the theme shared by the apps                                 |
| `packages/i18n` | i18next set-up and the ta / en / si strings (`locales/*.json`)                               |

pnpm workspaces and Turborepo tie them together. The driver app joins as `apps/driver` in Phase 6.

## Requirements

- Node.js 22.13 or newer, and pnpm 10 (`corepack enable` gives you the pinned version)
- The Payani backend running locally (see PayaniBacend `docs/setup.md`)
- To try the app: **Expo Go** from the App Store or Play Store (SDK 57), or an Android emulator / iOS simulator

## Run it

```bash
pnpm install
pnpm start            # Expo dev server for the customer app, opens in Expo Go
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

### Test user

| What          | Value                                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Phone         | `077 000 0010` (+94770000010, the demo customer)                                                                                                       |
| Sign-in code  | `123456` (the Development code; no SMS is sent)                                                                                                        |
| Card payment  | In Development, Payment Service runs the **PayHere simulator**: the pay screen shows a test page with _Pay_ and _Fail_ buttons instead of real PayHere |
| Trips to book | The seeded demo trips: Colombo ↔ Jaffna by bus (Colombo → Jaffna at 9:00 PM) and Jaffna → Colombo by shared van (6:00 AM), for the coming days         |

Any other Sri Lankan mobile number signs up a new customer with the same code.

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

The tests cover the helpers (money, Colombo dates, phone numbers, seat map, PayHere hand-off) and the booking flow
on screen: choosing seats, the ladies-only rule, the exact booking request sent for a card or cash checkout and where
the app goes next.

### Booking flow against the real backend

With the backend running in Development, this drives the whole flow through the gateway with the app's own API
client: sign in, search, seat map, hold, book two passengers, pay with the PayHere simulator, wait for the
confirmation and QR tickets, then cancel and check the refund.

```bash
PAYANI_API_URL=http://localhost:5100 pnpm --filter @payani/api test:live
```

## When the backend API changes

```bash
pnpm --filter @payani/api download   # saves Identity, Trip, Booking and Payment OpenAPI docs (services on 5101, 5103-5105)
pnpm api:generate                    # regenerates packages/api/src/generated
pnpm typecheck                       # shows every screen the change touches
```

Other service addresses: `IDENTITY_URL`, `TRIP_URL`, `BOOKING_URL`, `PAYMENT_URL`. Only the customer endpoints are kept;
admin, bus-owner and webhook endpoints are left out of the app's client.

## Builds (EAS)

`apps/customer/eas.json` has three profiles:

| Profile       | What you get                                                                                | Command                                              |
| ------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `development` | Development build (an APK on Android) for `pnpm --filter @payani/customer start:dev-client` | `eas build --profile development --platform android` |
| `preview`     | An installable test build for the team                                                      | `eas build --profile preview --platform android`     |
| `production`  | Store builds, version numbers kept by EAS                                                   | `eas build --profile production --platform all`      |

Run the commands in `apps/customer` after `eas login` and, the first time, `eas init` (which links the app to your
Expo account). Each profile reads its own EAS environment, so set the gateway there, not in code:

```bash
eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://<your gateway> --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<your gateway> --visibility plaintext
```

App ids: `lk.payani.customer` (iOS bundle id and Android package).

## Languages

Strings are in `packages/i18n/locales/{en,ta,si}.json`. The app starts in the phone's language when it is Tamil,
Sinhala or English, and the customer can switch in Profile; the choice is saved on the phone and in their account,
so SMS and emails follow it. Server errors arrive as codes (for example `booking.seat_taken`) and show as
`errors.booking_seat_taken`.
