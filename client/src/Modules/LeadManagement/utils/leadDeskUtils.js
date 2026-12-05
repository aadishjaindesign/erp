// Shared date, filter, stats, and source utilities for the Offline Lead Desk

export const pad2 = (n) => String(n).padStart(2, '0');

export const toISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const parseISO = (s) => {
  if (!s || typeof s !== 'string') return new Date();
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

export const addDaysISO = (s, n) => {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

export const todayISO = () => toISO(new Date());

export const prevMonthKey = (k) => {
  const [y, m] = k.split('-').map(Number);
  return toISO(new Date(y, m - 2, 1)).slice(0, 7);
};

export const lastDayOfMonth = (k) => {
  const [y, m] = k.split('-').map(Number);
  return toISO(new Date(y, m, 0));
};

export const monthLabel = (k) => {
  const [y, m] = k.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
};

export const monthShort = (k) => {
  const [y, m] = k.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short' });
};

export const fmtDate = (s) => {
  if (!s) return '—';
  const ymd = toDayISO(s);
  if (!ymd) return '—';
  return parseISO(ymd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const toDayISO = (value) => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : toISO(d);
};

export const getLeadDay = (lead) => toDayISO(lead?.date || lead?.createdAt);

export const isEnrolledLead = (lead) => {
  if (!lead) return false;
  const st = String(lead.status || '').toLowerCase();
  return lead.leadType === 'Sale' || st === 'converted' || st === 'enrolled';
};

export const pct = (a, b) => (b ? (a / b) * 100 : 0);

export const computeStats = (list) => {
  const n = list.length;
  const en = list.filter(isEnrolledLead).length;
  const countType = (t) => list.filter((l) => String(l.leadType || 'Cold').toLowerCase() === t).length;
  return {
    n,
    en,
    hot: countType('hot'),
    warm: countType('warm'),
    cold: countType('cold'),
    sale: countType('sale'),
    open: n - en,
    conv: pct(en, n),
  };
};

export const getPrevRange = (month, from, to) => {
  if (month && month !== 'all' && month !== 'custom') {
    const p = prevMonthKey(month);
    return { from: `${p}-01`, to: lastDayOfMonth(p), label: monthShort(p) };
  }
  if (from && to) {
    const days = Math.round((parseISO(to) - parseISO(from)) / 864e5) + 1;
    const prevTo = addDaysISO(from, -1);
    return { from: addDaysISO(prevTo, -(days - 1)), to: prevTo, label: `previous ${days} days` };
  }
  return null;
};

export const getRangeLabel = (month, from, to) => {
  if (month === 'all') return 'All time';
  if (month && month !== 'custom') return monthLabel(month);
  if (from && to) return `${fmtDate(from)} – ${fmtDate(to)}`;
  return 'Selected period';
};

export const SOURCE_META = {
  google: { label: 'Google', color: '#4285F4' },
  instagram: { label: 'Instagram', color: '#D62976' },
  'friend / referral': { label: 'Friend / Referral', color: '#0F8A4A' },
  youtube: { label: 'YouTube', color: '#E00000' },
  'walk-in': { label: 'Walk-in', color: '#3F3F46' },
  'offline ads': { label: 'Offline Ads', color: '#6D28D9' },
  chatgpt: { label: 'ChatGPT', color: '#10A37F' },
  facebook: { label: 'Facebook', color: '#1877F2' },
  'phone call': { label: 'Phone Call', color: '#0284C7' },
  whatsapp: { label: 'WhatsApp', color: '#16A34A' },
  other: { label: 'Other', color: '#A16207' },
};

export const getSourceMeta = (src) => {
  const key = String(src || 'Other').trim().toLowerCase();
  return SOURCE_META[key] || { label: src || 'Other', color: '#64748B' };
};

// Counsellors who can be assigned an offline lead (first one is the default)
export const COUNSELLORS = ['Khushi Soni', 'Sanmati Jain', 'Aadish Jain'];

// Leads saved under an earlier spelling show under the current name
const COUNSELLOR_ALIASES = { 'sanmati sir': 'Sanmati Jain', 'aadish sir': 'Aadish Jain', 'addish jain': 'Aadish Jain' };
export const normalizeCounsellor = (name) => {
  const n = String(name || '').trim();
  return COUNSELLOR_ALIASES[n.toLowerCase()] || n;
};

export const getCounsellorName = (l) => {
  if (l?.counsellor && l.counsellor !== 'undefined' && l.counsellor !== 'Unassigned') {
    return normalizeCounsellor(l.counsellor);
  }
  if (l?.message && l.message.includes('Counsellor:')) {
    return normalizeCounsellor(l.message.split('Counsellor:')[1]?.trim()) || COUNSELLORS[0];
  }
  return COUNSELLORS[0];
};

export const getLeadRemarks = (l) => {
  if (!l?.message) return '';
  return l.message.split('Counsellor:')[0].trim();
};


// A lead can be interested in several courses; they are stored as one string, "Digital Marketing, Video Editing"
export const splitCourses = (value) =>
  [...new Set(String(value || '').split(',').map((c) => c.trim()).filter(Boolean))];
export const joinCourses = (list) => splitCourses((list || []).join(',')).join(', ');
