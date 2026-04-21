// ── Pack Definitions ──────────────────────────────────────────────────────────

const PACKS = [
  {
    slug: 'starter',
    name: 'Starter',
    description: '10 verified leads across all tiers. Great for testing the platform.',
    leadCount: 10,
    minTier: 'C',
    aplusPct: 0,
    price: 29,
    badge: null,
  },
  {
    slug: 'pro',
    name: 'Pro',
    description: '25 high-quality leads, 40% guaranteed A+ tier.',
    leadCount: 25,
    minTier: 'B',
    aplusPct: 40,
    price: 79,
    badge: 'Most Popular',
  },
  {
    slug: 'agency',
    name: 'Agency',
    description: '100 leads, 50% A+ tier. Built for sales teams at scale.',
    leadCount: 100,
    minTier: 'B',
    aplusPct: 50,
    price: 249,
    badge: 'Best Value',
  },
  {
    slug: 'premium',
    name: 'Premium',
    description: '50 exclusive A+ leads only. Highest conversion probability.',
    leadCount: 50,
    minTier: 'APLUS',
    aplusPct: 100,
    price: 199,
    badge: 'A+ Only',
  },
];

// ── Volume Discount ────────────────────────────────────────────────────────────

function getDiscount(leadCount) {
  if (leadCount >= 200) return 0.25;
  if (leadCount >= 100) return 0.2;
  if (leadCount >= 50) return 0.15;
  if (leadCount >= 25) return 0.1;
  return 0;
}

function applyDiscount(price, leadCount) {
  const discount = getDiscount(leadCount);
  return +(price * (1 - discount)).toFixed(2);
}

// ── Subscription Plans ─────────────────────────────────────────────────────────

const SUBSCRIPTION_PLANS = {
  FREE: {
    name: 'Free',
    price: 0,
    stripePriceId: null,
    features: [
      '5 lead previews per month',
      'Basic marketplace access',
      '1 order per month',
      'Email support',
    ],
    limits: { leadsPerMonth: 5, ordersPerMonth: 1, export: false, audit: false },
  },
  PRO: {
    name: 'Pro',
    price: 49,
    stripePriceId: process.env.STRIPE_PRO_PRICE_ID,
    features: [
      '50 lead previews per month',
      'Full audit reports',
      '10 orders per month',
      'CSV & Excel export',
      'Priority support',
    ],
    limits: { leadsPerMonth: 50, ordersPerMonth: 10, export: true, audit: true },
  },
  AGENCY: {
    name: 'Agency',
    price: 149,
    stripePriceId: process.env.STRIPE_AGENCY_PRICE_ID,
    features: [
      'Unlimited lead previews',
      'Full audit reports',
      'Unlimited orders',
      'CSV & Excel export',
      'Dedicated support',
      'API access',
    ],
    limits: { leadsPerMonth: -1, ordersPerMonth: -1, export: true, audit: true },
  },
};

module.exports = { PACKS, SUBSCRIPTION_PLANS, getDiscount, applyDiscount };
