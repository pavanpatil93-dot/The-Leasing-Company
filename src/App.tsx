import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  Home,
  LogOut,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  BootstrapData,
  cleanPhone10,
  formatInr,
  getUnitDisplay,
  InventoryRecord,
  InventoryTabName,
  LeadRecord,
  ParsedDashboard,
  parseDashboardMatrix,
  TeamMember,
  tlcGet,
  tlcPost,
  VisitRecord,
} from './tlcApi';

type AppTab = 'dashboard' | 'inventory' | 'match' | 'leads' | 'visits' | 'eod';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INVENTORY_TABS: InventoryTabName[] = [
  'Commercial Lease Inventory',
  'Commercial Resale Inventory',
  'Residential Under Construction',
  'Residential Resale',
  'Residential Rentals',
];

const DEFAULT_BOOTSTRAP: BootstrapData = {
  locations: [
    'Kharadi',
    'Viman Nagar',
    'Kalyani Nagar',
    'Koregaon Park',
    'Magarpatta',
    'Hadapsar',
    'Baner',
    'Balewadi',
    'Wakad',
    'Hinjawadi',
    'Aundh',
    'Shivajinagar',
    'Camp',
    'Kothrud',
    'Bavdhan',
    'Keshav Nagar',
    'Mundhwa',
    'Yerawada',
    'Pimple Saudagar',
  ],
  puneZones: ['East Pune', 'West Pune', 'South Pune', 'North Pune', 'Central Pune', 'PCMC'],
  inventoryStatus: ['Available', 'Under Offer / Token', 'Leased', 'Sold', 'On Hold', 'Withdrawn'],
  verificationStatus: [
    'Confirmed / Verified',
    'Availability to Confirm',
    'Ringing / Unreachable',
    'Pending Admin Approval',
  ],
  commercialAssetTypes: [
    'Office Space',
    'IT / ITES Office',
    'Co-Working / Managed Office',
    'Retail Shop',
    'Showroom',
    'Restaurant / F&B',
    'Warehouse / Industrial',
    'Commercial Land / Plot',
    'Full Building / BTS',
  ],
  residentialConfigurations: [
    'Studio / 1 RK',
    '1 BHK',
    '1.5 BHK',
    '2 BHK',
    '2.5 BHK',
    '3 BHK',
    '3.5 BHK',
    '4 BHK',
    '4.5 BHK',
    '5+ BHK',
    'N/A (Plot)',
    'To Confirm',
  ],
  residentialPropertyTypes: [
    'Apartment / Flat',
    'Villa / Bungalow',
    'Row House / Townhouse',
    'Penthouse',
    'Duplex',
    'NA Plot',
  ],
  preferredCallTimes: [
    'Morning (9 AM – 12 PM)',
    'Afternoon (12 PM – 4 PM)',
    'Evening (4 PM – 8 PM)',
    'Anytime',
    'WhatsApp Only',
  ],
  team: [],
};

export function App() {
  // Check if URL is a Client-Safe Catalog link (?client=1&ids=...)
  const clientCatalogParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const isClient = params.get('client') === '1';
    const ids = (params.get('ids') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const pin = (params.get('pin') || '').trim();
    const ref = (params.get('ref') || '').trim();
    return { isClient, ids, pin, ref };
  }, []);

  const [enteredPin, setEnteredPin] = useState('');
  const [pinUnlocked, setPinUnlocked] = useState(() => !clientCatalogParams.pin);

  // Session & Bootstrap State
  const [bootstrap, setBootstrap] = useState<BootstrapData>(() => {
    try {
      const cached = localStorage.getItem('tlc_v2_bootstrap');
      return cached ? JSON.parse(cached) : DEFAULT_BOOTSTRAP;
    } catch {
      return DEFAULT_BOOTSTRAP;
    }
  });
  const [currentUser, setCurrentUser] = useState<TeamMember | null>(() => {
    try {
      const saved = localStorage.getItem('tlc_v2_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Login Form State
  const [loginInput, setLoginInput] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isBootstrapping, setIsBootstrapping] = useState(false);

  // Navigation & Sync State
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>(() => {
    return localStorage.getItem('tlc_v2_last_sync') || '';
  });
  const [toast, setToast] = useState<{ text: string; type?: 'success' | 'error' } | null>(null);

  // Live Data State
  const [dashboardData, setDashboardData] = useState<ParsedDashboard>(() => {
    try {
      const cached = localStorage.getItem('tlc_v2_dashboard');
      return cached
        ? JSON.parse(cached)
        : { zones: [], leaderboard: [], preLeased: [], revenueMetrics: [], marketingMetrics: [] };
    } catch {
      return { zones: [], leaderboard: [], preLeased: [], revenueMetrics: [], marketingMetrics: [] };
    }
  });
  const [leads, setLeads] = useState<LeadRecord[]>(() => {
    try {
      const cached = localStorage.getItem('tlc_v2_leads');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [inventory, setInventory] = useState<InventoryRecord[]>(() => {
    try {
      const cached = localStorage.getItem('tlc_v2_inventory');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [visits, setVisits] = useState<VisitRecord[]>(() => {
    try {
      const cached = localStorage.getItem('tlc_v2_visits');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  // Role derivation: Super Admin or Team Lead / Manager gets Admin inventory access
  const isAdminRole = useMemo(() => {
    if (!currentUser) return false;
    const r = String(currentUser['App Role'] || '').toLowerCase();
    return r.includes('admin') || r.includes('super') || r.includes('lead') || r.includes('manager');
  }, [currentUser]);

  const apiRoleParam: 'Admin' | 'RM' = isAdminRole ? 'Admin' : 'RM';

  // Leads Filters
  const [leadVerticalFilter, setLeadVerticalFilter] = useState<'all' | 'residential' | 'commercial'>('all');
  const [leadScopeFilter, setLeadScopeFilter] = useState<'all' | 'mine'>('all');
  const [leadZoneFilter, setLeadZoneFilter] = useState<string>('All');
  const [leadTempFilter, setLeadTempFilter] = useState<'All' | 'Hot' | 'Warm' | 'Cold'>('All');
  const [leadSearch, setLeadSearch] = useState<string>('');
  const [leadVisibleCount, setLeadVisibleCount] = useState<number>(30);

  // Inventory Filters
  const [invTabFilter, setInvTabFilter] = useState<string>('All');
  const [invZoneFilter, setInvZoneFilter] = useState<string>('All');
  const [invLocationFilter, setInvLocationFilter] = useState<string>('All');
  const [invAssetFilter, setInvAssetFilter] = useState<string>('All');
  const [invSearch, setInvSearch] = useState<string>('');
  const [invVisibleCount, setInvVisibleCount] = useState<number>(25);
  const [copiedPitchUnitId, setCopiedPitchUnitId] = useState<string | null>(null);
  const [shortlistedUnitIds, setShortlistedUnitIds] = useState<string[]>([]);

  // Visits Filters
  const [visitScopeFilter, setVisitScopeFilter] = useState<'all' | 'mine'>('all');
  const [visitSearch, setVisitSearch] = useState<string>('');

  // Modals & Drawers
  const [selectedUnit, setSelectedUnit] = useState<InventoryRecord | null>(null);
  const [matchingLead, setMatchingLead] = useState<LeadRecord | null>(null);

  // Add / Edit Lead Modal (upsert_lead)
  const [showLeadModal, setShowLeadModal] = useState(false);
  const [isSavingLead, setIsSavingLead] = useState(false);
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);
  const [leadForm, setLeadForm] = useState({
    vertical: 'residential' as 'residential' | 'commercial',
    clientName: '',
    companyName: '',
    phone: '',
    email: '',
    assignedTo: '',
    preferredCallTime: 'Anytime',
    transactionType: 'Buy',
    puneZone: 'East Pune',
    preferredLocations: 'Kharadi',
    propertyOrAssetType: 'Apartment / Flat',
    configurationOrCondition: '2 BHK',
    carpetMin: '',
    budgetMin: '',
    budgetMax: '',
    leadTemperature: 'Warm',
    pipelineStage: 'New Lead',
    nextFollowUpDate: new Date().toISOString().split('T')[0],
    leadSource: 'Direct / Walk-in',
    remarks: '',
  });

  // Log Call Modal (log_call)
  const [callModalLead, setCallModalLead] = useState<LeadRecord | null>(null);
  const [isLoggingCall, setIsLoggingCall] = useState(false);
  const [callForm, setCallForm] = useState({
    callOutcome: 'Connected - Interested',
    leadTemperature: 'Warm',
    pipelineStage: 'Exploring Market',
    nextFollowUpDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    durationMins: '5',
    remarks: '',
  });

  // Log Site Visit Modal (log_visit)
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [isLoggingVisit, setIsLoggingVisit] = useState(false);
  const [visitForm, setVisitForm] = useState({
    visitDate: new Date().toISOString().split('T')[0],
    visitTime: '11:00 AM',
    assignedRm: '',
    leadId: '',
    clientName: '',
    unitId: '',
    projectName: '',
    microMarket: 'Kharadi',
    visitStatus: 'Completed - Interested',
    clientFeedback: '',
    nextFollowUpDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    remarks: '',
  });

  // Submit Inventory Modal (submit_inventory)
  const [showSubmitInvModal, setShowSubmitInvModal] = useState(false);
  const [isSubmittingInv, setIsSubmittingInv] = useState(false);
  const [submitInvForm, setSubmitInvForm] = useState({
    tab: 'Commercial Lease Inventory' as InventoryTabName,
    projectName: '',
    microMarket: 'Kharadi',
    puneZone: 'East Pune',
    towerUnitNo: '',
    floorNumber: '',
    assetType: 'Office Space',
    configuration: '2 BHK',
    carpetArea: '',
    builtUpArea: '',
    conditionFitout: 'Fully Furnished',
    askingRentOrPrice: '',
    securityDeposit: '',
    ownerName: '',
    ownerPhone: '',
    remarks: '',
  });

  // Daily POA / EOD Report State (submit_daily_report)
  const [isSubmittingEod, setIsSubmittingEod] = useState(false);
  const [eodForm, setEodForm] = useState({
    date: new Date().toISOString().split('T')[0],
    reportType: 'EOD Report' as 'EOD Report' | 'Morning POA',
    vertical: 'Both',
    callsMade: 15,
    connectedCalls: 10,
    leadsFollowedUp: 8,
    siteVisitsConducted: 2,
    pitchesShared: 6,
    newInventorySourced: 1,
    hotProspects: '',
    tomorrowPoa: '',
    blockersRemarks: '',
  });
  const [eodHistory, setEodHistory] = useState<Array<Record<string, any>>>(() => {
    try {
      const saved = localStorage.getItem('tlc_v2_eod_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // PWA Install State
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showIosInstallModal, setShowIosInstallModal] = useState(false);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Load bootstrap data on app startup
  const loadBootstrap = async () => {
    setIsBootstrapping(true);
    const res = await tlcGet<BootstrapData>('bootstrap');
    setIsBootstrapping(false);
    if (res.ok && res.data) {
      const merged: BootstrapData = {
        locations: res.data.locations?.length ? res.data.locations : DEFAULT_BOOTSTRAP.locations,
        puneZones: res.data.puneZones?.length ? res.data.puneZones : DEFAULT_BOOTSTRAP.puneZones,
        inventoryStatus: res.data.inventoryStatus?.length
          ? res.data.inventoryStatus
          : DEFAULT_BOOTSTRAP.inventoryStatus,
        verificationStatus: res.data.verificationStatus?.length
          ? res.data.verificationStatus
          : DEFAULT_BOOTSTRAP.verificationStatus,
        commercialAssetTypes: res.data.commercialAssetTypes?.length
          ? res.data.commercialAssetTypes
          : DEFAULT_BOOTSTRAP.commercialAssetTypes,
        residentialConfigurations: res.data.residentialConfigurations?.length
          ? res.data.residentialConfigurations
          : DEFAULT_BOOTSTRAP.residentialConfigurations,
        residentialPropertyTypes: res.data.residentialPropertyTypes?.length
          ? res.data.residentialPropertyTypes
          : DEFAULT_BOOTSTRAP.residentialPropertyTypes,
        preferredCallTimes: res.data.preferredCallTimes?.length
          ? res.data.preferredCallTimes
          : DEFAULT_BOOTSTRAP.preferredCallTimes,
        team: Array.isArray(res.data.team) ? res.data.team : [],
      };
      setBootstrap(merged);
      localStorage.setItem('tlc_v2_bootstrap', JSON.stringify(merged));
      return merged;
    }
    return bootstrap;
  };

  // Load all operational endpoints (dashboard, leads, inventory, visits)
  const syncAllData = async (userOverride?: TeamMember | null) => {
    const activeUser = userOverride !== undefined ? userOverride : currentUser;
    if (!activeUser && !clientCatalogParams.isClient) return;

    setIsSyncing(true);
    const roleForInv =
      activeUser &&
      String(activeUser['App Role'] || '')
        .toLowerCase()
        .match(/admin|super|lead|manager/)
        ? 'Admin'
        : 'RM';

    try {
      const [bootRes, dashRes, resLeadsRes, commLeadsRes, invRes, visitsRes] = await Promise.all([
        tlcGet<BootstrapData>('bootstrap'),
        tlcGet<any[][]>('dashboard'),
        tlcGet<LeadRecord[]>('leads', { vertical: 'residential' }),
        tlcGet<LeadRecord[]>('leads', { vertical: 'commercial' }),
        tlcGet<InventoryRecord[]>('inventory', { role: roleForInv }),
        tlcGet<VisitRecord[]>('visits'),
      ]);

      if (bootRes.ok && bootRes.data) {
        setBootstrap((prev) => {
          const updated = { ...prev, ...bootRes.data };
          localStorage.setItem('tlc_v2_bootstrap', JSON.stringify(updated));
          return updated;
        });
      }

      if (dashRes.ok && Array.isArray(dashRes.data)) {
        const parsedDash = parseDashboardMatrix(dashRes.data);
        setDashboardData(parsedDash);
        localStorage.setItem('tlc_v2_dashboard', JSON.stringify(parsedDash));
      }

      const combinedLeads: LeadRecord[] = [];
      if (resLeadsRes.ok && Array.isArray(resLeadsRes.data)) {
        resLeadsRes.data.forEach((l) => {
          if (l['Lead ID'] || l['Client Name'] || l.Phone) {
            combinedLeads.push({ ...l, _vertical: 'residential' });
          }
        });
      }
      if (commLeadsRes.ok && Array.isArray(commLeadsRes.data)) {
        commLeadsRes.data.forEach((l) => {
          if (l['Lead ID'] || l['Client Name'] || l.Phone) {
            combinedLeads.push({ ...l, _vertical: 'commercial' });
          }
        });
      }
      if (combinedLeads.length > 0) {
        setLeads(combinedLeads);
        localStorage.setItem('tlc_v2_leads', JSON.stringify(combinedLeads));
      }

      if (invRes.ok && Array.isArray(invRes.data)) {
        const validUnits = invRes.data.filter(
          (u) => u['Unit ID'] || u['Project / Building Name'] || u['Project Name'] || u['Society / Project Name']
        );
        setInventory(validUnits);
        localStorage.setItem('tlc_v2_inventory', JSON.stringify(validUnits));
      }

      if (visitsRes.ok && Array.isArray(visitsRes.data)) {
        const validVisits = visitsRes.data.filter(
          (v) =>
            String(v['Visit ID'] || '').trim() !== '' ||
            String(v['Client Name'] || '').trim() !== '' ||
            String(v['Project Name'] || '').trim() !== ''
        );
        setVisits(validVisits);
        localStorage.setItem('tlc_v2_visits', JSON.stringify(validVisits));
      }

      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setLastSyncTime(nowStr);
      localStorage.setItem('tlc_v2_last_sync', nowStr);
    } catch (err: any) {
      showToast(`Sync issue: ${err?.message || 'Check connection'}`, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    loadBootstrap();
    if (clientCatalogParams.isClient) {
      tlcGet<InventoryRecord[]>('inventory', { role: 'RM' }).then((res) => {
        if (res.ok && Array.isArray(res.data)) {
          setInventory(res.data);
        }
      });
    }
  }, []);

  useEffect(() => {
    if (currentUser) {
      syncAllData(currentUser);
    }
  }, [currentUser?.['User ID']]);

  // Employee Login Handler (validates against bootstrap -> data.team & Active Status === "Active")
  const handleEmployeeLogin = async (e?: React.FormEvent, directInput?: string) => {
    if (e) e.preventDefault();
    setLoginError('');
    const rawQuery = (directInput ?? loginInput).trim();
    if (!rawQuery) {
      setLoginError('Please enter your Login ID (e.g. EMP-001), Name, Email, or Mobile.');
      return;
    }

    let currentBoot = bootstrap;
    if (!currentBoot.team || currentBoot.team.length === 0) {
      currentBoot = await loadBootstrap();
    }

    const qLower = rawQuery.toLowerCase();
    const qDigits = cleanPhone10(rawQuery);

    const matched = (currentBoot.team || []).find((member) => {
      const uid = String(member['User ID'] || '').trim().toLowerCase();
      const email = String(member['Email Address'] || '').trim().toLowerCase();
      const phone = cleanPhone10(member['Phone Number']);
      const name = String(member['Full Name'] || '').trim().toLowerCase();
      const firstName = name.split(' ')[0];
      return (
        uid === qLower ||
        email === qLower ||
        name === qLower ||
        firstName === qLower ||
        (qDigits.length >= 10 && phone === qDigits)
      );
    });

    if (!matched) {
      setLoginError('No active team member found matching that Login ID, Name, Email, or Mobile.');
      return;
    }

    if (String(matched['Active Status'] || '').trim() !== 'Active') {
      setLoginError(`Account for ${matched['Full Name']} is not Active.`);
      return;
    }

    setCurrentUser(matched);
    localStorage.setItem('tlc_v2_user', JSON.stringify(matched));
    showToast(`Signed in as ${matched['Full Name']} (${matched['App Role']})`);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('tlc_v2_user');
    setLoginInput('');
    setLoginPassword('');
  };

  // Global search handler from Desktop Top Bar
  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalSearch.trim()) return;
    setInvSearch(globalSearch.trim());
    setLeadSearch(globalSearch.trim());
    if (activeTab !== 'inventory' && activeTab !== 'leads') {
      setActiveTab('inventory');
    }
  };

  // Filtered Leads
  const filteredLeads = useMemo(() => {
    const q = (leadSearch || globalSearch).trim().toLowerCase();
    const myName = String(currentUser?.['Full Name'] || '').trim().toLowerCase();

    return leads.filter((lead) => {
      if (leadVerticalFilter !== 'all' && lead._vertical !== leadVerticalFilter) {
        return false;
      }
      if (leadScopeFilter === 'mine' && myName) {
        const assigned = String(lead['Assigned To'] || '').trim().toLowerCase();
        if (!assigned.includes(myName)) return false;
      }
      if (leadZoneFilter !== 'All') {
        const z = String(lead['Pune Zone / Region'] || '').trim();
        if (z !== leadZoneFilter) return false;
      }
      if (leadTempFilter !== 'All') {
        const t = String(lead['Lead Temperature'] || '').trim().toLowerCase();
        if (t !== leadTempFilter.toLowerCase()) return false;
      }
      if (q) {
        const hay = [
          lead['Lead ID'],
          lead['Client Name'],
          lead['Company / Brand Name'],
          lead.Phone,
          lead['Preferred Locations'],
          lead['Pune Zone / Region'],
          lead['Property Type'],
          lead['Asset Type'],
          lead['Configuration (BHK)'],
          lead['Remarks / Action Notes'],
          lead['Assigned To'],
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    leads,
    leadVerticalFilter,
    leadScopeFilter,
    leadZoneFilter,
    leadTempFilter,
    leadSearch,
    globalSearch,
    currentUser,
  ]);

  // Filtered Inventory
  const filteredInventory = useMemo(() => {
    const q = (invSearch || globalSearch).trim().toLowerCase();
    return inventory.filter((unit) => {
      const disp = getUnitDisplay(unit);
      if (invTabFilter !== 'All' && disp.tab !== invTabFilter) return false;
      if (invZoneFilter !== 'All' && disp.zone !== invZoneFilter) return false;
      if (invLocationFilter !== 'All' && disp.location !== invLocationFilter) return false;
      if (invAssetFilter !== 'All' && disp.assetOrBhk !== invAssetFilter) return false;
      if (q) {
        const hay = [
          disp.unitId,
          disp.title,
          disp.location,
          disp.zone,
          disp.assetOrBhk,
          disp.condition,
          disp.remarks,
          disp.ownerName,
          disp.tab,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [inventory, invTabFilter, invZoneFilter, invLocationFilter, invAssetFilter, invSearch, globalSearch]);

  // Filtered Site Visits
  const filteredVisits = useMemo(() => {
    const q = visitSearch.trim().toLowerCase();
    const myName = String(currentUser?.['Full Name'] || '').trim().toLowerCase();
    return visits.filter((v) => {
      if (visitScopeFilter === 'mine' && myName) {
        const rm = String(v['Assigned RM'] || '').trim().toLowerCase();
        if (!rm.includes(myName)) return false;
      }
      if (q) {
        const hay = [
          v['Visit ID'],
          v['Client Name'],
          v['Project Name'],
          v['Micro-Market'],
          v['Unit ID'],
          v['Lead ID'],
          v['Assigned RM'],
          v['Visit Status'],
          v['Client Feedback'],
          v.Remarks,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visits, visitScopeFilter, visitSearch, currentUser]);

  // Smart Matching Units for a Lead
  const matchedUnitsForLead = useMemo(() => {
    const targetLead = matchingLead || leads[0];
    if (!targetLead) return [];
    const isComm = targetLead._vertical === 'commercial';
    const prefLocs = String(targetLead['Preferred Locations'] || '')
      .toLowerCase()
      .split(/[,;/|]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const zone = String(targetLead['Pune Zone / Region'] || '').trim().toLowerCase();
    const minCarpet = Number(targetLead['Carpet Area Min (Sq Ft)'] || 0) || 0;

    return inventory
      .filter((u) => {
        const d = getUnitDisplay(u);
        if (isComm !== d.isCommercial) return false;
        const locMatch =
          prefLocs.length === 0 ||
          prefLocs.some((loc) => d.location.toLowerCase().includes(loc) || d.title.toLowerCase().includes(loc));
        const zoneMatch = !zone || d.zone.toLowerCase() === zone;
        const areaMatch = minCarpet <= 0 || d.carpet === 0 || d.carpet >= minCarpet * 0.75;
        return (locMatch || zoneMatch) && areaMatch;
      })
      .slice(0, 15);
  }, [matchingLead, leads, inventory]);

  // Inventory Tab & Zone KPI Counts
  const inventoryStats = useMemo(() => {
    let commLease = 0;
    let commResale = 0;
    let resiUnits = 0;
    let eastCount = 0;
    let westCount = 0;
    let otherZonesCount = 0;

    inventory.forEach((u) => {
      const tab = String(u._tab || '');
      const z = String(u['Pune Zone / Region'] || '');
      if (tab === 'Commercial Lease Inventory') commLease++;
      else if (tab === 'Commercial Resale Inventory') commResale++;
      else resiUnits++;

      if (z === 'East Pune') eastCount++;
      else if (z === 'West Pune') westCount++;
      else otherZonesCount++;
    });

    if (dashboardData.zones.length > 0) {
      const eastRow = dashboardData.zones.find((r) => r.zone === 'East Pune');
      const westRow = dashboardData.zones.find((r) => r.zone === 'West Pune');
      const others = dashboardData.zones
        .filter((r) => r.zone !== 'East Pune' && r.zone !== 'West Pune')
        .reduce((acc, r) => acc + r.total, 0);
      if (eastRow) eastCount = eastRow.total;
      if (westRow) westCount = westRow.total;
      if (others > 0) otherZonesCount = others;
    }

    const totalZones = Math.max(1, eastCount + westCount + otherZonesCount);
    return {
      commLease,
      commResale,
      resiUnits,
      eastCount,
      westCount,
      otherZonesCount,
      eastPct: Math.min(100, Math.round((eastCount / totalZones) * 100)),
      westPct: Math.min(100, Math.max(8, Math.round((westCount / totalZones) * 100))),
      otherPct: Math.min(100, Math.max(6, Math.round((otherZonesCount / totalZones) * 100))),
    };
  }, [inventory, dashboardData.zones]);

  // Copy Pitch Helper
  const handleCopyPitch = async (unitId: string, pitchText: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await navigator.clipboard.writeText(pitchText);
      setCopiedPitchUnitId(unitId);
      showToast('WhatsApp Pitch copied to clipboard');
      setTimeout(() => setCopiedPitchUnitId(null), 2000);
    } catch {
      showToast('Unable to copy automatically', 'error');
    }
  };

  // Share Pitch on WhatsApp Helper
  const handleSharePitchWhatsApp = (pitchText: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const url = `https://wa.me/?text=${encodeURIComponent(pitchText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Toggle unit in shortlist for Client Catalog Link
  const toggleShortlistUnit = (unitId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setShortlistedUnitIds((prev) =>
      prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId]
    );
  };

  const handleCopyClientCatalogLink = async () => {
    if (shortlistedUnitIds.length === 0) return;
    const url = `${window.location.origin}/?client=1&ids=${encodeURIComponent(
      shortlistedUnitIds.join(',')
    )}&ref=${encodeURIComponent(currentUser?.['User ID'] || 'EMP-001')}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Client Catalog Link copied (${shortlistedUnitIds.length} properties)`);
    } catch {
      showToast('Could not copy link', 'error');
    }
  };

  // Open Add / Edit Lead Modal
  const openAddLeadModal = (defaultVertical?: 'residential' | 'commercial') => {
    const vert =
      defaultVertical ||
      (leadVerticalFilter !== 'all'
        ? leadVerticalFilter
        : String(currentUser?.Vertical || '').toLowerCase().includes('commercial')
        ? 'commercial'
        : 'residential');
    setEditingLeadId(null);
    setLeadForm({
      vertical: vert,
      clientName: '',
      companyName: '',
      phone: '',
      email: '',
      assignedTo: currentUser?.['Full Name'] || '',
      preferredCallTime: bootstrap.preferredCallTimes[3] || 'Anytime',
      transactionType: vert === 'commercial' ? 'Lease' : 'Buy',
      puneZone: bootstrap.puneZones[0] || 'East Pune',
      preferredLocations: bootstrap.locations.includes('Kharadi') ? 'Kharadi' : bootstrap.locations[0] || '',
      propertyOrAssetType:
        vert === 'commercial'
          ? bootstrap.commercialAssetTypes[0] || 'Office Space'
          : bootstrap.residentialPropertyTypes[0] || 'Apartment / Flat',
      configurationOrCondition:
        vert === 'commercial' ? 'Fully Furnished' : bootstrap.residentialConfigurations[3] || '2 BHK',
      carpetMin: '',
      budgetMin: '',
      budgetMax: '',
      leadTemperature: 'Warm',
      pipelineStage: 'New Lead',
      nextFollowUpDate: new Date().toISOString().split('T')[0],
      leadSource: 'Direct / Inquiry',
      remarks: '',
    });
    setShowLeadModal(true);
  };

  const openEditLeadModal = (lead: LeadRecord) => {
    const vert = lead._vertical || (lead['Asset Type'] ? 'commercial' : 'residential');
    setEditingLeadId(String(lead['Lead ID'] || ''));
    setLeadForm({
      vertical: vert,
      clientName: String(lead['Client Name'] || ''),
      companyName: String(lead['Company / Brand Name'] || ''),
      phone: cleanPhone10(lead.Phone),
      email: String(lead.Email || ''),
      assignedTo: String(lead['Assigned To'] || currentUser?.['Full Name'] || ''),
      preferredCallTime: String(lead['Preferred Call Time (IST)'] || 'Anytime'),
      transactionType: String(lead['Transaction Type'] || (vert === 'commercial' ? 'Lease' : 'Buy')),
      puneZone: String(lead['Pune Zone / Region'] || 'East Pune'),
      preferredLocations: String(lead['Preferred Locations'] || 'Kharadi'),
      propertyOrAssetType: String(
        vert === 'commercial' ? lead['Asset Type'] || 'Office Space' : lead['Property Type'] || 'Apartment / Flat'
      ),
      configurationOrCondition: String(
        vert === 'commercial'
          ? lead['Condition / Fit-out'] || 'Fully Furnished'
          : lead['Configuration (BHK)'] || '2 BHK'
      ),
      carpetMin: String(lead['Carpet Area Min (Sq Ft)'] || ''),
      budgetMin: String(lead['Budget Min (₹)'] || ''),
      budgetMax: String(lead['Budget Max (₹)'] || ''),
      leadTemperature: String(lead['Lead Temperature'] || 'Warm'),
      pipelineStage: String(lead['Pipeline Stage'] || 'Exploring Market'),
      nextFollowUpDate: lead['Next Follow-up Date']
        ? String(lead['Next Follow-up Date']).slice(0, 10)
        : new Date().toISOString().split('T')[0],
      leadSource: String(lead['Lead Source'] || 'Direct'),
      remarks: String(lead['Remarks / Action Notes'] || ''),
    });
    setShowLeadModal(true);
  };

  // Submit Add/Edit Lead via POST action="upsert_lead"
  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadForm.clientName.trim() || !leadForm.phone.trim()) {
      showToast('Client Name and Phone Number are required', 'error');
      return;
    }

    setIsSavingLead(true);
    const todayIso = new Date().toISOString().split('T')[0];

    const record: Record<string, any> = {
      ...(editingLeadId ? { 'Lead ID': editingLeadId } : {}),
      Date: todayIso,
      'Assigned To': leadForm.assignedTo,
      'Client Name': leadForm.clientName.trim(),
      'Country Code': '+91',
      Phone: cleanPhone10(leadForm.phone),
      'Preferred Call Time (IST)': leadForm.preferredCallTime,
      Email: leadForm.email.trim(),
      'Lead Source': leadForm.leadSource.trim(),
      'Transaction Type': leadForm.transactionType,
      'Preferred Locations': leadForm.preferredLocations,
      'Pune Zone / Region': leadForm.puneZone,
      'Carpet Area Min (Sq Ft)': leadForm.carpetMin ? Number(leadForm.carpetMin) : 0,
      'Budget Min (₹)': leadForm.budgetMin ? Number(leadForm.budgetMin) : 0,
      'Budget Max (₹)': leadForm.budgetMax ? Number(leadForm.budgetMax) : 0,
      'Lead Temperature': leadForm.leadTemperature,
      'Pipeline Stage': leadForm.pipelineStage,
      'Next Follow-up Date': leadForm.nextFollowUpDate,
      'Remarks / Action Notes': leadForm.remarks.trim(),
      'Archive Status': 'Active',
      'Created By': currentUser?.['Full Name'] || 'TLC App',
      'Last Updated': new Date().toISOString(),
    };

    if (leadForm.vertical === 'commercial') {
      record['Company / Brand Name'] = leadForm.companyName.trim();
      record['Asset Type'] = leadForm.propertyOrAssetType;
      record['Condition / Fit-out'] = leadForm.configurationOrCondition;
    } else {
      record['Property Type'] = leadForm.propertyOrAssetType;
      record['Configuration (BHK)'] = leadForm.configurationOrCondition;
    }

    const res = await tlcPost('upsert_lead', {
      vertical: leadForm.vertical,
      record,
    });
    setIsSavingLead(false);

    if (!res.ok) {
      showToast(res.error || 'Failed to save lead to TLC Master Sheet', 'error');
      return;
    }

    const savedLeadId =
      (res.data as any)?.['Lead ID'] ||
      (res.data as any)?.leadId ||
      editingLeadId ||
      `CRM-${Date.now().toString().slice(-6)}`;

    const optimisticLead: LeadRecord = {
      ...record,
      'Lead ID': savedLeadId,
      _vertical: leadForm.vertical,
    };

    setLeads((prev) => {
      const exists = prev.some((l) => l['Lead ID'] === savedLeadId);
      const updated = exists
        ? prev.map((l) => (l['Lead ID'] === savedLeadId ? { ...l, ...optimisticLead } : l))
        : [optimisticLead, ...prev];
      localStorage.setItem('tlc_v2_leads', JSON.stringify(updated));
      return updated;
    });

    setShowLeadModal(false);
    showToast(editingLeadId ? `Lead ${savedLeadId} updated` : `New lead ${savedLeadId} saved`);
  };

  // Open Log Call Modal
  const openLogCallModal = (lead: LeadRecord) => {
    setCallModalLead(lead);
    setCallForm({
      callOutcome: 'Connected - Interested',
      leadTemperature: String(lead['Lead Temperature'] || 'Warm'),
      pipelineStage: String(lead['Pipeline Stage'] || 'Exploring Market'),
      nextFollowUpDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
      durationMins: '5',
      remarks: '',
    });
  };

  // Submit Log Call via POST action="log_call"
  const handleLogCallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callModalLead) return;
    setIsLoggingCall(true);

    const today = new Date().toISOString().split('T')[0];
    const record = {
      'Lead ID': callModalLead['Lead ID'] || '',
      'Client Name': callModalLead['Client Name'] || '',
      Phone: cleanPhone10(callModalLead.Phone),
      Vertical: callModalLead._vertical === 'commercial' ? 'Commercial' : 'Residential',
      'RM Name': currentUser?.['Full Name'] || '',
      'Logged By': currentUser?.['Full Name'] || '',
      'Call Date': today,
      'Call Outcome': callForm.callOutcome,
      'Call Duration (Mins)': Number(callForm.durationMins) || 0,
      'Lead Temperature': callForm.leadTemperature,
      'Pipeline Stage': callForm.pipelineStage,
      'Next Follow-up Date': callForm.nextFollowUpDate,
      Remarks: callForm.remarks.trim(),
    };

    const res = await tlcPost('log_call', { record });
    setIsLoggingCall(false);

    if (!res.ok) {
      showToast(res.error || 'Failed to log call', 'error');
      return;
    }

    setLeads((prev) => {
      const updated = prev.map((l) =>
        l['Lead ID'] === callModalLead['Lead ID']
          ? {
              ...l,
              'Last Call Date': today,
              'Call Outcome': callForm.callOutcome,
              'Lead Temperature': callForm.leadTemperature,
              'Pipeline Stage': callForm.pipelineStage,
              'Next Follow-up Date': callForm.nextFollowUpDate,
              'Remarks / Action Notes': callForm.remarks.trim()
                ? `${callForm.remarks.trim()} | ${l['Remarks / Action Notes'] || ''}`
                : l['Remarks / Action Notes'],
            }
          : l
      );
      localStorage.setItem('tlc_v2_leads', JSON.stringify(updated));
      return updated;
    });

    setCallModalLead(null);
    showToast(`Call logged for ${callModalLead['Client Name']}`);
  };

  // Open Log Visit Modal
  const openLogVisitModal = (prefill?: { unit?: InventoryRecord; lead?: LeadRecord }) => {
    const unitDisp = prefill?.unit ? getUnitDisplay(prefill.unit) : null;
    setVisitForm({
      visitDate: new Date().toISOString().split('T')[0],
      visitTime: '11:30 AM',
      assignedRm: currentUser?.['Full Name'] || '',
      leadId: String(prefill?.lead?.['Lead ID'] || ''),
      clientName: String(prefill?.lead?.['Client Name'] || ''),
      unitId: unitDisp?.unitId || '',
      projectName: unitDisp?.title || '',
      microMarket:
        unitDisp?.location ||
        (bootstrap.locations.includes('Kharadi') ? 'Kharadi' : bootstrap.locations[0] || ''),
      visitStatus: 'Completed - Interested',
      clientFeedback: '',
      nextFollowUpDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
      remarks: '',
    });
    setShowVisitModal(true);
  };

  // Submit Site Visit via POST action="log_visit"
  const handleLogVisitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitForm.clientName.trim() || !visitForm.projectName.trim()) {
      showToast('Client Name and Project Name are required', 'error');
      return;
    }

    setIsLoggingVisit(true);
    const record: VisitRecord = {
      'Visit ID': `VIS-${Date.now().toString().slice(-6)}`,
      'Visit Date': visitForm.visitDate,
      'Visit Time': visitForm.visitTime,
      'Assigned RM': visitForm.assignedRm || currentUser?.['Full Name'] || '',
      'Lead ID': visitForm.leadId.trim(),
      'Client Name': visitForm.clientName.trim(),
      'Unit ID': visitForm.unitId.trim(),
      'Project Name': visitForm.projectName.trim(),
      'Micro-Market': visitForm.microMarket,
      'Visit Status': visitForm.visitStatus,
      'Client Feedback': visitForm.clientFeedback.trim(),
      'Next Follow-Up Date': visitForm.nextFollowUpDate,
      Remarks: visitForm.remarks.trim(),
    };

    const res = await tlcPost('log_visit', { record });
    setIsLoggingVisit(false);

    if (!res.ok) {
      showToast(res.error || 'Failed to log site visit', 'error');
      return;
    }

    setVisits((prev) => {
      const updated = [record, ...prev];
      localStorage.setItem('tlc_v2_visits', JSON.stringify(updated));
      return updated;
    });
    setShowVisitModal(false);
    showToast(`Site visit logged for ${record['Client Name']}`);
  };

  // Submit New Inventory via POST action="submit_inventory"
  const handleSubmitInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitInvForm.projectName.trim()) {
      showToast('Project / Building Name is required', 'error');
      return;
    }

    setIsSubmittingInv(true);
    const today = new Date().toISOString().split('T')[0];
    const isComm = submitInvForm.tab.startsWith('Commercial');
    const generatedUnitId = `${isComm ? 'COM' : 'RES'}-NEW-${Date.now().toString().slice(-5)}`;

    const record: Record<string, any> = {
      'Unit ID': generatedUnitId,
      'Date Listed': today,
      'Micro-Market / Location': submitInvForm.microMarket,
      'Pune Zone / Region': submitInvForm.puneZone,
      'Floor Number': submitInvForm.floorNumber.trim(),
      'Total Carpet Area (Sq Ft)': Number(submitInvForm.carpetArea) || 0,
      'Carpet Area (Sq Ft)': Number(submitInvForm.carpetArea) || 0,
      'Total Built-Up Area (Sq Ft)': Number(submitInvForm.builtUpArea) || 0,
      'Inventory Status': 'Available',
      'Verification Status': 'Pending Admin Approval',
      'Assigned RM': currentUser?.['Full Name'] || '',
      Remarks: submitInvForm.remarks.trim(),
    };

    if (submitInvForm.tab === 'Commercial Lease Inventory') {
      record['Project / Building Name'] = submitInvForm.projectName.trim();
      record['Unit Number'] = submitInvForm.towerUnitNo.trim();
      record['Asset Type'] = submitInvForm.assetType;
      record['Condition / Fit-out'] = submitInvForm.conditionFitout;
      record['Asking Rent / Month (₹)'] = Number(submitInvForm.askingRentOrPrice) || 0;
      record['Total Security Deposit (₹)'] = Number(submitInvForm.securityDeposit) || 0;
      record['Owner / Developer Name'] = submitInvForm.ownerName.trim();
      record['Owner / Developer Phone'] = cleanPhone10(submitInvForm.ownerPhone);
    } else if (submitInvForm.tab === 'Commercial Resale Inventory') {
      record['Project / Building Name'] = submitInvForm.projectName.trim();
      record['Tower / Wing & Unit No'] = submitInvForm.towerUnitNo.trim();
      record['Asset Type'] = submitInvForm.assetType;
      record['Condition / Fit-out'] = submitInvForm.conditionFitout;
      record['Base / Agreement Value (₹)'] = Number(submitInvForm.askingRentOrPrice) || 0;
      record['Total All-In Landing Cost (₹)'] = Number(submitInvForm.askingRentOrPrice) || 0;
      record['Contact Person'] = submitInvForm.ownerName.trim();
      record['Contact Phone'] = cleanPhone10(submitInvForm.ownerPhone);
    } else if (submitInvForm.tab === 'Residential Under Construction') {
      record['Project Name'] = submitInvForm.projectName.trim();
      record['Tower / Wing & Unit No'] = submitInvForm.towerUnitNo.trim();
      record['Configuration'] = submitInvForm.configuration;
      record['Agreement Value (₹)'] = Number(submitInvForm.askingRentOrPrice) || 0;
      record['Total All-In Landing Cost (₹)'] = Number(submitInvForm.askingRentOrPrice) || 0;
      record['Developer Name'] = submitInvForm.ownerName.trim();
    } else if (submitInvForm.tab === 'Residential Resale') {
      record['Society / Project Name'] = submitInvForm.projectName.trim();
      record['Tower / Wing & Flat No'] = submitInvForm.towerUnitNo.trim();
      record['Configuration'] = submitInvForm.configuration;
      record['Condition & Furnishing'] = submitInvForm.conditionFitout;
      record['Asking Price (₹)'] = Number(submitInvForm.askingRentOrPrice) || 0;
      record['Seller Name & Type'] = `${submitInvForm.ownerName.trim()} ${submitInvForm.ownerPhone}`.trim();
    } else {
      record['Society / Project Name'] = submitInvForm.projectName.trim();
      record['Tower / Wing & Flat No'] = submitInvForm.towerUnitNo.trim();
      record['Configuration'] = submitInvForm.configuration;
      record['Condition & Furnishing'] = submitInvForm.conditionFitout;
      record['Asking Rent / Month (₹)'] = Number(submitInvForm.askingRentOrPrice) || 0;
      record['Security Deposit (₹)'] = Number(submitInvForm.securityDeposit) || 0;
      record['Owner Name & Contact'] = `${submitInvForm.ownerName.trim()} ${submitInvForm.ownerPhone}`.trim();
    }

    const res = await tlcPost('submit_inventory', {
      tab: submitInvForm.tab,
      submitted_by: currentUser?.['Full Name'] || 'TLC Employee',
      record,
    });
    setIsSubmittingInv(false);

    if (!res.ok) {
      showToast(res.error || 'Failed to submit listing', 'error');
      return;
    }

    const optimisticUnit: InventoryRecord = {
      ...record,
      _tab: submitInvForm.tab,
    };
    setInventory((prev) => {
      const updated = [optimisticUnit, ...prev];
      localStorage.setItem('tlc_v2_inventory', JSON.stringify(updated));
      return updated;
    });
    setShowSubmitInvModal(false);
    showToast(`Listing submitted to ${submitInvForm.tab} for Admin review`);
  };

  // Submit Daily POA / EOD Report via POST action="submit_daily_report"
  const handleSubmitDailyReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    setIsSubmittingEod(true);
    const record = {
      Date: eodForm.date,
      'RM Name': currentUser['Full Name'],
      'User ID': currentUser['User ID'],
      'Report Type': eodForm.reportType,
      Vertical: eodForm.vertical,
      'Calls Made': Number(eodForm.callsMade) || 0,
      'Connected Calls': Number(eodForm.connectedCalls) || 0,
      'Leads Followed Up': Number(eodForm.leadsFollowedUp) || 0,
      'Site Visits Conducted': Number(eodForm.siteVisitsConducted) || 0,
      'WhatsApp Pitches Shared': Number(eodForm.pitchesShared) || 0,
      'New Inventory Sourced': Number(eodForm.newInventorySourced) || 0,
      'Hot Prospects / Closures in Pipeline': eodForm.hotProspects.trim(),
      "Tomorrow's POA / Priority Tasks": eodForm.tomorrowPoa.trim(),
      'Support Needed / Remarks': eodForm.blockersRemarks.trim(),
      'Submitted Timestamp': new Date().toISOString(),
    };

    const res = await tlcPost('submit_daily_report', { record });
    setIsSubmittingEod(false);

    if (!res.ok) {
      showToast(res.error || 'Failed to submit Daily Report', 'error');
      return;
    }

    const updatedHistory = [record, ...eodHistory].slice(0, 15);
    setEodHistory(updatedHistory);
    localStorage.setItem('tlc_v2_eod_history', JSON.stringify(updatedHistory));
    showToast(`${eodForm.reportType} submitted to TLC Master Sheet`);
  };

  // Handle PWA Install click
  const handlePwaInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else {
      setShowIosInstallModal(true);
    }
  };

  // ============================================================================
  // CLIENT-SAFE CATALOG MODE (?client=1&ids=...)
  // ============================================================================
  if (clientCatalogParams.isClient) {
    if (!pinUnlocked) {
      return (
        <div className="min-h-screen bg-[#F8F7F4] text-[#121619] flex items-center justify-center p-4">
          <div className="bg-white border border-[#D9DFE6] rounded-2xl p-6 max-w-sm w-full space-y-4">
            <div className="w-16 h-10 bg-[#121619] rounded-[10px] flex items-center justify-center font-display text-white font-bold">
              TLC
            </div>
            <h1 className="font-display text-lg font-bold text-[#121619]">
              Protected Property Shortlist
            </h1>
            <p className="text-xs text-[#4A5560]">
              Enter the 4-digit PIN shared by your relationship manager.
            </p>
            <input
              type="password"
              maxLength={4}
              value={enteredPin}
              onChange={(e) => setEnteredPin(e.target.value)}
              placeholder="••••"
              className="w-full min-h-[48px] px-3 py-2 text-center font-mono text-lg border border-[#CBD5E1] rounded-lg"
            />
            <button
              type="button"
              onClick={() => {
                if (enteredPin === clientCatalogParams.pin) setPinUnlocked(true);
                else showToast('Incorrect PIN', 'error');
              }}
              className="w-full min-h-[46px] bg-[#E96932] text-white font-bold text-xs rounded-[10px]"
            >
              View Curated Properties
            </button>
          </div>
        </div>
      );
    }

    const curatedUnits = inventory.filter((u) =>
      clientCatalogParams.ids.includes(String(u['Unit ID'] || '').trim())
    );
    const refMember = bootstrap.team.find((m) => m['User ID'] === clientCatalogParams.ref);
    const refPhone = cleanPhone10(refMember?.['Phone Number'] || '9766880099');

    return (
      <div className="min-h-screen bg-[#F8F7F4] text-[#121619]">
        <header className="bg-[#121619] text-white px-4 py-4">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div>
              <div className="font-display text-lg font-bold">The Leasing Company</div>
              <div className="text-xs text-[#CBD5E1]">
                Curated Property Shortlist · Ascend Commercial & Aurea Living
              </div>
            </div>
            <a
              href={`https://wa.me/91${refPhone}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-bold"
            >
              Schedule Visit on WhatsApp
            </a>
          </div>
        </header>
        <main className="max-w-4xl mx-auto p-4 space-y-4">
          {curatedUnits.map((u, i) => {
            const d = getUnitDisplay(u);
            return (
              <div
                key={`${d.unitId}-${i}`}
                className="bg-white border border-[#D9DFE6] rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-mono text-[#4A5560]">
                      {d.unitId} · {d.location} ({d.zone})
                    </div>
                    <h2 className="font-display text-lg font-bold text-[#121619]">{d.title}</h2>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-[#4A5560]">{d.primaryPriceLabel}</div>
                    <div className="font-display text-lg font-bold text-[#121619]">
                      {d.primaryPriceFormatted}
                    </div>
                  </div>
                </div>
                <pre className="text-xs text-[#2D353C] bg-[#F8F7F4] p-3 rounded-lg whitespace-pre-wrap font-sans">
                  {d.pitch}
                </pre>
              </div>
            );
          })}
        </main>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 1: EMPLOYEE SIGN-IN (PWA) — Matches Batch 1 Visual Spec
  // ============================================================================
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] text-[#121619] flex flex-col justify-between px-4 py-10">
        <div className="max-w-[360px] w-full mx-auto my-auto">
          {/* Brand Mark */}
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-[80px] h-[44px] rounded-[10px] bg-[#121619] flex items-center justify-center shadow-sm">
              <span className="font-display text-lg font-bold text-white tracking-tight">TLC</span>
            </div>
            <h1 className="font-display text-base font-bold text-[#121619] tracking-tight mt-3.5">
              THE LEASING COMPANY
            </h1>
            <p className="text-xs text-[#4A5560] mt-0.5">Ascend Commercial • Aurea Living</p>
          </div>

          {/* Login Card */}
          <div className="bg-white border border-[#D9DFE6] rounded-2xl p-5 shadow-sm">
            <h2 className="font-display text-base font-bold text-[#121619]">Employee Sign In</h2>
            <p className="text-xs text-[#4A5560] mt-0.5">Synced with Team &amp; Users tab</p>

            <form onSubmit={(e) => handleEmployeeLogin(e)} className="mt-4 space-y-3">
              {/* Field 1: Login ID or Mobile */}
              <div className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 focus-within:border-[#121619]">
                <label className="block text-[11px] text-[#4A5560]">Login ID or Mobile</label>
                <input
                  type="text"
                  value={loginInput}
                  onChange={(e) => setLoginInput(e.target.value)}
                  placeholder="Ayush / 9325945825 / EMP-001"
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="w-full text-base font-semibold text-[#121619] placeholder:text-[#94A3B8] bg-transparent focus:outline-none"
                />
              </div>

              {/* Field 2: Password */}
              <div className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 focus-within:border-[#121619]">
                <label className="block text-[11px] text-[#4A5560]">Password</label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••••"
                  className="w-full text-base font-semibold text-[#121619] placeholder:text-[#94A3B8] bg-transparent focus:outline-none"
                />
              </div>

              {loginError && (
                <div className="p-2.5 rounded-lg bg-[#FFF1EB] border border-[#E96932] text-xs font-semibold text-[#B03F0E]">
                  {loginError}
                </div>
              )}

              {/* Primary CTA Button (#E96932) */}
              <button
                type="submit"
                disabled={isBootstrapping}
                className="w-full min-h-[46px] rounded-[10px] bg-[#E96932] hover:bg-[#d65b25] active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {isBootstrapping ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Verifying with TLC Master sheet...</span>
                  </>
                ) : (
                  <span>Sign In to Workspace</span>
                )}
              </button>

              {/* Connected Status Bar (#E6F4F1 / #0F766E / #0B5852) */}
              <div className="w-full min-h-[34px] rounded-lg bg-[#E6F4F1] border border-[#0F766E] flex items-center justify-center px-3">
                <span className="text-xs font-semibold text-[#0B5852]">
                  Connected: TLC Master sheet
                </span>
              </div>
            </form>

            {/* Quick Team Directory Selector */}
            {bootstrap.team.length > 0 && (
              <div className="mt-4 pt-3.5 border-t border-[#D9DFE6]">
                <div className="flex items-center justify-between text-[11px] text-[#4A5560] mb-2">
                  <span className="font-semibold text-[#121619]">Quick Team Sign-In</span>
                  <span>Tap member</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {bootstrap.team
                    .filter((m) => m['Active Status'] === 'Active')
                    .map((member) => (
                      <button
                        key={member['User ID']}
                        type="button"
                        onClick={() => {
                          setLoginInput(member['User ID']);
                          handleEmployeeLogin(undefined, member['User ID']);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#D9DFE6] hover:border-[#E96932] hover:bg-[#FFF1EB] text-left transition"
                      >
                        <div className="text-xs font-semibold text-[#121619] truncate">
                          {member['Full Name']}
                        </div>
                        <div className="text-[10px] font-mono text-[#4A5560] truncate">
                          {member['User ID']} · {member['App Role'].split(' ')[0]}
                        </div>
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* Client Catalog Link Caption */}
          <div className="mt-6 text-center space-y-1">
            <p className="text-xs text-[#4A5560]">Client-safe catalog links open without login</p>
            <p className="text-xs font-bold text-[#B03F0E] font-mono">
              ?client=1&amp;ids=... (4-Digit PIN Optional)
            </p>
            <button
              type="button"
              onClick={() => setShowIosInstallModal(true)}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#121619] hover:text-[#B03F0E] min-h-[38px]"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#E96932]" />
              <span>Install on iPhone Home Screen</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // AUTHENTICATED SHELL (Mobile PWA + Desktop Left-Sidebar Workspace)
  // ============================================================================
  const hotLeadsCount = leads.filter(
    (l) => String(l['Lead Temperature'] || '').toLowerCase() === 'hot'
  ).length;

  const sidebarItems: Array<{ id: AppTab; label: string }> = [
    { id: 'dashboard', label: 'Executive Dashboard' },
    { id: 'inventory', label: 'Inventory (5 Tabs)' },
    { id: 'match', label: 'Match Engine' },
    { id: 'leads', label: 'CRM (Resi & Comm)' },
    { id: 'visits', label: 'Site Visits' },
    { id: 'eod', label: 'Daily POA / EOD' },
  ];

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#121619] flex flex-col lg:flex-row">
      {/* Toast Alert */}
      {toast && (
        <div className="fixed top-16 right-4 left-4 sm:left-auto sm:w-96 z-50">
          <div
            className={`px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center justify-between ${
              toast.type === 'error'
                ? 'bg-[#FFF1EB] text-[#B03F0E] border-[#E96932]'
                : 'bg-[#121619] text-white border-[#2D353C]'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} className="ml-3 opacity-75">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================================
          DESKTOP LEFT SIDEBAR (Matches Section 2 Desktop Responsive Shell SVG)
      ====================================================================== */}
      <aside className="hidden lg:flex lg:w-[220px] lg:flex-col lg:fixed lg:inset-y-0 bg-[#121619] text-white select-none z-30">
        <div className="px-5 pt-6 pb-5">
          <div className="font-display text-lg font-bold text-white tracking-tight">TLC-1 OS</div>
          <div className="text-xs text-[#94A3B8] mt-0.5">Ascend &amp; Aurea</div>
        </div>

        <nav className="flex-1 px-3 space-y-1.5">
          {sidebarItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[38px] px-3.5 py-2 rounded-lg text-left text-[13px] transition flex items-center justify-between ${
                  isActive
                    ? 'bg-[#E96932] text-white font-bold'
                    : 'text-[#E2E8F0] hover:bg-white/10 font-medium'
                }`}
              >
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <div className="text-xs text-[#CBD5E1] font-medium truncate">
            {currentUser['Full Name']}
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span>{currentUser['App Role']}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="text-[#E96932] hover:underline font-semibold"
            >
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* ======================================================================
          MAIN WORKSPACE COLUMN (Offset by 220px on Desktop)
      ====================================================================== */}
      <div className="flex-1 lg:pl-[220px] flex flex-col min-h-screen pb-24 lg:pb-10">
        {/* MOBILE TOP APP BAR (Matches Mobile 2 SVG) */}
        <header className="lg:hidden sticky top-0 z-30 bg-[#121619] text-white px-4 py-3 flex items-center justify-between">
          <div className="min-w-0">
            <div className="font-display text-lg font-bold text-white leading-tight">
              TLC Workspace
            </div>
            <div className="text-xs text-[#CBD5E1] truncate">
              {currentUser['Full Name']} • {currentUser['App Role']}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => syncAllData()}
              disabled={isSyncing}
              className="h-[28px] px-3.5 rounded-full bg-[#0F766E] text-white text-xs font-bold flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing' : 'Synced'}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="h-[28px] w-[28px] rounded-full bg-white/10 text-[#CBD5E1] flex items-center justify-center"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* DESKTOP TOP BAR (Matches Desktop Responsive Shell SVG) */}
        <header className="hidden lg:flex sticky top-0 z-20 h-16 bg-white border-b border-[#D9DFE6] px-6 items-center justify-between gap-4">
          <form onSubmit={handleGlobalSearchSubmit} className="w-[420px]">
            <div className="relative">
              <Search className="w-4 h-4 text-[#4A5560] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search Unit ID, Project, Location, Broker, or Phone..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] bg-white text-xs text-[#121619] placeholder:text-[#4A5560] focus:outline-none focus:border-[#121619]"
              />
            </div>
          </form>

          <div className="flex items-center gap-3">
            {!isStandalone && (
              <button
                type="button"
                onClick={handlePwaInstallClick}
                className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#121619] hover:bg-[#F8F7F4] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#E96932]" />
                <span>Install PWA</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => syncAllData()}
              disabled={isSyncing}
              className="h-9 px-4 rounded-lg bg-[#E6F4F1] border border-[#0F766E] text-[#0B5852] text-xs font-semibold hover:bg-[#d5ede8] flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing...' : 'Sync Sheet'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSubmitInvModal(true)}
              className="h-9 px-4 rounded-lg bg-[#E96932] hover:bg-[#d65b25] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <span>+ Add Property</span>
            </button>
          </div>
        </header>

        {/* Shortlist Bar for Client-Safe Catalog Link */}
        {shortlistedUnitIds.length > 0 && (
          <div className="bg-[#121619] text-white px-4 py-2.5 flex items-center justify-between text-xs">
            <span>
              <strong>{shortlistedUnitIds.length}</strong> units shortlisted for client catalog
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyClientCatalogLink}
                className="px-3 py-1.5 rounded-lg bg-[#E96932] text-white font-bold"
              >
                Copy Client Catalog Link
              </button>
              <button
                type="button"
                onClick={() => setShortlistedUnitIds([])}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 text-white"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* MAIN VIEWPORT CONTENT */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6">
          {/* ==================================================================
              TAB 1: EXECUTIVE DASHBOARD (Matches Mobile & Desktop Wireframes)
          ================================================================== */}
          {activeTab === 'dashboard' && (
            <div className="space-y-4 sm:space-y-5">
              {/* MOBILE 2-CARD KPI STRIP */}
              <div className="grid grid-cols-2 gap-3 lg:hidden">
                <button
                  type="button"
                  onClick={() => setActiveTab('inventory')}
                  className="bg-white border border-[#D9DFE6] rounded-xl p-3.5 text-left"
                >
                  <div className="text-xs text-[#4A5560]">Available Units</div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-display text-2xl font-bold text-[#121619] tabular-nums">
                      {inventory.length}
                    </span>
                    <span className="text-xs font-semibold text-[#0B5852]">Live</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('leads')}
                  className="bg-white border border-[#D9DFE6] rounded-xl p-3.5 text-left"
                >
                  <div className="text-xs text-[#4A5560]">Active CRM Leads</div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-display text-2xl font-bold text-[#121619] tabular-nums">
                      {leads.length.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs font-bold text-[#B03F0E]">{hotLeadsCount} Hot</span>
                  </div>
                </button>
              </div>

              {/* MOBILE QUICK ACTIONS ROW (+ Add Unit | Match Engine | POA / EOD) */}
              <div className="grid grid-cols-3 gap-2.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => setShowSubmitInvModal(true)}
                  className="min-h-[38px] rounded-lg bg-[#E96932] text-white text-xs font-bold flex items-center justify-center"
                >
                  + Add Unit
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('match')}
                  className="min-h-[38px] rounded-lg bg-white border border-[#CBD5E1] text-[#121619] text-xs font-semibold flex items-center justify-center"
                >
                  Match Engine
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('eod')}
                  className="min-h-[38px] rounded-lg bg-white border border-[#CBD5E1] text-[#121619] text-xs font-semibold flex items-center justify-center"
                >
                  POA / EOD
                </button>
              </div>

              {/* DESKTOP 4 KPI CARDS */}
              <div className="hidden lg:grid lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setInvTabFilter('Commercial Lease Inventory');
                    setActiveTab('inventory');
                  }}
                  className="bg-white border border-[#D9DFE6] hover:border-[#121619] rounded-xl p-4 text-left transition"
                >
                  <div className="text-xs text-[#4A5560]">Commercial Lease</div>
                  <div className="font-display text-2xl font-bold text-[#121619] mt-2 tabular-nums">
                    {inventoryStats.commLease} Live
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInvTabFilter('Commercial Resale Inventory');
                    setActiveTab('inventory');
                  }}
                  className="bg-white border border-[#D9DFE6] hover:border-[#121619] rounded-xl p-4 text-left transition"
                >
                  <div className="text-xs text-[#4A5560]">Comm Resale / PL</div>
                  <div className="font-display text-2xl font-bold text-[#121619] mt-2 tabular-nums">
                    {inventoryStats.commResale} Live
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInvTabFilter('Residential Under Construction');
                    setActiveTab('inventory');
                  }}
                  className="bg-white border border-[#D9DFE6] hover:border-[#121619] rounded-xl p-4 text-left transition"
                >
                  <div className="text-xs text-[#4A5560]">Residential Units</div>
                  <div className="font-display text-2xl font-bold text-[#121619] mt-2 tabular-nums">
                    {inventoryStats.resiUnits} Live
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('leads')}
                  className="bg-white border border-[#D9DFE6] hover:border-[#121619] rounded-xl p-4 text-left transition"
                >
                  <div className="text-xs text-[#4A5560]">Active CRM Leads</div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-display text-2xl font-bold text-[#121619] tabular-nums">
                      {leads.length.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs font-bold text-[#B03F0E]">{hotLeadsCount} Hot</span>
                  </div>
                </button>
              </div>

              {/* INVENTORY BY PUNE ZONE (With Progress Bars matching Mobile 2 SVG) */}
              <div className="bg-white border border-[#D9DFE6] rounded-xl p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#121619]">Inventory by Pune Zone</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setInvZoneFilter('All');
                      setActiveTab('inventory');
                    }}
                    className="text-xs font-bold text-[#B03F0E] hover:underline"
                  >
                    Tap any zone to filter Inventory -&gt;
                  </button>
                </div>

                <div className="space-y-3">
                  {/* East Pune Bar */}
                  <div
                    onClick={() => {
                      setInvZoneFilter('East Pune');
                      setActiveTab('inventory');
                    }}
                    className="cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-[#4A5560] group-hover:text-[#121619]">
                        East Pune (Kharadi / VN / KP)
                      </span>
                      <span className="font-bold text-[#121619] font-mono tabular-nums">
                        {inventoryStats.eastCount}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#ECEFF3] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#E96932]"
                        style={{ width: `${inventoryStats.eastPct}%` }}
                      />
                    </div>
                  </div>

                  {/* West Pune Bar */}
                  <div
                    onClick={() => {
                      setInvZoneFilter('West Pune');
                      setActiveTab('inventory');
                    }}
                    className="cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-[#4A5560] group-hover:text-[#121619]">
                        West Pune (Baner / Wakad)
                      </span>
                      <span className="font-bold text-[#121619] font-mono tabular-nums">
                        {inventoryStats.westCount}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#ECEFF3] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0F766E]"
                        style={{ width: `${inventoryStats.westPct}%` }}
                      />
                    </div>
                  </div>

                  {/* South / Central / PCMC Bar */}
                  <div
                    onClick={() => {
                      setInvZoneFilter('Central Pune');
                      setActiveTab('inventory');
                    }}
                    className="cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-[#4A5560] group-hover:text-[#121619]">
                        South / Central / PCMC
                      </span>
                      <span className="font-bold text-[#121619] font-mono tabular-nums">
                        {inventoryStats.otherZonesCount}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#ECEFF3] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#4A5560]"
                        style={{ width: `${inventoryStats.otherPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Zone Pills Breakdown */}
                {dashboardData.zones.length > 0 && (
                  <div className="pt-2 border-t border-[#D9DFE6] grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {dashboardData.zones.map((z) => (
                      <button
                        key={z.zone}
                        type="button"
                        onClick={() => {
                          setInvZoneFilter(z.zone);
                          setActiveTab('inventory');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#ECEFF3] hover:bg-[#FFF1EB] border border-[#D9DFE6] hover:border-[#E96932] text-left transition"
                      >
                        <div className="text-[11px] text-[#4A5560] truncate">{z.zone}</div>
                        <div className="text-xs font-bold text-[#121619] font-mono">{z.total}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* DESKTOP / MOBILE 2-COLUMN SPLIT: RM Leaderboard + Today's Priorities & Top Pre-Leased */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Left Wide (7 cols): RM Performance Leaderboard */}
                <div className="lg:col-span-7 bg-white border border-[#D9DFE6] rounded-xl p-5 flex flex-col justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#121619]">
                      RM Performance Leaderboard
                    </h2>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#D9DFE6] text-xs text-[#4A5560]">
                            <th className="pb-2.5 font-medium">RM Name</th>
                            <th className="pb-2.5 font-medium text-right">Leads</th>
                            <th className="pb-2.5 font-medium text-right">Calls</th>
                            <th className="pb-2.5 font-medium text-right">POA/EOD</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECEFF3] text-xs">
                          {(dashboardData.leaderboard.length > 0
                            ? dashboardData.leaderboard
                            : bootstrap.team.map((m) => ({
                                rmName: m['Full Name'],
                                activeLeads: 0,
                                callsLogged: 0,
                                dailyReports: 0,
                                avgFirstResponse: '—',
                              }))
                          ).map((rm) => (
                            <tr
                              key={rm.rmName}
                              onClick={() => {
                                setLeadSearch(rm.rmName);
                                setActiveTab('leads');
                              }}
                              className="hover:bg-[#F8F7F4] cursor-pointer"
                            >
                              <td className="py-3 font-semibold text-[#121619]">{rm.rmName}</td>
                              <td className="py-3 text-right font-mono font-semibold text-[#121619]">
                                {rm.activeLeads}
                              </td>
                              <td className="py-3 text-right font-mono text-[#4A5560]">
                                {rm.callsLogged}
                              </td>
                              <td
                                className={`py-3 text-right font-mono font-semibold ${
                                  rm.dailyReports > 0 ? 'text-[#0B5852]' : 'text-[#4A5560]'
                                }`}
                              >
                                {rm.dailyReports}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Right Column (5 cols): Today's Priorities & Top Pre-Leased Opportunities */}
                <div className="lg:col-span-5 space-y-4">
                  {/* Today's Priorities Card (Matches Desktop SVG) */}
                  <div className="bg-white border border-[#D9DFE6] rounded-xl p-5 space-y-3">
                    <h2 className="font-display text-base font-bold text-[#121619]">
                      Today&apos;s Priorities
                    </h2>

                    <button
                      type="button"
                      onClick={() => setShowSubmitInvModal(true)}
                      className="w-full p-3 rounded-lg bg-[#FFF1EB] border border-[#E96932] text-left block transition hover:opacity-95"
                    >
                      <div className="text-xs font-bold text-[#B03F0E]">Add Clean Inventory</div>
                      <div className="text-xs text-[#4A5560] mt-0.5">
                        5 tabs ready for 1-by-1 upload &amp; verification
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('leads')}
                      className="w-full p-3 rounded-lg bg-[#ECEFF3] border border-[#D9DFE6] text-left block transition hover:border-[#121619]"
                    >
                      <div className="text-xs font-semibold text-[#121619]">
                        Active CRM Follow-Ups ({hotLeadsCount} Hot)
                      </div>
                      <div className="text-xs text-[#4A5560] mt-0.5">
                        Review assigned requirements &amp; log call outcomes
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('inventory')}
                      className="w-full p-3 rounded-lg bg-[#E6F4F1] border border-[#0F766E] text-left block transition hover:opacity-95"
                    >
                      <div className="text-xs font-semibold text-[#0B5852]">
                        Pre-Leased Pitch Ready
                      </div>
                      <div className="text-xs text-[#4A5560] mt-0.5">
                        Auto-ROI + instant 1-tap WhatsApp pitch sharing active
                      </div>
                    </button>
                  </div>

                  {/* Top Pre-Leased Opportunities Card (Matches Mobile 2 SVG) */}
                  <div className="bg-white border border-[#D9DFE6] rounded-xl p-5 space-y-3">
                    <h2 className="font-display text-base font-bold text-[#121619]">
                      Top Pre-Leased Opportunities
                    </h2>

                    <div className="space-y-2.5">
                      {(dashboardData.preLeased.length > 0
                        ? dashboardData.preLeased.slice(0, 3)
                        : inventory
                            .filter((u) => u._tab === 'Commercial Resale Inventory')
                            .slice(0, 3)
                            .map((u) => {
                              const d = getUnitDisplay(u);
                              return {
                                unitId: d.unitId,
                                project: d.title,
                                location: d.location,
                                assetType: d.assetOrBhk,
                                monthlyRent: String(u['Current Monthly Rent (₹)'] || ''),
                                baseValue: String(u['Base / Agreement Value (₹)'] || ''),
                                pitch: d.pitch,
                              };
                            })
                      ).map((opp) => (
                        <div
                          key={opp.unitId}
                          className="p-3 rounded-lg bg-[#ECEFF3] border border-[#D9DFE6] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#121619] truncate">
                              {opp.project}
                            </span>
                            <span className="text-xs font-semibold text-[#0B5852] shrink-0">
                              {opp.assetType || 'Commercial'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs text-[#4A5560]">
                            <span>
                              {opp.location} • {formatInr(opp.baseValue)}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSharePitchWhatsApp(opp.pitch)}
                                className="text-[#0B5852] font-bold hover:underline"
                              >
                                WA Share
                              </button>
                              <span>·</span>
                              <button
                                type="button"
                                onClick={() => handleCopyPitch(opp.unitId, opp.pitch)}
                                className="text-[#B03F0E] font-bold hover:underline"
                              >
                                Copy
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================================================================
              TAB 2: INVENTORY (5 TABS) & INSTANT WHATSAPP PITCH
          ================================================================== */}
          {activeTab === 'inventory' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-[#121619]">
                    Inventory (5 Tabs) &amp; WhatsApp Pitch
                  </h1>
                  <p className="text-xs text-[#4A5560]">
                    Showing {filteredInventory.length} of {inventory.length} available units · Role:{' '}
                    <strong className="text-[#121619]">{apiRoleParam}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSubmitInvModal(true)}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#E96932] hover:bg-[#d65b25] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Add Property</span>
                </button>
              </div>

              {/* Filter Panel */}
              <div className="bg-white p-4 rounded-xl border border-[#D9DFE6] space-y-3">
                {/* 5 Tabs Selector */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setInvTabFilter('All')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                      invTabFilter === 'All'
                        ? 'bg-[#121619] text-white'
                        : 'bg-[#ECEFF3] text-[#2D353C] hover:bg-[#D9DFE6]'
                    }`}
                  >
                    All 5 Tabs ({inventory.length})
                  </button>
                  {INVENTORY_TABS.map((tabName) => (
                    <button
                      key={tabName}
                      type="button"
                      onClick={() => setInvTabFilter(tabName)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                        invTabFilter === tabName
                          ? 'bg-[#E96932] text-white'
                          : 'bg-[#ECEFF3] text-[#2D353C] hover:bg-[#D9DFE6]'
                      }`}
                    >
                      {tabName.replace(' Inventory', '')}
                    </button>
                  ))}
                </div>

                {/* Search + Zone + Micro-Market (111) + Asset/BHK */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#4A5560] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={invSearch}
                      onChange={(e) => setInvSearch(e.target.value)}
                      placeholder="Search project, unit ID..."
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 text-base bg-white border border-[#CBD5E1] rounded-lg text-[#121619]"
                    />
                  </div>

                  <select
                    value={invZoneFilter}
                    onChange={(e) => setInvZoneFilter(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-base bg-white border border-[#CBD5E1] rounded-lg text-[#121619]"
                  >
                    <option value="All">All Pune Zones</option>
                    {bootstrap.puneZones.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>

                  <select
                    value={invLocationFilter}
                    onChange={(e) => setInvLocationFilter(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-base bg-white border border-[#CBD5E1] rounded-lg text-[#121619]"
                  >
                    <option value="All">All Micro-Markets ({bootstrap.locations.length})</option>
                    {bootstrap.locations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>

                  <select
                    value={invAssetFilter}
                    onChange={(e) => setInvAssetFilter(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-base bg-white border border-[#CBD5E1] rounded-lg text-[#121619]"
                  >
                    <option value="All">All Asset Types &amp; BHK</option>
                    <optgroup label="Commercial Asset Types">
                      {bootstrap.commercialAssetTypes.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Residential Configurations">
                      {bootstrap.residentialConfigurations.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              </div>

              {/* Units Grid */}
              {filteredInventory.length === 0 ? (
                <div className="bg-white rounded-xl border border-[#D9DFE6] p-8 text-center space-y-3">
                  <p className="font-display text-base font-bold text-[#121619]">
                    No inventory units match your current filters
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setInvTabFilter('All');
                      setInvZoneFilter('All');
                      setInvLocationFilter('All');
                      setInvAssetFilter('All');
                      setInvSearch('');
                      setGlobalSearch('');
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-[#E96932] text-white text-xs font-bold"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filteredInventory.slice(0, invVisibleCount).map((unit, idx) => {
                    const d = getUnitDisplay(unit);
                    const isCopied = copiedPitchUnitId === d.unitId;
                    const isShortlisted = shortlistedUnitIds.includes(d.unitId);

                    return (
                      <div
                        key={`${d.unitId}-${idx}`}
                        onClick={() => setSelectedUnit(unit)}
                        className="bg-white rounded-xl border border-[#D9DFE6] hover:border-[#121619] p-4 flex flex-col justify-between gap-3.5 cursor-pointer transition"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2 text-xs text-[#4A5560]">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-medium text-[#121619]">
                                {d.unitId}
                              </span>
                              <span>·</span>
                              <span>{d.tab.replace(' Inventory', '')}</span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => toggleShortlistUnit(d.unitId, e)}
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                isShortlisted
                                  ? 'bg-[#FFF1EB] border-[#E96932] text-[#B03F0E]'
                                  : 'bg-[#ECEFF3] border-[#D9DFE6] text-[#4A5560]'
                              }`}
                            >
                              {isShortlisted ? 'Shortlisted' : '+ Shortlist'}
                            </button>
                          </div>

                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="font-display text-base font-bold text-[#121619] truncate">
                                {d.title}
                              </h3>
                              <div className="text-xs text-[#4A5560] mt-0.5">
                                <strong className="text-[#121619]">{d.location}</strong>
                                {d.zone ? ` • ${d.zone}` : ''}
                                {d.assetOrBhk ? ` • ${d.assetOrBhk}` : ''}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-[11px] text-[#4A5560]">{d.primaryPriceLabel}</div>
                              <div className="font-display text-base font-bold text-[#121619] tabular-nums">
                                {d.primaryPriceFormatted}
                              </div>
                            </div>
                          </div>

                          {/* Area & Fit-Out Strip */}
                          <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#ECEFF3] border border-[#D9DFE6] text-xs">
                            <div>
                              <div className="text-[#4A5560] text-[11px]">Carpet</div>
                              <div className="font-mono font-semibold text-[#121619]">
                                {d.carpet > 0 ? `${d.carpet} sq.ft` : '—'}
                              </div>
                            </div>
                            <div>
                              <div className="text-[#4A5560] text-[11px]">Built-up</div>
                              <div className="font-mono font-semibold text-[#121619]">
                                {d.builtUp > 0 ? `${d.builtUp} sq.ft` : '—'}
                              </div>
                            </div>
                            <div>
                              <div className="text-[#4A5560] text-[11px]">Condition</div>
                              <div className="font-semibold text-[#121619] truncate">
                                {d.condition || d.rateBuiltUp || 'Available'}
                              </div>
                            </div>
                          </div>

                          {isAdminRole && (d.ownerName || d.ownerPhone) && (
                            <div className="px-3 py-1.5 rounded-lg bg-[#FFF1EB] border border-[#E96932] flex items-center justify-between text-xs">
                              <span className="text-[#B03F0E] font-semibold truncate">
                                Owner: {d.ownerName || 'Recorded'}
                              </span>
                              {d.ownerPhone && (
                                <span className="font-mono font-semibold text-[#121619]">
                                  {d.ownerPhone}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Pre-Built WhatsApp Pitch Preview */}
                          <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#D9DFE6]">
                            <pre className="text-xs text-[#2D353C] font-sans whitespace-pre-wrap line-clamp-3">
                              {d.pitch}
                            </pre>
                          </div>
                        </div>

                        {/* 1-Tap Actions */}
                        <div
                          className="pt-2.5 border-t border-[#ECEFF3] grid grid-cols-3 gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => handleSharePitchWhatsApp(d.pitch, e)}
                            className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0B5852] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Share WA</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleCopyPitch(d.unitId, d.pitch, e)}
                            className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#E96932] hover:bg-[#d65b25] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Pitch</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openLogVisitModal({ unit })}
                            className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-[#121619] text-xs font-semibold flex items-center justify-center gap-1.5"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Log Visit</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {filteredInventory.length > invVisibleCount && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setInvVisibleCount((c) => c + 25)}
                    className="min-h-[42px] px-6 py-2 rounded-lg bg-white border border-[#CBD5E1] text-xs font-bold text-[#121619]"
                  >
                    Load More Units ({filteredInventory.length - invVisibleCount} remaining)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ==================================================================
              TAB 3: MATCH ENGINE (Requirement-to-Inventory Matcher)
          ================================================================== */}
          {activeTab === 'match' && (
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#121619]">
                  Smart Requirement-to-Inventory Match Engine
                </h1>
                <p className="text-xs text-[#4A5560]">
                  Select any active CRM lead to automatically match available Pune units and send 1-tap WhatsApp pitches
                </p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-[#D9DFE6] space-y-3">
                <label className="block text-xs font-semibold text-[#121619]">
                  Select CRM Lead Requirement
                </label>
                <select
                  value={matchingLead?.['Lead ID'] || leads[0]?.['Lead ID'] || ''}
                  onChange={(e) => {
                    const found = leads.find((l) => l['Lead ID'] === e.target.value);
                    if (found) setMatchingLead(found);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-base bg-white border border-[#CBD5E1] rounded-lg text-[#121619]"
                >
                  {leads.slice(0, 150).map((l) => (
                    <option key={l['Lead ID']} value={l['Lead ID']}>
                      {l['Client Name']} ({l['Lead ID']}) — {l['Preferred Locations'] || 'Pune'} ·{' '}
                      {l['Asset Type'] || l['Property Type'] || l._vertical}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {matchedUnitsForLead.map((u, idx) => {
                  const d = getUnitDisplay(u);
                  const activeLead = matchingLead || leads[0];
                  const clientPhone = cleanPhone10(activeLead?.Phone);
                  return (
                    <div
                      key={`${d.unitId}-${idx}`}
                      className="bg-white rounded-xl border border-[#D9DFE6] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-xs font-mono text-[#0B5852] font-semibold">
                            MATCHED · {d.unitId}
                          </div>
                          <h3 className="font-display text-base font-bold text-[#121619]">
                            {d.title}
                          </h3>
                          <div className="text-xs text-[#4A5560]">
                            {d.location} ({d.zone}) • {d.assetOrBhk} • {d.carpet} sq.ft
                          </div>
                        </div>
                        <div className="font-display text-base font-bold text-[#121619]">
                          {d.primaryPriceFormatted}
                        </div>
                      </div>
                      <pre className="text-xs text-[#2D353C] bg-[#F8F7F4] p-2.5 rounded-lg whitespace-pre-wrap font-sans">
                        {d.pitch}
                      </pre>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const url = clientPhone
                              ? `https://wa.me/91${clientPhone}?text=${encodeURIComponent(d.pitch)}`
                              : `https://wa.me/?text=${encodeURIComponent(d.pitch)}`;
                            window.open(url, '_blank', 'noopener,noreferrer');
                          }}
                          className="min-h-[40px] rounded-lg bg-[#0F766E] text-white text-xs font-bold"
                        >
                          Pitch to {activeLead?.['Client Name'] || 'Client'} on WA
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyPitch(d.unitId, d.pitch)}
                          className="min-h-[40px] rounded-lg bg-[#E96932] text-white text-xs font-bold"
                        >
                          Copy Pitch
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================================================================
              TAB 4: CRM LEADS (Residential & Commercial)
          ================================================================== */}
          {activeTab === 'leads' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-[#121619]">
                    CRM Leads (Residential &amp; Commercial)
                  </h1>
                  <p className="text-xs text-[#4A5560]">
                    Showing {filteredLeads.length} of {leads.length} active requirements
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAddLeadModal()}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#E96932] hover:bg-[#d65b25] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Add New Lead</span>
                </button>
              </div>

              {/* Filter Panel */}
              <div className="bg-white p-4 rounded-xl border border-[#D9DFE6] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 p-1 bg-[#ECEFF3] rounded-lg">
                    {(
                      [
                        { id: 'all', label: `All (${leads.length})` },
                        { id: 'residential', label: 'Residential' },
                        { id: 'commercial', label: 'Commercial' },
                      ] as const
                    ).map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setLeadVerticalFilter(v.id)}
                        className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-md transition ${
                          leadVerticalFilter === v.id
                            ? 'bg-[#121619] text-white'
                            : 'text-[#4A5560] hover:text-[#121619]'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#ECEFF3] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setLeadScopeFilter('all')}
                      className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-md transition ${
                        leadScopeFilter === 'all'
                          ? 'bg-white text-[#121619] shadow-xs'
                          : 'text-[#4A5560]'
                      }`}
                    >
                      All Team Leads
                    </button>
                    <button
                      type="button"
                      onClick={() => setLeadScopeFilter('mine')}
                      className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-md transition ${
                        leadScopeFilter === 'mine'
                          ? 'bg-white text-[#121619] shadow-xs'
                          : 'text-[#4A5560]'
                      }`}
                    >
                      Assigned to Me
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#4A5560] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={leadSearch}
                      onChange={(e) => setLeadSearch(e.target.value)}
                      placeholder="Search client, phone, location..."
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 text-base bg-white border border-[#CBD5E1] rounded-lg"
                    />
                  </div>

                  <select
                    value={leadZoneFilter}
                    onChange={(e) => setLeadZoneFilter(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-base bg-white border border-[#CBD5E1] rounded-lg"
                  >
                    <option value="All">All Pune Zones</option>
                    {bootstrap.puneZones.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1 p-1 bg-[#ECEFF3] rounded-lg">
                    {(['All', 'Hot', 'Warm', 'Cold'] as const).map((temp) => (
                      <button
                        key={temp}
                        type="button"
                        onClick={() => setLeadTempFilter(temp)}
                        className={`flex-1 min-h-[34px] text-xs font-semibold rounded-md transition ${
                          leadTempFilter === temp
                            ? 'bg-[#E96932] text-white'
                            : 'text-[#4A5560] hover:text-[#121619]'
                        }`}
                      >
                        {temp}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Leads Cards Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredLeads.slice(0, leadVisibleCount).map((lead, idx) => {
                  const leadId = String(lead['Lead ID'] || `CRM-${idx + 1}`);
                  const clientName = String(lead['Client Name'] || 'Unnamed Lead');
                  const phone10 = cleanPhone10(lead.Phone);
                  const temp = String(lead['Lead Temperature'] || 'Warm');
                  const stage = String(lead['Pipeline Stage'] || 'New');
                  const locations = String(lead['Preferred Locations'] || 'Pune');
                  const zone = String(lead['Pune Zone / Region'] || '');
                  const propOrAsset = String(lead['Asset Type'] || lead['Property Type'] || '');
                  const bhkOrFitout = String(
                    lead['Configuration (BHK)'] || lead['Condition / Fit-out'] || ''
                  );
                  const budgetMax = lead['Budget Max (₹)'] || lead['Budget Min (₹)'];
                  const assignedRm = String(lead['Assigned To'] || 'Unassigned');
                  const notes = String(lead['Remarks / Action Notes'] || '').trim();
                  const waGreeting = `Hi ${clientName}, this is ${currentUser['Full Name']} from The Leasing Company regarding your ${
                    propOrAsset || 'property'
                  } requirement in ${locations}.`;

                  return (
                    <div
                      key={`${leadId}-${idx}`}
                      className="bg-white rounded-xl border border-[#D9DFE6] p-4 flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-[#4A5560]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-[#121619]">{leadId}</span>
                            <span>·</span>
                            <span className="capitalize">{lead._vertical || 'Residential'}</span>
                            <span>·</span>
                            <span>{String(lead['Transaction Type'] || 'Buy')}</span>
                          </div>
                          <span
                            className={`font-bold ${
                              temp.toLowerCase() === 'hot'
                                ? 'text-[#B03F0E]'
                                : temp.toLowerCase() === 'warm'
                                ? 'text-[#0B5852]'
                                : 'text-[#4A5560]'
                            }`}
                          >
                            {temp} · {stage}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-display text-base font-bold text-[#121619]">
                              {clientName}
                            </h3>
                            <div className="text-xs text-[#4A5560] mt-0.5">
                              <strong className="text-[#121619]">{locations}</strong>
                              {zone ? ` • ${zone}` : ''}
                              {propOrAsset ? ` • ${propOrAsset}` : ''}
                              {bhkOrFitout ? ` • ${bhkOrFitout}` : ''}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-[11px] text-[#4A5560]">Budget</div>
                            <div className="font-display text-base font-bold text-[#121619]">
                              {formatInr(budgetMax)}
                            </div>
                          </div>
                        </div>

                        <div className="text-xs text-[#4A5560]">
                          RM: <strong className="text-[#121619]">{assignedRm}</strong>
                          {phone10 ? ` · +91 ${phone10}` : ''}
                        </div>

                        {notes && (
                          <p className="text-xs text-[#2D353C] bg-[#F8F7F4] p-2.5 rounded-lg border border-[#D9DFE6] line-clamp-2">
                            {notes}
                          </p>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-[#ECEFF3] grid grid-cols-5 gap-1.5">
                        <a
                          href={phone10 ? `tel:+91${phone10}` : '#'}
                          className="min-h-[40px] rounded-lg bg-[#121619] text-white text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call</span>
                        </a>
                        <a
                          href={
                            phone10
                              ? `https://wa.me/91${phone10}?text=${encodeURIComponent(waGreeting)}`
                              : '#'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] rounded-lg bg-[#0F766E] text-white text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>WA</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => openLogCallModal(lead)}
                          className="min-h-[40px] rounded-lg border border-[#CBD5E1] text-[#121619] text-xs font-semibold flex items-center justify-center gap-1"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          <span>Log</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditLeadModal(lead)}
                          className="min-h-[40px] rounded-lg border border-[#CBD5E1] text-[#121619] text-xs font-semibold flex items-center justify-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMatchingLead(lead);
                            setActiveTab('match');
                          }}
                          className="min-h-[40px] rounded-lg bg-[#FFF1EB] border border-[#E96932] text-[#B03F0E] text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Match</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredLeads.length > leadVisibleCount && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setLeadVisibleCount((c) => c + 30)}
                    className="min-h-[42px] px-6 py-2 rounded-lg bg-white border border-[#CBD5E1] text-xs font-bold text-[#121619]"
                  >
                    Load More Leads ({filteredLeads.length - leadVisibleCount} remaining)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ==================================================================
              TAB 5: SITE VISITS
          ================================================================== */}
          {activeTab === 'visits' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-[#121619]">
                    Site Visits &amp; Inspections
                  </h1>
                  <p className="text-xs text-[#4A5560]">
                    Log client property visits and follow-up feedback
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openLogVisitModal()}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#E96932] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Log Site Visit</span>
                </button>
              </div>

              {filteredVisits.length === 0 ? (
                <div className="bg-white rounded-xl border border-[#D9DFE6] p-8 text-center space-y-3">
                  <p className="font-display text-base font-bold text-[#121619]">
                    No site visits recorded yet
                  </p>
                  <button
                    type="button"
                    onClick={() => openLogVisitModal()}
                    className="min-h-[42px] px-4 py-2 rounded-lg bg-[#E96932] text-white text-xs font-bold"
                  >
                    Log First Site Visit
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filteredVisits.map((v, idx) => (
                    <div
                      key={`${v['Visit ID'] || idx}`}
                      className="bg-white rounded-xl border border-[#D9DFE6] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs text-[#4A5560]">
                        <span className="font-mono font-semibold text-[#121619]">
                          {v['Visit ID'] || `VIS-${idx + 1}`} · {String(v['Visit Date'] || '').slice(0, 10)}
                        </span>
                        <span className="font-bold text-[#0B5852]">
                          {v['Visit Status'] || 'Scheduled'}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-[#121619]">
                        {v['Client Name']} — {v['Project Name']}
                      </h3>
                      <div className="text-xs text-[#4A5560]">
                        {v['Micro-Market']} · RM: {v['Assigned RM']}
                      </div>
                      {(v['Client Feedback'] || v.Remarks) && (
                        <p className="text-xs text-[#2D353C] bg-[#F8F7F4] p-2.5 rounded-lg">
                          {v['Client Feedback']} {v.Remarks}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ==================================================================
              TAB 6: DAILY POA / EOD REPORT
          ================================================================== */}
          {activeTab === 'eod' && (
            <div className="max-w-3xl mx-auto space-y-5">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#121619]">
                  Daily POA &amp; EOD Report
                </h1>
                <p className="text-xs text-[#4A5560]">
                  Submit your daily activity metrics directly to the TLC Master Sheet
                </p>
              </div>

              <form
                onSubmit={handleSubmitDailyReport}
                className="bg-white rounded-xl border border-[#D9DFE6] p-5 space-y-5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#121619] mb-1">
                      Report Date
                    </label>
                    <input
                      type="date"
                      value={eodForm.date}
                      onChange={(e) => setEodForm({ ...eodForm, date: e.target.value })}
                      className="w-full min-h-[42px] px-3 py-2 text-base bg-white border border-[#CBD5E1] rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#121619] mb-1">
                      Submission Type
                    </label>
                    <select
                      value={eodForm.reportType}
                      onChange={(e) =>
                        setEodForm({
                          ...eodForm,
                          reportType: e.target.value as 'EOD Report' | 'Morning POA',
                        })
                      }
                      className="w-full min-h-[42px] px-3 py-2 text-base bg-white border border-[#CBD5E1] rounded-lg"
                    >
                      <option value="EOD Report">EOD Report</option>
                      <option value="Morning POA">Morning POA</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#121619] mb-1">
                      Vertical
                    </label>
                    <select
                      value={eodForm.vertical}
                      onChange={(e) => setEodForm({ ...eodForm, vertical: e.target.value })}
                      className="w-full min-h-[42px] px-3 py-2 text-base bg-white border border-[#CBD5E1] rounded-lg"
                    >
                      <option value="Commercial - Ascend">Commercial - Ascend</option>
                      <option value="Residential - Aurea Living">Residential - Aurea Living</option>
                      <option value="Both">Both Commercial &amp; Residential</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { key: 'callsMade', label: 'Calls Dialed' },
                      { key: 'connectedCalls', label: 'Connected Calls' },
                      { key: 'leadsFollowedUp', label: 'Leads Followed Up' },
                      { key: 'siteVisitsConducted', label: 'Site Visits Done' },
                      { key: 'pitchesShared', label: 'WA Pitches Sent' },
                      { key: 'newInventorySourced', label: 'Units Sourced' },
                    ] as const
                  ).map((metric) => (
                    <div
                      key={metric.key}
                      className="p-3 rounded-lg bg-[#F8F7F4] border border-[#D9DFE6] flex flex-col justify-between gap-2"
                    >
                      <span className="text-xs font-medium text-[#4A5560]">{metric.label}</span>
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() =>
                            setEodForm((prev) => ({
                              ...prev,
                              [metric.key]: Math.max(0, Number(prev[metric.key]) - 1),
                            }))
                          }
                          className="w-9 h-9 rounded-lg bg-white border border-[#CBD5E1] font-bold"
                        >
                          −
                        </button>
                        <span className="font-display text-lg font-bold text-[#121619] tabular-nums">
                          {eodForm[metric.key]}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEodForm((prev) => ({
                              ...prev,
                              [metric.key]: Number(prev[metric.key]) + 1,
                            }))
                          }
                          className="w-9 h-9 rounded-lg bg-[#121619] text-white font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#121619] mb-1">
                      Hot Prospects / Closures in Pipeline
                    </label>
                    <textarea
                      rows={2}
                      value={eodForm.hotProspects}
                      onChange={(e) => setEodForm({ ...eodForm, hotProspects: e.target.value })}
                      placeholder="Clients close to token/LOI or second site visit..."
                      className="w-full p-3 text-base bg-white border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#121619] mb-1">
                      Tomorrow&apos;s POA / Priority Tasks
                    </label>
                    <textarea
                      rows={2}
                      value={eodForm.tomorrowPoa}
                      onChange={(e) => setEodForm({ ...eodForm, tomorrowPoa: e.target.value })}
                      placeholder="Scheduled site visits, key follow-ups..."
                      className="w-full p-3 text-base bg-white border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="submit"
                    disabled={isSubmittingEod}
                    className="flex-1 min-h-[46px] rounded-[10px] bg-[#E96932] hover:bg-[#d65b25] text-white font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {isSubmittingEod ? 'Submitting...' : `Submit ${eodForm.reportType}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const summary = `*TLC ${eodForm.reportType}* (${eodForm.date})\nRM: ${currentUser['Full Name']}\n• Calls: ${eodForm.connectedCalls}/${eodForm.callsMade}\n• Visits: ${eodForm.siteVisitsConducted}\n• Pitches: ${eodForm.pitchesShared}`;
                      handleSharePitchWhatsApp(summary);
                    }}
                    className="min-h-[46px] px-4 rounded-[10px] bg-[#0F766E] text-white font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share on WhatsApp</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>

        {/* ====================================================================
            5-TAB MOBILE BOTTOM NAVIGATION BAR (Matches Mobile 2 SVG)
        ==================================================================== */}
        <nav
          aria-label="Mobile Bottom Navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#D9DFE6] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 items-center h-16 max-w-md mx-auto px-1">
            {(
              [
                { id: 'dashboard', label: 'Home', icon: Home },
                { id: 'inventory', label: 'Inventory', icon: Building2 },
                { id: 'leads', label: 'CRM', icon: Users },
                { id: 'visits', label: 'Visits', icon: Calendar },
                { id: 'eod', label: 'POA / EOD', icon: ClipboardCheck },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[48px] flex flex-col items-center justify-center transition ${
                    isActive ? 'text-[#B03F0E] font-bold' : 'text-[#4A5560]'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${isActive ? 'text-[#E96932]' : 'text-[#4A5560]'}`} />
                  <span className="text-[11px] mt-1 whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* ======================================================================
          MODAL 1: FULL UNIT DETAILS & WHATSAPP PITCH
      ====================================================================== */}
      {selectedUnit && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedUnit(null)}
        >
          <div
            className="bg-white w-full max-w-2xl rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col overflow-hidden border border-[#D9DFE6]"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const d = getUnitDisplay(selectedUnit);
              const excludedKeys = new Set(['WhatsApp Pitch', '_tab', 'Duplicate Check']);
              if (!isAdminRole) {
                excludedKeys.add('Owner / Developer Name');
                excludedKeys.add('Owner / Developer Phone');
                excludedKeys.add('Contact Person');
                excludedKeys.add('Contact Phone');
                excludedKeys.add('Owner Name & Contact');
                excludedKeys.add('Seller Name & Type');
              }

              return (
                <>
                  <div className="px-5 py-4 bg-[#121619] text-white flex items-center justify-between">
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-[#E96932]">
                        {d.unitId} · {d.tab}
                      </div>
                      <h3 className="font-display text-lg font-bold truncate">{d.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedUnit(null)}
                      className="w-9 h-9 rounded-lg bg-white/10 text-white flex items-center justify-center"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="p-5 overflow-y-auto space-y-4 flex-1">
                    <div className="bg-[#F8F7F4] p-4 rounded-xl border border-[#D9DFE6] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#121619] uppercase">
                          WhatsApp Pitch
                        </span>
                        <span className="text-xs font-semibold text-[#0B5852]">{d.status}</span>
                      </div>
                      <pre className="text-xs sm:text-sm text-[#121619] font-sans whitespace-pre-wrap">
                        {d.pitch}
                      </pre>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleSharePitchWhatsApp(d.pitch)}
                          className="min-h-[42px] rounded-lg bg-[#0F766E] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Share2 className="w-4 h-4" />
                          <span>Share on WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyPitch(d.unitId, d.pitch)}
                          className="min-h-[42px] rounded-lg bg-[#E96932] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Copy className="w-4 h-4" />
                          <span>Copy Pitch</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {Object.entries(selectedUnit)
                        .filter(
                          ([k, v]) =>
                            !excludedKeys.has(k) &&
                            v !== '' &&
                            v !== null &&
                            v !== undefined &&
                            v !== 0
                        )
                        .map(([key, val]) => (
                          <div
                            key={key}
                            className="p-2.5 rounded-lg bg-[#F8F7F4] border border-[#D9DFE6] text-xs"
                          >
                            <div className="text-[#4A5560]">{key}</div>
                            <div className="font-mono font-semibold text-[#121619] mt-0.5 break-words">
                              {String(val)}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* ======================================================================
          MODAL 2: ADD / EDIT LEAD (POST action="upsert_lead")
      ====================================================================== */}
      {showLeadModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-xl rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col overflow-hidden border border-[#D9DFE6]">
            <div className="px-5 py-4 bg-[#121619] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                {editingLeadId ? `Edit Lead (${editingLeadId})` : 'Add CRM Lead'}
              </h3>
              <button
                type="button"
                onClick={() => setShowLeadModal(false)}
                className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLead} className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#ECEFF3] rounded-lg">
                <button
                  type="button"
                  onClick={() => setLeadForm({ ...leadForm, vertical: 'residential' })}
                  className={`min-h-[38px] rounded-md text-xs font-bold ${
                    leadForm.vertical === 'residential'
                      ? 'bg-[#121619] text-white'
                      : 'text-[#4A5560]'
                  }`}
                >
                  Residential (Aurea)
                </button>
                <button
                  type="button"
                  onClick={() => setLeadForm({ ...leadForm, vertical: 'commercial' })}
                  className={`min-h-[38px] rounded-md text-xs font-bold ${
                    leadForm.vertical === 'commercial'
                      ? 'bg-[#121619] text-white'
                      : 'text-[#4A5560]'
                  }`}
                >
                  Commercial (Ascend)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={leadForm.clientName}
                    onChange={(e) => setLeadForm({ ...leadForm, clientName: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={leadForm.phone}
                    onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Pune Zone
                  </label>
                  <select
                    value={leadForm.puneZone}
                    onChange={(e) => setLeadForm({ ...leadForm, puneZone: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                  >
                    {bootstrap.puneZones.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Preferred Location
                  </label>
                  <select
                    value={leadForm.preferredLocations}
                    onChange={(e) =>
                      setLeadForm({ ...leadForm, preferredLocations: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                  >
                    {bootstrap.locations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Lead Temperature
                  </label>
                  <select
                    value={leadForm.leadTemperature}
                    onChange={(e) => setLeadForm({ ...leadForm, leadTemperature: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                  >
                    <option value="Hot">Hot</option>
                    <option value="Warm">Warm</option>
                    <option value="Cold">Cold</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Max Budget (₹)
                  </label>
                  <input
                    type="number"
                    value={leadForm.budgetMax}
                    onChange={(e) => setLeadForm({ ...leadForm, budgetMax: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#121619] mb-1">
                  Requirement Notes
                </label>
                <textarea
                  rows={2}
                  value={leadForm.remarks}
                  onChange={(e) => setLeadForm({ ...leadForm, remarks: e.target.value })}
                  className="w-full p-3 text-base border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowLeadModal(false)}
                  className="min-h-[42px] px-4 rounded-lg border border-[#CBD5E1] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingLead}
                  className="min-h-[42px] px-5 rounded-lg bg-[#E96932] text-white text-xs font-bold"
                >
                  {isSavingLead ? 'Saving...' : 'Save Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================================
          MODAL 3: LOG CALL (POST action="log_call")
      ====================================================================== */}
      {callModalLead && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl overflow-hidden border border-[#D9DFE6]">
            <div className="px-5 py-4 bg-[#121619] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Log Call — {callModalLead['Client Name']}
              </h3>
              <button
                type="button"
                onClick={() => setCallModalLead(null)}
                className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleLogCallSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#121619] mb-1">
                  Call Outcome
                </label>
                <select
                  value={callForm.callOutcome}
                  onChange={(e) => setCallForm({ ...callForm, callOutcome: e.target.value })}
                  className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                >
                  <option value="Connected - Interested">Connected - Interested</option>
                  <option value="Connected - Site Visit Scheduled">
                    Connected - Site Visit Scheduled
                  </option>
                  <option value="Connected - Send Options on WA">
                    Connected - Send Options on WA
                  </option>
                  <option value="Ringing / No Response">Ringing / No Response</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#121619] mb-1">
                  Call Notes
                </label>
                <textarea
                  rows={2}
                  value={callForm.remarks}
                  onChange={(e) => setCallForm({ ...callForm, remarks: e.target.value })}
                  className="w-full p-3 text-base border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCallModalLead(null)}
                  className="min-h-[42px] px-4 rounded-lg border border-[#CBD5E1] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoggingCall}
                  className="min-h-[42px] px-5 rounded-lg bg-[#E96932] text-white text-xs font-bold"
                >
                  {isLoggingCall ? 'Saving...' : 'Save Call Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================================
          MODAL 4: LOG SITE VISIT (POST action="log_visit")
      ====================================================================== */}
      {showVisitModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl overflow-hidden border border-[#D9DFE6]">
            <div className="px-5 py-4 bg-[#121619] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Log Client Site Visit</h3>
              <button
                type="button"
                onClick={() => setShowVisitModal(false)}
                className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleLogVisitSubmit} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={visitForm.clientName}
                    onChange={(e) => setVisitForm({ ...visitForm, clientName: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Project Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={visitForm.projectName}
                    onChange={(e) => setVisitForm({ ...visitForm, projectName: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Micro-Market
                  </label>
                  <select
                    value={visitForm.microMarket}
                    onChange={(e) => setVisitForm({ ...visitForm, microMarket: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                  >
                    {bootstrap.locations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Visit Status
                  </label>
                  <select
                    value={visitForm.visitStatus}
                    onChange={(e) => setVisitForm({ ...visitForm, visitStatus: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="Completed - Interested">Completed - Interested</option>
                    <option value="Completed - Shortlisted">Completed - Shortlisted</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#121619] mb-1">
                  Client Feedback
                </label>
                <textarea
                  rows={2}
                  value={visitForm.clientFeedback}
                  onChange={(e) => setVisitForm({ ...visitForm, clientFeedback: e.target.value })}
                  className="w-full p-3 text-base border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowVisitModal(false)}
                  className="min-h-[42px] px-4 rounded-lg border border-[#CBD5E1] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoggingVisit}
                  className="min-h-[42px] px-5 rounded-lg bg-[#E96932] text-white text-xs font-bold"
                >
                  {isLoggingVisit ? 'Saving...' : 'Save Visit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================================
          MODAL 5: SUBMIT INVENTORY LISTING (POST action="submit_inventory")
      ====================================================================== */}
      {showSubmitInvModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-xl rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col overflow-hidden border border-[#D9DFE6]">
            <div className="px-5 py-4 bg-[#121619] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">+ Add Property to Master Sheet</h3>
              <button
                type="button"
                onClick={() => setShowSubmitInvModal(false)}
                className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitInventory} className="p-5 overflow-y-auto space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#121619] mb-1">
                  Target Inventory Tab (5 Tabs)
                </label>
                <select
                  value={submitInvForm.tab}
                  onChange={(e) =>
                    setSubmitInvForm({ ...submitInvForm, tab: e.target.value as InventoryTabName })
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg font-semibold"
                >
                  {INVENTORY_TABS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Project / Building Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={submitInvForm.projectName}
                    onChange={(e) =>
                      setSubmitInvForm({ ...submitInvForm, projectName: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Micro-Market
                  </label>
                  <select
                    value={submitInvForm.microMarket}
                    onChange={(e) =>
                      setSubmitInvForm({ ...submitInvForm, microMarket: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg"
                  >
                    {bootstrap.locations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Carpet Area (Sq Ft) *
                  </label>
                  <input
                    type="number"
                    required
                    value={submitInvForm.carpetArea}
                    onChange={(e) =>
                      setSubmitInvForm({ ...submitInvForm, carpetArea: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#121619] mb-1">
                    Asking Rent / Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    value={submitInvForm.askingRentOrPrice}
                    onChange={(e) =>
                      setSubmitInvForm({ ...submitInvForm, askingRentOrPrice: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-base border border-[#CBD5E1] rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#121619] mb-1">Remarks</label>
                <textarea
                  rows={2}
                  value={submitInvForm.remarks}
                  onChange={(e) => setSubmitInvForm({ ...submitInvForm, remarks: e.target.value })}
                  className="w-full p-3 text-base border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitInvModal(false)}
                  className="min-h-[42px] px-4 rounded-lg border border-[#CBD5E1] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingInv}
                  className="min-h-[42px] px-5 rounded-lg bg-[#E96932] text-white text-xs font-bold"
                >
                  {isSubmittingInv ? 'Submitting...' : 'Submit Property'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================================
          MODAL 6: iOS SAFARI INSTALL GUIDE
      ====================================================================== */}
      {showIosInstallModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setShowIosInstallModal(false)}
        >
          <div
            className="bg-white w-full max-w-sm rounded-2xl p-6 border border-[#D9DFE6] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#121619]">
                Install on iPhone Safari
              </h3>
              <button type="button" onClick={() => setShowIosInstallModal(false)}>
                <X className="w-5 h-5 text-[#4A5560]" />
              </button>
            </div>
            <ol className="text-xs text-[#2D353C] space-y-2 list-decimal list-inside">
              <li>
                Open this app in <strong>Safari</strong> on your iPhone.
              </li>
              <li>
                Tap the <strong>Share</strong> icon in the bottom toolbar.
              </li>
              <li>
                Tap <strong>Add to Home Screen</strong>.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosInstallModal(false)}
              className="w-full min-h-[42px] rounded-lg bg-[#E96932] text-white text-xs font-bold"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
