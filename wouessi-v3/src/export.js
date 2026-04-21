const ExcelJS = require('exceljs');

// ── CSV Export ────────────────────────────────────────────────────────────────

function leadsToCSV(leads) {
  const headers = [
    'Business Name', 'Category', 'Industry', 'City', 'Country',
    'Phone', 'Email', 'Website', 'Rating', 'Review Count',
    'WPS Score', 'Tier', 'Conversion %', 'Price/Lead',
    'Audit Findings', 'Outreach Hook',
  ];

  const rows = leads.map((l) => [
    l.businessName, l.category, l.industry, l.city, l.country,
    l.phone || '', l.email || '', l.website || '',
    l.rating, l.reviewCount,
    l.wps, tierLabel(l.tier), `${l.conversionPct}%`, `$${l.pricePerLead}`,
    (l.auditFindings || []).join(' | '),
    l.outreachHook || '',
  ]);

  return [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

// ── Excel Export ───────────────────────────────────────────────────────────────

async function leadsToExcel(leads, title = 'Wouessi Prospects') {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Wouessi Prospects';
  wb.created = new Date();

  const ws = wb.addWorksheet('Leads', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  // Header row
  ws.columns = [
    { header: 'Business Name', key: 'businessName', width: 30 },
    { header: 'Category', key: 'category', width: 20 },
    { header: 'Industry', key: 'industry', width: 15 },
    { header: 'City', key: 'city', width: 18 },
    { header: 'Country', key: 'country', width: 10 },
    { header: 'Phone', key: 'phone', width: 18 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Website', key: 'website', width: 28 },
    { header: 'Rating', key: 'rating', width: 8 },
    { header: 'Reviews', key: 'reviewCount', width: 10 },
    { header: 'WPS', key: 'wps', width: 8 },
    { header: 'Tier', key: 'tier', width: 8 },
    { header: 'Conv%', key: 'conversionPct', width: 10 },
    { header: '$/Lead', key: 'pricePerLead', width: 10 },
    { header: 'Audit Findings', key: 'auditFindings', width: 50 },
    { header: 'Outreach Hook', key: 'outreachHook', width: 50 },
  ];

  // Style header
  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A0A0A' } };
  headerRow.height = 22;

  // Tier colors
  const tierColors = {
    APLUS: 'FF22C55E',
    A:     'FF3B82F6',
    B:     'FFF59E0B',
    C:     'FF9CA3AF',
  };

  // Data rows
  leads.forEach((lead, i) => {
    const row = ws.addRow({
      ...lead,
      tier: tierLabel(lead.tier),
      conversionPct: `${lead.conversionPct}%`,
      pricePerLead: `$${lead.pricePerLead}`,
      auditFindings: (lead.auditFindings || []).join(' | '),
    });

    // Alternate row shading
    if (i % 2 === 1) {
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F8F5' } };
    }

    // Color WPS cell based on tier
    const wpsCell = row.getCell('wps');
    wpsCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    wpsCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: tierColors[lead.tier] || 'FF9CA3AF' },
    };
    wpsCell.alignment = { horizontal: 'center' };
  });

  // Auto-filter
  ws.autoFilter = { from: 'A1', to: 'P1' };

  return wb.xlsx.writeBuffer();
}

function tierLabel(tier) {
  return { APLUS: 'A+', A: 'A', B: 'B', C: 'C' }[tier] || tier;
}

module.exports = { leadsToCSV, leadsToExcel };
