require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
const Stripe = require('stripe');

const { calculateWPS, detectIndustry, getPricePerLead } = require('./scoring');
const { generateOutreachHook, generateAuditFindings } = require('./outreach');
const { leadsToCSV, leadsToExcel } = require('./export');
const { PACKS, SUBSCRIPTION_PLANS, applyDiscount } = require('./pricing');
const {
  requireAuth, requireAdmin, requirePlan,
  hashPassword, verifyPassword, createSession, deleteSession,
  getPlanLimits,
} = require('./auth');
const {
  sendEmail, orderDeliveryEmail, welcomeEmail, passwordResetEmail,
} = require('./email');

const prisma = new PrismaClient();
const app = express();
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;

// ── Middleware ─────────────────────────────────────────────────────────────────

app.use(cors({ origin: process.env.BASE_URL, credentials: true }));
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, '../public')));

// ── Health Check ───────────────────────────────────────────────────────────────

app.get('/api/health', (req, res) => res.json({ ok: true, version: '3.0.0' }));

// ═══════════════════════════════════════════════════════════════════════════════
// AUTH ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/auth/signup
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { email, password, name } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (existing) return res.status(409).json({ error: 'Email already in use' });

    const verifyToken = crypto.randomBytes(32).toString('hex');
    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        passwordHash: await hashPassword(password),
        name,
        verifyToken,
      },
    });

    const verifyUrl = `${process.env.BASE_URL}/api/auth/verify?token=${verifyToken}`;
    const { subject, html } = welcomeEmail({ name, verifyUrl });
    await sendEmail({ to: email, subject, html }).catch(() => {});

    const session = await createSession(user.id);
    res.status(201).json({
      token: session.token,
      user: safeUser(user),
    });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Signup failed' });
  }
});

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    const session = await createSession(user.id);
    res.json({ token: session.token, user: safeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/logout
app.post('/api/auth/logout', requireAuth, async (req, res) => {
  const token = req.headers.authorization?.slice(7);
  await deleteSession(token).catch(() => {});
  res.json({ ok: true });
});

// GET /api/auth/me
app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: safeUser(req.user), limits: getPlanLimits(req.user.plan) });
});

// GET /api/auth/verify
app.get('/api/auth/verify', async (req, res) => {
  const { token } = req.query;
  const user = await prisma.user.findFirst({ where: { verifyToken: token } });
  if (!user) return res.status(400).send('Invalid or expired verification link');
  await prisma.user.update({ where: { id: user.id }, data: { emailVerified: true, verifyToken: null } });
  res.redirect(`${process.env.BASE_URL}/dashboard?verified=1`);
});

// POST /api/auth/forgot-password
app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) return res.json({ ok: true }); // don't leak existence

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(Date.now() + 3600 * 1000); // 1h
    await prisma.user.update({ where: { id: user.id }, data: { resetToken, resetTokenExpiry } });

    const resetUrl = `${process.env.BASE_URL}/reset-password?token=${resetToken}`;
    const { subject, html } = passwordResetEmail({ name: user.name, resetUrl });
    await sendEmail({ to: email, subject, html });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to send reset email' });
  }
});

// POST /api/auth/reset-password
app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body;
    const user = await prisma.user.findFirst({
      where: { resetToken: token, resetTokenExpiry: { gt: new Date() } },
    });
    if (!user) return res.status(400).json({ error: 'Invalid or expired token' });

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(password), resetToken: null, resetTokenExpiry: null },
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Reset failed' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// PUBLIC MARKETPLACE ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/packs
app.get('/api/packs', async (req, res) => {
  const packs = await prisma.pack.findMany({
    where: { active: true },
    orderBy: { sortOrder: 'asc' },
  });
  res.json(packs.length > 0 ? packs : PACKS);
});

// GET /api/industries
app.get('/api/industries', async (req, res) => {
  const counts = await prisma.lead.groupBy({
    by: ['industry'],
    where: { status: 'AVAILABLE' },
    _count: { id: true },
    orderBy: { _count: { id: 'desc' } },
  });
  res.json(counts.map((c) => ({ industry: c.industry, count: c._count.id })));
});

// GET /api/leads/preview — paginated, masked contact info
app.get('/api/leads/preview', async (req, res) => {
  const { page = 1, limit = 12, tier, industry, city } = req.query;
  const skip = (Number(page) - 1) * Number(limit);

  const where = { status: 'AVAILABLE' };
  if (tier) where.tier = tier;
  if (industry) where.industry = industry;
  if (city) where.city = { contains: city, mode: 'insensitive' };

  const [leads, total] = await Promise.all([
    prisma.lead.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { wps: 'desc' },
      select: {
        id: true, businessName: true, category: true, industry: true,
        city: true, country: true, tier: true, wps: true,
        conversionPct: true, pricePerLead: true, rating: true,
        reviewCount: true, auditFindings: true,
        // Mask contact info
        phone: false, email: false,
      },
    }),
    prisma.lead.count({ where }),
  ]);

  res.json({ leads, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
});

// GET /api/plans
app.get('/api/plans', (req, res) => {
  const plans = Object.entries(SUBSCRIPTION_PLANS).map(([key, p]) => ({
    id: key,
    name: p.name,
    price: p.price,
    features: p.features,
    limits: p.limits,
  }));
  res.json(plans);
});

// ═══════════════════════════════════════════════════════════════════════════════
// CHECKOUT & PAYMENT ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/checkout/initiate
app.post('/api/checkout/initiate', async (req, res) => {
  try {
    const { packSlug, email, name, provider = 'stripe' } = req.body;

    // Find pack
    const pack = await prisma.pack.findUnique({ where: { slug: packSlug } });
    const packDef = pack || PACKS.find((p) => p.slug === packSlug);
    if (!packDef) return res.status(404).json({ error: 'Pack not found' });

    // Create order
    const order = await prisma.order.create({
      data: {
        guestEmail: email,
        guestName: name,
        packId: pack?.id,
        amount: packDef.price,
        currency: 'USD',
        paymentProvider: provider,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    if (provider === 'stripe' && stripe) {
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [{
          price_data: {
            currency: 'usd',
            product_data: { name: `${packDef.name} Pack — ${packDef.leadCount} Leads` },
            unit_amount: Math.round(packDef.price * 100),
          },
          quantity: 1,
        }],
        mode: 'payment',
        customer_email: email,
        metadata: { orderId: order.id },
        success_url: `${process.env.BASE_URL}/thank-you?order=${order.id}`,
        cancel_url: `${process.env.BASE_URL}/shop`,
      });

      await prisma.order.update({ where: { id: order.id }, data: { paymentId: session.id } });
      return res.json({ redirectUrl: session.url });
    }

    if (provider === 'paypal') {
      const paypalUrl = await createPayPalOrder(order, packDef);
      return res.json({ redirectUrl: paypalUrl });
    }

    // Manual / PayBridge
    return res.json({ orderId: order.id, message: 'Order created. Complete payment manually.' });
  } catch (err) {
    console.error('Checkout error:', err);
    res.status(500).json({ error: 'Checkout failed' });
  }
});

// POST /api/webhooks/stripe
app.post('/api/webhooks/stripe', async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send(`Webhook error: ${err.message}`);
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const orderId = session.metadata?.orderId;
    if (orderId) await fulfillOrder(orderId);
  }

  if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.created') {
    await syncSubscription(event.data.object);
  }

  res.json({ received: true });
});

// POST /api/checkout/subscription
app.post('/api/checkout/subscription', requireAuth, async (req, res) => {
  try {
    const { planId } = req.body;
    const plan = SUBSCRIPTION_PLANS[planId];
    if (!plan || !plan.stripePriceId) return res.status(400).json({ error: 'Invalid plan' });

    let customerId = req.user.stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: req.user.email,
        name: req.user.name,
      });
      customerId = customer.id;
      await prisma.user.update({ where: { id: req.user.id }, data: { stripeCustomerId: customerId } });
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [{ price: plan.stripePriceId, quantity: 1 }],
      mode: 'subscription',
      metadata: { userId: req.user.id, planId },
      success_url: `${process.env.BASE_URL}/dashboard?upgraded=1`,
      cancel_url: `${process.env.BASE_URL}/pricing`,
    });

    res.json({ redirectUrl: session.url });
  } catch (err) {
    console.error('Subscription checkout error:', err);
    res.status(500).json({ error: 'Failed to create subscription checkout' });
  }
});

// GET /api/download/:token
app.get('/api/download/:token', async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { downloadToken: req.params.token },
    include: { leads: { include: { lead: true } } },
  });

  if (!order) return res.status(404).json({ error: 'Invalid download link' });
  if (order.status !== 'DELIVERED') return res.status(403).json({ error: 'Order not yet fulfilled' });
  if (order.expiresAt && order.expiresAt < new Date()) return res.status(410).json({ error: 'Download link expired' });
  if (order.downloadCount >= order.maxDownloads) return res.status(429).json({ error: 'Download limit reached' });

  const leads = order.leads.map((ol) => ol.lead);
  const format = req.query.format || 'excel';

  await prisma.order.update({ where: { id: order.id }, data: { downloadCount: { increment: 1 } } });

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="wouessi-leads-${order.id}.csv"`);
    return res.send(leadsToCSV(leads));
  }

  const buffer = await leadsToExcel(leads);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="wouessi-leads-${order.id}.xlsx"`);
  res.send(buffer);
});

// GET /api/order/:id/status
app.get('/api/order/:id/status', async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    select: { status: true, downloadToken: true, deliveredAt: true },
  });
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
});

// ═══════════════════════════════════════════════════════════════════════════════
// DASHBOARD ROUTES (authenticated users)
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/dashboard/stats
app.get('/api/dashboard/stats', requireAuth, async (req, res) => {
  const userId = req.user.id;
  const [orders, totalSpent] = await Promise.all([
    prisma.order.findMany({
      where: { userId, status: { in: ['PAID', 'DELIVERED'] } },
      include: { pack: true, leads: { include: { lead: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.order.aggregate({
      where: { userId, status: { in: ['PAID', 'DELIVERED'] } },
      _sum: { amount: true },
    }),
  ]);

  const totalLeads = orders.reduce((sum, o) => sum + o.leads.length, 0);

  res.json({
    plan: req.user.plan,
    limits: getPlanLimits(req.user.plan),
    totalOrders: orders.length,
    totalLeads,
    totalSpent: totalSpent._sum.amount || 0,
    recentOrders: orders.map((o) => ({
      id: o.id,
      packName: o.pack?.name || 'Custom',
      amount: o.amount,
      status: o.status,
      leadCount: o.leads.length,
      downloadToken: o.downloadToken,
      createdAt: o.createdAt,
    })),
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADMIN ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/admin/stats
app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  const [leads, orders, revenue, tierDist] = await Promise.all([
    prisma.lead.count(),
    prisma.order.count({ where: { status: { in: ['PAID', 'DELIVERED'] } } }),
    prisma.order.aggregate({
      where: { status: { in: ['PAID', 'DELIVERED'] } },
      _sum: { amount: true },
    }),
    prisma.lead.groupBy({ by: ['tier'], _count: { id: true } }),
  ]);

  res.json({
    totalLeads: leads,
    totalOrders: orders,
    totalRevenue: revenue._sum.amount || 0,
    tierDistribution: tierDist.reduce((acc, t) => ({ ...acc, [t.tier]: t._count.id }), {}),
  });
});

// GET /api/admin/leads
app.get('/api/admin/leads', requireAdmin, async (req, res) => {
  const { page = 1, limit = 50, tier, status, industry, search } = req.query;
  const skip = (Number(page) - 1) * Number(limit);
  const where = {};
  if (tier) where.tier = tier;
  if (status) where.status = status;
  if (industry) where.industry = industry;
  if (search) where.businessName = { contains: search, mode: 'insensitive' };

  const [leads, total] = await Promise.all([
    prisma.lead.findMany({ where, skip, take: Number(limit), orderBy: { wps: 'desc' } }),
    prisma.lead.count({ where }),
  ]);

  res.json({ leads, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
});

// POST /api/admin/leads
app.post('/api/admin/leads', requireAdmin, async (req, res) => {
  try {
    const data = req.body;
    const { wps, tier, conversionPct } = calculateWPS(data);
    const industry = detectIndustry(data.category);
    const pricePerLead = getPricePerLead(tier);
    const auditFindings = generateAuditFindings({ ...data, industry });
    const outreachHook = generateOutreachHook({ ...data, industry });

    const lead = await prisma.lead.create({
      data: { ...data, wps, tier, conversionPct, industry, pricePerLead, auditFindings, outreachHook },
    });
    res.status(201).json(lead);
  } catch (err) {
    console.error('Create lead error:', err);
    res.status(500).json({ error: 'Failed to create lead', detail: err.message });
  }
});

// PUT /api/admin/leads/:id
app.put('/api/admin/leads/:id', requireAdmin, async (req, res) => {
  const lead = await prisma.lead.update({ where: { id: req.params.id }, data: req.body });
  res.json(lead);
});

// POST /api/admin/leads/:id/rescore
app.post('/api/admin/leads/:id/rescore', requireAdmin, async (req, res) => {
  const existing = await prisma.lead.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Lead not found' });

  const { wps, tier, conversionPct } = calculateWPS(existing);
  const industry = detectIndustry(existing.category);
  const pricePerLead = getPricePerLead(tier);
  const auditFindings = generateAuditFindings({ ...existing, industry });
  const outreachHook = generateOutreachHook({ ...existing, industry });

  const updated = await prisma.lead.update({
    where: { id: req.params.id },
    data: { wps, tier, conversionPct, industry, pricePerLead, auditFindings, outreachHook },
  });
  res.json(updated);
});

// GET /api/admin/orders
app.get('/api/admin/orders', requireAdmin, async (req, res) => {
  const { page = 1, limit = 50, status } = req.query;
  const skip = (Number(page) - 1) * Number(limit);
  const where = status ? { status } : {};

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where, skip, take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: { pack: true, user: { select: { email: true, name: true } } },
    }),
    prisma.order.count({ where }),
  ]);

  res.json({ orders, total });
});

// POST /api/admin/orders/:id/deliver
app.post('/api/admin/orders/:id/deliver', requireAdmin, async (req, res) => {
  await fulfillOrder(req.params.id);
  const order = await prisma.order.findUnique({ where: { id: req.params.id } });
  res.json(order);
});

// POST /api/admin/payments/manual-confirm
app.post('/api/admin/payments/manual-confirm', requireAdmin, async (req, res) => {
  const { orderId } = req.body;
  await fulfillOrder(orderId);
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  res.json(order);
});

// GET /api/admin/export
app.get('/api/admin/export', requireAdmin, async (req, res) => {
  const { tier, industry, format = 'excel' } = req.query;
  const where = {};
  if (tier) where.tier = tier;
  if (industry) where.industry = industry;

  const leads = await prisma.lead.findMany({ where, orderBy: { wps: 'desc' } });

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="all-leads.csv"');
    return res.send(leadsToCSV(leads));
  }

  const buffer = await leadsToExcel(leads, 'All Leads Export');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="all-leads.xlsx"');
  res.send(buffer);
});

// GET /api/admin/users
app.get('/api/admin/users', requireAdmin, async (req, res) => {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: { id: true, email: true, name: true, plan: true, role: true, createdAt: true, emailVerified: true },
  });
  res.json(users);
});

// ═══════════════════════════════════════════════════════════════════════════════
// SPA FALLBACK
// ═══════════════════════════════════════════════════════════════════════════════

app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

async function fulfillOrder(orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { pack: true },
  });
  if (!order || order.status === 'DELIVERED') return;

  const pack = order.pack || PACKS.find((p) => p.slug === 'starter');
  const leadCount = pack?.leadCount || 10;
  const minTier = pack?.minTier || 'C';

  // Select matching leads
  const tierOrder = ['APLUS', 'A', 'B', 'C'];
  const tierIndex = tierOrder.indexOf(minTier);
  const eligibleTiers = tierOrder.slice(0, tierIndex + 1);

  const leads = await prisma.lead.findMany({
    where: { status: 'AVAILABLE', tier: { in: eligibleTiers } },
    orderBy: { wps: 'desc' },
    take: leadCount,
  });

  await prisma.$transaction([
    prisma.order.update({
      where: { id: orderId },
      data: { status: 'DELIVERED', deliveredAt: new Date() },
    }),
    ...leads.map((l) =>
      prisma.orderLead.create({ data: { orderId, leadId: l.id } })
    ),
    prisma.lead.updateMany({
      where: { id: { in: leads.map((l) => l.id) } },
      data: { status: 'SOLD' },
    }),
  ]);

  // Send delivery email
  const email = order.guestEmail;
  if (email) {
    const downloadUrl = `${process.env.BASE_URL}/api/download/${order.downloadToken}`;
    const { subject, html } = orderDeliveryEmail({
      name: order.guestName,
      packName: pack?.name || 'Custom',
      downloadUrl,
      expiresAt: order.expiresAt || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      leadCount: leads.length,
    });
    await sendEmail({ to: email, subject, html }).catch((e) => console.error('Email error:', e));
  }
}

async function createPayPalOrder(order, pack) {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  const base = process.env.PAYPAL_ENV === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';

  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const tokenRes = await fetch(`${base}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  const { access_token } = await tokenRes.json();

  const orderRes = await fetch(`${base}/v2/checkout/orders`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: order.id,
        amount: { currency_code: 'USD', value: String(pack.price) },
        description: `${pack.name} Lead Pack`,
      }],
      application_context: {
        return_url: `${process.env.BASE_URL}/api/payments/paypal/capture?orderId=${order.id}`,
        cancel_url: `${process.env.BASE_URL}/shop`,
      },
    }),
  });

  const paypalOrder = await orderRes.json();
  const approveLink = paypalOrder.links?.find((l) => l.rel === 'approve')?.href;
  await prisma.order.update({ where: { id: order.id }, data: { paymentId: paypalOrder.id } });
  return approveLink;
}

async function syncSubscription(subscription) {
  const customerId = subscription.customer;
  const user = await prisma.user.findUnique({ where: { stripeCustomerId: customerId } });
  if (!user) return;

  const priceId = subscription.items.data[0]?.price?.id;
  let plan = 'FREE';
  if (priceId === process.env.STRIPE_PRO_PRICE_ID) plan = 'PRO';
  if (priceId === process.env.STRIPE_AGENCY_PRICE_ID) plan = 'AGENCY';

  await prisma.user.update({
    where: { id: user.id },
    data: {
      plan,
      stripeSubId: subscription.id,
      planExpiresAt: subscription.status === 'active'
        ? new Date(subscription.current_period_end * 1000)
        : null,
    },
  });
}

function safeUser(user) {
  const { passwordHash, verifyToken, resetToken, resetTokenExpiry, ...safe } = user;
  return safe;
}

// ── Boot ──────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🚀 Wouessi Prospects v3.0 running on port ${PORT}`);
  console.log(`   Shop:  ${process.env.BASE_URL || `http://localhost:${PORT}`}/shop`);
  console.log(`   Admin: ${process.env.BASE_URL || `http://localhost:${PORT}`}/admin`);
  console.log(`   Docs:  ${process.env.BASE_URL || `http://localhost:${PORT}`}/api/health\n`);
});

module.exports = app;
