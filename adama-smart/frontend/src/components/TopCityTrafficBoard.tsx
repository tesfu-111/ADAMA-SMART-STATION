import { ArrowDownLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CityDailyTrafficItem, PublicStationBundle } from '../lib/api';
import type { LanguageCode } from '../types';

type SortMode = 'total' | 'entries' | 'exits';

interface TopCityTrafficBoardProps {
  station: PublicStationBundle;
  language: LanguageCode;
  onSelectCity: (destination: string) => void;
  onOpenLiveMonitor: () => void;
}

const COPY_BASE: Record<
  'en' | 'om' | 'am',
  {
    kicker: string;
    title: string;
    subtitle: string;
    enteredLabel: string;
    exitedLabel: string;
    totalLabel: string;
    netLabel: string;
    insideLabel: string;
    sortTotal: string;
    sortEntries: string;
    sortExits: string;
    colCity: string;
    colFlow: string;
    colEntry: string;
    colExit: string;
    colInside: string;
    viewAllBtn: string;
    chartTitle: string;
    chartEmpty: string;
    emptyTitle: string;
    emptyBody: string;
    entryLegend: string;
    exitLegend: string;
    vehiclesUnit: string;
  }
> = {
  en: {
    kicker: 'All-Day Corridor Movement',
    title: 'Top 10 Cities · Vehicle Entry & Exit',
    subtitle: '24-hour gate counts and active vehicles by destination corridor from Adama Smart Station.',
    enteredLabel: 'Entered (24h)',
    exitedLabel: 'Exited (24h)',
    totalLabel: 'Total Moves',
    netLabel: 'Net Change',
    insideLabel: 'Inside',
    sortTotal: 'Total Traffic',
    sortEntries: 'Most Entries',
    sortExits: 'Most Exits',
    colCity: 'City Corridor',
    colFlow: 'Entry / Exit Share',
    colEntry: 'Entry',
    colExit: 'Exit',
    colInside: 'Inside',
    viewAllBtn: 'Check Live Departures',
    chartTitle: 'Entry vs Exit by City',
    chartEmpty: 'Gate scan bars update automatically as vehicles pass Entry and Exit gates.',
    emptyTitle: 'No city traffic records yet',
    emptyBody: 'Once vehicles pass the Entry or Exit gates, the Top 10 daily city corridors appear here automatically.',
    entryLegend: 'Vehicle Entry',
    exitLegend: 'Vehicle Exit',
    vehiclesUnit: 'vehicles',
  },
  om: {
    kicker: 'Sochii Magaalota Guyyaa Guutuu',
    title: 'Magaalota Olaanoo 10 · Seensa & Baʼiinsa Konkolaataa',
    subtitle: 'Lakkoofsa karra saʼaatii 24 fi konkolaattota qophii taʼan Buufata Smart Adaamaa irraa.',
    enteredLabel: 'Kan Seene (24sa)',
    exitedLabel: 'Kan Baʼe (24sa)',
    totalLabel: 'Waliigala',
    netLabel: 'Garaagarummaa',
    insideLabel: 'Keessa',
    sortTotal: 'Waliigala',
    sortEntries: 'Seensa Olaanaa',
    sortExits: 'Baʼiinsa Olaanaa',
    colCity: 'Magaalaa',
    colFlow: 'Qooda Seensa / Baʼiinsa',
    colEntry: 'Seensa',
    colExit: 'Baʼiinsa',
    colInside: 'Keessa',
    viewAllBtn: 'Amma Ilaali',
    chartTitle: 'Seensa vs Baʼiinsa Magaalaan',
    chartEmpty: 'Lakkoofsi karra yeroo konkolaattonni seenanii fi baʼan ofumaan haaromfama.',
    emptyTitle: 'Ragaan sochii magaalaa amma hin jiru',
    emptyBody: 'Yeroo konkolaattonni karra irra darban magaalonni 10n asitti mulʼatu.',
    entryLegend: 'Konkolaataa Seene',
    exitLegend: 'Konkolaataa Baʼe',
    vehiclesUnit: 'konkolaataa',
  },
  am: {
    kicker: 'የሙሉ ቀን የመስመር እንቅስቃሴ',
    title: 'ቀዳሚ 10 ከተሞች · የተሽከርካሪ መግቢያ እና መውጫ',
    subtitle: 'በአዳማ ስማርት መናኸሪያ የ24 ሰዓት የበር ምዝገባ እና ያሉ ተሽከርካሪዎች በየመዳረሻ ከተማ።',
    enteredLabel: 'የገቡ (24ሰ)',
    exitedLabel: 'የወጡ (24ሰ)',
    totalLabel: 'ጠቅላላ',
    netLabel: 'ልዩነት',
    insideLabel: 'ውስጥ',
    sortTotal: 'ጠቅላላ እንቅስቃሴ',
    sortEntries: 'ብዙ መግቢያ',
    sortExits: 'ብዙ መውጫ',
    colCity: 'መዳረሻ ከተማ',
    colFlow: 'የመግቢያ / መውጫ ድርሻ',
    colEntry: 'መግቢያ',
    colExit: 'መውጫ',
    colInside: 'ውስጥ',
    viewAllBtn: 'ቀጥታ መነሻዎችን ይመልከቱ',
    chartTitle: 'መግቢያ እና መውጫ በከተማ',
    chartEmpty: 'ተሽከርካሪዎች በበር ሲያልፉ ግራፉ በራስ-ሰር ይታደሳል።',
    emptyTitle: 'የከተማ እንቅስቃሴ መረጃ ገና የለም',
    emptyBody: 'ተሽከርካሪዎች በመግቢያ እና መውጫ በር ሲያልፉ ቀዳሚ 10 ከተሞች እዚህ ይታያሉ።',
    entryLegend: 'የገቡ ተሽከርካሪዎች',
    exitLegend: 'የወጡ ተሽከርካሪዎች',
    vehiclesUnit: 'ተሽከርካሪዎች',
  },
};

const COPY: Record<LanguageCode, (typeof COPY_BASE)['en']> = {
  ...COPY_BASE,
  ti: COPY_BASE.en,
  wal: COPY_BASE.en,
};

function shortenCityName(name: string): string {
  const cleaned = name.replace(/\s*\([^)]*\)\s*/g, '').trim();
  return cleaned.length > 10 ? `${cleaned.slice(0, 9)}.` : cleaned;
}

export const TopCityTrafficBoard: React.FC<TopCityTrafficBoardProps> = ({
  station,
  language,
  onSelectCity,
  onOpenLiveMonitor,
}) => {
  const copy = COPY[language];
  const [sortMode, setSortMode] = useState<SortMode>('total');

  const baseRows = useMemo<CityDailyTrafficItem[]>(() => {
    const fromServer = station.trafficSummary.topCityFlows;
    if (fromServer && fromServer.length > 0) {
      return fromServer;
    }
    return (station.trafficSummary.destinationBreakdown || []).slice(0, 10).map((d) => ({
      destination: d.destination,
      region: d.region,
      zone: d.zone,
      distanceKm: d.distanceKm,
      entriesToday: 0,
      exitsToday: 0,
      totalToday: 0,
      netFlow: 0,
      insideNow: d.availableVehiclesInsideCount,
      scheduledToday: d.totalVehicles,
      minibusCount: d.minibusCount,
      busCount: d.busCount,
      startingFareEtb: d.startingFareEtb,
      lastEventAt: null,
    }));
  }, [station.trafficSummary]);

  const rankedRows = useMemo(() => {
    const copyList = [...baseRows];
    copyList.sort((a, b) => {
      if (sortMode === 'entries') {
        return (
          b.entriesToday - a.entriesToday ||
          b.insideNow - a.insideNow ||
          b.totalToday - a.totalToday ||
          a.destination.localeCompare(b.destination)
        );
      }
      if (sortMode === 'exits') {
        return (
          b.exitsToday - a.exitsToday ||
          b.totalToday - a.totalToday ||
          b.insideNow - a.insideNow ||
          a.destination.localeCompare(b.destination)
        );
      }
      return (
        b.totalToday - a.totalToday ||
        b.insideNow - a.insideNow ||
        b.scheduledToday - a.scheduledToday ||
        a.destination.localeCompare(b.destination)
      );
    });
    return copyList.slice(0, 10);
  }, [baseRows, sortMode]);

  const totalEntries =
    typeof station.trafficSummary.todayEnteredTotal === 'number'
      ? station.trafficSummary.todayEnteredTotal
      : rankedRows.reduce((sum, r) => sum + r.entriesToday, 0);

  const totalExits =
    typeof station.trafficSummary.todayExitedTotal === 'number'
      ? station.trafficSummary.todayExitedTotal
      : rankedRows.reduce((sum, r) => sum + r.exitsToday, 0);

  const netFlow = totalEntries - totalExits;

  const maxRowTotal = useMemo(
    () => Math.max(1, ...rankedRows.map((r) => Math.max(r.totalToday, r.insideNow, 1))),
    [rankedRows]
  );

  const hasGateActivity = rankedRows.some((r) => r.totalToday > 0);

  const chartData = useMemo(
    () =>
      rankedRows.slice(0, 10).map((row) => ({
        city: shortenCityName(row.destination),
        fullCity: row.destination,
        Entry: row.entriesToday,
        Exit: row.exitsToday,
        Inside: row.insideNow,
      })),
    [rankedRows]
  );

  return (
    <section
      aria-labelledby="top-city-traffic-heading"
      className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 lg:p-8 space-y-6"
    >
      {/* Header Row */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-5 pb-5 border-b border-slate-200">
        <div className="space-y-1.5 max-w-2xl">
          <span className="text-xs font-semibold text-[#065F46] tracking-wide block">
            {copy.kicker}
          </span>
          <h2
            id="top-city-traffic-heading"
            className="font-display text-xl sm:text-2xl lg:text-[28px] leading-tight text-transit-navy [text-wrap:balance]"
          >
            {copy.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {copy.subtitle}
          </p>
        </div>

        {/* All-Day Summary Figures (Unboxed Tabular Hairline Strip) */}
        <div className="grid grid-cols-3 gap-4 sm:gap-7 shrink-0 tabular-nums">
          <div className="space-y-0.5">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 flex items-center gap-1 whitespace-nowrap">
              <ArrowDownLeft className="w-3.5 h-3.5 text-[#065F46] shrink-0" aria-hidden="true" />
              {copy.enteredLabel}
            </span>
            <span className="font-mono text-xl sm:text-2xl font-bold text-[#065F46] block">
              {totalEntries}
            </span>
          </div>

          <div className="space-y-0.5 border-l border-slate-200 pl-4 sm:pl-6">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 flex items-center gap-1 whitespace-nowrap">
              <ArrowUpRight className="w-3.5 h-3.5 text-[#0284C7] shrink-0" aria-hidden="true" />
              {copy.exitedLabel}
            </span>
            <span className="font-mono text-xl sm:text-2xl font-bold text-[#0284C7] block">
              {totalExits}
            </span>
          </div>

          <div className="space-y-0.5 border-l border-slate-200 pl-4 sm:pl-6">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 block whitespace-nowrap">
              {copy.netLabel}
            </span>
            <span className="font-mono text-xl sm:text-2xl font-bold text-transit-navy block">
              {netFlow > 0 ? `+${netFlow}` : netFlow}
            </span>
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Sort top 10 cities"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto overflow-x-auto no-scrollbar"
        >
          {(
            [
              { id: 'total', label: copy.sortTotal },
              { id: 'entries', label: copy.sortEntries },
              { id: 'exits', label: copy.sortExits },
            ] as const
          ).map((option) => {
            const active = sortMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSortMode(option.id)}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-initial ${
                  active
                    ? 'bg-white text-transit-navy shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenLiveMonitor}
          className="inline-flex items-center justify-center sm:justify-start gap-1.5 min-h-[40px] px-1 text-xs font-semibold text-[#065F46] hover:text-[#047857] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{copy.viewAllBtn}</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {rankedRows.length === 0 ? (
        <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-xl">
          <h3 className="text-sm font-bold text-slate-900">{copy.emptyTitle}</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">{copy.emptyBody}</p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left: Entry vs Exit Grouped Bar Chart */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-transit-navy">{copy.chartTitle}</h3>
              {!hasGateActivity && (
                <p className="text-xs text-slate-500 leading-relaxed">{copy.chartEmpty}</p>
              )}
            </div>

            <div className="h-72 sm:h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 6, left: -22, bottom: 26 }}
                  barGap={2}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="city"
                    tick={{ fontSize: 10, fill: '#475569' }}
                    angle={-32}
                    textAnchor="end"
                    interval={0}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                    height={46}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #CBD5E1',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#0F2342',
                    }}
                    labelFormatter={(_, payload) =>
                      String(payload?.[0]?.payload?.fullCity || '')
                    }
                    formatter={(value: unknown, name: unknown) => [
                      `${String(value)} ${copy.vehiclesUnit}`,
                      String(name) === 'Entry' ? copy.entryLegend : copy.exitLegend,
                    ]}
                  />
                  <Bar
                    dataKey="Entry"
                    name="Entry"
                    fill="#065F46"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={16}
                  />
                  <Bar
                    dataKey="Exit"
                    name="Exit"
                    fill="#0284C7"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={16}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-slate-100 text-xs text-slate-600">
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#065F46] shrink-0" aria-hidden="true" />
                <span>{copy.entryLegend}</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0284C7] shrink-0" aria-hidden="true" />
                <span>{copy.exitLegend}</span>
              </span>
            </div>
          </div>

          {/* Right: Editorial Top 10 City Leaderboard */}
          <div className="lg:col-span-7">
            {/* Desktop Column Header */}
            <div className="hidden sm:grid grid-cols-12 gap-3 px-3 pb-2.5 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
              <span className="col-span-5">{copy.colCity}</span>
              <span className="col-span-3">{copy.colFlow}</span>
              <span className="col-span-1 text-right">{copy.colEntry}</span>
              <span className="col-span-1 text-right">{copy.colExit}</span>
              <span className="col-span-2 text-right">{copy.colInside}</span>
            </div>

            <div className="relative overflow-hidden rounded-xl bg-white divide-y divide-slate-200/80 border border-slate-200/70">
              {/* Crisp Studio Minibus Background Image */}
              <img
                src="/assets/media/image_811d2091.png"
                alt=""
                aria-hidden="true"
                loading="eager"
                decoding="sync"
                className="pointer-events-none select-none absolute inset-0 w-full h-full object-contain object-center opacity-50 mix-blend-multiply p-4"
              />
              {/* Soft Frosted Veil for High Row Legibility */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/70 via-white/50 to-white/75"
              />

              {rankedRows.map((row, index) => {
                const rank = String(index + 1).padStart(2, '0');
                const entryWidthPct =
                  row.totalToday > 0
                    ? Math.max(4, Math.round((row.entriesToday / maxRowTotal) * 100))
                    : 0;
                const exitWidthPct =
                  row.totalToday > 0
                    ? Math.max(4, Math.round((row.exitsToday / maxRowTotal) * 100))
                    : 0;
                const isTopThree = index < 3;

                return (
                  <button
                    key={row.destination}
                    type="button"
                    onClick={() => onSelectCity(row.destination)}
                    className="relative z-10 group w-full text-left px-2 sm:px-3 py-3 hover:bg-white/65 active:bg-white/85 transition-colors cursor-pointer grid grid-cols-12 gap-2 sm:gap-3 items-center min-h-[54px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#065F46] rounded-lg"
                  >
                    {/* Rank + City */}
                    <div className="col-span-7 sm:col-span-5 flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono text-xs tabular-nums shrink-0 w-5 ${
                          isTopThree ? 'font-bold text-transit-navy' : 'font-semibold text-slate-500'
                        }`}
                      >
                        {rank}
                      </span>
                      <div className="min-w-0">
                        <span className="text-sm font-semibold text-slate-900 group-hover:text-[#065F46] transition-colors block truncate">
                          {row.destination}
                        </span>
                        <span className="text-[11px] font-medium text-slate-600 block truncate tabular-nums">
                          {row.region || 'Oromia'}
                          {row.distanceKm ? ` · ${row.distanceKm} km` : ''}
                          {row.startingFareEtb > 0 ? ` · ${row.startingFareEtb} ETB` : ''}
                        </span>
                      </div>
                    </div>

                    {/* Desktop Entry/Exit Dual Bar */}
                    <div className="hidden sm:flex col-span-3 flex-col gap-1.5">
                      <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#065F46] rounded-full transition-all duration-200"
                          style={{ width: `${row.entriesToday > 0 ? entryWidthPct : 0}%` }}
                        />
                      </div>
                      <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0284C7] rounded-full transition-all duration-200"
                          style={{ width: `${row.exitsToday > 0 ? exitWidthPct : 0}%` }}
                        />
                      </div>
                    </div>

                    {/* Numeric Entry / Exit / Inside */}
                    <div className="hidden sm:block col-span-1 text-right font-mono text-sm font-bold text-[#065F46] tabular-nums">
                      {row.entriesToday}
                    </div>
                    <div className="hidden sm:block col-span-1 text-right font-mono text-sm font-bold text-[#0284C7] tabular-nums">
                      {row.exitsToday}
                    </div>
                    <div className="hidden sm:flex col-span-2 items-center justify-end gap-1.5 font-mono text-xs text-slate-700 tabular-nums">
                      <span className="font-semibold text-slate-900">{row.insideNow}</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#065F46] group-hover:translate-x-0.5 transition-all shrink-0"
                        aria-hidden="true"
                      />
                    </div>

                    {/* Mobile Compact Metrics */}
                    <div className="sm:hidden col-span-5 flex items-center justify-end gap-3 font-mono text-xs tabular-nums">
                      <span className="text-[#065F46] font-bold">
                        ↓{row.entriesToday}
                      </span>
                      <span className="text-[#0284C7] font-bold">
                        ↑{row.exitsToday}
                      </span>
                      <span className="text-slate-500 font-medium">
                        {row.insideNow} in
                      </span>
                    </div>

                    {/* Mobile Dual Bar Row */}
                    <div className="sm:hidden col-span-12 pl-8 flex items-center gap-2 pt-0.5">
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden flex">
                        <div
                          className="h-full bg-[#065F46]"
                          style={{
                            width: `${
                              row.totalToday > 0
                                ? Math.round((row.entriesToday / row.totalToday) * 100)
                                : 0
                            }%`,
                          }}
                        />
                        <div
                          className="h-full bg-[#0284C7]"
                          style={{
                            width: `${
                              row.totalToday > 0
                                ? Math.round((row.exitsToday / row.totalToday) * 100)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                        {row.totalToday} {copy.vehiclesUnit}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
