// ── Outreach Hook Generator ───────────────────────────────────────────────────
// Generates industry-specific, personalized outreach hooks for each lead

const HOOKS = {
  dental: [
    'Most patients Google "dentist near me" before booking — without a website, you\'re invisible to 73% of new patients.',
    'Your practice has {reviews} verified reviews but no website to capture that trust. That\'s leaving appointments on the table.',
    'Competitors in {city} with websites book 2.4x more new patients. Your window to dominate local search is still open.',
  ],
  medical: [
    'Patients research providers online before their first visit. A strong web presence converts that research into appointments.',
    '{reviews} patients trust your practice enough to leave reviews — a website turns that social proof into bookings.',
    'In {city}, 68% of patients choose their provider based on online presence. You have the reviews; you need the platform.',
  ],
  legal: [
    'Potential clients Google lawyers before calling. Without a website, that call never happens.',
    'Your {reviews} client reviews demonstrate strong credibility — a professional site makes that credibility findable.',
    'Legal clients research thoroughly before committing. A site with your reviews could triple your inbound inquiries.',
  ],
  finance: [
    'Businesses look for accountants online. Your expertise deserves a digital presence that matches your offline reputation.',
    '{reviews} satisfied clients is a powerful asset — a website turns it into a referral engine.',
    'Tax season is 12 months of prospecting for the right firm. A website keeps you in the room.',
  ],
  realestate: [
    '90% of home buyers start their search online. Your listings need a site, not just a portal.',
    'Your {reviews} reviews in {city} put you ahead — a professional site would put you on top.',
    'Buyers and sellers both vet agents online. A strong web presence is your highest-ROI marketing spend.',
  ],
  hospitality: [
    'Diners check menus, photos, and reviews online before choosing a restaurant. Be findable before they\'re hungry.',
    '{reviews} reviews is serious social proof — a website with online booking could add 30+ covers per week.',
    'Google Maps drives 40% of restaurant discovery in {city}. Your visibility gap is a real revenue gap.',
  ],
  beauty: [
    'Clients book salons online. Without booking integration, you\'re losing appointments to competitors who have it.',
    'Your {reviews} reviews make you a local favourite — a website makes you the obvious first choice for new clients.',
    'Instagram drives awareness; a website converts it into bookings. You need both.',
  ],
  fitness: [
    'New members research gyms online before setting foot inside. Your first impression is digital.',
    '{reviews} members believe in what you do. A website lets that community grow beyond word of mouth.',
    'Free trial signups, class schedules, membership pricing — all things clients look for before joining.',
  ],
  trades: [
    'Homeowners search for tradespeople in emergencies. When they can\'t find you, a competitor gets the call.',
    '{reviews} satisfied customers is rare in this industry — a website turns that trust into a 24/7 referral machine.',
    'Photos of your work + {reviews} reviews + easy contact = the highest-converting trade website formula.',
  ],
  auto: [
    'Car owners Google mechanics before bringing their vehicle in. Reviews + a website = more bookings.',
    'Your {reviews} reviews set you apart from competitors in {city}. A website makes that advantage visible.',
    'Trust is everything in auto repair. Your reviews prove it — a website communicates it before the first call.',
  ],
  events: [
    'Clients book photographers months in advance. They find you — or your competitor — online first.',
    '{reviews} glowing reviews tells the story of your work. A website with a portfolio closes the deal.',
    'Every wedding season starts with Google searches. Make sure your name is the result they find.',
  ],
  other: [
    'Your business has {reviews} reviews and strong local presence — a website turns that into inbound leads.',
    'Online visibility is the lowest-cost way to grow in {city}. Your current gap is your biggest opportunity.',
    'Customers research before buying. Make your business the obvious choice by being findable where they look.',
  ],
};

function generateOutreachHook(lead) {
  const industry = lead.industry || 'other';
  const hooks = HOOKS[industry] || HOOKS.other;
  const template = hooks[Math.floor(Math.random() * hooks.length)];
  return template
    .replace('{reviews}', lead.reviewCount || 'multiple')
    .replace('{city}', lead.city || 'your area');
}

function generateAuditFindings(lead) {
  const findings = [];
  const { websiteOnGoogleMaps, websiteFoundExternally, poorWebsite,
    hasPhone, hasEmail, rating, reviewCount, photoCount, category } = lead;

  const hasWebsite = websiteOnGoogleMaps || websiteFoundExternally;

  if (!hasWebsite) findings.push('No website detected — missing from 73% of discovery searches');
  if (poorWebsite) findings.push('Website detected but poor quality — likely hurting conversions');
  if (!hasPhone) findings.push('No phone number found — critical barrier to first contact');
  if (!hasEmail) findings.push('No email address — limiting async outreach');
  if (rating < 4.0 && reviewCount > 5) findings.push(`Below-average rating (${rating}/5) — reputation risk`);
  if (reviewCount === 0) findings.push('No reviews — trust signals completely missing');
  if (reviewCount < 10) findings.push(`Low review count (${reviewCount}) — below local average`);
  if (photoCount < 5) findings.push('Minimal photos on Google profile — first impression weak');
  if (!websiteOnGoogleMaps && websiteFoundExternally) findings.push('Website not linked on Google Maps — losing discovery traffic');

  const catLower = (category || '').toLowerCase();
  if (catLower.includes('restaurant') && !hasWebsite) {
    findings.push('No online menu — losing diners who research before visiting');
  }
  if ((catLower.includes('doctor') || catLower.includes('dental')) && !hasWebsite) {
    findings.push('No patient portal or online booking — competitors with it win by default');
  }

  return findings.length > 0 ? findings : ['No critical issues detected — strong baseline profile'];
}

module.exports = { generateOutreachHook, generateAuditFindings };
