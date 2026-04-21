# Wouessi Prospects™ v3.0 — SaaS Lead Intelligence Platform

> **Plain JS · No TypeScript · Docker Ready · Auth + Subscriptions**

A full B2B lead intelligence SaaS: landing page, user auth, subscription plans, lead marketplace, admin console, and instant Excel/CSV delivery.

---

## What's New in v3

| Feature | v2 | v3 |
|---------|----|----|
| User auth | ❌ | ✅ Login/signup/sessions |
| Subscription plans | ❌ | ✅ Free / Pro ($49) / Agency ($149) |
| User dashboard | ❌ | ✅ Orders, stats, plan management |
| Landing page | ❌ | ✅ Full marketing page |
| Password reset | ❌ | ✅ Email-based reset flow |
| Email verification | ❌ | ✅ Verify on signup |
| Per-user order history | ❌ | ✅ Orders linked to users |

---

## Architecture

```
┌────────────────────────────────────────────────────────┐
│  Express.js (plain JS)                                  │
│                                                         │
│  Public          Auth             Admin                 │
│  /               POST /auth/login GET /admin/stats      │
│  /shop           POST /auth/signup GET /admin/leads     │
│  /api/packs      GET  /auth/me    GET /admin/orders     │
│  /api/leads      POST /auth/logout                      │
│                                                         │
│  Dashboard       Checkout         Webhooks              │
│  /dashboard      POST /checkout/… POST /webhooks/stripe │
│  /api/dashboard  GET  /download/… POST /webhooks/sub    │
│                                                         │
│  ┌─────────────────────────────────────────────────┐   │
│  │  Prisma ORM → PostgreSQL 16                     │   │
│  │  User · Session · Lead · Pack · Order · OrderLead│   │
│  └─────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────┘
```

---

## Quick Start (Docker)

```bash
git clone <repo> wouessi-prospects
cd wouessi-prospects
cp .env.example .env
# Edit .env — minimum: ADMIN_KEY, POSTGRES_PASSWORD
docker compose up -d
```

**URLs:**
- `http://localhost:3000` — Landing page
- `http://localhost:3000/shop` — Marketplace
- `http://localhost:3000/login` — User login
- `http://localhost:3000/signup` — User signup
- `http://localhost:3000/dashboard` — User dashboard
- `http://localhost:3000/admin` — Admin console

---

## Quick Start (Local)

```bash
npm install
cp .env.example .env        # edit DATABASE_URL
npm run setup               # generate + push + seed
npm run dev                 # nodemon watch mode
```

---

## Subscription Plans Setup (Stripe)

1. Create two products in Stripe Dashboard
2. Copy their Price IDs to `.env`:

```env
STRIPE_PRO_PRICE_ID=price_abc123
STRIPE_AGENCY_PRICE_ID=price_xyz456
```

3. Add subscription webhook events:
   - `checkout.session.completed`
   - `customer.subscription.updated`
   - `customer.subscription.created`

---

## Plans & Limits

| Plan | Price | Lead Previews | Orders/mo | Export | Audit |
|------|-------|--------------|-----------|--------|-------|
| Free | $0 | 5/mo | 1 | ❌ | ❌ |
| Pro | $49/mo | 50/mo | 10 | ✅ | ✅ |
| Agency | $149/mo | Unlimited | Unlimited | ✅ | ✅ |

---

## Lead Pack Pricing

| Pack | Leads | Min Tier | A+ % | Price |
|------|-------|----------|------|-------|
| Starter | 10 | C | — | $29 |
| Pro | 25 | B | 40% | $79 |
| Agency | 100 | B | 50% | $249 |
| Premium | 50 | A+ | 100% | $199 |

---

## WPS Scoring Formula

```
WPS = Need(30) + Commercial(25) + Contactability(20)
    + Urgency(15) + VisibilityGap(10) + CategoryBonus(10) - Penalties(9)
```

Goldmine rule: `poorWebsite + 20+ reviews + contact` → WPS forced ≥ 90

---

## File Structure

```
wouessi-prospects/
├── src/
│   ├── index.js       ← Express server + all routes
│   ├── auth.js        ← Sessions, hashing, middleware
│   ├── scoring.js     ← WPS engine v2
│   ├── outreach.js    ← Industry-specific hooks
│   ├── pricing.js     ← Packs + subscription plans
│   ├── export.js      ← Excel + CSV generation
│   ├── email.js       ← Templates + Resend/SendGrid
│   └── seed.js        ← 20 demo leads
├── public/
│   ├── index.html     ← Landing page
│   ├── auth.html      ← Login + Signup
│   ├── dashboard.html ← User dashboard
│   ├── shop.html      ← Public marketplace
│   ├── admin.html     ← Admin console
│   └── thank-you.html ← Post-payment
├── prisma/
│   └── schema.prisma  ← User/Session/Lead/Pack/Order
├── docker-compose.yml
├── Dockerfile
├── docker-entrypoint.sh
├── package.json
└── .env.example
```

---

## API Reference

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/signup` | Register new user |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/logout` | Logout (session) |
| GET | `/api/auth/me` | Current user + limits |
| GET | `/api/auth/verify` | Verify email token |
| POST | `/api/auth/forgot-password` | Send reset email |
| POST | `/api/auth/reset-password` | Set new password |

### Public
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/packs` | Available packs |
| GET | `/api/plans` | Subscription plans |
| GET | `/api/leads/preview` | Paginated lead previews |
| GET | `/api/industries` | Industry counts |

### Checkout
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/checkout/initiate` | Start pack checkout |
| POST | `/api/checkout/subscription` | Start subscription checkout |
| GET | `/api/download/:token` | Download fulfilled order |
| GET | `/api/order/:id/status` | Check order status |

### Dashboard (auth required)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/dashboard/stats` | User stats + orders |

### Admin (x-admin-key or session)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/admin/stats` | Platform stats |
| GET/POST | `/api/admin/leads` | List/create leads |
| PUT | `/api/admin/leads/:id` | Update lead |
| POST | `/api/admin/leads/:id/rescore` | Re-score lead |
| GET | `/api/admin/orders` | All orders |
| POST | `/api/admin/orders/:id/deliver` | Force deliver |
| POST | `/api/admin/payments/manual-confirm` | Confirm without webhook |
| GET | `/api/admin/export` | Export Excel/CSV |
| GET | `/api/admin/users` | List users |

---

## Production Checklist

- [ ] Set strong `ADMIN_KEY`
- [ ] Set `BASE_URL` to your domain
- [ ] Configure Stripe + webhook
- [ ] Add `STRIPE_PRO_PRICE_ID` and `STRIPE_AGENCY_PRICE_ID`
- [ ] Configure Resend or SendGrid
- [ ] Set strong `POSTGRES_PASSWORD`
- [ ] Use HTTPS (Nginx / Cloudflare)
- [ ] Regular database backups

---

## Support

**Wouessi Inc.** · Toronto, ON · contact@wouessi.com · wouessi.com
