import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Check, Phone, Mail, MapPin, BookOpen,
  TriangleAlert, RotateCcw, Save, UserPlus, List, GraduationCap,
  Users, Megaphone, DoorOpen, Ellipsis, ChevronDown, X, Plus
} from 'lucide-react';
import { formatDate } from '../../../utils/dateUtils';
import DatePicker from '../../FeesManagement/components/DatePicker';
import { COURSES } from '../../../constants/Courses';
import { GoogleLogo, InstagramLogo, YouTubeLogo, FacebookLogo, ChatGPTLogo } from './SourceLogos';
import { splitCourses, joinCourses, COUNSELLORS, normalizeCounsellor } from '../utils/leadDeskUtils';
import { useUrlState } from '../hooks/useUrlState';

/*
 * New offline lead, in the same order as the Lead Desk flow:
 *   Step 1  How did the student hear about us? (reference source tiles)
 *   Step 2  Lead details
 *   Then    "Lead saved" with: add another lead · view all leads · enroll now
 * Editing a saved lead opens directly on step 2.
 */

// Step 1 boxes. `value` is what gets stored on the lead (existing values such as Google / Walk-In are unchanged).
// Bento layout: this order plus each box's span fills the grid with no gaps.
//   desktop (5 cols)  Google  Google  Instagram  ChatGPT   Walk-in
//                     Google  Google  Instagram  YouTube   Walk-in
//                     Friend  Friend  Facebook   Off. Ads  Other
//   phone (2 cols)    Google+Google · Instagram+ChatGPT · Instagram+Walk-in · YouTube+Walk-in ·
//                     Friend+Friend · Facebook+Off. Ads · Other+Other
const LEAD_SOURCES = [
  {
    value: 'Google', label: 'Google', hint: 'Search or Maps', Logo: GoogleLogo,
    span: 'col-span-2 lg:row-span-2', hero: true, surface: 'bg-[#EEF3FD]',
  },
  {
    value: 'Instagram', label: 'Instagram', hint: 'Reels, posts, DMs', Logo: InstagramLogo,
    span: 'row-span-2', dark: true,
    style: { backgroundImage: 'linear-gradient(200deg, #FEDA77 0%, #F58529 22%, #DD2A7B 50%, #8134AF 76%, #515BD4 100%)' },
  },
  { value: 'ChatGPT', label: 'ChatGPT', hint: 'AI assistant suggested us', Logo: ChatGPTLogo, dark: true, surface: 'bg-[#0D0D0D]' },
  {
    value: 'Walk-In', label: 'Walk-in', hint: 'Saw the institute', Icon: DoorOpen, accent: '#E31C1C',
    span: 'row-span-2', dark: true, surface: 'bg-[#E31C1C]', watermark: true,
  },
  { value: 'YouTube', label: 'YouTube', hint: 'Videos and Shorts', Logo: YouTubeLogo, surface: 'bg-[#FFF0F0]' },
  {
    value: 'Friend / Referral', label: 'Friend / Referral', hint: 'Word of mouth', Icon: Users, accent: '#047857',
    span: 'col-span-2', dark: true, surface: 'bg-[#047857]', watermark: true,
  },
  { value: 'Facebook', label: 'Facebook', hint: 'Page or ads', Logo: FacebookLogo, surface: 'bg-[#EDF3FF]' },
  {
    value: 'Offline Ads', label: 'Offline Ads', hint: 'Newspaper, banner, pamphlet', Icon: Megaphone, accent: '#6D28D9',
    surface: 'bg-[#F3EEFF]',
  },
  {
    value: 'Other', label: 'Other', hint: 'Anything else', Icon: Ellipsis, accent: '#A16207',
    span: 'col-span-2 lg:col-span-1', surface: 'bg-[#FDF4E3]',
  },
];

// Extra question for some sources, saved as `sourceDetail`
const SOURCE_DETAIL = {
  'Friend / Referral': { label: "Referred by (friend's name)", placeholder: 'e.g. Rohit Sharma, ex-student' },
  'Offline Ads': {
    label: 'Which advertisement?',
    options: ['Newspaper', 'Hoarding / Banner', 'Pamphlet / Flyer', 'Radio', 'Seminar / Workshop', 'College visit'],
  },
  Other: { label: 'Please specify', placeholder: 'Where did they hear about us?' },
};

const LEAD_TYPES = [
  { value: 'Hot', hint: 'Ready to join this week', on: 'border-red-500 bg-red-50', dot: 'bg-red-500' },
  { value: 'Warm', hint: 'Interested, still comparing', on: 'border-orange-500 bg-orange-50', dot: 'bg-orange-500' },
  { value: 'Cold', hint: 'Just enquiring', on: 'border-yellow-500 bg-yellow-50', dot: 'bg-yellow-400' },
];
// "Sale" is set when the admission is done, so it is only offered while editing
const SALE_TYPE = { value: 'Sale', hint: 'Admission done', on: 'border-green-500 bg-green-50', dot: 'bg-green-500' };

const initials = (name) =>
  String(name || '')
    .replace(/\b(sir|madam|mam)\b/gi, '')
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';
const DEFAULT_COUNSELLOR = COUNSELLORS[0];
const COUNSELLOR_KEY = 'erp_last_counsellor';
// The counsellor picked last time stays selected for the next new lead on this computer
const lastCounsellor = () => {
  try {
    const c = normalizeCounsellor(localStorage.getItem(COUNSELLOR_KEY));
    return COUNSELLORS.includes(c) ? c : DEFAULT_COUNSELLOR;
  } catch {
    return DEFAULT_COUNSELLOR;
  }
};
const rememberCounsellor = (c) => {
  try {
    if (COUNSELLORS.includes(c)) localStorage.setItem(COUNSELLOR_KEY, c);
  } catch {
    /* storage unavailable: nothing to remember */
  }
};
const DRAFT_KEY = 'erp_offline_lead_draft';

const pad2 = (n) => String(n).padStart(2, '0');
const toYMD = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayYMD = () => toYMD(new Date());
const addDays = (ymd, days) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return toYMD(new Date(y, m - 1, d + days));
};
const showDay = (ymd) => (/^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd.split('-').reverse().join('/') : formatDate(ymd));

// "+91 98765 43210" or "09876543210" -> "9876543210"
const cleanPhone = (p) => String(p || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
const isMobile = (p) => /^[6-9]\d{9}$/.test(p);
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const isAdmitted = (l) => l.leadType === 'Sale' || String(l.status || '').toLowerCase() === 'converted';

const freshDraft = () => {
  const today = todayYMD();
  return {
    source: '', sourceDetail: '',
    name: '', contact: '', alternateContact: '', email: '', area: '',
    course: '', leadType: '', counsellor: lastCounsellor(),
    date: today, followUpDate: addDays(today, 2), remarks: '',
  };
};

const fromLead = (lead) => ({
  ...freshDraft(),
  source: lead.source || '',
  sourceDetail: lead.sourceDetail || '',
  name: lead.name || '',
  contact: lead.contact || '',
  alternateContact: lead.alternateContact || '',
  email: lead.email || '',
  area: lead.area || '',
  course: lead.course || '',
  leadType: lead.leadType || 'Cold',
  counsellor: normalizeCounsellor(lead.counsellor) || DEFAULT_COUNSELLOR,
  date: lead.date || todayYMD(),
  followUpDate: lead.followUpDate || '',
  remarks: lead.remarks || '',
});

// A half-filled new lead is kept while the counsellor switches tabs (same browser tab, same day)
const readDraft = () => {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    if (!d || d.day !== todayYMD() || !d.form) return null;
    const base = freshDraft();
    const form = Object.fromEntries(
      Object.keys(base).map((k) => [k, typeof d.form[k] === 'string' ? d.form[k] : base[k]])
    );
    return { form, step: d.step === 2 && form.source ? 2 : 1 };
  } catch {
    return null; // unreadable draft: start fresh
  }
};
const writeDraft = (form, step) => {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ day: todayYMD(), form, step }));
  } catch {
    // storage blocked or full: the form still works, it just won't survive a tab switch
  }
};
const clearDraft = () => {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // storage blocked: nothing to clear
  }
};

const validate = (f) => {
  const missing = [];
  const notes = [];
  const fields = [];
  if (!f.name.trim()) { missing.push('name'); fields.push('name'); }
  if (!isMobile(cleanPhone(f.contact))) { missing.push('a valid 10-digit mobile number'); fields.push('contact'); }
  if (!splitCourses(f.course).length) { missing.push('at least one course'); fields.push('course'); }
  if (!f.leadType) { missing.push('lead type (Hot, Warm or Cold)'); fields.push('leadType'); }
  if (f.email.trim() && !isEmail(f.email.trim())) { notes.push('Check the email address.'); fields.push('email'); }
  if (f.date && f.date > todayYMD()) { notes.push("Enquiry date can't be in the future."); fields.push('date'); }
  if (f.date && f.followUpDate && f.followUpDate < f.date) {
    notes.push("Next follow-up can't be before the enquiry date.");
    fields.push('followUpDate');
  }
  return {
    message: [missing.length ? `Please add ${missing.join(', ')}.` : '', ...notes].filter(Boolean).join(' '),
    fields,
  };
};

// What the Admission Form needs when "Enroll now" is clicked
const enrollPayload = (l) => ({
  name: l.name,
  phone: l.contact,
  alternatePhone: l.alternateContact,
  email: l.email,
  area: l.area,
  course: l.course,
  source: l.source,
  sourceDetail: l.sourceDetail,
});

const labelCls = 'block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5';
const inputCls = (invalid = false, pad = 'px-4') =>
  `w-full ${pad} py-2.5 border rounded-xl text-xs font-semibold text-slate-700 placeholder-slate-400 focus:outline-none focus:border-[#E31C1C] focus:ring-1 focus:ring-[#E31C1C]/20 transition-all ${
    invalid ? 'bg-rose-50/60 border-[#E31C1C]' : 'bg-[#FAFAF9] border-[#E3E1DC]'
  }`;
const primaryBtn = 'inline-flex items-center justify-center gap-2 bg-[#E31C1C] hover:bg-[#c01919] text-white text-xs font-black px-6 py-2.5 rounded-xl transition-colors shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const ghostBtn = 'inline-flex items-center justify-center gap-2 bg-white border border-[#E3E1DC] text-xs font-black text-slate-700 px-5 py-2.5 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer';
const stickyBar = 'sticky bottom-0 z-10 mt-5 bg-white border-t border-[#E3E1DC] py-3 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3';

function Field({ id, label, required = false, optional = false, className = '', children }) {
  return (
    <div className={className}>
      <label htmlFor={id} className={labelCls}>
        {label}
        {required && <span className="text-[#E31C1C]"> *</span>}
        {optional && <span className="ml-1 normal-case tracking-normal font-semibold text-slate-400">(optional)</span>}
      </label>
      {children}
    </div>
  );
}

function StepPills({ step }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 mb-4">
      {['Reference source', 'Lead details'].map((label, i) => {
        const n = i + 1;
        const state = step === n ? 'on' : step > n ? 'done' : 'todo';
        return (
          <li
            key={label}
            aria-current={state === 'on' ? 'step' : undefined}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-[11px] font-black uppercase tracking-wider ${
              state === 'on'
                ? 'bg-slate-800 border-slate-800 text-white'
                : state === 'done'
                  ? 'bg-white border-emerald-300 text-emerald-700'
                  : 'bg-white border-[#E8E6E1] text-slate-400'
            }`}
          >
            {n} · {label}
            {state === 'done' && (
              <>
                <Check size={12} strokeWidth={3} aria-hidden="true" />
                <span className="sr-only">(done)</span>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// Real logo where the source has one, otherwise an icon in the source's colour
function SourceMark({ source, className }) {
  if (source.Logo) return <source.Logo className={className} />;
  const Icon = source.Icon;
  return <Icon className={className} style={{ color: source.accent }} strokeWidth={2.25} aria-hidden="true" />;
}

// One box of the step 1 bento grid
function SourceTile({ source, selected, onPick, tileRef }) {
  const { label, hint, span = '', hero = false, dark = false, surface = '', style, watermark = false } = source;
  const Icon = source.Icon;
  return (
    <button
      ref={tileRef}
      type="button"
      aria-pressed={selected}
      onClick={onPick}
      className={`group block rounded-2xl text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 ${span}`}
    >
      {/* Only this inner box lifts on hover (smoothly); the button stays put, so the hover never flickers at the edge */}
      <span
        style={style}
        className={`relative h-full overflow-hidden rounded-2xl flex flex-col justify-between gap-1.5 lg:gap-2 p-3 lg:p-4 transition-[translate,box-shadow] duration-300 ease-out group-hover:-translate-y-1 group-hover:shadow-lg motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 ${surface} ${
          selected ? 'ring-[3px] ring-[#E31C1C] ring-offset-2 shadow-lg' : 'shadow-sm'
        }`}
      >
        {hero && (
          <span aria-hidden="true" className="pointer-events-none absolute -right-6 -bottom-10 w-40 h-40 lg:-right-10 lg:-bottom-14 lg:w-64 lg:h-64 opacity-[0.12]">
            <SourceMark source={source} className="w-full h-full" />
          </span>
        )}
        {watermark && Icon && (
          <Icon
            aria-hidden="true"
            strokeWidth={1.5}
            className="pointer-events-none absolute -right-5 top-1/2 -translate-y-1/2 w-28 h-28 lg:w-32 lg:h-32 text-white/15"
          />
        )}

        <span className={`relative flex items-center justify-center rounded-xl bg-white shadow-sm shrink-0 ${hero ? 'w-10 h-10 p-2 lg:w-14 lg:h-14 lg:p-3' : 'w-8 h-8 p-1.5 lg:w-9 lg:h-9 lg:p-2'}`}>
          <SourceMark source={source} className="w-full h-full" />
        </span>

        <span className="relative min-w-0">
          <span className={`block font-black leading-tight ${hero ? 'text-lg lg:text-3xl' : 'text-sm lg:text-[15px]'} ${dark ? 'text-white' : 'text-slate-900'}`}>
            {label}
          </span>
          <span className={`block mt-0.5 font-semibold leading-snug text-balance ${hero ? 'text-xs lg:text-sm' : 'text-[11px] lg:text-xs'} ${dark ? 'text-white/85' : 'text-slate-600'}`}>
            {hint}
          </span>
        </span>

        {selected && (
          <span aria-hidden="true" className="absolute top-3 right-3 w-6 h-6 rounded-full bg-white text-[#E31C1C] shadow-md flex items-center justify-center">
            <Check size={14} strokeWidth={3} />
          </span>
        )}
      </span>
    </button>
  );
}

// Tick one or more courses from the institute's list, or type a course that isn't listed and add it.
// The picked courses are kept as one string ("Digital Marketing, Video Editing"), which is how the lead stores them.
function CourseMultiSelect({ id, value, onChange, invalid }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const listId = `${id}-options`;

  const selected = splitCourses(value);
  const isPicked = (c) => selected.some((s) => s.toLowerCase() === c.toLowerCase());

  const q = query.trim().toLowerCase();
  // "tal" should offer Tally before Digi-tal Marketing: name starts with it, then a word does, then anywhere
  const rank = (c) => {
    const lc = c.toLowerCase();
    if (lc.startsWith(q)) return 0;
    return lc.split(/[^a-z0-9+#]+/).some((w) => w.startsWith(q)) ? 1 : 2;
  };
  // Courses typed in by hand earlier stay in the list so they can be unticked
  const all = [...COURSES, ...selected.filter((c) => !COURSES.some((k) => k.toLowerCase() === c.toLowerCase()))];
  const matches = !q ? all : all.filter((c) => c.toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b));
  const canAddTyped = Boolean(q) && !all.some((c) => c.toLowerCase() === q);
  // Rows of the list: an "Add …" row first when the typed course isn't listed, then the courses
  const rows = [...(canAddTyped ? [{ add: true, label: query.trim() }] : []), ...matches.map((c) => ({ label: c }))];

  // Keep the highlighted row visible inside the list (without scrolling the page)
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector(`[data-row="${active}"]`);
    if (!open || !item) return;
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
    }
  }, [active, open]);

  const toggle = (course) => {
    const next = isPicked(course)
      ? selected.filter((s) => s.toLowerCase() !== course.toLowerCase())
      : [...selected, course];
    onChange(joinCourses(next));
  };

  const pickRow = (row) => {
    if (!row) return;
    toggle(row.label);
    if (row.add || q) {
      setQuery(''); // after a search, clear it so the full list is back for the next pick
      setActive(-1);
    }
    inputRef.current?.focus();
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, rows.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault(); // tick the course instead of submitting the form
      pickRow(rows[active >= 0 ? active : 0]);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'Backspace' && !query && selected.length) {
      onChange(joinCourses(selected.slice(0, -1)));
    }
  };

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      {/* The box: picked courses as chips, then the search input */}
      <div
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            e.preventDefault();
            inputRef.current?.focus();
            setOpen(true);
          }
        }}
        className={`flex flex-wrap items-center gap-1.5 min-h-[42px] pl-8 pr-9 py-1.5 border rounded-xl cursor-text transition-all focus-within:border-[#E31C1C] focus-within:ring-1 focus-within:ring-[#E31C1C]/20 relative ${
          invalid ? 'bg-rose-50/60 border-[#E31C1C]' : 'bg-[#FAFAF9] border-[#E3E1DC]'
        }`}
      >
        <BookOpen size={13} aria-hidden="true" className="absolute left-3 top-[14px] text-slate-400 pointer-events-none" />
        {selected.map((c) => (
          <span key={c} className="inline-flex items-center gap-1 max-w-full bg-white border border-rose-200 text-[#E31C1C] text-[11px] font-black rounded-lg pl-2.5 pr-1 py-1">
            <span className="truncate">{c}</span>
            <button
              type="button"
              onClick={() => toggle(c)}
              aria-label={`Remove ${c}`}
              className="w-4 h-4 rounded flex items-center justify-center hover:bg-rose-100 cursor-pointer"
            >
              <X size={11} strokeWidth={3} />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          placeholder={selected.length ? 'Add another course…' : 'Select one or more courses'}
          className="flex-1 min-w-[140px] bg-transparent py-1 text-xs font-semibold text-slate-700 placeholder-slate-400 focus:outline-none"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(e.target.value.trim() ? 0 : -1);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`absolute right-3 top-[13px] text-slate-400 pointer-events-none transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-[#E3E1DC] rounded-xl shadow-lg z-20 overflow-hidden">
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-multiselectable="true"
            aria-label="Courses"
            className="max-h-60 overflow-y-auto py-1 relative"
          >
            {rows.length === 0 && (
              <li className="px-4 py-3 text-xs font-semibold text-slate-400">No course found</li>
            )}
            {rows.map((row, i) => {
              const on = !row.add && isPicked(row.label);
              return (
                <li
                  key={row.add ? '__add' : row.label}
                  id={`${listId}-${i}`}
                  data-row={i}
                  role="option"
                  aria-selected={on}
                  onMouseDown={(e) => e.preventDefault()} // keep focus in the input so the click lands
                  onClick={() => pickRow(row)}
                  className={`flex items-center gap-3 px-4 py-2.5 text-xs font-semibold cursor-pointer transition-colors ${
                    i === active ? 'bg-rose-50' : 'hover:bg-rose-50'
                  } ${on ? 'text-[#E31C1C]' : 'text-slate-700'}`}
                >
                  {row.add ? (
                    <>
                      <span aria-hidden="true" className="w-4 h-4 rounded-[5px] border-2 border-dashed border-slate-300 flex items-center justify-center shrink-0">
                        <Plus size={10} strokeWidth={3} className="text-slate-500" />
                      </span>
                      <span>Add “<b className="font-black">{row.label}</b>” as a new course</span>
                    </>
                  ) : (
                    <>
                      <span
                        aria-hidden="true"
                        className={`w-4 h-4 rounded-[5px] border-2 flex items-center justify-center shrink-0 transition-colors ${
                          on ? 'bg-[#E31C1C] border-[#E31C1C]' : 'bg-white border-slate-300'
                        }`}
                      >
                        {on && <Check size={11} strokeWidth={3.5} className="text-white" />}
                      </span>
                      <span className={on ? 'font-black' : ''}>{row.label}</span>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex items-center justify-between gap-2 border-t border-[#EBEAE6] bg-[#FAF9F6] px-4 py-2">
            <span className="text-[11px] font-bold text-slate-500">
              {selected.length ? `${selected.length} course${selected.length > 1 ? 's' : ''} selected` : 'Tick all the courses they asked about'}
            </span>
            <span className="flex items-center gap-1">
              {selected.length > 0 && (
                <button
                  type="button"
                  onClick={() => { onChange(''); inputRef.current?.focus(); }}
                  className="text-[11px] font-black text-slate-500 hover:text-slate-800 px-2 py-1 rounded-lg cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => { setOpen(false); setQuery(''); }}
                className="text-[11px] font-black text-white bg-slate-800 hover:bg-slate-900 px-3 py-1 rounded-lg cursor-pointer"
              >
                Done
              </button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// A titled group of fields inside the step 2 card, so the form reads as three short parts
function FormSection({ n, title, hint, children }) {
  return (
    <section className="pt-5 first:pt-0 border-t first:border-t-0 border-[#EFEDE8]">
      <div className="flex items-baseline gap-2.5 mb-3.5">
        <span aria-hidden="true" className="w-5 h-5 shrink-0 rounded-full bg-slate-800 text-white text-[10px] font-black flex items-center justify-center translate-y-[-1px]">
          {n}
        </span>
        <div>
          <h3 className="text-sm font-black text-slate-800">{title}</h3>
          {hint && <p className="text-[11px] font-semibold text-slate-500 mt-0.5">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export default function OfflineLeadForm({ onSubmit, editingLead, onCancel, existingLeads = [], onViewAll, onEnroll }) {
  const isEdit = Boolean(editingLead);
  const editingId = editingLead ? (editingLead._id || editingLead.id) : null;

  const [form, setForm] = useState(() => (isEdit ? fromLead(editingLead) : readDraft()?.form || freshDraft()));
  // Step 2 ("Lead details") is its own history entry (?step=2), so Back returns to step 1 first
  const { params: urlParams, push: pushUrl, replace: replaceUrl, back: backUrl } = useUrlState();
  const step = isEdit ? 2 : urlParams.get('step') === '2' && form.source ? 2 : 1;
  const setStep = (n) => (n === 2 ? pushUrl({ step: '2' }) : backUrl({ step: null }));
  // A half-filled draft left on step 2 reopens there
  useEffect(() => {
    if (!isEdit && readDraft()?.step === 2 && urlParams.get('step') !== '2') replaceUrl({ step: '2' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [saved, setSaved] = useState(null); // just-created lead -> "Lead saved" screen
  const [attempted, setAttempted] = useState(false); // show field errors after the first Save
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const rootRef = useRef(null);
  const nameRef = useRef(null);
  const tileRef = useRef(null); // selected tile, else the first one
  const barRef = useRef(null); // step 1 Continue bar
  const afterSaveRef = useRef(null);
  const focusNext = useRef(null); // ref to focus once the next screen has rendered

  useEffect(() => {
    if (!isEdit && !saved) writeDraft(form, step);
  }, [form, step, isEdit, saved]);

  // New screen: bring its top into view and put focus where the counsellor continues
  useEffect(() => {
    const root = rootRef.current;
    if (root && root.getBoundingClientRect().top < 0) root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const target = focusNext.current;
    focusNext.current = null;
    target?.current?.focus({ preventScroll: true });
  }, [step, saved]);

  const phoneDigits = cleanPhone(form.contact);
  const courseKey = joinCourses(splitCourses(form.course));
  // Same number already on file: the lead with the same course first (the server refuses that pair), then newest
  const duplicates = useMemo(() => {
    if (phoneDigits.length !== 10 || !Array.isArray(existingLeads)) return [];
    const sameCourse = (l) => (courseKey && joinCourses(splitCourses(l.course)) === courseKey ? 1 : 0);
    return existingLeads
      .filter((l) => l && (l._id || l.id) !== editingId && cleanPhone(l.phone) === phoneDigits)
      .sort((a, b) => (sameCourse(b) - sameCourse(a))
        || (new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0)));
  }, [existingLeads, phoneDigits, editingId, courseKey]);

  const sourceMeta = LEAD_SOURCES.find((s) => s.value === form.source);
  const detail = SOURCE_DETAIL[form.source];
  const typeOptions = isEdit ? [...LEAD_TYPES, SALE_TYPE] : LEAD_TYPES;
  const check = attempted ? validate(form) : { message: '', fields: [] };
  const bad = (field) => check.fields.includes(field);
  const counsellorOptions = [...new Set([form.counsellor, ...COUNSELLORS].filter(Boolean))];

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setServerError('');
  };

  const setPhone = (raw) => {
    let digits = String(raw).replace(/\D/g, '');
    if (digits.length > 10) digits = cleanPhone(digits); // pasted with +91 or a leading 0
    set('contact', digits.slice(0, 10));
  };

  const pickSource = (value) => {
    setForm((f) => (f.source === value ? f : { ...f, source: value, sourceDetail: '' }));
    setServerError('');
    // `sticky` can't pin the bar here (the app's body has overflow-x: hidden), so on phones,
    // where the boxes fill the screen, scroll the Continue bar (and any follow-up question above it) into view
    requestAnimationFrame(() => {
      const bar = barRef.current;
      if (bar && bar.getBoundingClientRect().bottom > window.innerHeight) {
        bar.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  };

  const goToDetails = (e) => {
    e.preventDefault();
    if (!form.source) return;
    focusNext.current = nameRef;
    setStep(2);
  };

  const backToSource = () => {
    focusNext.current = tileRef;
    setStep(1);
  };

  const clearForm = () => {
    clearDraft();
    setForm(freshDraft());
    setAttempted(false);
    setServerError('');
    focusNext.current = tileRef;
    setStep(1);
  };

  const addAnother = () => {
    focusNext.current = tileRef;
    setSaved(null);
  };

  const focusField = (field) => {
    const el = field === 'leadType'
      ? rootRef.current?.querySelector('input[name="leadType"]')
      : document.getElementById(`lead-${field}`);
    el?.focus();
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setAttempted(true);
    const result = validate(form);
    if (result.message) {
      focusField(result.fields[0]);
      return;
    }

    const data = {
      name: form.name.trim(),
      contact: cleanPhone(form.contact),
      alternateContact: form.alternateContact.replace(/\D/g, ''),
      email: form.email.trim(),
      area: form.area.trim(),
      source: form.source,
      sourceDetail: SOURCE_DETAIL[form.source] ? form.sourceDetail.trim() : '',
      course: joinCourses(splitCourses(form.course)),
      leadType: form.leadType,
      counsellor: form.counsellor || DEFAULT_COUNSELLOR,
      date: form.date || todayYMD(),
      followUpDate: form.followUpDate || '',
      remarks: form.remarks.trim(),
    };

    setSubmitting(true);
    setServerError('');
    try {
      const created = await onSubmit(data);
      rememberCounsellor(data.counsellor);
      if (isEdit) return; // the parent goes back to the saved leads list
      clearDraft();
      setSaved({ ...data, id: created?._id || created?.id });
      setForm(freshDraft());
      setStep(1);
      setAttempted(false);
      focusNext.current = afterSaveRef;
    } catch (err) {
      setServerError(err?.response?.data?.message || 'Could not save the lead. Check the connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  /* ---------- Lead saved ---------- */
  if (saved) {
    const src = LEAD_SOURCES.find((s) => s.value === saved.source);
    const summary = [
      `${saved.leadType} lead`,
      saved.course,
      `via ${src ? src.label : saved.source}${saved.sourceDetail ? ` (${saved.sourceDetail})` : ''}`,
      saved.followUpDate ? `follow up ${showDay(saved.followUpDate)}` : '',
      saved.counsellor ? `counsellor ${saved.counsellor}` : '',
    ].filter(Boolean).join(' · ');

    return (
      <div ref={rootRef} className="max-w-4xl mx-auto">
        <div className="bg-white border border-[#E8E6E1] rounded-2xl shadow-sm px-5 py-10 sm:py-12 text-center">
          <div role="status">
            <span className="inline-block border-[3px] border-[#E31C1C] text-[#E31C1C] text-xs font-black uppercase tracking-[0.2em] px-4 py-1.5 rounded-lg -rotate-3 mb-5">
              Lead saved
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight break-words">{saved.name}</h2>
            <p className="text-sm font-semibold text-slate-500 mt-2">{summary}</p>
            <p className="text-xs font-bold text-slate-400 mt-1">{saved.contact}</p>
          </div>
          <div className="mt-7 flex flex-col sm:flex-row sm:justify-center gap-2.5">
            <button ref={afterSaveRef} type="button" onClick={addAnother} className={primaryBtn}>
              <UserPlus size={14} /> Add another lead
            </button>
            {onViewAll && (
              <button type="button" onClick={onViewAll} className={ghostBtn}>
                <List size={14} /> View all leads
              </button>
            )}
            {onEnroll && (
              <button type="button" onClick={() => onEnroll(enrollPayload(saved))} className={ghostBtn}>
                <GraduationCap size={14} /> Enroll now
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Step 1: reference source ---------- */
  if (step === 1) {
    return (
      <form ref={rootRef} onSubmit={goToDetails} noValidate className="max-w-4xl mx-auto">
        <StepPills step={1} />
        <h2 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight">How did this student hear about us?</h2>
        <p className="text-xs sm:text-sm font-semibold text-slate-500 mt-1.5 mb-5">
          Select the reference first, then fill in their details.
        </p>

        <div
          role="group"
          aria-label="Reference source"
          className="grid grid-cols-2 lg:grid-cols-5 auto-rows-[112px] lg:auto-rows-[132px] gap-2.5 lg:gap-3"
        >
          {LEAD_SOURCES.map((s, i) => {
            const on = form.source === s.value;
            return (
              <SourceTile
                key={s.value}
                source={s}
                selected={on}
                onPick={() => pickSource(s.value)}
                tileRef={on || (!sourceMeta && i === 0) ? tileRef : undefined}
              />
            );
          })}
        </div>

        {form.source && !sourceMeta && (
          <p className="mt-3 text-[11px] font-semibold text-slate-500">
            Saved earlier as “{form.source}”. Pick a tile to change it, or continue to keep it.
          </p>
        )}

        {detail && (
          <div className="mt-4 bg-white border border-[#E8E6E1] rounded-2xl p-4 sm:p-5 shadow-sm">
            <Field id="lead-sourceDetail" label={detail.label}>
              {detail.options ? (
                <select
                  id="lead-sourceDetail"
                  className={inputCls()}
                  value={form.sourceDetail}
                  onChange={(e) => set('sourceDetail', e.target.value)}
                >
                  <option value="">Select</option>
                  {detail.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input
                  id="lead-sourceDetail"
                  className={inputCls()}
                  value={form.sourceDetail}
                  placeholder={detail.placeholder}
                  autoComplete="off"
                  onChange={(e) => set('sourceDetail', e.target.value)}
                />
              )}
            </Field>
          </div>
        )}

        <div ref={barRef} className={stickyBar}>
          {isEdit && onCancel ? (
            <button type="button" onClick={onCancel} className={ghostBtn}>Cancel</button>
          ) : (
            <p className="text-[11px] font-bold text-slate-400 text-center sm:text-left">
              {sourceMeta
                ? <>Reference: <span className="text-slate-700">{sourceMeta.label}</span></>
                : 'Pick where the student heard about us'}
            </p>
          )}
          <button type="submit" disabled={!form.source} className={primaryBtn}>
            Continue to details <ArrowRight size={14} />
          </button>
        </div>
      </form>
    );
  }

  /* ---------- Step 2: lead details ---------- */
  const dupe = duplicates[0];
  const dupeBlocksSave = Boolean(!isEdit && dupe && courseKey && joinCourses(splitCourses(dupe.course)) === courseKey);

  return (
    <form ref={rootRef} onSubmit={handleSave} noValidate className="max-w-4xl mx-auto">
      <StepPills step={2} />
      <h2 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight">{isEdit ? 'Edit lead' : 'Lead details'}</h2>
      <p className="text-xs sm:text-sm font-semibold text-slate-500 mt-1.5 mb-5">
        Fields marked <span className="text-[#E31C1C]">*</span> are required.
      </p>

      <div className="bg-white border border-[#E8E6E1] rounded-2xl p-4 sm:p-6 shadow-sm space-y-5">
        {/* Reference picked in step 1 */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF9F6] border border-[#EBEAE6] rounded-xl px-3.5 py-2.5">
          <p className="flex items-center gap-2 min-w-0 text-xs font-semibold text-slate-600">
            <span aria-hidden="true" className="w-5 h-5 shrink-0 flex items-center justify-center">
              {sourceMeta
                ? <SourceMark source={sourceMeta} className="w-full h-full" />
                : <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />}
            </span>
            <span className="min-w-0 break-words">
              Reference: <b className="font-black text-slate-800">{sourceMeta?.label || form.source || 'Not set'}</b>
              {detail && form.sourceDetail ? ` · ${form.sourceDetail}` : ''}
            </span>
          </p>
          <button
            type="button"
            onClick={backToSource}
            className="text-[11px] font-black text-[#E31C1C] hover:underline cursor-pointer px-2 py-1 rounded-lg"
          >
            Change
          </button>
        </div>

        <FormSection n={1} title="Student details" hint="Who enquired and how to reach them.">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4">
            <Field id="lead-name" label="Full name" required>
              <input
                id="lead-name"
                ref={nameRef}
                className={inputCls(bad('name'))}
                aria-invalid={bad('name') || undefined}
                placeholder="Student's full name"
                autoComplete="off"
                autoCapitalize="words"
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
              />
            </Field>
            <Field id="lead-contact" label="Mobile number" required>
              <div className="relative">
                <Phone size={13} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  id="lead-contact"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  className={inputCls(bad('contact'), 'pl-8 pr-4')}
                  aria-invalid={bad('contact') || undefined}
                  aria-describedby={dupe ? 'lead-dupe' : undefined}
                  placeholder="10-digit mobile"
                  value={form.contact}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </Field>
            {dupe && (
              <div
                id="lead-dupe"
                role="status"
                className="sm:col-span-2 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800"
              >
                <TriangleAlert size={14} aria-hidden="true" className="shrink-0 mt-px" />
                <p>
                  This number is already registered: <b className="font-black">{dupe.name}</b>, enquired{' '}
                  {formatDate(dupe.date || dupe.createdAt)}
                  {dupe.course ? ` for ${dupe.course}` : ''} ({isAdmitted(dupe) ? 'admission done' : 'open lead'}).
                  {dupeBlocksSave && ' A second lead for the same course can’t be saved, so update that lead from Saved Leads instead.'}
                  {duplicates.length > 1 && ` ${duplicates.length - 1} more lead${duplicates.length > 2 ? 's' : ''} with this number.`}
                </p>
              </div>
            )}
            <Field id="lead-alternateContact" label="Alternate number" optional>
              <div className="relative">
                <Phone size={13} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  id="lead-alternateContact"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  className={inputCls(false, 'pl-8 pr-4')}
                  placeholder="10-digit mobile"
                  value={form.alternateContact}
                  onChange={(e) => set('alternateContact', e.target.value.replace(/\D/g, '').slice(0, 10))}
                />
              </div>
            </Field>
            <Field id="lead-email" label="Email" optional>
              <div className="relative">
                <Mail size={13} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  id="lead-email"
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  className={inputCls(bad('email'), 'pl-8 pr-4')}
                  aria-invalid={bad('email') || undefined}
                  placeholder="student@example.com"
                  value={form.email}
                  onChange={(e) => set('email', e.target.value)}
                />
              </div>
            </Field>
            <Field id="lead-area" label="Area / City" optional>
              <div className="relative">
                <MapPin size={13} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  id="lead-area"
                  autoComplete="off"
                  className={inputCls(false, 'pl-8 pr-4')}
                  placeholder="e.g. Malviya Nagar"
                  value={form.area}
                  onChange={(e) => set('area', e.target.value)}
                />
              </div>
            </Field>
          </div>
        </FormSection>

        <FormSection n={2} title="Course & interest" hint="Tick every course they asked about. One lead can have several.">
          <div className="space-y-4">
            <Field id="lead-course" label="Interested in" required>
              <CourseMultiSelect id="lead-course" value={form.course} invalid={bad('course')} onChange={(v) => set('course', v)} />
            </Field>
            <fieldset>
              <legend className={labelCls}>
                Type of lead <span className="text-[#E31C1C]">*</span>
              </legend>
              <div className={`grid grid-cols-1 gap-2.5 ${typeOptions.length > 3 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'}`}>
                {typeOptions.map((t) => {
                  const on = form.leadType === t.value;
                  return (
                    <label
                      key={t.value}
                      className={`relative flex items-start gap-3 rounded-xl border-2 px-3.5 py-3 cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#E31C1C]/30 ${
                        on ? t.on : bad('leadType') ? 'border-rose-300 bg-white' : 'border-[#E8E6E1] bg-white hover:border-slate-400'
                      }`}
                    >
                      <input
                        type="radio"
                        name="leadType"
                        value={t.value}
                        checked={on}
                        onChange={() => set('leadType', t.value)}
                        className="sr-only"
                      />
                      <span aria-hidden="true" className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${t.dot}`} />
                      <span className="flex flex-col pr-5">
                        <span className="text-sm font-black text-slate-800">{t.value}</span>
                        <span className="text-[11px] font-semibold text-slate-500">{t.hint}</span>
                      </span>
                      {on && <Check size={14} strokeWidth={3} aria-hidden="true" className="absolute top-3 right-3 text-slate-700" />}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
        </FormSection>

        <FormSection n={3} title="Follow-up" hint="When they came in, when to call next, and who handles them.">
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="lead-date" label="Enquiry date">
                <div className={bad('date') ? 'rounded-xl ring-2 ring-[#E31C1C]/40' : undefined}>
                  <DatePicker id="lead-date" value={form.date} onChange={(v) => set('date', v)} aria-invalid={bad('date') || undefined} />
                </div>
              </Field>
              <Field id="lead-followUpDate" label="Next follow-up">
                <div className={bad('followUpDate') ? 'rounded-xl ring-2 ring-[#E31C1C]/40' : undefined}>
                  <DatePicker
                    id="lead-followUpDate"
                    value={form.followUpDate}
                    onChange={(v) => set('followUpDate', v)}
                    aria-invalid={bad('followUpDate') || undefined}
                  />
                </div>
              </Field>
            </div>
            <fieldset>
              <legend className={labelCls}>Assigned counsellor</legend>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Assigned counsellor">
                {counsellorOptions.map((c) => {
                  const on = form.counsellor === c;
                  return (
                    <label
                      key={c}
                      className={`inline-flex items-center gap-2 rounded-xl border-2 pl-1.5 pr-3.5 py-1.5 cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#E31C1C]/30 ${
                        on ? 'border-[#E31C1C] bg-[#FFF0F0]' : 'border-[#E8E6E1] bg-white hover:border-slate-400'
                      }`}
                    >
                      <input
                        type="radio"
                        name="lead-counsellor"
                        value={c}
                        checked={on}
                        onChange={() => set('counsellor', c)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                          on ? 'bg-[#E31C1C] text-white' : 'bg-[#F4F2EE] text-slate-600'
                        }`}
                      >
                        {initials(c)}
                      </span>
                      <span className={`text-sm font-black ${on ? 'text-[#E31C1C]' : 'text-slate-700'}`}>{c}</span>
                      {on && <Check size={14} strokeWidth={3} aria-hidden="true" className="text-[#E31C1C]" />}
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <Field id="lead-remarks" label="Remarks / notes">
              <textarea
                id="lead-remarks"
                rows={3}
                className={`${inputCls()} resize-y`}
                placeholder="Budget, preferred timing, questions asked…"
                value={form.remarks}
                onChange={(e) => set('remarks', e.target.value)}
              />
            </Field>
          </div>
        </FormSection>
      </div>

      {(check.message || serverError) && (
        <p role="alert" className="mt-4 flex items-start gap-2 text-xs font-bold text-[#E31C1C]">
          <TriangleAlert size={14} aria-hidden="true" className="shrink-0 mt-px" />
          {check.message || serverError}
        </p>
      )}

      <div className={stickyBar}>
        <div className="flex items-center justify-center sm:justify-start gap-2">
          {isEdit ? (
            onCancel && <button type="button" onClick={onCancel} className={ghostBtn}>Cancel</button>
          ) : (
            <>
              <button type="button" onClick={backToSource} className={ghostBtn}>
                <ArrowLeft size={14} /> Back
              </button>
              <button
                type="button"
                onClick={clearForm}
                className="inline-flex items-center gap-1.5 text-xs font-black text-slate-500 hover:text-slate-800 px-3 py-2.5 rounded-xl cursor-pointer"
              >
                <RotateCcw size={13} /> Clear form
              </button>
            </>
          )}
        </div>
        <button type="submit" disabled={submitting} className={primaryBtn}>
          <Save size={14} /> {submitting ? 'Saving…' : isEdit ? 'Save changes' : 'Save lead'}
        </button>
      </div>
    </form>
  );
}
