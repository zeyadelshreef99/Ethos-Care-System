"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { visitsService, VisitStatsResponse } from "@/services/visits.service";

const ROLES = ["ADMIN", "CEO", "CASE_WORKER"];
const PERIODS = [
  { days: 30, label: "آخر 30 يوم" },
  { days: 90, label: "آخر 3 شهور" },
  { days: 365, label: "آخر سنة" },
  { days: 0, label: "كل الفترات" },
];
const TOP = 10;

/** إحصائيات النزولات ومتطوعي إدارة الحالة — الباحث يرى نزولاته فقط */
export default function VisitStats() {
  const { user } = useAuth();
  const allowed = !!user && ROLES.includes(user.role);
  const [days, setDays] = useState(30);
  const [data, setData] = useState<VisitStatsResponse | null>(null);
  const [error, setError] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    visitsService
      .stats(days)
      .then((next) => {
        if (cancelled) return;
        setData(next);
        setError(false);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [allowed, days]);

  if (!allowed) return null;

  const tiles = data
    ? [
        { label: "نزولات", value: data.visits, sub: `${data.openVisits} مفتوحة دلوقتي` },
        { label: "متطوعين نشطين", value: data.activeVolunteers, sub: "سجلوا حالة على الأقل" },
        { label: "حالات من النزولات", value: data.cases, sub: `${data.approved} اتوافق عليها` },
      ]
    : [];
  const rows = data ? (showAll ? data.volunteers : data.volunteers.slice(0, TOP)) : [];

  return (
    <section className="space-y-4" aria-labelledby="visit-stats-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="visit-stats-heading" className="text-lg font-extrabold text-on-surface">
          النزولات والمتطوعين
        </h2>
        <select
          aria-label="الفترة"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
          className="rounded-xl border border-outline-variant/50 bg-white px-3 py-2 text-sm font-bold"
        >
          {PERIODS.map((period) => (
            <option key={period.days} value={period.days}>
              {period.label}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <p role="alert" className="rounded-3xl border border-outline-variant/30 bg-surface-container-lowest p-5 text-sm">
          تعذّر تحميل إحصائيات النزولات. حدّث الصفحة للمحاولة مرة أخرى.
        </p>
      ) : !data ? (
        <div className="h-28 animate-pulse rounded-3xl bg-surface-container-low" aria-busy="true" />
      ) : (
        <>
          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-3xl border border-outline-variant/30 bg-outline-variant/25 sm:grid-cols-3">
            {tiles.map((tile) => (
              <div key={tile.label} className="bg-surface-container-lowest p-5">
                <dt className="text-xs font-bold text-on-surface-variant">{tile.label}</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums text-on-surface">{tile.value}</dd>
                <dd className="mt-1 text-xs text-on-surface-variant">{tile.sub}</dd>
              </div>
            ))}
          </dl>

          <div className="overflow-x-auto rounded-3xl border border-outline-variant/30 bg-surface-container-lowest p-5">
            {rows.length === 0 ? (
              <p className="text-sm text-on-surface-variant">مفيش متطوعين دخلوا نزولات في الفترة دي.</p>
            ) : (
              <table className="w-full min-w-[30rem] text-sm">
                <thead>
                  <tr className="text-right text-xs text-on-surface-variant">
                    <th className="pb-2 font-bold">المتطوع</th>
                    <th className="pb-2 font-bold">الموبايل</th>
                    <th className="pb-2 font-bold">نزولات</th>
                    <th className="pb-2 font-bold">حالات</th>
                    <th className="pb-2 font-bold">اتوافق عليها</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20">
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2 font-bold text-on-surface">{row.name}</td>
                      <td className="py-2 tabular-nums">
                        <bdi>{row.phone}</bdi>
                      </td>
                      <td className="py-2 tabular-nums">{row.visits}</td>
                      <td className="py-2 tabular-nums">{row.cases}</td>
                      <td className="py-2 tabular-nums">
                        {row.cases ? `${row.approved} (${Math.round((row.approved / row.cases) * 100)}%)` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {data.volunteers.length > TOP && (
              <button
                type="button"
                onClick={() => setShowAll((current) => !current)}
                className="mt-4 text-sm font-bold text-primary"
              >
                {showAll ? "عرض أقل" : `عرض كل المتطوعين (${data.volunteers.length})`}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
