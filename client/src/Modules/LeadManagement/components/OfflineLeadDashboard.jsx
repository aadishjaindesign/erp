import React, { useMemo, useState } from 'react';
import { Flame, ArrowRight, Info, CalendarClock } from 'lucide-react';
import {
  computeStats,
  fmtDate,
  getLeadDay,
  getPrevRange,
  getRangeLabel,
  getSourceMeta,
  isEnrolledLead,
  monthLabel,
  monthShort,
  splitCourses,
  pct,
  prevMonthKey,
  toDayISO,
  todayISO,
} from '../utils/leadDeskUtils';

const TEMP_ITEMS = [
  { key: 'hot', label: 'Hot', color: '#E31C1C', pill: 'bg-red-100 text-red-700 border-red-200' },
  { key: 'warm', label: 'Warm', color: '#D97706', pill: 'bg-orange-100 text-orange-700 border-orange-200' },
  { key: 'cold', label: 'Cold', color: '#2563EB', pill: 'bg-blue-100 text-blue-700 border-blue-200' },
];

export default function OfflineLeadDashboard({
  allOfflineLeads = [],
  filteredLeads = [],
  month,
  from,
  to,
  onPickMonth,
  onOpenLead,
  onEnrollLead,
  onViewHotLeads,
}) {
  const today = todayISO();

  const stats = useMemo(() => computeStats(filteredLeads), [filteredLeads]);

  const prevRange = useMemo(() => getPrevRange(month, from, to), [month, from, to]);

  const prevStats = useMemo(() => {
    if (!prevRange) return null;
    const prevList = allOfflineLeads.filter((l) => {
      const d = getLeadDay(l);
      return d && d >= prevRange.from && d <= prevRange.to;
    });
    return computeStats(prevList);
  }, [allOfflineLeads, prevRange]);

  // 6-month conversion series. The window stays fixed on the last 6 months up
  // to the current month, so picking a month only highlights it instead of
  // shifting the chart. It only moves if the selected period falls outside it.
  const monthlySeries = useMemo(() => {
    const currentMonth = today.slice(0, 7);
    let windowStart = currentMonth;
    for (let i = 0; i < 5; i += 1) windowStart = prevMonthKey(windowStart);
    const selectedEnd = (to || today).slice(0, 7);
    const anchor =
      selectedEnd > currentMonth || selectedEnd < windowStart ? selectedEnd : currentMonth;
    const months = [];
    let k = anchor;
    for (let i = 0; i < 6; i += 1) {
      months.unshift(k);
      k = prevMonthKey(k);
    }
    return months.map((m) => {
      const list = allOfflineLeads.filter((l) => getLeadDay(l).startsWith(m));
      return { m, ...computeStats(list) };
    });
  }, [allOfflineLeads, to, today]);

  const maxMonthlyLeads = Math.max(1, ...monthlySeries.map((x) => x.n));

  // Source breakdown (case-insensitive grouping)
  const bySource = useMemo(() => {
    const map = {};
    filteredLeads.forEach((l) => {
      const meta = getSourceMeta(l.source);
      const key = meta.label.toLowerCase();
      if (!map[key]) {
        map[key] = { label: meta.label, color: meta.color, n: 0, en: 0 };
      }
      map[key].n += 1;
      if (isEnrolledLead(l)) map[key].en += 1;
    });
    return Object.values(map).sort((a, b) => b.n - a.n);
  }, [filteredLeads]);

  const maxSourceCount = Math.max(1, ...bySource.map((x) => x.n));

  // Top 6 courses
  const byCourse = useMemo(() => {
    const map = {};
    filteredLeads.forEach((l) => {
      // A lead interested in several courses counts once for each of them
      const courses = splitCourses(l.course);
      (courses.length ? courses : ['Unspecified']).forEach((c) => {
        if (!map[c]) map[c] = { course: c, n: 0, en: 0 };
        map[c].n += 1;
        if (isEnrolledLead(l)) map[c].en += 1;
      });
    });
    return Object.values(map).sort((a, b) => b.n - a.n).slice(0, 6);
  }, [filteredLeads]);

  const maxCourseCount = Math.max(1, ...byCourse.map((x) => x.n));

  // Open hot leads sorted by earliest follow-up first
  const hotOpenLeads = useMemo(() => {
    return filteredLeads
      .filter((l) => String(l.leadType || '').toLowerCase() === 'hot' && !isEnrolledLead(l))
      .sort((a, b) => {
        const fa = toDayISO(a.followUpDate) || '9999-12-31';
        const fb = toDayISO(b.followUpDate) || '9999-12-31';
        return fa.localeCompare(fb);
      });
  }, [filteredLeads]);

  const tempConversion = (key) => {
    const list = filteredLeads.filter((l) => String(l.leadType || 'Cold').toLowerCase() === key);
    return pct(list.filter(isEnrolledLead).length, list.length);
  };

  const renderDelta = (cur, prev, isPts = false, invertTone = false) => {
    if (!prevRange || prev === undefined) {
      return <span className="text-[11px] font-semibold opacity-60">&nbsp;</span>;
    }
    const d = cur - prev;
    const formatted = isPts ? `${d > 0 ? '+' : ''}${d.toFixed(1)} pts` : `${d > 0 ? '+' : ''}${Math.round(d)}`;
    const colorCls = invertTone
      ? 'opacity-90 font-bold'
      : d > 0
      ? 'text-emerald-600 font-extrabold'
      : d < 0
      ? 'text-[#E31C1C] font-extrabold'
      : 'text-slate-500 font-semibold';
    return (
      <span className="text-[11px]">
        <span className={colorCls}>{formatted}</span>{' '}
        <span className={invertTone ? 'opacity-80' : 'text-slate-500'}>vs {prevRange.label}</span>
      </span>
    );
  };

  const rangeTitle = getRangeLabel(month, from, to);

  // Open (not enrolled) leads split by temperature, now and in the previous period
  const openByTemp = (list) => {
    const open = list.filter((l) => !isEnrolledLead(l));
    const count = (t) => open.filter((l) => String(l.leadType || 'Cold').toLowerCase() === t).length;
    return { hot: count('hot'), warm: count('warm'), cold: count('cold'), total: open.length };
  };
  const openTemp = useMemo(() => openByTemp(filteredLeads), [filteredLeads]);
  const prevOpenTemp = useMemo(() => {
    if (!prevRange) return null;
    return openByTemp(
      allOfflineLeads.filter((l) => {
        const d = getLeadDay(l);
        return d && d >= prevRange.from && d <= prevRange.to;
      })
    );
  }, [allOfflineLeads, prevRange]);
  const openTempSum = openTemp.hot + openTemp.warm + openTemp.cold;

  const [breakdown, setBreakdown] = useState('source'); // 'source' | 'course'
  const breakdownRows =
    breakdown === 'source'
      ? bySource.map((x) => ({ key: x.label, label: x.label, color: x.color, n: x.n, en: x.en, max: maxSourceCount }))
      : byCourse.map((x) => ({ key: x.course, label: x.course, color: null, n: x.n, en: x.en, max: maxCourseCount }));

  const hotWithDate = hotOpenLeads.filter((l) => toDayISO(l.followUpDate)).length;
  const hotOverdue = hotOpenLeads.filter((l) => {
    const fu = toDayISO(l.followUpDate);
    return fu && fu < today;
  }).length;

  const cardCls = 'bg-white border border-[#E8E6E1] rounded-2xl shadow-xs';

  return (
    <div className="space-y-3">
      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_2fr] gap-3">
        <div className={`${cardCls} p-4`}>
          <div className="text-[11px] font-bold text-slate-500">Total leads</div>
          <div className="text-3xl font-black text-slate-900 mt-1 tabular-nums leading-none">{stats.n}</div>
          <div className="mt-2">{renderDelta(stats.n, prevStats?.n)}</div>
        </div>

        <div className={`${cardCls} p-4`}>
          <div className="text-[11px] font-bold text-slate-500">Enrolled</div>
          <div className="text-3xl font-black text-emerald-700 mt-1 tabular-nums leading-none">{stats.en}</div>
          <div className="mt-2">{renderDelta(stats.en, prevStats?.en)}</div>
        </div>

        <div className="bg-[#111827] text-white rounded-2xl shadow-sm p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-bold text-white/75 inline-flex items-center gap-1">
            Conversion rate
            <span
              title={`${rangeTitle}: leads whose enquiry date falls in this period and who have enrolled ÷ all leads with an enquiry date in this period.`}
              className="inline-flex cursor-help"
            >
              <Info size={11} aria-hidden="true" />
              <span className="sr-only">How conversion is calculated</span>
            </span>
          </div>
          <div className="text-3xl font-black mt-1 tabular-nums leading-none">{stats.conv.toFixed(1)}%</div>
          <div className="mt-2">{renderDelta(stats.conv, prevStats?.conv, true, true)}</div>
        </div>

        <div className={`${cardCls} p-4 col-span-2 lg:col-span-1`}>
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-bold text-slate-500">Open leads by temperature</div>
            <div className="text-[11px] font-bold text-slate-400 tabular-nums">{stats.open} open</div>
          </div>
          <div className="flex h-2 gap-0.5 rounded-full overflow-hidden bg-[#F4F2EE] mt-2.5">
            {openTempSum > 0 &&
              TEMP_ITEMS.filter((t) => openTemp[t.key] > 0).map((t) => (
                <span
                  key={t.key}
                  className="block h-full"
                  style={{ width: `${pct(openTemp[t.key], openTempSum)}%`, backgroundColor: t.color }}
                />
              ))}
          </div>
          <div className="grid grid-cols-3 gap-2 mt-2.5">
            {TEMP_ITEMS.map((t) => {
              const cur = openTemp[t.key];
              const prev = prevOpenTemp ? prevOpenTemp[t.key] : undefined;
              const d = prev === undefined ? null : cur - prev;
              return (
                <div key={t.key} className="min-w-0">
                  <div className="text-[10px] font-bold text-slate-500 inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: t.color }} />
                    {t.label}
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-xl font-black text-slate-900 tabular-nums leading-tight">{cur}</span>
                    {d !== null && d !== 0 && (
                      <span className={`text-[10px] font-extrabold tabular-nums ${d > 0 ? 'text-emerald-600' : 'text-[#E31C1C]'}`}>
                        {d > 0 ? '+' : ''}
                        {d}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-400 tabular-nums">
                    {tempConversion(t.key).toFixed(0)}% enrolled
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Month-wise conversion · Where leads come from · Hot leads */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3">
        {/* Month-wise conversion */}
        <section className={`${cardCls} p-4 md:col-span-2 xl:col-span-5 flex flex-col`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">Month-wise conversion</h3>
              <p className="text-[11px] font-semibold text-slate-500">Click a month to filter the dashboard</p>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-bold text-slate-500 shrink-0">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-slate-800 inline-block" /> Leads
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-[#E31C1C] inline-block" /> Enrolled
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-1 sm:gap-1.5 mt-3 flex-1">
            {monthlySeries.map((x) => {
              const selected = x.m === month;
              return (
                <button
                  key={x.m}
                  type="button"
                  onClick={() => onPickMonth(x.m)}
                  aria-pressed={selected}
                  aria-label={`${monthLabel(x.m)}: ${x.n} leads, ${x.en} enrolled, ${x.hot} hot`}
                  className={`flex flex-col items-center rounded-xl pt-2 pb-2 px-0.5 transition-colors cursor-pointer border ${
                    selected ? 'bg-[#FFF0F0] border-[#FCD4D4]' : 'bg-transparent border-transparent hover:bg-[#FAF9F6]'
                  }`}
                >
                  <span className="text-xs font-black text-slate-800 tabular-nums">
                    {x.n ? `${x.conv.toFixed(0)}%` : '–'}
                  </span>
                  <span className="flex items-end justify-center gap-0.5 sm:gap-1 h-28 xl:h-auto xl:min-h-28 xl:flex-1 w-full mt-1.5">
                    <span
                      className="w-2.5 sm:w-3.5 rounded-t-sm bg-slate-800 transition-all"
                      style={{ height: `${Math.max(2, (x.n / maxMonthlyLeads) * 100)}%` }}
                    />
                    <span
                      className="w-2.5 sm:w-3.5 rounded-t-sm bg-[#E31C1C] transition-all"
                      style={{ height: `${Math.max(2, (x.en / maxMonthlyLeads) * 100)}%` }}
                    />
                  </span>
                  <span className={`text-[11px] font-black mt-1.5 ${selected ? 'text-[#E31C1C]' : 'text-slate-800'}`}>
                    {monthShort(x.m)}
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-semibold text-slate-500 leading-snug tabular-nums text-center">
                    {x.n} leads
                    <br />
                    {x.en} enrolled
                    <br />
                    {x.hot} hot
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Where leads come from */}
        <section className={`${cardCls} p-4 xl:col-span-3 flex flex-col min-h-0`}>
          <h3 className="text-sm font-black text-slate-900">Where leads come from</h3>
          <p className="text-[11px] font-semibold text-slate-500">Leads · joined · conversion</p>

          <div className="grid grid-cols-2 gap-0.5 bg-[#F1F0EC] rounded-lg p-0.5 mt-3" role="tablist" aria-label="Group leads by">
            {[
              { key: 'source', label: 'By source' },
              { key: 'course', label: 'By course' },
            ].map((b) => (
              <button
                key={b.key}
                type="button"
                role="tab"
                aria-selected={breakdown === b.key}
                onClick={() => setBreakdown(b.key)}
                className={`py-1.5 rounded-md text-[11px] font-black cursor-pointer transition-colors ${
                  breakdown === b.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-3 overflow-y-auto max-h-60 xl:max-h-none xl:flex-1 pr-0.5">
            {breakdownRows.length === 0 ? (
              <p className="text-xs font-semibold text-slate-400 py-8 text-center">No leads in this period.</p>
            ) : (
              breakdownRows.map((x) => (
                <div key={x.key}>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 min-w-0">
                      {x.color && <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: x.color }} />}
                      <span className="truncate" title={x.label}>
                        {x.label}
                      </span>
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                      <b className="text-slate-900">{x.n}</b> · {x.en} joined · {pct(x.en, x.n).toFixed(0)}%
                    </span>
                  </div>
                  <span className="block h-1.5 bg-[#F4F2EE] rounded-full overflow-hidden mt-1">
                    <span className="block h-full bg-slate-800 rounded-full" style={{ width: `${(x.n / x.max) * 100}%` }} />
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Hot leads to follow up */}
        <section className={`${cardCls} p-4 xl:col-span-4 flex flex-col min-h-0`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <Flame size={14} className="text-[#E31C1C]" />
                Hot leads to follow up
              </h3>
              <p className="text-[11px] font-semibold text-slate-500">{hotOpenLeads.length} not enrolled yet</p>
            </div>
            {hotOpenLeads.length > 0 &&
              (hotOverdue > 0 ? (
                <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#FFF0F0] text-[#E31C1C] border border-[#FCD4D4]">
                  {hotOverdue} overdue
                </span>
              ) : hotWithDate === 0 ? (
                <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200">
                  None has a follow-up date
                </span>
              ) : null)}
          </div>

          <div className="mt-2 flex-1 divide-y divide-[#F0EEEA]">
            {hotOpenLeads.length === 0 ? (
              <p className="text-xs font-semibold text-slate-400 py-8 text-center">No open hot leads in this period.</p>
            ) : (
              hotOpenLeads.slice(0, 6).map((lead) => {
                const id = lead._id || lead.id;
                const fu = toDayISO(lead.followUpDate);
                const overdue = fu && fu < today;
                return (
                  <div key={id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate flex items-center gap-1.5">
                        <span className="truncate">{lead.name}</span>
                        {overdue && (
                          <span className="shrink-0 text-[9px] font-black text-[#E31C1C] uppercase tracking-wider">Overdue</span>
                        )}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500 truncate">
                        {lead.course || 'Not specified'} · {lead.phone}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenLead(lead)}
                        title={fu ? `Follow up ${fmtDate(fu)}` : 'No follow-up date yet: open to set one'}
                        aria-label={fu ? `Follow up ${fmtDate(fu)}` : 'Set a follow-up date'}
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                          overdue
                            ? 'border-[#FCD4D4] bg-[#FFF0F0] text-[#E31C1C]'
                            : fu
                            ? 'border-[#E8E6E1] bg-white text-slate-700 hover:border-slate-400'
                            : 'border-[#E8E6E1] bg-white text-slate-400 hover:border-slate-400 hover:text-slate-700'
                        }`}
                      >
                        <CalendarClock size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEnrollLead(lead)}
                        className="h-7 px-2.5 rounded-lg bg-[#E31C1C] hover:bg-[#c81616] text-white text-[11px] font-black cursor-pointer transition-colors"
                      >
                        Enroll
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenLead(lead)}
                        className="h-7 px-2.5 rounded-lg border border-[#E8E6E1] bg-white hover:border-slate-400 text-slate-700 text-[11px] font-black cursor-pointer transition-colors"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {hotOpenLeads.length > 0 && (
            <button
              type="button"
              onClick={onViewHotLeads}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-black text-[#E31C1C] hover:underline cursor-pointer bg-transparent border-0 p-0 self-start"
            >
              See all {hotOpenLeads.length} hot leads <ArrowRight size={12} />
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
