import { Clock, MapPin, Search } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { StationFacility } from '../types';

interface IndoorStationMapProps {
  facilities: StationFacility[];
  title: string;
  openingHours: string;
}

export const IndoorStationMap: React.FC<IndoorStationMapProps> = ({
  facilities,
  title,
  openingHours,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedId, setSelectedId] = useState<string | null>(facilities[0]?.id || null);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(facilities.map((f) => f.category)))],
    [facilities]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return facilities.filter((f) => {
      const catOk = selectedCategory === 'All' || f.category === selectedCategory;
      const qOk =
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.zone.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [facilities, query, selectedCategory]);

  const selectedFacility =
    facilities.find((f) => f.id === selectedId) || filtered[0] || facilities[0];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
            <Clock className="w-3.5 h-3.5" />
            <span>Station Hours: {openingHours} · Configurable terminal layout</span>
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find gate, toilet, police, cafe..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#065F46]"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === cat
                ? 'bg-[#4FB3DA] text-[#0F2342]'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {/* Interactive Architectural Floorplan */}
        <div className="lg:col-span-2 relative bg-[#F3F6F4] border border-slate-200 rounded-xl overflow-hidden min-h-[340px]">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {/* Outer terminal walls */}
            <rect x="4" y="8" width="92" height="84" rx="3" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.6" />
            {/* Boarding Bay Concourses */}
            <rect x="7" y="11" width="38" height="22" rx="1.5" fill="#ECFDF5" stroke="#A7F3D0" strokeWidth="0.4" />
            <rect x="55" y="11" width="38" height="22" rx="1.5" fill="#ECFDF5" stroke="#A7F3D0" strokeWidth="0.4" />
            {/* Central Concourse Hall */}
            <rect x="22" y="38" width="56" height="36" rx="1.5" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="0.4" />
            {/* South Forecourt */}
            <rect x="10" y="78" width="80" height="11" rx="1.5" fill="#FEFCE8" stroke="#FDE68A" strokeWidth="0.4" />
            <text x="10" y="15" fontSize="2.7" fill="#065F46" fontWeight="600">WEST BOARDING BAY (G1–G3)</text>
            <text x="58" y="15" fontSize="2.7" fill="#065F46" fontWeight="600">EAST BOARDING BAY (G4–G6)</text>
            <text x="39" y="42.5" fontSize="2.7" fill="#475569" fontWeight="600">CENTRAL TERMINAL CONCOURSE</text>
            <text x="38" y="82.5" fontSize="2.6" fill="#92400E" fontWeight="600">SOUTH DROP-OFF &amp; SAFETY PLAZA</text>
          </svg>

          {filtered.map((fac) => {
            const isSelected = selectedFacility?.id === fac.id;
            const isEmergency = fac.category === 'Emergency Exit' || fac.category === 'Police Office';
            return (
              <button
                key={fac.id}
                type="button"
                onClick={() => setSelectedId(fac.id)}
                style={{ left: `${fac.mapX}%`, top: `${fac.mapY}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-transform flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#4FB3DA] text-[#0F2342] scale-110 z-20 ring-2 ring-[#C2840A]'
                    : isEmergency
                    ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:scale-105 z-10'
                    : 'bg-white text-slate-800 border border-slate-300 hover:border-[#065F46] z-10'
                }`}
              >
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="max-w-[115px] truncate">{fac.name}</span>
              </button>
            );
          })}
        </div>

        {/* Selected Facility Inspector + Directory */}
        <div className="space-y-3">
          {selectedFacility && (
            <div className="p-4 rounded-xl border border-[#065F46]/30 bg-emerald-50/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#065F46]">
                  {selectedFacility.category} · {selectedFacility.zone}
                </span>
                <span className="text-xs font-semibold text-slate-700">
                  {selectedFacility.isOpen ? 'Open' : 'Closed'}
                </span>
              </div>
              <h4 className="text-base font-bold text-slate-900">{selectedFacility.name}</h4>
              <p className="text-xs text-slate-600 leading-relaxed">{selectedFacility.description}</p>
              <p className="text-xs text-slate-500 tabular-nums">Hours: {selectedFacility.openHours}</p>
            </div>
          )}

          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {filtered.map((fac) => (
              <button
                key={fac.id}
                type="button"
                onClick={() => setSelectedId(fac.id)}
                className={`w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                  selectedFacility?.id === fac.id ? 'bg-emerald-50/50 font-semibold text-[#065F46]' : 'text-slate-700'
                }`}
              >
                <span className="truncate">{fac.name}</span>
                <span className="text-[11px] text-slate-400 shrink-0">{fac.zone}</span>
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="p-4 text-xs text-slate-500 text-center">No facilities match your search.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
