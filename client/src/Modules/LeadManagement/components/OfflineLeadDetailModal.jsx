import React, { useEffect, useState } from 'react';
import { X, GraduationCap, Pencil, Trash2, Plus, Phone, Mail, MapPin, BookOpen, Calendar, UserCheck } from 'lucide-react';
import DatePicker from '../../FeesManagement/components/DatePicker';
import {
  fmtDate,
  getCounsellorName,
  getLeadDay,
  getLeadRemarks,
  getSourceMeta,
  isEnrolledLead,
  toDayISO,
  todayISO,
} from '../utils/leadDeskUtils';

const TYPE_BUTTONS = [
  { value: 'Hot', on: 'border-red-500 bg-red-50 text-red-700' },
  { value: 'Warm', on: 'border-orange-500 bg-orange-50 text-orange-700' },
  { value: 'Cold', on: 'border-blue-500 bg-blue-50 text-blue-700' },
];

const TYPE_PILL = {
  Hot: 'bg-red-100 text-red-700 border-red-200',
  Warm: 'bg-orange-100 text-orange-700 border-orange-200',
  Cold: 'bg-blue-100 text-blue-700 border-blue-200',
  Sale: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

export default function OfflineLeadDetailModal({
  lead,
  onClose,
  onChangeType,
  onChangeFollowUp,
  onAddFollowUpLog,
  onEnrollLead,
  onEditLead,
  onDeleteLead,
}) {
  const [logText, setLogText] = useState('');
  const [savingLog, setSavingLog] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setLogText('');
    setConfirmDelete(false);
  }, [lead?._id, lead?.id]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!lead) return null;

  const id = lead._id || lead.id;
  const enrolled = isEnrolledLead(lead);
  const srcMeta = getSourceMeta(lead.source);
  const remarks = getLeadRemarks(lead);
  const counsellor = getCounsellorName(lead);
  const currentType = lead.leadType || 'Cold';
  const logs = Array.isArray(lead.followUpLogs) ? lead.followUpLogs : [];

  const handleAddLog = async (e) => {
    e.preventDefault();
    const text = logText.trim();
    if (!text || savingLog) return;
    setSavingLog(true);
    try {
      await onAddFollowUpLog(id, { date: todayISO(), text, by: counsellor });
      setLogText('');
    } finally {
      setSavingLog(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] overflow-y-auto p-3 sm:p-6 flex items-start justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-2xl bg-white border border-[#E8E6E1] rounded-3xl shadow-2xl p-5 sm:p-7 my-4 sm:my-8"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 w-10 h-10 rounded-xl bg-[#F4F2EE] hover:bg-[#E8E6E1] text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
        >
          <X size={18} />
        </button>

        {/* Header */}
        <div className="pr-12">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight break-words">
            {lead.name}
          </h2>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${TYPE_PILL[currentType] || TYPE_PILL.Cold}`}>
              {currentType}
            </span>
            {enrolled ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-700 border border-emerald-200">
                Enrolled · closed
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#F4F2EE] text-slate-600 border border-[#E8E6E1]">
                Open
              </span>
            )}
          </div>
        </div>

        {/* Details Grid */}
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 mt-5 p-4 rounded-2xl bg-[#FAF9F6] border border-[#E8E6E1]">
          <div>
            <dt className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
              <Phone size={12} /> Mobile
            </dt>
            <dd className="text-sm font-bold text-slate-900 mt-0.5">
              <a href={`tel:${lead.phone}`} className="hover:text-[#E31C1C]">
                {lead.phone}
              </a>
              {lead.alternatePhone ? <span className="text-xs text-slate-500"> · {lead.alternatePhone}</span> : null}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
              <Mail size={12} /> Email
            </dt>
            <dd className="text-sm font-semibold text-slate-800 mt-0.5 break-all">{lead.email || '—'}</dd>
          </div>

          <div>
            <dt className="text-[11px] font-bold text-slate-500">Reference source</dt>
            <dd className="text-sm font-bold text-slate-900 mt-0.5 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: srcMeta.color }} />
              <span>
                {srcMeta.label}
                {lead.sourceDetail ? <span className="text-slate-500 font-semibold"> · {lead.sourceDetail}</span> : null}
              </span>
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
              <BookOpen size={12} /> Course interest
            </dt>
            <dd className="text-sm font-bold text-slate-900 mt-0.5">{lead.course}</dd>
          </div>

          <div>
            <dt className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
              <MapPin size={12} /> Area
            </dt>
            <dd className="text-sm font-semibold text-slate-800 mt-0.5">{lead.area || '—'}</dd>
          </div>

          <div>
            <dt className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
              <Calendar size={12} /> Enquiry date
            </dt>
            <dd className="text-sm font-semibold text-slate-800 mt-0.5">{fmtDate(getLeadDay(lead))}</dd>
          </div>

          <div className="sm:col-span-2">
            <dt className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
              <UserCheck size={12} /> Counsellor
            </dt>
            <dd className="text-sm font-semibold text-slate-800 mt-0.5">{counsellor}</dd>
          </div>
        </dl>

        {/* Quick Controls (when Open) */}
        {!enrolled && (
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                Lead type
              </div>
              <div className="flex flex-wrap gap-2">
                {TYPE_BUTTONS.map((t) => {
                  const active = currentType.toLowerCase() === t.value.toLowerCase();
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => onChangeType(id, t.value)}
                      className={`px-3.5 py-2 rounded-xl border-2 text-xs font-black cursor-pointer transition-colors ${
                        active ? t.on : 'border-[#E8E6E1] bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {t.value}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                Next follow-up
              </div>
              <DatePicker
                value={toDayISO(lead.followUpDate)}
                onChange={(val) => onChangeFollowUp(id, val)}
              />
            </div>
          </div>
        )}

        {/* Remarks */}
        {remarks && (
          <div className="mt-4 p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E8E6E1] text-xs text-slate-700">
            <span className="font-black text-slate-900">Notes: </span>
            <span className="whitespace-pre-wrap">{remarks}</span>
          </div>
        )}

        {/* Enrolled Banner */}
        {enrolled && (
          <div className="mt-4 p-4 rounded-2xl border-2 border-emerald-500 bg-emerald-50/70 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-block border-2 border-emerald-600 text-emerald-700 text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-md">
                Enrolled
              </span>
              <p className="text-xs font-semibold text-emerald-900 mt-1.5">
                Admission completed{lead.enrolledOn ? ` on ${fmtDate(lead.enrolledOn)}` : ''}. Full student & fee record is stored in Admission Form.
              </p>
            </div>
          </div>
        )}

        {/* Follow-up log */}
        <div className="mt-5">
          <h3 className="text-sm font-black text-slate-900 mb-2">Follow-up log</h3>
          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {logs.length === 0 ? (
              <p className="text-xs font-semibold text-slate-400">No follow-ups logged yet.</p>
            ) : (
              logs.map((item, idx) => (
                <div
                  key={item._id || idx}
                  className="px-3 py-2 rounded-xl bg-[#F4F2EE] text-xs text-slate-800 flex flex-wrap items-baseline gap-1.5"
                >
                  <span className="font-bold text-slate-500">{fmtDate(item.date || item.createdAt)}</span>
                  <span>·</span>
                  <span className="font-medium break-words">{item.text}</span>
                </div>
              ))
            )}
          </div>

          {!enrolled && (
            <form onSubmit={handleAddLog} className="mt-2.5 flex flex-wrap gap-2">
              <input
                type="text"
                value={logText}
                onChange={(e) => setLogText(e.target.value)}
                placeholder="e.g. Called, will visit Saturday"
                className="flex-1 min-w-[200px] bg-white border border-[#E8E6E1] focus:border-[#E31C1C] focus:outline-none rounded-xl px-3.5 py-2 text-xs text-slate-800"
              />
              <button
                type="submit"
                disabled={savingLog || !logText.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E8E6E1] bg-white hover:border-slate-400 disabled:opacity-45 text-xs font-black text-slate-800 cursor-pointer"
              >
                <Plus size={13} /> {savingLog ? 'Adding…' : 'Add note'}
              </button>
            </form>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-6 pt-4 border-t border-[#E8E6E1] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {!enrolled && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEnrollLead(lead);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E31C1C] hover:bg-[#c81616] text-white text-xs font-black cursor-pointer transition-colors"
              >
                <GraduationCap size={14} /> Mark as enrolled
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditLead(lead);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E8E6E1] bg-white hover:border-slate-400 text-slate-800 text-xs font-black cursor-pointer transition-colors"
            >
              <Pencil size={13} /> Edit details
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!confirmDelete) {
                setConfirmDelete(true);
                return;
              }
              onDeleteLead(id);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-black cursor-pointer transition-colors ${
              confirmDelete
                ? 'bg-[#E31C1C] border-[#E31C1C] text-white'
                : 'border-rose-200 bg-rose-50 text-[#E31C1C] hover:bg-rose-100'
            }`}
          >
            <Trash2 size={13} /> {confirmDelete ? 'Click again to delete' : 'Delete lead'}
          </button>
        </div>
      </div>
    </div>
  );
}

