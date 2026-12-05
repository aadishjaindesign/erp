import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  UserPlus,
  Pencil,
  Filter,
  Check,
  Search,
  X,
  Copy,
  GraduationCap,
  Calendar,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import OfflineLeadForm from './OfflineLeadForm';
import OfflineLeadDashboard from './OfflineLeadDashboard';
import OfflineLeadDetailModal from './OfflineLeadDetailModal';
import { useUrlState } from '../hooks/useUrlState';
import { leadService } from '../services/leadService';
import { formatDate } from '../../../utils/dateUtils';
import { COURSES } from '../../../constants/Courses';
import {
  addDaysISO,
  COUNSELLORS,
  getCounsellorName,
  getLeadDay,
  getLeadRemarks,
  getRangeLabel,
  getSourceMeta,
  isEnrolledLead,
  lastDayOfMonth,
  monthLabel,
  monthShort,
  parseISO,
  prevMonthKey,
  splitCourses,
  toDayISO,
  todayISO,
} from '../utils/leadDeskUtils';

const LEAD_SOURCES = [
  'All',
  'Social Media',
  'Website',
  'YouTube',
  'Instagram',
  'Google',
  'Walk-In',
  'Friend / Referral',
  'Facebook',
  'ChatGPT',
  'Offline Ads',
  'Other',
];

const LEAD_TYPE_COLORS = {
  Cold: 'bg-blue-100 text-blue-700 border-blue-200',
  Warm: 'bg-orange-100 text-orange-700 border-orange-200',
  Hot: 'bg-red-100 text-red-700 border-red-200',
  Sale: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

const ONLINE_SOURCES = ['popup', 'course-page', 'website', 'facebook', 'instagram (organic)', 'google search'];

const isOfflineLead = (l) => {
  if (!l) return false;
  const src = (l.source || '').toLowerCase();
  if (
    [
      'walk-in',
      'phone call',
      'whatsapp',
      'youtube',
      'instagram',
      'google',
      'friend / referral',
      'other',
      'website',
      'popup',
      'course-page',
      'chatgpt',
      'offline ads',
    ].includes(src)
  ) {
    return true;
  }
  if (l.counsellor && l.counsellor !== 'undefined') return true;
  return !ONLINE_SOURCES.includes(src);
};

export default function OfflineLeadsTab({
  leads = [],
  refreshLeads,
  onEnrollLead,
  onBack,
  admissionOpen = false,
  admissionContent = null,
}) {
  const today = todayISO();
  const curMonth = today.slice(0, 7);

  // The open screen lives in the URL so Back (browser or page) goes back one step at a time:
  //   ?view=saved-leads | new-lead | admission   (none = Dashboard)
  //   &edit=<lead id>  editing that lead        &lead=<lead id>  its detail popup is open
  const { params: urlParams, push: pushUrl, replace: replaceUrl, back: backUrl } = useUrlState();
  const urlView = urlParams.get('view');
  const nestedTab = urlView === 'saved-leads' || urlView === 'new-lead' ? urlView : 'dashboard';
  const editLeadId = nestedTab === 'new-lead' ? urlParams.get('edit') : null;
  const detailLeadId = urlParams.get('lead');

  const setNestedTab = (key) =>
    pushUrl({ view: key === 'dashboard' ? null : key, edit: null, lead: null, step: null, adm: null });
  const openLeadDetail = (id) => pushUrl({ lead: id });
  const closeLeadDetail = () => backUrl({ lead: null });

  // Shared date/month range filters
  const [month, setMonth] = useState(curMonth);
  const [fromDate, setFromDate] = useState(`${curMonth}-01`);
  const [toDate, setToDate] = useState(lastDayOfMonth(curMonth));
  const [didInitMonth, setDidInitMonth] = useState(false);

  // Saved leads filters
  const [selectedSourceFilters, setSelectedSourceFilters] = useState(['All']);
  const [statusFilter, setStatusFilter] = useState(''); // '' | 'open' | 'enrolled'
  const [typeFilter, setTypeFilter] = useState(''); // '' | 'Hot' | 'Warm' | 'Cold'
  const [counsellorFilter, setCounsellorFilter] = useState(''); // '' = all counsellors
  const [courseFilter, setCourseFilter] = useState('');
  const [expandedRemarkId, setExpandedRemarkId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Toast + CSV fallback modal
  const [toastMsg, setToastMsg] = useState('');
  const [csvFallback, setCsvFallback] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
  };

  useEffect(() => {
    if (!toastMsg) return undefined;
    const t = setTimeout(() => setToastMsg(''), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const applyMonthSelection = (val) => {
    setMonth(val);
    if (val === 'all') {
      setFromDate('');
      setToDate('');
    } else if (val === 'custom') {
      if (!fromDate || !toDate) {
        setFromDate(addDaysISO(today, -29));
        setToDate(today);
      }
    } else {
      setFromDate(`${val}-01`);
      setToDate(lastDayOfMonth(val));
    }
  };

  // Base offline leads (excluding website popup/course-page unless explicitly filtered)
  const allOfflineLeads = useMemo(() => {
    if (!Array.isArray(leads)) return [];
    return leads.filter((l) => {
      if (!isOfflineLead(l)) return false;
      const src = (l.source || '').toLowerCase();
      return src !== 'website' && src !== 'popup' && src !== 'course-page';
    });
  }, [leads]);

  // Smart initial month: current month if >= 5 leads, else previous month if it has leads, else 'all'
  useEffect(() => {
    if (didInitMonth || allOfflineLeads.length === 0) return;
    const curCount = allOfflineLeads.filter((l) => getLeadDay(l).startsWith(curMonth)).length;
    if (curCount >= 5) {
      applyMonthSelection(curMonth);
    } else {
      const prev = prevMonthKey(curMonth);
      const prevCount = allOfflineLeads.filter((l) => getLeadDay(l).startsWith(prev)).length;
      if (prevCount > 0) {
        applyMonthSelection(prev);
      } else if (curCount > 0) {
        applyMonthSelection(curMonth);
      } else {
        applyMonthSelection('all');
      }
    }
    setDidInitMonth(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allOfflineLeads.length, didInitMonth]);

  // Available months dropdown options
  const availableMonths = useMemo(() => {
    const set = new Set([curMonth]);
    allOfflineLeads.forEach((l) => {
      const d = getLeadDay(l);
      if (d && d.length >= 7) set.add(d.slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }, [allOfflineLeads, curMonth]);

  // Available courses for filter dropdown
  const availableCourses = useMemo(() => {
    const set = new Set(COURSES);
    allOfflineLeads.forEach((l) => {
      splitCourses(l.course).forEach((c) => set.add(c));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allOfflineLeads]);

  // Leads within selected date range (used by Dashboard & base for Saved Leads)
  const rangeLeads = useMemo(() => {
    return allOfflineLeads.filter((l) => {
      const d = getLeadDay(l);
      if (fromDate && (!d || d < fromDate)) return false;
      if (toDate && (!d || d > toDate)) return false;
      return true;
    });
  }, [allOfflineLeads, fromDate, toDate]);

  // Filtered Saved Leads
  const savedLeads = useMemo(() => {
    let list = rangeLeads;

    if (!selectedSourceFilters.includes('All')) {
      list = list.filter((l) => {
        const src = (l.source || 'Other').toLowerCase();
        return selectedSourceFilters.some((filter) => {
          if (filter.toLowerCase() === 'social media') {
            return ['youtube', 'instagram', 'google', 'facebook'].includes(src);
          }
          if (filter.toLowerCase() === 'website') {
            return src === 'website' || src === 'popup' || src === 'course-page';
          }
          return src === filter.toLowerCase();
        });
      });
    }

    if (statusFilter === 'open') {
      list = list.filter((l) => !isEnrolledLead(l));
    } else if (statusFilter === 'enrolled') {
      list = list.filter((l) => isEnrolledLead(l));
    }

    if (counsellorFilter) {
      list = list.filter((l) => getCounsellorName(l) === counsellorFilter);
    }

    if (typeFilter) {
      list = list.filter((l) => String(l.leadType || 'Cold').toLowerCase() === typeFilter.toLowerCase());
    }

    if (courseFilter) {
      list = list.filter((l) => splitCourses(l.course).includes(courseFilter));
    }

    const query = searchQuery.trim().toLowerCase();
    if (query) {
      const queryDigits = query.replace(/\D/g, '');
      list = list.filter((l) => {
        const text = [l.name, l.course, l.source, l.sourceDetail, l.area, l.message, l.counsellor, l.email, l.leadType]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (text.includes(query)) return true;
        if (queryDigits.length >= 3) {
          const phones = `${l.phone || ''} ${l.alternatePhone || ''}`.replace(/\D/g, ' ');
          return phones.includes(queryDigits);
        }
        return false;
      });
    }

    const getActivityTime = (l) => new Date(l.updatedAt || l.createdAt || l.date || 0).getTime();
    return [...list].sort((a, b) => getActivityTime(b) - getActivityTime(a));
  }, [rangeLeads, selectedSourceFilters, statusFilter, typeFilter, courseFilter, counsellorFilter, searchQuery]);

  // Lead being edited, rebuilt from ?edit= so it survives Back / Forward
  const editingLead = useMemo(() => {
    if (!editLeadId) return null;
    const lead = leads.find((l) => (l._id || l.id) === editLeadId);
    if (!lead) return null;
    return {
      ...lead,
      id: lead._id || lead.id,
      contact: lead.phone,
      alternateContact: lead.alternatePhone || '',
      email: lead.email || '',
      area: lead.area || '',
      source: lead.source,
      sourceDetail: lead.sourceDetail || '',
      counsellor: getCounsellorName(lead),
      leadType: lead.leadType || 'Cold',
      remarks: getLeadRemarks(lead),
      date: toDayISO(lead.date || lead.createdAt) || today,
      followUpDate: toDayISO(lead.followUpDate),
    };
  }, [leads, editLeadId, today]);

  // Counts shown on the Lead status and Counsellor filter chips (all leads in the selected period)
  const statusCounts = useMemo(() => {
    const closed = rangeLeads.filter(isEnrolledLead).length;
    return { '': rangeLeads.length, open: rangeLeads.length - closed, enrolled: closed };
  }, [rangeLeads]);

  const counsellorCounts = useMemo(() => {
    const map = Object.fromEntries(COUNSELLORS.map((c) => [c, 0]));
    rangeLeads.forEach((l) => {
      const c = getCounsellorName(l);
      map[c] = (map[c] || 0) + 1;
    });
    return map;
  }, [rangeLeads]);

  const detailLead = useMemo(() => {
    if (!detailLeadId) return null;
    return leads.find((l) => (l._id || l.id) === detailLeadId) || null;
  }, [leads, detailLeadId]);

  const wasUpdated = (l) =>
    l.updatedAt && l.createdAt && new Date(l.updatedAt).getTime() - new Date(l.createdAt).getTime() > 60 * 1000;

  const toggleSourceFilter = (src) => {
    if (src === 'All') {
      setSelectedSourceFilters(['All']);
      return;
    }
    let next = selectedSourceFilters.filter((f) => f !== 'All');
    if (next.includes(src)) {
      next = next.filter((f) => f !== src);
      if (next.length === 0) next = ['All'];
    } else {
      next.push(src);
    }
    setSelectedSourceFilters(next);
  };

  const handleLeadSubmit = async (leadData) => {
    const assignedCounsellor = leadData.counsellor || 'Khushi Soni';
    const payload = {
      name: leadData.name,
      phone: leadData.contact,
      alternatePhone: leadData.alternateContact,
      email: leadData.email,
      area: leadData.area,
      source: leadData.source || 'Walk-In',
      sourceDetail: leadData.sourceDetail,
      course: leadData.course,
      status: editingLead?.status || 'pending',
      counsellor: assignedCounsellor,
      message: leadData.remarks ? `${leadData.remarks}\nCounsellor: ${assignedCounsellor}` : `Counsellor: ${assignedCounsellor}`,
      date: leadData.date,
      followUpDate: leadData.followUpDate || null,
      leadType: leadData.leadType || 'Cold',
    };

    const savedLead = editingLead
      ? await leadService.updateLead(editingLead._id || editingLead.id, payload)
      : await leadService.createOfflineLead(payload);

    if (typeof refreshLeads === 'function') {
      await refreshLeads(true);
    }

    if (editingLead) {
      backUrl({ view: 'saved-leads', edit: null, step: null });
      showToast('Lead updated');
    } else {
      showToast(`Lead saved: ${savedLead?.name || leadData.name}`);
    }
    return savedLead;
  };

  const showAllSavedLeads = () => {
    setSelectedSourceFilters(['All']);
    setStatusFilter('');
    setTypeFilter('');
    setCourseFilter('');
    setCounsellorFilter('');
    setSearchQuery('');
    setNestedTab('saved-leads');
  };

  // Edit from the detail popup replaces the popup's step, so Back from the form returns to the list
  const handleEditLead = (lead) => {
    const id = lead._id || lead.id;
    const go = detailLeadId ? replaceUrl : pushUrl;
    go({ view: 'new-lead', edit: id, lead: null, step: null });
  };

  const handleDeleteLead = async (id, skipConfirm = false) => {
    if (!skipConfirm && !window.confirm('Are you sure you want to delete this lead?')) return;
    try {
      await leadService.deleteLead(id);
      if (detailLeadId === id) closeLeadDetail();
      if (typeof refreshLeads === 'function') {
        await refreshLeads(true);
      }
      showToast('Lead deleted');
    } catch (err) {
      console.error(err);
      alert('Failed to delete lead.');
    }
  };

  const handleChangeLeadType = async (id, nextType) => {
    try {
      await leadService.updateLead(id, { leadType: nextType });
      if (typeof refreshLeads === 'function') await refreshLeads(true);
      showToast(`Lead marked as ${nextType}`);
    } catch (err) {
      console.error(err);
      alert('Failed to update lead type.');
    }
  };

  const handleChangeFollowUp = async (id, nextDate) => {
    try {
      await leadService.updateLead(id, { followUpDate: nextDate || null });
      if (typeof refreshLeads === 'function') await refreshLeads(true);
      showToast('Follow-up date updated');
    } catch (err) {
      console.error(err);
      alert('Failed to update follow-up date.');
    }
  };

  const handleAddFollowUpLog = async (id, logEntry) => {
    try {
      await leadService.updateLead(id, { newFollowUpLog: logEntry });
      if (typeof refreshLeads === 'function') await refreshLeads(true);
      showToast('Follow-up note added');
    } catch (err) {
      console.error(err);
      alert('Failed to add follow-up note.');
    }
  };

  const handleCopyCsv = () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Enquiry date',
      'Name',
      'Mobile',
      'Email',
      'Area',
      'Source',
      'Source detail',
      'Course',
      'Type',
      'Status',
      'Enrolled on',
      'Follow-up',
      'Counsellor',
    ];
    const rows = savedLeads.map((l) =>
      [
        getLeadDay(l),
        l.name,
        l.phone,
        l.email || '',
        l.area || '',
        getSourceMeta(l.source).label,
        l.sourceDetail || '',
        l.course || '',
        l.leadType || 'Cold',
        isEnrolledLead(l) ? 'Enrolled' : 'Open',
        toDayISO(l.enrolledOn),
        toDayISO(l.followUpDate),
        getCounsellorName(l),
      ]
        .map(q)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(csv)
        .then(() => showToast(`${savedLeads.length} leads copied, paste into Excel or Sheets`))
        .catch(() => setCsvFallback(csv));
    } else {
      setCsvFallback(csv);
    }
  };

  const handleCancelEdit = () => {
    backUrl({ view: 'saved-leads', edit: null, step: null });
  };

  // Which view the header highlights: Admission form wins, then the lead desk's own tab
  const currentView = admissionOpen ? 'admission' : nestedTab;

  const viewTabs = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'saved-leads', label: 'Saved leads', count: savedLeads.length },
    { key: 'admission', label: 'Admission form' },
  ];

  const openView = (key) => setNestedTab(key);

  const openNewLead = () => setNestedTab('new-lead');

  // Period picker (Dashboard & Saved leads only)
  const showPeriod = currentView === 'dashboard' || currentView === 'saved-leads';
  const isMonthKey = /^\d{4}-\d{2}$/.test(month);
  const baseMonth = isMonthKey ? month : (fromDate || today).slice(0, 7);
  const nextMonthKey = (k) => addDaysISO(lastDayOfMonth(k), 1).slice(0, 7);
  const canStepNext = !isMonthKey || month < curMonth;

  const stepMonth = (dir) => {
    if (!isMonthKey) {
      applyMonthSelection(month === 'all' ? curMonth : baseMonth);
      return;
    }
    if (dir > 0 && !canStepNext) return;
    applyMonthSelection(dir < 0 ? prevMonthKey(month) : nextMonthKey(month));
  };

  const shortDay = (iso) => {
    const d = parseISO(iso);
    return { day: d.getDate(), mon: d.toLocaleString('en-IN', { month: 'short' }) };
  };
  const periodTitle = month === 'all' ? 'All time' : isMonthKey ? monthLabel(month) : 'Custom range';
  const periodSub = (() => {
    if (month === 'all' || !fromDate || !toDate) return '';
    const f = shortDay(fromDate);
    const t = shortDay(toDate);
    return fromDate.slice(0, 7) === toDate.slice(0, 7) ? `${f.day}–${t.day} ${t.mon}` : `${f.day} ${f.mon} – ${t.day} ${t.mon}`;
  })();

  const [periodOpen, setPeriodOpen] = useState(false);
  const periodRef = useRef(null);
  useEffect(() => {
    if (!periodOpen) return undefined;
    const onDown = (e) => {
      if (periodRef.current && !periodRef.current.contains(e.target)) setPeriodOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setPeriodOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [periodOpen]);
  useEffect(() => {
    if (!showPeriod) setPeriodOpen(false);
  }, [showPeriod]);

  return (
    <div className="space-y-3">
      {/* One-line header: back, title, view tabs, period picker, New lead, profile */}
      <div className="bg-white border border-[#E8E6E1] rounded-2xl shadow-xs px-3 py-2.5 sm:px-4 flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              title="Back"
              aria-label="Back"
              className="w-8 h-8 rounded-lg border border-[#E8E6E1] bg-white hover:bg-[#F4F2EE] text-slate-700 flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <h1 className="text-lg font-black text-slate-900 tracking-tight">Leads</h1>
        </div>

        <div
          role="tablist"
          aria-label="Lead views"
          className="flex items-center gap-0.5 bg-[#F1F0EC] rounded-xl p-1 overflow-x-auto hide-scrollbar max-w-full"
        >
          {viewTabs.map(({ key, label, count }) => {
            const active = currentView === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => openView(key)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black whitespace-nowrap cursor-pointer transition-colors ${
                  active ? 'bg-[#0D0D0D] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                {label}
                {count !== undefined && (
                  <span
                    className={`px-1.5 py-px rounded-md text-[10px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border border-[#E8E6E1]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 ml-auto flex-wrap justify-end">
          {showPeriod && (
            <div className="relative flex items-center gap-1" ref={periodRef}>
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                title="Previous month"
                aria-label="Previous month"
                className="w-8 h-8 rounded-lg border border-[#E8E6E1] bg-white hover:bg-[#F4F2EE] text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => setPeriodOpen((o) => !o)}
                aria-expanded={periodOpen}
                aria-haspopup="dialog"
                title="Pick a month or a date range"
                className={`h-8 inline-flex items-center gap-2 px-3 rounded-lg border bg-white text-xs whitespace-nowrap cursor-pointer transition-colors ${
                  periodOpen ? 'border-slate-400' : 'border-[#E8E6E1] hover:border-slate-400'
                }`}
              >
                <Calendar size={13} className="text-slate-500" />
                <span className="font-black text-slate-900">{periodTitle}</span>
                {periodSub && <span className="font-semibold text-slate-500 hidden sm:inline">· {periodSub}</span>}
              </button>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                disabled={!canStepNext}
                title="Next month"
                aria-label="Next month"
                className="w-8 h-8 rounded-lg border border-[#E8E6E1] bg-white hover:bg-[#F4F2EE] text-slate-700 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white"
              >
                <ChevronRight size={15} />
              </button>

              {periodOpen && (
                <div
                  role="dialog"
                  aria-label="Pick a period"
                  className="absolute right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 top-full mt-2 z-40 w-72 bg-white border border-[#E8E6E1] rounded-2xl shadow-xl p-3.5 space-y-3"
                >
                  <div>
                    <div className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5">Month</div>
                    <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto">
                      {availableMonths.map((m) => {
                        const on = month === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              applyMonthSelection(m);
                              setPeriodOpen(false);
                            }}
                            className={`px-2 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition-colors ${
                              on
                                ? 'bg-[#E31C1C] border-[#E31C1C] text-white'
                                : 'bg-white border-[#E8E6E1] text-slate-700 hover:border-slate-400'
                            }`}
                          >
                            {monthShort(m)} {m.slice(2, 4)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        applyMonthSelection(curMonth);
                        setPeriodOpen(false);
                      }}
                      className="flex-1 px-2 py-1.5 rounded-lg border border-[#E8E6E1] bg-white hover:border-slate-400 text-[11px] font-black text-slate-700 cursor-pointer"
                    >
                      This month
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        applyMonthSelection('all');
                        setPeriodOpen(false);
                      }}
                      className={`flex-1 px-2 py-1.5 rounded-lg border text-[11px] font-black cursor-pointer ${
                        month === 'all'
                          ? 'bg-[#0D0D0D] border-[#0D0D0D] text-white'
                          : 'bg-white border-[#E8E6E1] hover:border-slate-400 text-slate-700'
                      }`}
                    >
                      All time
                    </button>
                  </div>

                  <div className="border-t border-[#F0EEEA] pt-3">
                    <div className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5">Custom range</div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[10px] font-bold text-slate-500">
                        From
                        <input
                          type="date"
                          value={fromDate}
                          onChange={(e) => {
                            const nextFrom = e.target.value;
                            setMonth('custom');
                            if (nextFrom && toDate && nextFrom > toDate) {
                              setFromDate(toDate);
                              setToDate(nextFrom);
                            } else {
                              setFromDate(nextFrom);
                            }
                          }}
                          className="bg-white border border-[#E8E6E1] focus:border-[#E31C1C] focus:outline-none rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-800"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-[10px] font-bold text-slate-500">
                        To
                        <input
                          type="date"
                          value={toDate}
                          onChange={(e) => {
                            const nextTo = e.target.value;
                            setMonth('custom');
                            if (fromDate && nextTo && fromDate > nextTo) {
                              setFromDate(nextTo);
                              setToDate(fromDate);
                            } else {
                              setToDate(nextTo);
                            }
                          }}
                          className="bg-white border border-[#E8E6E1] focus:border-[#E31C1C] focus:outline-none rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-800"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={openNewLead}
            className={`h-8 inline-flex items-center gap-1.5 px-3.5 rounded-lg text-white text-xs font-black cursor-pointer transition-colors shadow-sm ${
              currentView === 'new-lead' ? 'bg-[#a81212]' : 'bg-[#E31C1C] hover:bg-[#c81616]'
            }`}
          >
            {editingLead && currentView === 'new-lead' ? <Pencil size={13} /> : <Plus size={14} strokeWidth={3} />}
            {editingLead && currentView === 'new-lead' ? 'Editing lead' : 'New lead'}
          </button>

          <div className="hidden sm:flex items-center gap-2 pl-3 border-l border-[#E8E6E1]">
            <div className="w-8 h-8 rounded-full bg-[#E31C1C] text-white font-black text-xs flex items-center justify-center shrink-0">
              AJ
            </div>
            <div className="hidden sm:flex flex-col">
              <span className="text-slate-900 text-xs font-black leading-tight">Addish Jain</span>
              <span className="text-[#E31C1C] text-[9px] font-black tracking-wider uppercase">Admin</span>
            </div>
          </div>
        </div>
      </div>

      {/* Active View */}
      {admissionOpen ? (
        admissionContent
      ) : nestedTab === 'dashboard' ? (
        <OfflineLeadDashboard
          allOfflineLeads={allOfflineLeads}
          filteredLeads={rangeLeads}
          month={month}
          from={fromDate}
          to={toDate}
          onPickMonth={(m) => applyMonthSelection(m)}
          onOpenLead={(l) => openLeadDetail(l._id || l.id)}
          onEnrollLead={onEnrollLead}
          onViewHotLeads={() => {
            setSelectedSourceFilters(['All']);
            setStatusFilter('open');
            setTypeFilter('Hot');
            setCourseFilter('');
            setCounsellorFilter('');
            setSearchQuery('');
            setNestedTab('saved-leads');
          }}
        />
      ) : nestedTab === 'new-lead' ? (
        <OfflineLeadForm
          key={editingLead ? editingLead._id || editingLead.id : 'new-lead'}
          onSubmit={handleLeadSubmit}
          editingLead={editingLead}
          onCancel={editingLead ? handleCancelEdit : null}
          existingLeads={leads}
          onViewAll={showAllSavedLeads}
          onEnroll={onEnrollLead}
        />
      ) : (
        <div className="space-y-4">
          {/* Saved Leads Header + CSV Export */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-slate-900">All leads</h2>
              <p className="text-xs font-semibold text-slate-500">
                {savedLeads.length} lead{savedLeads.length === 1 ? '' : 's'} · {getRangeLabel(month, fromDate, toDate)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E8E6E1] bg-white hover:border-slate-400 text-xs font-black text-slate-700 cursor-pointer transition-colors"
              >
                <Copy size={13} /> Copy as CSV
              </button>
              <button
                type="button"
                onClick={openNewLead}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E31C1C] hover:bg-[#c81616] text-white text-xs font-black cursor-pointer transition-colors"
              >
                <UserPlus size={13} /> New lead
              </button>
            </div>
          </div>

          {/* Source Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar min-w-0">
            <Filter size={14} className="text-slate-400 shrink-0 mr-1" />
            {LEAD_SOURCES.map((src) => {
              const isSelected = selectedSourceFilters.includes(src);
              return (
                <button
                  key={src}
                  type="button"
                  onClick={() => toggleSourceFilter(src)}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider whitespace-nowrap transition-colors border cursor-pointer ${
                    isSelected
                      ? 'bg-[#E31C1C] text-white border-[#E31C1C]'
                      : 'bg-white text-slate-500 border-[#E8E6E1] hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`w-3 h-3 rounded flex items-center justify-center ${
                      isSelected ? 'border border-white bg-transparent' : 'border border-slate-300'
                    }`}
                  >
                    {isSelected && <Check size={10} strokeWidth={3} />}
                  </div>
                  {src}
                </button>
              );
            })}
          </div>

          {/* Lead status (Open / Closed) + Counsellor filters */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Lead</span>
              <div role="radiogroup" aria-label="Filter by lead status" className="flex items-center gap-0.5 bg-[#F1F0EC] rounded-xl p-1">
                {[
                  { value: '', label: 'All' },
                  { value: 'open', label: 'Open' },
                  { value: 'enrolled', label: 'Closed', hint: 'Enrolled leads are closed' },
                ].map((o) => {
                  const on = statusFilter === o.value;
                  return (
                    <button
                      key={o.value || 'all'}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      title={o.hint}
                      onClick={() => setStatusFilter(o.value)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black whitespace-nowrap cursor-pointer transition-colors ${
                        on ? 'bg-[#0D0D0D] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                      }`}
                    >
                      {o.label}
                      <span className={`text-[10px] tabular-nums ${on ? 'text-white/70' : 'text-slate-400'}`}>
                        {statusCounts[o.value]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Counsellor</span>
              <div role="radiogroup" aria-label="Filter by counsellor" className="flex flex-wrap items-center gap-1.5">
                {['', ...Object.keys(counsellorCounts)].map((c) => {
                  const on = counsellorFilter === c;
                  const count = c ? counsellorCounts[c] : rangeLeads.length;
                  return (
                    <button
                      key={c || 'all'}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setCounsellorFilter(c)}
                      className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full border text-xs font-black whitespace-nowrap cursor-pointer transition-colors ${
                        on
                          ? 'border-[#E31C1C] bg-[#FFF0F0] text-[#E31C1C]'
                          : 'border-[#E8E6E1] bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-black ${
                          on ? 'bg-[#E31C1C] text-white' : 'bg-[#F4F2EE] text-slate-600'
                        }`}
                      >
                        {c ? c.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() : 'All'}
                      </span>
                      {c || 'All'}
                      <span className={`text-[10px] tabular-nums ${on ? 'text-[#E31C1C]/70' : 'text-slate-400'}`}>{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Search + Lead Type + Course Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
            <div className="lg:col-span-6 relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, mobile, course, remarks..."
                className="w-full bg-[#F0EEEA] hover:bg-[#E8E6E1]/70 focus:bg-white text-xs font-semibold text-slate-800 pl-10 pr-9 py-2.5 rounded-xl border border-transparent focus:border-slate-300 focus:outline-none transition-all placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 bg-transparent border-0 cursor-pointer"
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="lg:col-span-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter by lead type"
                className="w-full bg-white border border-[#E8E6E1] focus:border-[#E31C1C] focus:outline-none rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700"
              >
                <option value="">Lead type: All</option>
                <option value="Hot">Hot</option>
                <option value="Warm">Warm</option>
                <option value="Cold">Cold</option>
              </select>
            </div>

            <div className="lg:col-span-4">
              <select
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                aria-label="Filter by course"
                className="w-full bg-white border border-[#E8E6E1] focus:border-[#E31C1C] focus:outline-none rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700"
              >
                <option value="">Course: All</option>
                {availableCourses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Saved Leads Table / Cards */}
          <div className="bg-white border border-[#E8E6E1] rounded-2xl shadow-sm overflow-hidden">
            {savedLeads.length === 0 ? (
              <div className="py-20 text-center">
                <p className="text-xs font-bold text-slate-400">
                  {searchQuery ? `No leads match "${searchQuery}".` : 'No leads match these filters in this period.'}
                </p>
              </div>
            ) : (
              <>
                {/* Phone view */}
                <div className="lg:hidden divide-y divide-[#F0EEEA]">
                  {savedLeads.map((lead) => {
                    const id = lead._id || lead.id;
                    const remarks = getLeadRemarks(lead) || '-';
                    const enrolled = isEnrolledLead(lead);
                    const srcMeta = getSourceMeta(lead.source);
                    return (
                      <div
                        key={id}
                        onClick={() => openLeadDetail(id)}
                        className="p-4 space-y-2.5 cursor-pointer hover:bg-[#FAF9F6] transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-black text-slate-800 break-words">{lead.name}</p>
                            <a
                              href={`tel:${lead.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-xs font-semibold text-slate-600 hover:text-[#E31C1C]"
                            >
                              {lead.phone}
                            </a>
                            <span className="block text-[10px] font-bold text-slate-400">by {getCounsellorName(lead)}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                                LEAD_TYPE_COLORS[lead.leadType || 'Cold'] || LEAD_TYPE_COLORS.Cold
                              }`}
                            >
                              {lead.leadType || 'Cold'}
                            </span>
                            {enrolled && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-700 border border-emerald-200">
                                Enrolled
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                          <span className="font-bold text-slate-700 break-words">{lead.course}</span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: srcMeta.color }} />
                            {lead.source}
                          </span>
                          {lead.sourceDetail && (
                            <span className="text-[10px] font-semibold text-slate-400 break-words">{lead.sourceDetail}</span>
                          )}
                        </div>

                        {remarks !== '-' && (
                          <p
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedRemarkId(expandedRemarkId === id ? null : id);
                            }}
                            className={`text-[11px] text-slate-500 bg-[#FAF9F6] rounded-lg px-3 py-2 cursor-pointer break-words ${
                              expandedRemarkId === id ? 'whitespace-pre-wrap' : 'line-clamp-2'
                            }`}
                          >
                            {remarks}
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-3 pt-1">
                          <div className="text-[10px] font-bold text-slate-500 flex flex-col">
                            {formatDate(lead.date || lead.createdAt)}
                            {lead.followUpDate && !enrolled && (
                              <span className="text-[9px] font-black text-amber-600 uppercase tracking-wider mt-0.5">
                                Follow up {formatDate(lead.followUpDate)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                            {!enrolled && (
                              <button
                                type="button"
                                onClick={() => onEnrollLead(lead)}
                                className="px-3 py-1.5 rounded-lg bg-[#E31C1C] text-white text-[11px] font-black cursor-pointer"
                              >
                                Enroll
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleEditLead(lead)}
                              className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-[11px] font-black text-[#E31C1C] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLead(id)}
                              className="px-3 py-1.5 rounded-lg border border-[#E8E6E1] bg-white text-[11px] font-black text-slate-500 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop table */}
                <div className="hidden lg:block">
                  <div className="grid grid-cols-12 gap-2 px-5 py-3 bg-[#FAF9F6] border-b border-[#E8E6E1] text-[10px] font-black text-slate-500 uppercase tracking-wider">
                    <span className="col-span-2">Name</span>
                    <span className="col-span-2">Source</span>
                    <span className="col-span-2">Course</span>
                    <span className="col-span-2">Remarks</span>
                    <span>Type</span>
                    <span>Status</span>
                    <span>Date</span>
                    <span className="text-right">Actions</span>
                  </div>

                  {savedLeads.map((lead) => {
                    const id = lead._id || lead.id;
                    const enrolled = isEnrolledLead(lead);
                    const srcMeta = getSourceMeta(lead.source);
                    return (
                      <div
                        key={id}
                        onClick={() => openLeadDetail(id)}
                        className="grid grid-cols-12 gap-2 px-5 py-3.5 border-b border-[#F0EEEA] last:border-b-0 hover:bg-[#FAF9F6] transition-colors items-center cursor-pointer"
                      >
                        <div className="col-span-2 min-w-0">
                          <span className="block text-xs font-bold text-slate-800 truncate">{lead.name}</span>
                          <span className="block text-[11px] font-semibold text-slate-500 truncate">{lead.phone}</span>
                          <span className="block text-[10px] font-bold text-slate-400 truncate">by {getCounsellorName(lead)}</span>
                        </div>

                        <div className="col-span-2 min-w-0">
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-black text-slate-600 uppercase tracking-wider truncate">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: srcMeta.color }} />
                            <span className="truncate">{lead.source}</span>
                          </span>
                          {lead.sourceDetail && (
                            <span className="block text-[10px] font-semibold text-slate-400 truncate" title={lead.sourceDetail}>
                              {lead.sourceDetail}
                            </span>
                          )}
                        </div>

                        <span className="col-span-2 text-xs font-semibold text-slate-700 truncate">{lead.course}</span>

                        <span
                          className={`col-span-2 text-[10px] text-slate-500 ${
                            expandedRemarkId === id ? 'whitespace-pre-wrap break-words' : 'truncate'
                          }`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedRemarkId(expandedRemarkId === id ? null : id);
                          }}
                          title="Click to expand remarks"
                        >
                          {getLeadRemarks(lead) || '-'}
                        </span>

                        <span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                              LEAD_TYPE_COLORS[lead.leadType || 'Cold'] || LEAD_TYPE_COLORS.Cold
                            }`}
                          >
                            {lead.leadType || 'Cold'}
                          </span>
                        </span>

                        <span>
                          {enrolled ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-700 border border-emerald-200">
                              Enrolled
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-[#F4F2EE] text-slate-600 border border-[#E8E6E1]">
                              Open
                            </span>
                          )}
                        </span>

                        <span className="text-[10px] font-bold text-slate-500 flex flex-col">
                          {formatDate(lead.date || lead.createdAt)}
                          {wasUpdated(lead) && (
                            <span className="text-[9px] font-black text-blue-600 uppercase tracking-wider mt-0.5">
                              Updated {formatDate(lead.updatedAt)}
                            </span>
                          )}
                          {lead.followUpDate && !enrolled && (
                            <span className="text-[9px] font-black text-amber-600 uppercase tracking-wider mt-0.5">
                              FU {formatDate(lead.followUpDate)}
                            </span>
                          )}
                        </span>

                        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {!enrolled && (
                            <button
                              type="button"
                              onClick={() => onEnrollLead(lead)}
                              title="Enroll student"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#E31C1C] hover:bg-[#c81616] text-white text-[10px] font-black cursor-pointer"
                            >
                              <GraduationCap size={11} /> Enroll
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleEditLead(lead)}
                            className="text-[10px] font-black text-[#E31C1C] hover:underline cursor-pointer bg-transparent border-0"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLead(id)}
                            className="text-[10px] font-black text-slate-400 hover:text-red-600 cursor-pointer bg-transparent border-0"
                          >
                            Del
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Lead Detail Modal */}
      {detailLead && (
        <OfflineLeadDetailModal
          lead={detailLead}
          onClose={closeLeadDetail}
          onChangeType={handleChangeLeadType}
          onChangeFollowUp={handleChangeFollowUp}
          onAddFollowUpLog={handleAddFollowUpLog}
          onEnrollLead={(l) => onEnrollLead(l, { replace: true })}
          onEditLead={handleEditLead}
          onDeleteLead={(id) => handleDeleteLead(id, true)}
        />
      )}

      {/* CSV Fallback Modal */}
      {csvFallback && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCsvFallback('');
          }}
        >
          <div className="bg-white border border-[#E8E6E1] rounded-2xl max-w-xl w-full p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">Copy CSV</h3>
              <button
                type="button"
                onClick={() => setCsvFallback('')}
                className="p-1.5 rounded-lg bg-[#F4F2EE] text-slate-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs font-semibold text-slate-500">Select all and copy into Excel or Google Sheets.</p>
            <textarea
              readOnly
              value={csvFallback}
              rows={10}
              className="w-full font-mono text-xs bg-[#FAF9F6] border border-[#E8E6E1] rounded-xl p-3 text-slate-800"
            />
          </div>
        </div>
      )}

      {/* Toast */}
      {toastMsg && (
        <div
          role="status"
          className="fixed left-1/2 bottom-6 -translate-x-1/2 z-50 bg-[#0D0D0D] text-white text-xs font-bold px-4 py-3 rounded-xl shadow-xl border-l-4 border-[#E31C1C]"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
