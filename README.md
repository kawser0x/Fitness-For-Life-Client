# Fitness For Life

[Live site](https://fitness-for-life-client.vercel.app/) · [Backend repository](https://github.com/kawser0x/fitness-for-life-server) · [Case study](https://portfolio-k-five.vercel.app/projects/fitness-for-life)

Members browse classes, save favorites and book sessions through Stripe Checkout. Trainers manage their classes and rosters. Administrators review submissions and monitor activity through Recharts dashboards.

[![Checks](https://github.com/kawser0x/Fitness-For-Life-Client/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/kawser0x/Fitness-For-Life-Client/actions/workflows/checks.yml)

![Fitness For Life home page and class navigation](docs/preview.png)

## How a class booking works

I integrated the class payment page with Stripe Checkout and the booking API. This repository contains the Next.js application, Better Auth configuration and server-side checkout routes. The separate API manages class and booking records.

```mermaid
sequenceDiagram
  participant M as Member
  participant N as Next.js
  participant S as Stripe Checkout
  participant A as Booking API
  M->>N: Select a class
  N->>S: Create checkout session
  S-->>N: Return checkout URL
  N-->>M: Redirect to Stripe
  M->>N: Return through success URL
  N->>S: Retrieve session
  N->>A: Submit booking with transaction reference
  N-->>M: Redirect to booked classes
```

| Code | Responsibility |
| --- | --- |
| [Checkout route](src/app/api/checkout_sessions/route.js) | Accept JSON or form data and convert the class price to US cents. |
| [Return route](src/app/api/checkout_sessions/success/route.js) | Read session metadata and send the class and transaction details to the API. |
| [Member dashboard](src/app/dashboard/user/booked-classes/page.jsx) | Show the member's booked classes. |

**Payment limitation.** The current flow depends on the browser returning after checkout. Closing the tab can leave a payment without a booking. Use test mode for development. Before accepting real payments, look up the price on the server, verify payment status and reconcile signed webhook events using a unique transaction reference.

## Run locally

Use Node.js 24, npm, a development MongoDB instance and the [companion API](https://github.com/kawser0x/fitness-for-life-server). Start the API first and match the two public API URLs below to its origin.

```sh
npm install
```

Create an untracked `.env.local` in this directory. Replace the example values before starting.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/fitnessforlife
BETTER_AUTH_URL=http://localhost:3000
BETTER_AUTH_SECRET=replace-with-a-random-secret
NEXT_PUBLIC_BACKEND_URL=http://localhost:5000
NEXT_PUBLIC_API_URL=http://localhost:5000
STRIPE_SECRET_KEY=replace-with-a-stripe-test-key
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
NEXT_PUBLIC_IMGBB_API_KEY=
```

The [auth adapter](src/lib/auth.js) uses the `fitnessforlife` database. Configure Google credentials for Google sign-in and an ImgBB key for image uploads. Values prefixed with `NEXT_PUBLIC_` are visible in the browser.

Run `npm run dev`, open [the class catalog](http://localhost:3000/classes) and select a class. For a production build, run `npm run build` followed by `npm start`.

## Run the checks

The [payment flow tests](tests/payment-flow.test.mjs) run the checkout and return routes together. A fake Stripe session carries the class metadata to a local HTTP booking server. The tests check when a booking is submitted and which transaction reaches the API. The [checkout tests](tests/checkout.test.mjs) cover JSON and form input. No real payments are made. Run from the repository root with Node.js 24.

```sh
node --test tests/checkout.test.mjs tests/payment-flow.test.mjs
```

## License

ISC License.
