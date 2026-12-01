import React, { useState } from 'react';
import { UserPlus, Pencil, List, Filter, Check, Search, X } from 'lucide-react';
import OfflineLeadForm from './OfflineLeadForm';
import { leadService } from '../services/leadService';
import { formatDate } from '../../../utils/dateUtils';

const LEAD_SOURCES = ['All', 'Social Media', 'Website', 'YouTube', 'Instagram', 'Google', 'Walk-In', 'Friend / Referral', 'Facebook', 'ChatGPT', 'Offline Ads', 'Other'];

// Dates saved as YYYY-MM-DD come back as UTC-midnight ISO strings
const toDayValue = (value) => {
  if (!value) return '';
  const d = new Date(value);
  return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};

const LEAD_TYPE_COLORS = {
  Cold: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  Warm: 'bg-orange-100 text-orange-700 border-orange-200',
  Hot: 'bg-red-100 text-red-700 border-red-200',
  Sale: 'bg-green-100 text-green-700 border-green-200'
};

export default function OfflineLeadsTab({ leads = [], refreshLeads, onEnrollLead }) {
  const [nestedTab, setNestedTab] = useState('new-lead'); // 'new-lead' | 'saved-leads'
  const [editingLead, setEditingLead] = useState(null);
  const [selectedSourceFilters, setSelectedSourceFilters] = useState(['All']);
  const [expandedRemarkId, setExpandedRemarkId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const ONLINE_SOURCES = ['popup', 'course-page', 'website', 'facebook', 'instagram (organic)', 'google search'];

  const isOfflineLead = (l) => {
    if (!l) return false;
    const src = (l.source || '').toLowerCase();
    if (['walk-in', 'phone call', 'whatsapp', 'youtube', 'instagram', 'google', 'friend / referral', 'other', 'website', 'popup', 'course-page'].includes(src)) return true;
    if (l.counsellor && l.counsellor !== 'undefined') return true;
    return !ONLINE_SOURCES.includes(src);
  };

  let offlineLeads = Array.isArray(leads) ? leads.filter(isOfflineLead) : [];
  
  if (selectedSourceFilters.includes('All')) {
    offlineLeads = offlineLeads.filter(l => {
      const src = (l.source || '').toLowerCase();
      return src !== 'website' && src !== 'popup' && src !== 'course-page';
    });
  } else {
    offlineLeads = offlineLeads.filter(l => {
      const src = (l.source || 'Other').toLowerCase();
      return selectedSourceFilters.some(filter => {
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

  // Count before search so the tab badge shows the total for the selected sources
  const totalForFilter = offlineLeads.length;

  // Text search: name, phone, alternate phone, course, source, remarks, counsellor
  const query = searchQuery.trim().toLowerCase();
  if (query) {
    const queryDigits = query.replace(/\D/g, '');
    offlineLeads = offlineLeads.filter(l => {
      const text = [l.name, l.course, l.source, l.sourceDetail, l.area, l.message, l.counsellor, l.email, l.leadType]
        .filter(Boolean).join(' ').toLowerCase();
      if (text.includes(query)) return true;
      if (queryDigits.length >= 3) {
        const phones = `${l.phone || ''} ${l.alternatePhone || ''}`.replace(/\D/g, ' ');
        return phones.includes(queryDigits);
      }
      return false;
    });
  }

  // Most recently created/updated lead first, so edited leads jump to the top
  const getActivityTime = (l) => new Date(l.updatedAt || l.createdAt || l.date || 0).getTime();
  offlineLeads = [...offlineLeads].sort((a, b) => getActivityTime(b) - getActivityTime(a));

  // A lead counts as "updated" if it was modified more than a minute after it was created
  const wasUpdated = (l) => l.updatedAt && l.createdAt &&
    new Date(l.updatedAt).getTime() - new Date(l.createdAt).getTime() > 60 * 1000;

  const toggleSourceFilter = (src) => {
    if (src === 'All') {
      setSelectedSourceFilters(['All']);
      return;
    }
    
    let newFilters = selectedSourceFilters.filter(f => f !== 'All');
    if (newFilters.includes(src)) {
      newFilters = newFilters.filter(f => f !== src);
      if (newFilters.length === 0) newFilters = ['All'];
    } else {
      newFilters.push(src);
    }
    setSelectedSourceFilters(newFilters);
  };

  const getCounsellor = (l) => {
    if (l.counsellor && l.counsellor !== 'undefined' && l.counsellor !== 'Unassigned') {
      return l.counsellor;
    }
    if (l.message && l.message.includes('Counsellor:')) {
      return l.message.replace('Counsellor:', '').trim();
    }
    return 'Khushi Soni';
  };

  const getRemarks = (l) => {
    if (!l.message) return '-';
    const remarks = l.message.split('Counsellor:')[0].trim();
    return remarks || '-';
  };

  // Errors are thrown back to the form, which shows them inline.
  // A new lead stays on the form's "Lead saved" screen; an edited lead returns to the list.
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
      leadType: leadData.leadType || 'Cold'
    };

    const savedLead = editingLead
      ? await leadService.updateLead(editingLead._id || editingLead.id, payload)
      : await leadService.createOfflineLead(payload);

    if (typeof refreshLeads === 'function') {
      await refreshLeads(true);
    }

    if (editingLead) {
      setEditingLead(null);
      setNestedTab('saved-leads');
    }
    return savedLead;
  };

  const showAllSavedLeads = () => {
    setSelectedSourceFilters(['All']);
    setSearchQuery('');
    setNestedTab('saved-leads');
  };

  const handleEditLead = (lead) => {
    let extractedRemarks = '';
    if (lead.message) {
      extractedRemarks = lead.message.split('Counsellor:')[0].trim();
    }

    setEditingLead({
      ...lead,
      id: lead._id || lead.id,
      contact: lead.phone,
      alternateContact: lead.alternatePhone || '',
      email: lead.email || '',
      area: lead.area || '',
      source: lead.source,
      sourceDetail: lead.sourceDetail || '',
      counsellor: getCounsellor(lead),
      leadType: lead.leadType || 'Cold',
      remarks: extractedRemarks,
      // Normalize date to YYYY-MM-DD
      date: lead.date ? new Date(lead.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      followUpDate: toDayValue(lead.followUpDate)
    });
    setNestedTab('new-lead');
  };

  const handleDeleteLead = async (id) => {
    if (window.confirm('Are you sure you want to delete this lead?')) {
      try {
        await leadService.deleteLead(id);
        if (typeof refreshLeads === 'function') {
          await refreshLeads(true);
        }
      } catch (err) {
        console.error(err);
        alert('Failed to delete lead.');
      }
    }
  };

  const handleCancelEdit = () => {
    setEditingLead(null);
    setNestedTab('saved-leads');
  };

  // The two section boxes use the same style as the source boxes in the new-lead form:
  // solid colour when open, light tint otherwise (Jains red for the form, black for the list)
  const navTabs = [
    {
      key: 'new-lead',
      Icon: editingLead ? Pencil : UserPlus,
      title: editingLead ? 'Edit Lead' : 'New Offline Lead',
      hint: editingLead ? 'Update the saved details' : 'Add a new enquiry',
      solid: 'bg-[#E31C1C]',
      tint: 'bg-[#FFF0F0] group-hover:bg-[#FFE4E4]',
      iconColor: '#E31C1C',
    },
    {
      key: 'saved-leads',
      Icon: List,
      title: 'Saved Leads',
      hint: 'View, search and edit',
      count: totalForFilter,
      solid: 'bg-[#0D0D0D]',
      tint: 'bg-[#F4F2EE] group-hover:bg-[#ECE9E3]',
      iconColor: '#0D0D0D',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Nested Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="grid grid-cols-2 gap-2.5 lg:gap-3 w-full sm:w-[34rem] shrink-0">
          {navTabs.map(({ key, Icon, title, hint, count, solid, tint, iconColor }) => {
            const active = nestedTab === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setNestedTab(key);
                  setEditingLead(null);
                }}
                className="group block rounded-2xl text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
              >
                {/* Only this inner box lifts on hover (smoothly), so the hover area itself never moves */}
                <span
                  className={`flex h-full items-center gap-2.5 lg:gap-3 rounded-2xl px-3 py-3 lg:px-4 lg:py-3.5 transition-[translate,box-shadow,background-color,color] duration-300 ease-out group-hover:-translate-y-1 group-hover:shadow-lg motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 ${
                    active ? `${solid} text-white shadow-lg` : `${tint} text-slate-900 shadow-sm`
                  }`}
                >
                  <span className="w-8 h-8 lg:w-10 lg:h-10 rounded-xl bg-white shadow-sm flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 lg:w-5 lg:h-5" style={{ color: iconColor }} strokeWidth={2.5} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] lg:text-[15px] font-black leading-tight">{title}</span>
                    <span className={`hidden sm:block text-[11px] lg:text-xs font-semibold leading-snug mt-0.5 ${active ? 'text-white/85' : 'text-slate-600'}`}>
                      {hint}
                    </span>
                  </span>
                  {count !== undefined && (
                    <span className="text-xl lg:text-3xl font-black leading-none tabular-nums shrink-0">{count}</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {nestedTab === 'saved-leads' && (
          <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0 hide-scrollbar min-w-0">
            <Filter size={14} className="text-slate-400 shrink-0 mr-1" />
            {LEAD_SOURCES.map(src => {
              const isSelected = selectedSourceFilters.includes(src);
              return (
              <button
                key={src}
                onClick={() => toggleSourceFilter(src)}
                className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider whitespace-nowrap transition-colors border ${
                  isSelected 
                    ? 'bg-[#E31C1C] text-white border-[#E31C1C]' 
                    : 'bg-white text-slate-500 border-[#E8E6E1] hover:bg-slate-50'
                }`}
              >
                <div className={`w-3 h-3 rounded flex items-center justify-center ${isSelected ? 'border border-white bg-transparent' : 'border border-slate-300'}`}>
                  {isSelected && <Check size={10} strokeWidth={3} />}
                </div>
                {src}
              </button>
            )})}
          </div>
        )}
      </div>

      {/* Search Bar (Saved Leads) */}
      {nestedTab === 'saved-leads' && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by student name, phone number, course, remarks..."
              className="w-full bg-[#F0EEEA] hover:bg-[#E8E6E1]/70 focus:bg-white text-sm text-slate-800 pl-11 pr-10 py-2.5 rounded-xl border border-transparent focus:border-slate-300 focus:outline-none transition-all placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 bg-transparent border-0 cursor-pointer"
                title="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
          {searchQuery && (
            <span className="text-[11px] font-extrabold text-slate-500 shrink-0">
              {offlineLeads.length} result{offlineLeads.length !== 1 ? 's' : ''} found
            </span>
          )}
        </div>
      )}

      {/* Content Area */}
      {nestedTab === 'new-lead' ? (
        <OfflineLeadForm
          key={editingLead ? (editingLead._id || editingLead.id) : 'new-lead'}
          onSubmit={handleLeadSubmit}
          editingLead={editingLead}
          onCancel={editingLead ? handleCancelEdit : null}
          existingLeads={leads}
          onViewAll={showAllSavedLeads}
          onEnroll={onEnrollLead}
        />
      ) : (
        /* Saved Leads Table */
        <div className="bg-white border border-[#E8E6E1] rounded-2xl shadow-sm overflow-hidden">
          {offlineLeads.length === 0 ? (
            <div className="py-20 text-center">
              <p className="text-xs font-bold text-slate-400">
                {searchQuery ? `No leads match "${searchQuery}".` : 'No offline leads recorded yet for this filter.'}
              </p>
            </div>
          ) : (
            <>
              {/* Phone view: one card per lead */}
              <div className="lg:hidden divide-y divide-[#F0EEEA]">
                {offlineLeads.map(lead => {
                  const id = lead._id || lead.id;
                  const remarks = getRemarks(lead);
                  return (
                    <div key={id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-black text-slate-800 break-words">{lead.name}</p>
                          <a href={`tel:${lead.phone}`} className="text-xs font-semibold text-slate-600 hover:text-[#E31C1C]">{lead.phone}</a>
                        </div>
                        <span className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${LEAD_TYPE_COLORS[lead.leadType || 'Cold'] || LEAD_TYPE_COLORS['Cold']}`}>
                          {lead.leadType || 'Cold'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                        <span className="font-bold text-slate-700 break-words">{lead.course}</span>
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">{lead.source}</span>
                        {lead.sourceDetail && (
                          <span className="text-[10px] font-semibold text-slate-400 break-words">{lead.sourceDetail}</span>
                        )}
                      </div>

                      {remarks !== '-' && (
                        <p
                          onClick={() => setExpandedRemarkId(expandedRemarkId === id ? null : id)}
                          className={`text-[11px] text-slate-500 bg-[#FAF9F6] rounded-lg px-3 py-2 cursor-pointer break-words ${expandedRemarkId === id ? 'whitespace-pre-wrap' : 'line-clamp-2'}`}
                        >
                          {remarks}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div className="text-[10px] font-bold text-slate-500 flex flex-col">
                          {formatDate(lead.date || lead.createdAt)}
                          {wasUpdated(lead) && (
                            <span className="text-[9px] font-black text-blue-600 uppercase tracking-wider mt-0.5">
                              Updated {formatDate(lead.updatedAt)}
                            </span>
                          )}
                          {lead.followUpDate && (
                            <span className="text-[9px] font-black text-amber-600 uppercase tracking-wider mt-0.5">
                              Follow up {formatDate(lead.followUpDate)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleEditLead(lead)}
                            className="px-3.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-[11px] font-black text-[#E31C1C] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteLead(id)}
                            className="px-3.5 py-1.5 rounded-lg border border-[#E8E6E1] bg-white text-[11px] font-black text-slate-500 cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop/tablet view: table */}
              <div className="hidden lg:block">
              {/* Table Header */}
              <div className="grid grid-cols-10 gap-2 px-5 py-3 bg-[#FAF9F6] border-b border-[#E8E6E1] text-[10px] font-black text-slate-500 uppercase tracking-wider">
                <span className="col-span-2">Name</span>
                <span>Contact</span>
                <span>Source</span>
                <span>Course</span>
                <span className="col-span-2">Remarks</span>
                <span>Type</span>
                <span>Date</span>
                <span className="text-right">Actions</span>
              </div>

              {/* Table Rows */}
              {offlineLeads.map(lead => (
                <div
                  key={lead._id || lead.id}
                  className="grid grid-cols-10 gap-2 px-5 py-3.5 border-b border-[#F0EEEA] last:border-b-0 hover:bg-[#FAFAF9] transition-colors items-center"
                >
                  <span className="col-span-2 text-xs font-bold text-slate-800 truncate">{lead.name}</span>
                  <span className="text-xs font-semibold text-slate-600">{lead.phone}</span>
                  <span className="min-w-0">
                    <span className="block text-[10px] font-black text-slate-500 uppercase tracking-wider">{lead.source}</span>
                    {lead.sourceDetail && (
                      <span className="block text-[10px] font-semibold text-slate-400 truncate" title={lead.sourceDetail}>{lead.sourceDetail}</span>
                    )}
                  </span>
                  <span className="text-xs font-semibold text-slate-700 truncate">{lead.course}</span>
                  <span 
                    className={`col-span-2 text-[10px] text-slate-500 cursor-pointer ${expandedRemarkId === (lead._id || lead.id) ? 'whitespace-pre-wrap break-words' : 'truncate'}`} 
                    onClick={() => setExpandedRemarkId(expandedRemarkId === (lead._id || lead.id) ? null : (lead._id || lead.id))}
                    title={expandedRemarkId === (lead._id || lead.id) ? "Click to collapse" : "Click to read more"}
                  >
                    {getRemarks(lead)}
                  </span>
                  
                  {/* Lead Type Badge */}
                  <span className="flex items-center">
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${LEAD_TYPE_COLORS[lead.leadType || 'Cold'] || LEAD_TYPE_COLORS['Cold']}`}>
                      {lead.leadType || 'Cold'}
                    </span>
                  </span>

                  <span className="text-[10px] font-bold text-slate-500 flex flex-col">
                    {formatDate(lead.date || lead.createdAt)}
                    {wasUpdated(lead) && (
                      <span className="text-[9px] font-black text-blue-600 uppercase tracking-wider mt-0.5" title={`Last updated: ${new Date(lead.updatedAt).toLocaleString('en-IN')}`}>
                        Updated {formatDate(lead.updatedAt)}
                      </span>
                    )}
                    {lead.followUpDate && (
                      <span className="text-[9px] font-black text-amber-600 uppercase tracking-wider mt-0.5">
                        Follow up {formatDate(lead.followUpDate)}
                      </span>
                    )}
                  </span>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => handleEditLead(lead)}
                      className="text-[10px] font-black text-[#E31C1C] hover:underline cursor-pointer bg-transparent border-0 outline-none"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteLead(lead._id || lead.id)}
                      className="text-[10px] font-black text-slate-400 hover:text-red-600 cursor-pointer bg-transparent border-0 outline-none"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
