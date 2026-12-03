import React, { useMemo } from 'react';
import { UserPlus, Flame, ArrowRight, GraduationCap, Clock } from 'lucide-react';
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
  onNewLead,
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

  // 6-month conversion series ending at `to` (or today)
  const monthlySeries = useMemo(() => {
    const anchor = (to || today).slice(0, 7);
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

  return (
    <div className="space-y-5">
      {/* Summary Header Banner */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-[#FAF9F6] border border-[#E8E6E1] rounded-2xl p-5">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {rangeTitle}: {stats.conv.toFixed(1)}% of enquiries enrolled
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-slate-500">
            {stats.en} of {stats.n} leads joined a course · {stats.hot} hot leads · {stats.open} still open
          </p>
        </div>
        <button
          type="button"
          onClick={onNewLead}
          className="inline-flex items-center justify-center gap-2 bg-[#E31C1C] hover:bg-[#c81616] text-white text-xs font-black px-4 py-2.5 rounded-xl shadow-sm transition-colors cursor-pointer shrink-0"
        >
          <UserPlus size={15} />
          Add new lead
        </button>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-[#E8E6E1] rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total leads</div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tabular-nums">{stats.n}</div>
          <div className="mt-1">{renderDelta(stats.n, prevStats?.n)}</div>
        </div>

        <div className="bg-[#E31C1C] border border-[#E31C1C] text-white rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-white/85 uppercase tracking-wider">Hot leads</div>
          <div className="text-2xl sm:text-3xl font-black mt-1 tabular-nums">{stats.hot}</div>
          <div className="mt-1">{renderDelta(stats.hot, prevStats?.hot, false, true)}</div>
        </div>

        <div className="bg-white border border-[#E8E6E1] rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Warm leads</div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tabular-nums">{stats.warm}</div>
          <div className="mt-1">{renderDelta(stats.warm, prevStats?.warm)}</div>
        </div>

        <div className="bg-white border border-[#E8E6E1] rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Cold leads</div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tabular-nums">{stats.cold}</div>
          <div className="mt-1">{renderDelta(stats.cold, prevStats?.cold)}</div>
        </div>

        <div className="bg-white border border-[#E8E6E1] rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Enrolled (closed)</div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1 tabular-nums">{stats.en}</div>
          <div className="mt-1">{renderDelta(stats.en, prevStats?.en)}</div>
        </div>

        <div className="bg-[#0D0D0D] border border-[#0D0D0D] text-white rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-white/75 uppercase tracking-wider">Conversion rate</div>
          <div className="text-2xl sm:text-3xl font-black mt-1 tabular-nums">{stats.conv.toFixed(1)}%</div>
          <div className="mt-1">{renderDelta(stats.conv, prevStats?.conv, true, true)}</div>
        </div>
      </div>

      {/* Row 1: Month-wise Conversion & Reference Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Month-wise Conversion */}
        <section className="lg:col-span-7 bg-white border border-[#E8E6E1] rounded-2xl p-5 shadow-xs">
          <h3 className="text-base font-black text-slate-900">Month-wise conversion</h3>
          <p className="text-xs font-semibold text-slate-500 mt-0.5 mb-4">
            Tap a month to filter the whole dashboard to it
          </p>

          <div className="grid grid-cols-6 gap-1.5 sm:gap-2 items-end">
            {monthlySeries.map((x) => {
              const selected = x.m === month;
              return (
                <button
                  key={x.m}
                  type="button"
                  onClick={() => onPickMonth(x.m)}
                  aria-label={`${monthLabel(x.m)}: ${x.n} leads, ${x.en} enrolled`}
                  className={`flex flex-col items-center gap-1.5 rounded-xl py-2 px-1 transition-colors cursor-pointer border ${
                    selected
                      ? 'bg-[#FFF0F0] border-[#FCD4D4]'
                      : 'bg-transparent border-transparent hover:bg-[#FAF9F6]'
                  }`}
                >
                  <span className="text-xs font-black text-slate-800 tabular-nums">
                    {x.n ? `${x.conv.toFixed(0)}%` : '–'}
                  </span>
                  <span className="flex items-end justify-center gap-1 h-32 sm:h-40 w-full">
                    <span
                      className="w-3 sm:w-5 rounded-t bg-slate-800 transition-all"
                      style={{ height: `${Math.max(2, (x.n / maxMonthlyLeads) * 100)}%` }}
                    />
                    <span
                      className="w-3 sm:w-5 rounded-t bg-[#E31C1C] transition-all"
                      style={{ height: `${Math.max(2, (x.en / maxMonthlyLeads) * 100)}%` }}
                    />
                  </span>
                  <span className={`text-[11px] font-bold ${selected ? 'text-[#E31C1C]' : 'text-slate-500'}`}>
                    {monthShort(x.m)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-slate-500 mt-3 mb-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-800 inline-block" /> Leads
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#E31C1C] inline-block" /> Enrolled
            </span>
            <span>Top figure: conversion %</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E8E6E1] text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  <th className="text-left py-2 pr-2">Month</th>
                  <th className="text-right py-2 px-2">Leads</th>
                  <th className="text-right py-2 px-2">Hot</th>
                  <th className="text-right py-2 px-2">Enrolled</th>
                  <th className="text-right py-2 pl-2">Conversion</th>
                </tr>
              </thead>
              <tbody>
                {monthlySeries
                  .slice()
                  .reverse()
                  .map((x) => {
                    const selected = x.m === month;
                    return (
                      <tr
                        key={x.m}
                        onClick={() => onPickMonth(x.m)}
                        className={`border-b border-[#F0EEEA] last:border-b-0 cursor-pointer transition-colors ${
                          selected ? 'bg-[#FFF0F0]' : 'hover:bg-[#FAF9F6]'
                        }`}
                      >
                        <td className="py-2.5 pr-2 font-bold text-slate-800">{monthLabel(x.m)}</td>
                        <td className="py-2.5 px-2 text-right font-semibold text-slate-700 tabular-nums">{x.n}</td>
                        <td className="py-2.5 px-2 text-right font-semibold text-slate-700 tabular-nums">{x.hot}</td>
                        <td className="py-2.5 px-2 text-right font-semibold text-emerald-700 tabular-nums">{x.en}</td>
                        <td className="py-2.5 pl-2 text-right font-black text-slate-900 tabular-nums">
                          {x.conv.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Where leads come from */}
        <section className="lg:col-span-5 bg-white border border-[#E8E6E1] rounded-2xl p-5 shadow-xs">
          <h3 className="text-base font-black text-slate-900">Where leads come from</h3>
          <p className="text-xs font-semibold text-slate-500 mt-0.5 mb-4">
            Leads by reference source · enrolled · conversion
          </p>

          {bySource.length === 0 ? (
            <p className="text-xs font-semibold text-slate-400 py-8 text-center">No leads in this period.</p>
          ) : (
            <div className="space-y-3">
              {bySource.map((x) => (
                <div key={x.label} className="grid grid-cols-[minmax(0,8.5rem)_1fr_auto] items-center gap-2.5 text-xs">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-800 truncate">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: x.color }} />
                    <span className="truncate">{x.label}</span>
                  </span>
                  <span className="h-2.5 bg-[#F4F2EE] rounded-full overflow-hidden">
                    <span
                      className="block h-full bg-slate-800 rounded-full"
                      style={{ width: `${(x.n / maxSourceCount) * 100}%` }}
                    />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600 tabular-nums whitespace-nowrap text-right">
                    <b className="text-slate-900">{x.n}</b> · {x.en} · {pct(x.en, x.n).toFixed(0)}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Hot leads to follow up & Lead temperature / Course interest */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Hot leads to follow up */}
        <section className="lg:col-span-7 bg-white border border-[#E8E6E1] rounded-2xl p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Flame size={16} className="text-[#E31C1C]" />
                Hot leads to follow up
              </h3>
              <p className="text-xs font-semibold text-slate-500 mt-0.5">
                {hotOpenLeads.length} hot lead{hotOpenLeads.length === 1 ? '' : 's'} not yet enrolled, earliest follow-up first
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5 flex-1">
            {hotOpenLeads.length === 0 ? (
              <p className="text-xs font-semibold text-slate-400 py-8 text-center">
                No open hot leads in this period.
              </p>
            ) : (
              hotOpenLeads.slice(0, 6).map((lead) => {
                const id = lead._id || lead.id;
                const fu = toDayISO(lead.followUpDate);
                const overdue = fu && fu < today;
                return (
                  <div
                    key={id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-[#E8E6E1] hover:border-slate-300 bg-[#FAF9F6]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-black text-slate-900 truncate">{lead.name}</div>
                      <div className="text-[11px] font-semibold text-slate-500 truncate">
                        {lead.course} · {lead.phone}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {overdue ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-[#FFF0F0] text-[#E31C1C] border border-[#FCD4D4]">
                          <Clock size={11} /> Overdue · {fmtDate(fu)}
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-slate-500">
                          {fu ? `Follow up ${fmtDate(fu)}` : 'No follow-up date'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onEnrollLead(lead)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E31C1C] hover:bg-[#c81616] text-white text-[11px] font-black cursor-pointer transition-colors"
                      >
                        <GraduationCap size={12} /> Enroll
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenLead(lead)}
                        className="px-3 py-1.5 rounded-lg border border-[#E8E6E1] bg-white hover:border-slate-400 text-slate-700 text-[11px] font-black cursor-pointer transition-colors"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {hotOpenLeads.length > 6 && (
            <button
              type="button"
              onClick={onViewHotLeads}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-black text-[#E31C1C] hover:underline cursor-pointer bg-transparent border-0 p-0 self-start"
            >
              See all {hotOpenLeads.length} open hot leads <ArrowRight size={13} />
            </button>
          )}
        </section>

        {/* Lead temperature & Course interest */}
        <section className="lg:col-span-5 bg-white border border-[#E8E6E1] rounded-2xl p-5 shadow-xs">
          <h3 className="text-base font-black text-slate-900">Lead temperature</h3>
          <p className="text-xs font-semibold text-slate-500 mt-0.5 mb-3">
            Share of leads, and how many of each enrolled
          </p>

          {stats.n > 0 && (
            <div className="flex h-8 rounded-xl overflow-hidden mb-3.5 bg-[#F4F2EE]">
              {TEMP_ITEMS.filter((t) => stats[t.key] > 0).map((t) => {
                const share = pct(stats[t.key], stats.n);
                return (
                  <span
                    key={t.key}
                    style={{ width: `${share}%`, backgroundColor: t.color }}
                    className="flex items-center justify-center text-white text-[11px] font-black whitespace-nowrap px-1"
                  >
                    {share > 12 ? `${t.label} ${stats[t.key]}` : ''}
                  </span>
                );
              })}
              {stats.sale > 0 && (
                <span
                  style={{ width: `${pct(stats.sale, stats.n)}%`, backgroundColor: '#15803D' }}
                  className="flex items-center justify-center text-white text-[11px] font-black whitespace-nowrap px-1"
                >
                  {pct(stats.sale, stats.n) > 12 ? `Admitted ${stats.sale}` : ''}
                </span>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            {TEMP_ITEMS.map((t) => {
              const rate = tempConversion(t.key);
              return (
                <div key={t.key} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-2.5 text-xs">
                  <span className={`inline-flex justify-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${t.pill}`}>
                    {t.label}
                  </span>
                  <span className="h-2.5 bg-[#F4F2EE] rounded-full overflow-hidden">
                    <span
                      className="block h-full bg-[#E31C1C] rounded-full"
                      style={{ width: `${rate}%` }}
                    />
                  </span>
                  <span className="text-[11px] font-bold text-slate-600 tabular-nums whitespace-nowrap">
                    {rate.toFixed(0)}% enrolled
                  </span>
                </div>
              );
            })}
          </div>

          <h4 className="text-sm font-black text-slate-900 mt-6 mb-3">Course interest</h4>
          {byCourse.length === 0 ? (
            <p className="text-xs font-semibold text-slate-400 py-4 text-center">No leads in this period.</p>
          ) : (
            <div className="space-y-2.5">
              {byCourse.map((x) => (
                <div key={x.course} className="grid grid-cols-[minmax(0,8.5rem)_1fr_auto] items-center gap-2.5 text-xs">
                  <span className="font-bold text-slate-800 truncate" title={x.course}>
                    {x.course}
                  </span>
                  <span className="h-2.5 bg-[#F4F2EE] rounded-full overflow-hidden">
                    <span
                      className="block h-full bg-slate-800 rounded-full"
                      style={{ width: `${(x.n / maxCourseCount) * 100}%` }}
                    />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                    <b className="text-slate-900">{x.n}</b> · {x.en} joined
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <p className="text-[11px] font-semibold text-slate-400">
        Conversion rate = leads whose enquiry date falls in the selected period and who have enrolled ÷ all leads with an enquiry date in that period.
      </p>
    </div>
  );
}

