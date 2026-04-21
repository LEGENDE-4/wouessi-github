const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');

const prisma = new PrismaClient();

// ── Session Auth ──────────────────────────────────────────────────────────────

async function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!session || session.expiresAt < new Date()) {
    return res.status(401).json({ error: 'Session expired' });
  }

  req.user = session.user;
  next();
}

async function requireAdmin(req, res, next) {
  // Support legacy ADMIN_KEY header for CLI/internal use
  const adminKey = req.headers['x-admin-key'];
  if (adminKey && adminKey === process.env.ADMIN_KEY) {
    req.user = { role: 'ADMIN', plan: 'AGENCY', id: 'admin' };
    return next();
  }

  // Session-based admin check
  const token = extractToken(req);
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!session || session.expiresAt < new Date()) {
    return res.status(401).json({ error: 'Session expired' });
  }

  if (session.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  req.user = session.user;
  next();
}

function requirePlan(...plans) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!plans.includes(req.user.plan)) {
      return res.status(403).json({
        error: 'Plan upgrade required',
        requiredPlan: plans[0],
        currentPlan: req.user.plan,
      });
    }
    next();
  };
}

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) return authHeader.slice(7);
  return req.cookies?.session_token || null;
}

// ── Password ──────────────────────────────────────────────────────────────────

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const inputHash = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(inputHash, 'hex'));
}

// ── Session Management ─────────────────────────────────────────────────────────

async function createSession(userId) {
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  return prisma.session.create({
    data: { userId, expiresAt },
  });
}

async function deleteSession(token) {
  return prisma.session.deleteMany({ where: { token } });
}

// ── Plan Limits ────────────────────────────────────────────────────────────────

const PLAN_LIMITS = {
  FREE: {
    maxLeadPreviews: 5,
    canExport: false,
    canAccessAudit: false,
    maxOrdersPerMonth: 1,
    label: 'Free',
  },
  PRO: {
    maxLeadPreviews: 50,
    canExport: true,
    canAccessAudit: true,
    maxOrdersPerMonth: 10,
    label: 'Pro',
  },
  AGENCY: {
    maxLeadPreviews: -1, // unlimited
    canExport: true,
    canAccessAudit: true,
    maxOrdersPerMonth: -1,
    label: 'Agency',
  },
};

function getPlanLimits(plan) {
  return PLAN_LIMITS[plan] || PLAN_LIMITS.FREE;
}

module.exports = {
  requireAuth,
  requireAdmin,
  requirePlan,
  hashPassword,
  verifyPassword,
  createSession,
  deleteSession,
  getPlanLimits,
  extractToken,
};
