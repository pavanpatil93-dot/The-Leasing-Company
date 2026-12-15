export const TLC_GAS_URL =
  import.meta.env.VITE_TLC_GAS_URL ||
  'https://script.google.com/macros/s/AKfycbxv27LN55uQg2ehxIf_4jN9rHdQganq8nKZz0OabGEhrfigkB2bfJb6FXMhnfqcWBw/exec';

export const TLC_API_KEY =
  import.meta.env.VITE_TLC_API_KEY || 'TLC_Pune_2026_Secret!';

export interface TeamMember {
  'User ID': string;
  'Full Name': string;
  'Email Address': string;
  'Country Code'?: string;
  'Phone Number': string | number;
  Vertical: string;
  'App Role': string;
  'Reporting Manager'?: string;
  'Date Joined'?: string;
  'Micro-Market Focus'?: string;
  'Monthly Target (₹ Lacs)'?: number | string;
  'Active Status': string;
  'System Access Permissions'?: string;
  Remarks?: string;
  'Auto-Assign Leads?'?: string;
  'Assigned Zones'?: string;
}

export interface BootstrapData {
  locations: string[];
  puneZones: string[];
  inventoryStatus: string[];
  verificationStatus: string[];
  commercialAssetTypes: string[];
  residentialConfigurations: string[];
  residentialPropertyTypes: string[];
  preferredCallTimes: string[];
  team: TeamMember[];
}

export type LeadRecord = Record<string, any> & {
  'Lead ID'?: string;
  Date?: string;
  'Assigned To'?: string;
  'Client Name'?: string;
  'Company / Brand Name'?: string;
  'Country Code'?: string;
  Phone?: string | number;
  'Preferred Call Time (IST)'?: string;
  Email?: string;
  'Lead Source'?: string;
  'Transaction Type'?: string;
  'Preferred Locations'?: string;
  'Pune Zone / Region'?: string;
  'Preferred Projects'?: string;
  'Property Type'?: string;
  'Asset Type'?: string;
  'Configuration (BHK)'?: string;
  'Carpet Area Min (Sq Ft)'?: number | string;
  'Carpet Area Max (Sq Ft)'?: number | string;
  'Furnishing Preference'?: string;
  'Condition / Fit-out'?: string;
  'Budget Min (₹)'?: number | string;
  'Budget Max (₹)'?: number | string;
  'Lead Temperature'?: string;
  'Pipeline Stage'?: string;
  'Site Visit Count'?: number | string;
  'Next Follow-up Date'?: string;
  'Remarks / Action Notes'?: string;
  'Last Call Date'?: string;
  'Call Outcome'?: string;
  _vertical?: 'residential' | 'commercial';
};

export type InventoryTabName =
  | 'Commercial Lease Inventory'
  | 'Commercial Resale Inventory'
  | 'Residential Under Construction'
  | 'Residential Resale'
  | 'Residential Rentals';

export type InventoryRecord = Record<string, any> & {
  'Unit ID'?: string;
  'Date Listed'?: string;
  'Project / Building Name'?: string;
  'Project Name'?: string;
  'Society / Project Name'?: string;
  'Micro-Market / Location'?: string;
  'Pune Zone / Region'?: string;
  'Asset Type'?: string;
  Configuration?: string;
  'Total Carpet Area (Sq Ft)'?: number | string;
  'Carpet Area (Sq Ft)'?: number | string;
  'Total Built-Up Area (Sq Ft)'?: number | string;
  'Condition / Fit-out'?: string;
  'Condition & Furnishing'?: string;
  'Asking Rent / Month (₹)'?: number | string;
  'Asking Price (₹)'?: number | string;
  'Agreement Value (₹)'?: number | string;
  'Base / Agreement Value (₹)'?: number | string;
  'Total All-In Landing Cost (₹)'?: number | string;
  'Rent / Sq Ft Carpet (₹)'?: number | string;
  'Rent / Sq Ft Built-Up (₹)'?: number | string;
  'Rate / Sq Ft Carpet (₹)'?: number | string;
  'Rate / Sq Ft Built-Up (₹)'?: number | string;
  'Current Monthly Rent (₹)'?: number | string;
  'Current ROI / Yield (%)'?: number | string;
  'Total Security Deposit (₹)'?: number | string;
  'Security Deposit (₹)'?: number | string;
  'Inventory Status'?: string;
  'Verification Status'?: string;
  'Owner / Developer Name'?: string;
  'Owner / Developer Phone'?: string | number;
  'Contact Person'?: string;
  'Contact Phone'?: string | number;
  'Owner Name & Contact'?: string;
  'Seller Name & Type'?: string;
  'Assigned RM'?: string;
  Remarks?: string;
  'WhatsApp Pitch'?: string;
  _tab?: InventoryTabName | string;
};

export interface VisitRecord {
  'Visit ID'?: string;
  'Visit Date'?: string;
  'Visit Time'?: string;
  'Assigned RM'?: string;
  'Lead ID'?: string;
  'Client Name'?: string;
  'Unit ID'?: string;
  'Project Name'?: string;
  'Micro-Market'?: string;
  'Visit Status'?: string;
  'Client Feedback'?: string;
  'Next Follow-Up Date'?: string;
  Remarks?: string;
}

export interface ZoneInventoryRow {
  zone: string;
  commLease: number;
  commResale: number;
  resUC: number;
  resResale: number;
  resRentals: number;
  total: number;
}

export interface RmLeaderboardRow {
  rmName: string;
  activeLeads: number;
  callsLogged: number;
  dailyReports: number;
  avgFirstResponse: string;
}

export interface PreLeasedOpportunityRow {
  unitId: string;
  project: string;
  location: string;
  assetType: string;
  monthlyRent: string;
  baseValue: string;
  pitch: string;
}

export interface ParsedDashboard {
  zones: ZoneInventoryRow[];
  leaderboard: RmLeaderboardRow[];
  preLeased: PreLeasedOpportunityRow[];
  revenueMetrics: Array<{ label: string; value: string }>;
  marketingMetrics: Array<{ label: string; value: string }>;
}

/**
 * CORS-Safe GET helper for iPhone Safari & Google Apps Script
 * Always passes ?action=...&api_key=TLC_Pune_2026_Secret!
 */
export async function tlcGet<T = any>(
  action: 'bootstrap' | 'leads' | 'inventory' | 'visits' | 'dashboard',
  params: Record<string, string | undefined> = {}
): Promise<{ ok: boolean; data?: T; error?: string }> {
  const qs = new URLSearchParams();
  qs.set('action', action);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      qs.set(k, v);
    }
  }
  qs.set('api_key', TLC_API_KEY);

  const directUrl = `${TLC_GAS_URL}?${qs.toString()}`;
  const proxyUrl = `/api/gas?${qs.toString()}`;

  try {
    const res = await fetch(directUrl, {
      method: 'GET',
      redirect: 'follow',
    });
    if (res.ok) {
      const json = await res.json();
      return json;
    }
  } catch {
    // Fallback to same-origin proxy if browser blocks cross-origin redirect
  }

  try {
    const proxyRes = await fetch(proxyUrl, {
      method: 'GET',
      redirect: 'follow',
    });
    const json = await proxyRes.json();
    return json;
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network request failed' };
  }
}

/**
 * CORS-Safe POST helper for iPhone Safari & Google Apps Script
 * Sends JSON string with Content-Type: text/plain;charset=utf-8 (NO application/json preflight)
 * Includes api_key and action inside the JSON body with redirect: 'follow'.
 */
export async function tlcPost<T = any>(
  action:
    | 'upsert_lead'
    | 'log_call'
    | 'log_visit'
    | 'submit_daily_report'
    | 'submit_inventory',
  payload: Record<string, any>
): Promise<{ ok: boolean; data?: T; error?: string; message?: string }> {
  const bodyString = JSON.stringify({
    action,
    api_key: TLC_API_KEY,
    ...payload,
  });

  const requestInit: RequestInit = {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: bodyString,
    redirect: 'follow',
  };

  try {
    const res = await fetch(TLC_GAS_URL, requestInit);
    if (res.ok) {
      const json = await res.json();
      return json;
    }
  } catch {
    // Fallback to same-origin proxy if direct GAS redirect fails
  }

  try {
    const proxyRes = await fetch('/api/gas', requestInit);
    const json = await proxyRes.json();
    return json;
  } catch (err: any) {
    return { ok: false, error: err?.message || 'POST request failed' };
  }
}

/**
 * Parse 2D array returned by GET ?action=dashboard into structured KPI sections
 */
export function parseDashboardMatrix(matrix: any[][]): ParsedDashboard {
  const result: ParsedDashboard = {
    zones: [],
    leaderboard: [],
    preLeased: [],
    revenueMetrics: [],
    marketingMetrics: [],
  };

  if (!Array.isArray(matrix)) return result;

  let section = '';
  for (let i = 0; i < matrix.length; i++) {
    const row = matrix[i];
    if (!Array.isArray(row)) continue;
    const first = String(row[0] ?? '').trim();
    if (!first) continue;

    if (first === 'Available Inventory by Pune Zone') {
      section = 'zones';
      continue;
    }
    if (first === 'RM Performance Leaderboard') {
      section = 'leaderboard';
      continue;
    }
    if (first === 'Top Pre-Leased Commercial Opportunities') {
      section = 'preLeased';
      continue;
    }
    if (first === 'Revenue & Renewals Summary') {
      section = 'revenue';
      continue;
    }
    if (first === 'Marketing ROI & Compliance Health') {
      section = 'marketing';
      continue;
    }
    if (first === 'CRM Pipeline Overview' || first === 'TLC Executive Dashboard') {
      section = 'pipeline';
      continue;
    }

    // Skip table headers
    if (
      first === 'Pune Zone / Region' ||
      first === 'RM Name' ||
      first === 'Unit ID' ||
      first === 'Metric' ||
      first === 'Vertical'
    ) {
      continue;
    }

    if (section === 'zones') {
      result.zones.push({
        zone: first,
        commLease: Number(row[1]) || 0,
        commResale: Number(row[2]) || 0,
        resUC: Number(row[3]) || 0,
        resResale: Number(row[4]) || 0,
        resRentals: Number(row[5]) || 0,
        total: Number(row[6]) || 0,
      });
    } else if (section === 'leaderboard') {
      result.leaderboard.push({
        rmName: first,
        activeLeads: Number(row[1]) || 0,
        callsLogged: Number(row[2]) || 0,
        dailyReports: Number(row[3]) || 0,
        avgFirstResponse: String(row[4] ?? '').trim() || '—',
      });
    } else if (section === 'preLeased') {
      result.preLeased.push({
        unitId: first,
        project: String(row[1] ?? '').trim(),
        location: String(row[2] ?? '').trim(),
        assetType: String(row[3] ?? '').trim() || 'Commercial',
        monthlyRent: String(row[4] ?? '').trim(),
        baseValue: String(row[5] ?? '').trim(),
        pitch: String(row[6] ?? '').trim(),
      });
    } else if (section === 'revenue') {
      result.revenueMetrics.push({
        label: first,
        value: String(row[1] ?? '0').trim(),
      });
    } else if (section === 'marketing') {
      result.marketingMetrics.push({
        label: first,
        value: String(row[1] ?? '0').trim(),
      });
    }
  }

  return result;
}

/**
 * Helper to format INR currency cleanly (₹ Cr / ₹ Lacs / ₹)
 */
export function formatInr(val: unknown): string {
  if (val === undefined || val === null || val === '') return 'On Request';
  const num = typeof val === 'number' ? val : Number(String(val).replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) {
    const str = String(val).trim();
    return str && str !== '0' ? str : 'On Request';
  }
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
  }
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(2).replace(/\.00$/, '')} L`;
  }
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

/**
 * Normalize Indian mobile phone for tel: and wa.me/91...
 */
export function cleanPhone10(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

/**
 * Extract normalized display fields from any of the 5 Inventory tabs
 */
export function getUnitDisplay(u: InventoryRecord) {
  const unitId = String(u['Unit ID'] || '').trim();
  const tab = String(u._tab || 'Commercial Lease Inventory').trim();
  const isCommercial = tab.toLowerCase().includes('commercial');
  const title =
    String(
      u['Project / Building Name'] ||
        u['Project Name'] ||
        u['Society / Project Name'] ||
        u['Micro-Market / Location'] ||
        'Unnamed Property'
    ).trim();
  const location = String(u['Micro-Market / Location'] || '').trim();
  const zone = String(u['Pune Zone / Region'] || '').trim();
  const assetOrBhk = String(u['Asset Type'] || u['Configuration'] || '').trim();
  const carpet =
    Number(u['Total Carpet Area (Sq Ft)'] || u['Carpet Area (Sq Ft)'] || u['Ground Floor Carpet (Sq Ft)'] || 0) || 0;
  const builtUp = Number(u['Total Built-Up Area (Sq Ft)'] || 0) || 0;
  const condition = String(u['Condition / Fit-out'] || u['Condition & Furnishing'] || '').trim();
  const status = String(u['Inventory Status'] || 'Available').trim();
  const verification = String(u['Verification Status'] || '').trim();

  // Price or Rent depending on tab
  let primaryPriceLabel = 'Rent / Mo';
  let primaryPriceRaw: unknown = u['Asking Rent / Month (₹)'];
  if (tab === 'Commercial Resale Inventory') {
    primaryPriceLabel = 'All-In / Base';
    primaryPriceRaw = u['Total All-In Landing Cost (₹)'] || u['Base / Agreement Value (₹)'];
  } else if (tab === 'Residential Under Construction') {
    primaryPriceLabel = 'All-In / Agr.';
    primaryPriceRaw = u['Total All-In Landing Cost (₹)'] || u['Agreement Value (₹)'];
  } else if (tab === 'Residential Resale') {
    primaryPriceLabel = 'Asking Price';
    primaryPriceRaw = u['Asking Price (₹)'] || u['Total All-In Landing Cost (₹)'];
  } else if (tab === 'Residential Rentals') {
    primaryPriceLabel = 'Rent / Mo';
    primaryPriceRaw = u['Asking Rent / Month (₹)'] || u['Total Monthly Outflow (₹)'];
  }

  const rateCarpet =
    Number(
      u['Rent / Sq Ft Carpet (₹)'] ||
        u['Rate / Sq Ft Carpet (₹)'] ||
        u['All-In Rate (Carpet ₹/Sq Ft)'] ||
        0
    ) || 0;
  const rateBuiltUp =
    Number(
      u['Rent / Sq Ft Built-Up (₹)'] ||
        u['Rate / Sq Ft Built-Up (₹)'] ||
        u['All-In Rate (Built-Up ₹/Sq Ft)'] ||
        0
    ) || 0;

  // Owner / Seller contact (only populated when role=Admin)
  const ownerName = String(
    u['Owner / Developer Name'] ||
      u['Contact Person'] ||
      u['Owner Name & Contact'] ||
      u['Seller Name & Type'] ||
      u['Developer Name'] ||
      ''
  ).trim();
  const ownerPhone = String(u['Owner / Developer Phone'] || u['Contact Phone'] || '').trim();

  // Pre-built WhatsApp Pitch from sheet, with clean fallback
  const rawPitch = String(u['WhatsApp Pitch'] || '').trim();
  const pitch =
    rawPitch ||
    [
      `• ${title}`,
      location ? `• Location: ${location}${zone ? ` (${zone})` : ''}` : '',
      assetOrBhk ? `• ${assetOrBhk}` : '',
      carpet || builtUp
        ? `• Carpet: ${carpet || '—'} sq ft${builtUp ? ` | Built-up: ${builtUp} sq ft` : ''}`
        : '',
      condition ? `• Condition: ${condition}` : '',
      `• ${primaryPriceLabel}: ${formatInr(primaryPriceRaw)}`,
      `• Status: ${status}`,
    ]
      .filter(Boolean)
      .join('\n');

  return {
    unitId,
    tab,
    isCommercial,
    title,
    location,
    zone,
    assetOrBhk,
    carpet,
    builtUp,
    condition,
    status,
    verification,
    primaryPriceLabel,
    primaryPriceFormatted: formatInr(primaryPriceRaw),
    rateCarpet: rateCarpet > 0 ? `₹${Math.round(rateCarpet).toLocaleString('en-IN')}/sq.ft` : '',
    rateBuiltUp: rateBuiltUp > 0 ? `₹${Math.round(rateBuiltUp).toLocaleString('en-IN')}/sq.ft` : '',
    ownerName,
    ownerPhone,
    remarks: String(u.Remarks || '').trim(),
    assignedRm: String(u['Assigned RM'] || '').trim(),
    pitch,
  };
}
