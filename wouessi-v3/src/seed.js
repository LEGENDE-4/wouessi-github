require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { calculateWPS, detectIndustry, getPricePerLead } = require('./scoring');
const { generateOutreachHook, generateAuditFindings } = require('./outreach');
const { PACKS } = require('./pricing');

const prisma = new PrismaClient();

const RAW_LEADS = [
  { businessName: 'Clinique Dentaire Laval', category: 'dental clinic', city: 'Laval', country: 'CA', phone: '+14509876543', email: 'info@dentistelaval.ca', hasPhone: true, hasEmail: true, rating: 4.8, reviewCount: 127, recentReviewCount: 18, photoCount: 22, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Dr. Sarah Ahmed — Family Medicine', category: 'doctor', city: 'Ottawa', country: 'CA', phone: '+16131234567', email: null, hasPhone: true, hasEmail: false, rating: 4.6, reviewCount: 89, recentReviewCount: 11, photoCount: 8, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Leblanc & Associés — Avocats', category: 'law firm', city: 'Montréal', country: 'CA', phone: '+15141112233', email: 'contact@leblanclegal.ca', hasPhone: true, hasEmail: true, rating: 4.9, reviewCount: 54, recentReviewCount: 7, photoCount: 5, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Bella Rosa Hair Salon', category: 'hair salon', city: 'Toronto', country: 'CA', phone: '+14165557890', email: 'bellarosa@gmail.com', hasPhone: true, hasEmail: true, rating: 4.7, reviewCount: 214, recentReviewCount: 31, photoCount: 45, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'FitZone Gym & Fitness', category: 'gym', city: 'Calgary', country: 'CA', phone: '+14035551234', email: null, hasPhone: true, hasEmail: false, rating: 4.5, reviewCount: 67, recentReviewCount: 9, photoCount: 12, websiteOnGoogleMaps: false, websiteFoundExternally: true, poorWebsite: true, competitorsHaveWebsites: true },
  { businessName: 'Comptable Pro Services', category: 'accounting firm', city: 'Québec', country: 'CA', phone: '+14185559876', email: 'info@comptablepro.ca', hasPhone: true, hasEmail: true, rating: 4.4, reviewCount: 32, recentReviewCount: 4, photoCount: 3, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Jardin des Saveurs Restaurant', category: 'restaurant', city: 'Montréal', country: 'CA', phone: '+15143334455', email: 'reservations@jardinsaveurs.ca', hasPhone: true, hasEmail: true, rating: 4.6, reviewCount: 389, recentReviewCount: 52, photoCount: 67, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Sunrise Physiotherapy', category: 'medical clinic', city: 'Vancouver', country: 'CA', phone: '+16045556789', email: 'info@sunrisephysio.ca', hasPhone: true, hasEmail: true, rating: 4.9, reviewCount: 143, recentReviewCount: 19, photoCount: 18, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'ProFix Plomberie', category: 'plumber', city: 'Longueuil', country: 'CA', phone: '+14505551234', email: null, hasPhone: true, hasEmail: false, rating: 4.3, reviewCount: 28, recentReviewCount: 5, photoCount: 6, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: false },
  { businessName: 'Elite Auto Detailing', category: 'auto repair', city: 'Mississauga', country: 'CA', phone: '+19055557777', email: 'eliteauto@hotmail.com', hasPhone: true, hasEmail: true, rating: 4.8, reviewCount: 176, recentReviewCount: 24, photoCount: 38, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Le Spa Urbain', category: 'spa', city: 'Gatineau', country: 'CA', phone: '+18195553322', email: 'info@spaurbaing.ca', hasPhone: true, hasEmail: true, rating: 4.7, reviewCount: 98, recentReviewCount: 15, photoCount: 29, websiteOnGoogleMaps: true, websiteFoundExternally: false, poorWebsite: true, competitorsHaveWebsites: true },
  { businessName: 'Cabinet Orthodontie Gauthier', category: 'dentist', city: 'Sherbrooke', country: 'CA', phone: '+18195551234', email: 'rendez-vous@ortho-gauthier.ca', hasPhone: true, hasEmail: true, rating: 4.9, reviewCount: 201, recentReviewCount: 27, photoCount: 14, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Renovmax Construction', category: 'contractor', city: 'Toronto', country: 'CA', phone: '+14165554433', email: 'projects@renovmax.ca', hasPhone: true, hasEmail: true, rating: 4.5, reviewCount: 62, recentReviewCount: 8, photoCount: 24, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Maison du Sushi', category: 'restaurant', city: 'Laval', country: 'CA', phone: '+14505559988', email: null, hasPhone: true, hasEmail: false, rating: 4.4, reviewCount: 156, recentReviewCount: 22, photoCount: 31, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Photos par Isabelle Martin', category: 'photographer', city: 'Québec', country: 'CA', phone: '+14185557766', email: 'isabelle@photosmartin.ca', hasPhone: true, hasEmail: true, rating: 5.0, reviewCount: 87, recentReviewCount: 13, photoCount: 52, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Nettoyage Propre Chez Vous', category: 'cleaning service', city: 'Brossard', country: 'CA', phone: '+14505551111', email: 'contact@proprec.ca', hasPhone: true, hasEmail: true, rating: 4.6, reviewCount: 44, recentReviewCount: 8, photoCount: 9, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: false },
  { businessName: 'Yoga & Bien-Être Montréal', category: 'fitness center', city: 'Montréal', country: 'CA', phone: '+15145553311', email: 'yoga@bienetremtl.ca', hasPhone: true, hasEmail: true, rating: 4.8, reviewCount: 119, recentReviewCount: 17, photoCount: 21, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Cabinet Notarial Tremblay', category: 'law firm', city: 'Trois-Rivières', country: 'CA', phone: '+18195558899', email: 'notaire@tremblay.ca', hasPhone: true, hasEmail: true, rating: 4.7, reviewCount: 38, recentReviewCount: 5, photoCount: 4, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Optique Vision Centrale', category: 'medical clinic', city: 'Ottawa', country: 'CA', phone: '+16135554444', email: 'visioncentrale@gmail.com', hasPhone: true, hasEmail: true, rating: 4.5, reviewCount: 73, recentReviewCount: 10, photoCount: 16, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
  { businessName: 'Studio Tatouage Noir et Rouge', category: 'beauty salon', city: 'Montréal', country: 'CA', phone: '+15149997788', email: 'rdv@tatouagenr.ca', hasPhone: true, hasEmail: true, rating: 4.9, reviewCount: 167, recentReviewCount: 28, photoCount: 89, websiteOnGoogleMaps: false, websiteFoundExternally: false, poorWebsite: false, competitorsHaveWebsites: true },
];

async function seed() {
  console.log('🌱 Seeding database…\n');

  // Seed packs
  for (const pack of PACKS) {
    await prisma.pack.upsert({
      where: { slug: pack.slug },
      update: pack,
      create: { ...pack, sortOrder: PACKS.indexOf(pack) },
    });
  }
  console.log(`✅ Seeded ${PACKS.length} packs`);

  // Seed leads
  let created = 0;
  let skipped = 0;

  for (const raw of RAW_LEADS) {
    const exists = await prisma.lead.findFirst({ where: { businessName: raw.businessName } });
    if (exists) { skipped++; continue; }

    const { wps, tier, conversionPct } = calculateWPS(raw);
    const industry = detectIndustry(raw.category);
    const pricePerLead = getPricePerLead(tier);
    const auditFindings = generateAuditFindings({ ...raw, industry });
    const outreachHook = generateOutreachHook({ ...raw, industry });

    await prisma.lead.create({
      data: {
        ...raw,
        wps, tier, conversionPct, industry, pricePerLead,
        auditFindings, outreachHook,
        status: 'AVAILABLE',
      },
    });
    created++;
    console.log(`  ${tier.padEnd(5)} WPS:${wps.toString().padStart(3)}  ${raw.businessName}`);
  }

  console.log(`\n✅ Created ${created} leads (${skipped} already existed)`);

  // Stats
  const stats = await prisma.lead.groupBy({
    by: ['tier'],
    _count: { id: true },
    orderBy: { tier: 'asc' },
  });
  console.log('\nTier distribution:');
  stats.forEach(s => console.log(`  ${s.tier}: ${s._count.id} leads`));

  console.log('\n✨ Done!\n');
  await prisma.$disconnect();
}

seed().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
