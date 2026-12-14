# PizzaHub API

Express and MongoDB REST API for [PizzaHub](https://github.com/Irtisam99/PizzaHub), a pizza ordering and delivery platform.

## Links

- Live site: https://pizzahub-steel.vercel.app
- Client repository: https://github.com/Irtisam99/PizzaHub
- Server repository: https://github.com/Irtisam99/PizzaHub-Server

## Features

- JWT verification against Better Auth's public keys, with role based middleware and ownership checks
- Menu search, filters and price sorting; admin approval workflow
- Free plan limit of 3 active items; Premium is unlimited and featured
- Orders with duplicate prevention and one time accept/reject
- Stripe Checkout subscriptions with verified webhooks
- ImgBB image uploads

## Tech stack

`express`, `mongodb`, `jose`, `multer`, `stripe`, `cors`, `dotenv`

## Run locally

```bash
npm install
npm run dev
```

The client app must be running too, because token keys are fetched from it.

## Environment variables

```
PORT=
MONGO_DB_URI=
CLIENT_URL=
BETTER_AUTH_URL=
IMAGE_API_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
# optional
DB_NAME=
PREMIUM_PRICE=
PREMIUM_CURRENCY=
```

## Create an admin

Register the account on the site, then run:

```bash
npm run make-admin -- admin@example.com
```

## Stripe webhook

Point a webhook at `<server URL>/api/stripe/webhook` with these events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`. Test card: `4242 4242 4242 4242`, any future date and CVC.

For local testing: `stripe listen --forward-to localhost:8000/api/stripe/webhook`.

## Main endpoints

| Route | Access |
| --- | --- |
| `GET /api/menu-items`, `/featured`, `/locations` | Public |
| `GET /api/menu-items/:id` | Signed in |
| `/api/orders` | Customer |
| `/api/vendor/menu-items`, `/api/vendor/orders`, `/api/subscription` | Vendor |
| `/api/admin/users`, `/menu-items`, `/transactions` | Admin |
| `/api/stats/{customer,vendor,admin}` | Matching role |

## Challenge notes

**Search and sorting:** query parameters `search`, `category`, `location`, `minPrice`, `maxPrice`, `sort` (`price_asc`, `price_desc`), `page`, `limit` are turned into a MongoDB aggregation.

**Middleware flow:** `verifyToken` (signature, issuer, audience, expiry, then user lookup and block check) → `requireRole` → route handler with ownership filter.
