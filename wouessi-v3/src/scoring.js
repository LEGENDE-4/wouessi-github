// ── WPS Scoring Engine v2 ─────────────────────────────────────────────────────
// Wouessi Prospect Score: 0–100, determines tier and price per lead

const CATEGORY_WEIGHTS = {
  'dental clinic': 10,
  dentist: 10,
  doctor: 9.5,
  'medical clinic': 9.5,
  lawyer: 9.5,
  'law firm': 9.5,
  accountant: 9,
  'accounting firm': 9,
  'real estate': 8.5,
  'real estate agent': 8.5,
  restaurant: 8,
  'hair salon': 8,
  'beauty salon': 8,
  spa: 8,
  gym: 7.5,
  'fitness center': 7.5,
  plumber: 7.5,
  electrician: 7.5,
  'auto repair': 7,
  mechanic: 7,
  hotel: 7,
  'bed and breakfast': 7,
  photographer: 6.5,
  'event planner': 6.5,
  'cleaning service': 6,
  contractor: 6,
};

const INDUSTRY_MAP = {
  dental: ['dental', 'dentist', 'orthodontist'],
  medical: ['doctor', 'medical', 'clinic', 'pharmacy', 'optician', 'chiropractor'],
  legal: ['lawyer', 'law firm', 'attorney', 'notary'],
  finance: ['accountant', 'accounting', 'financial', 'tax', 'bookkeeping'],
  realestate: ['real estate', 'realtor', 'property'],
  hospitality: ['restaurant', 'cafe', 'bar', 'hotel', 'catering', 'bakery'],
  beauty: ['salon', 'spa', 'barber', 'nail', 'beauty', 'aesthetics'],
  fitness: ['gym', 'fitness', 'yoga', 'pilates', 'crossfit'],
  trades: ['plumber', 'electrician', 'contractor', 'hvac', 'roofing', 'landscaping'],
  auto: ['auto', 'mechanic', 'car wash', 'tire', 'detailing'],
  events: ['photographer', 'videographer', 'event', 'wedding', 'florist'],
  other: [],
};

function detectIndustry(category = '') {
  const lower = category.toLowerCase();
  for (const [industry, keywords] of Object.entries(INDUSTRY_MAP)) {
    if (keywords.some((k) => lower.includes(k))) return industry;
  }
  return 'other';
}

function calculateWPS(lead) {
  const {
    hasPhone = false,
    hasEmail = false,
    hasWhatsapp = false,
    websiteOnGoogleMaps = false,
    websiteFoundExternally = false,
    poorWebsite = false,
    competitorsHaveWebsites = false,
    rating = 0,
    reviewCount = 0,
    recentReviewCount = 0,
    photoCount = 0,
    category = '',
  } = lead;

  const hasWebsite = websiteOnGoogleMaps || websiteFoundExternally;
  let score = 0;

  // ── Need Score (30 pts) ──────────────────────────────────────────────────────
  if (!hasWebsite) {
    score += 30;
  } else if (poorWebsite) {
    score += 20;
  } else {
    score += 5;
  }

  // ── Commercial Signals (25 pts) ───────────────────────────────────────────────
  if (reviewCount >= 100) score += 25;
  else if (reviewCount >= 50) score += 20;
  else if (reviewCount >= 20) score += 15;
  else if (reviewCount >= 10) score += 10;
  else if (reviewCount >= 5) score += 5;
  else score += 2;

  if (rating >= 4.5) score += 5;
  else if (rating >= 4.0) score += 3;
  else if (rating >= 3.5) score += 1;

  if (recentReviewCount >= 5) score += 5;

  if (photoCount >= 20) score += 5;
  else if (photoCount >= 10) score += 3;

  // Cap commercial at 25
  score = Math.min(score, 30 + 25);

  // ── Contactability (20 pts) ────────────────────────────────────────────────
  let contactScore = 0;
  if (hasPhone) contactScore += 10;
  if (hasEmail) contactScore += 8;
  if (hasWhatsapp) contactScore += 5;
  score += Math.min(contactScore, 20);

  // ── Urgency (15 pts) ──────────────────────────────────────────────────────
  const catLower = category.toLowerCase();
  const highUrgency = ['dental', 'doctor', 'medical', 'lawyer', 'plumber', 'electrician'];
  const midUrgency = ['restaurant', 'salon', 'spa', 'gym', 'hotel'];

  if (highUrgency.some((k) => catLower.includes(k))) {
    score += 15;
  } else if (midUrgency.some((k) => catLower.includes(k))) {
    score += 10;
  } else {
    score += 5;
  }

  // ── Visibility Gap (10 pts) ────────────────────────────────────────────────
  if (!hasWebsite && competitorsHaveWebsites) score += 10;
  else if (!hasWebsite) score += 7;
  else if (poorWebsite && competitorsHaveWebsites) score += 5;
  else score += 2;

  // ── Category Bonus (10 pts) ────────────────────────────────────────────────
  const weight = getCategoryWeight(category);
  score += weight;

  // ── Penalties ─────────────────────────────────────────────────────────────
  if (reviewCount === 0) score -= 5;
  if (!hasPhone && !hasEmail) score -= 9;

  // ── Goldmine Rule ─────────────────────────────────────────────────────────
  if (poorWebsite && reviewCount >= 20 && (hasPhone || hasEmail)) {
    score = Math.max(score, 90);
  }

  const wps = Math.max(0, Math.min(100, Math.round(score)));
  return { wps, tier: getTier(wps), conversionPct: getConversion(wps) };
}

function getCategoryWeight(category = '') {
  const lower = category.toLowerCase();
  for (const [key, weight] of Object.entries(CATEGORY_WEIGHTS)) {
    if (lower.includes(key)) return weight;
  }
  return 5; // default
}

function getTier(wps) {
  if (wps >= 85) return 'APLUS';
  if (wps >= 70) return 'A';
  if (wps >= 55) return 'B';
  return 'C';
}

function getConversion(wps) {
  if (wps >= 85) return 87;
  if (wps >= 70) return 77;
  if (wps >= 55) return 62;
  return 45;
}

function getPricePerLead(tier) {
  const prices = { APLUS: 12, A: 6, B: 3, C: 1.5 };
  return prices[tier] ?? 1.5;
}

module.exports = { calculateWPS, detectIndustry, getTier, getConversion, getPricePerLead };
