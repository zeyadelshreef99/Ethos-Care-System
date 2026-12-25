"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import VisitLinkActions from "@/components/dashboard/VisitLinkActions";
import { lifecycleOf, priorityOf } from "@/lib/caseLabels";
import { formatVisitTime } from "@/lib/visitTime";
import { serverMessage, VisitReport, visitsService } from "@/services/visits.service";

const card = "rounded-3xl border border-outline-variant/30 bg-white p-6 print:break-inside-avoid print:rounded-none print:border-0 print:p-0";
const th = "pb-2 text-right text-xs font-bold text-on-surface-variant";

export default function VisitReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [report, setReport] = useState<VisitReport | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      visitsService
        .report(id)
        .then((next) => {
          setReport(next);
          setError("");
        })
        .catch((err) => {
          console.error(err);
          setError(serverMessage(err, "تعذّر تحميل التقرير. حدّث الصفحة للمحاولة مرة أخرى."));
        }),
    [id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <p role="alert" className={card}>
        {error}
      </p>
    );
  }
  if (!report) return <div className="h-64 animate-pulse rounded-3xl bg-surface-container-low" aria-busy="true" />;

  const { visit, totals, volunteers, needs, cases } = report;
  const tiles = [
    { label: "متطوعين", value: totals.volunteers },
    { label: "حالات", value: totals.cases },
    { label: "أسر جديدة", value: totals.newFamilies },
    { label: "حالات عاجلة", value: totals.urgent },
    { label: "من غير رقم قومي", value: totals.missingNationalId },
    { label: "وصلت متأخر", value: totals.late },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">تقرير {visit.name}</h1>
          <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
            {visit.place && <>{visit.place}<br /></>}
            من {formatVisitTime(visit.createdAt)} إلى {formatVisitTime(visit.endedAt ?? visit.endsAt)}
            {visit.createdBy && <><br />المسؤول: {visit.createdBy}</>}
          </p>
          {visit.open && (
            <p className="mt-2 inline-block rounded-full bg-warning/15 px-3 py-1 text-xs font-bold text-warning">
              النزولة لسه مفتوحة، والأرقام ممكن تزيد
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="print-hidden inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            print
          </span>
          طباعة أو حفظ PDF
        </button>
      </div>

      <div className="print-hidden">
        <VisitLinkActions visit={visit} onChange={load} />
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-outline-variant/30 bg-outline-variant/25 sm:grid-cols-3 print:grid-cols-6">
        {tiles.map((tile) => (
          <div key={tile.label} className="bg-white p-5 print:p-3">
            <dt className="text-xs font-bold text-on-surface-variant">{tile.label}</dt>
            <dd className="mt-1 text-2xl font-extrabold tabular-nums">{tile.value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-2 print:grid-cols-2">
        <section className={card}>
          <h2 className="mb-4 text-lg font-bold">المتطوعين</h2>
          {volunteers.length === 0 ? (
            <p className="text-sm text-on-surface-variant">محدش دخل من اللينك لسه.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={th}>الاسم</th>
                  <th className={th}>الموبايل</th>
                  <th className={th}>حالات</th>
                  <th className={th}>اتوافق عليها</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {volunteers.map((volunteer) => (
                  <tr key={volunteer.id}>
                    <td className="py-2 font-bold">{volunteer.name}</td>
                    <td className="py-2 tabular-nums"><bdi>{volunteer.phone}</bdi></td>
                    <td className="py-2 tabular-nums">{volunteer.cases}</td>
                    <td className="py-2 tabular-nums">{volunteer.approved}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className={card}>
          <h2 className="mb-4 text-lg font-bold">الاحتياجات</h2>
          {needs.length === 0 ? (
            <p className="text-sm text-on-surface-variant">مفيش بنود دعم متسجلة.</p>
          ) : (
            <ul className="divide-y divide-outline-variant/20 text-sm">
              {needs.map((need) => (
                <li key={need.name} className="flex justify-between py-2">
                  <span>{need.name}</span>
                  <strong className="tabular-nums">{need.requested}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={`${card} print-hidden overflow-x-auto`}>
        <h2 className="mb-4 text-lg font-bold">حالات النزولة</h2>
        {cases.length === 0 ? (
          <p className="text-sm text-on-surface-variant">مفيش حالات وصلت لسه.</p>
        ) : (
          <table className="w-full min-w-[44rem] text-sm">
            <thead>
              <tr>
                <th className={th}>الأسرة</th>
                <th className={th}>نوع الدعم</th>
                <th className={th}>الأولوية</th>
                <th className={th}>المرحلة</th>
                <th className={th}>المتطوع</th>
                <th className={th}>ملاحظات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {cases.map((item) => (
                <tr key={item.id}>
                  <td className="py-3">
                    <Link href={`/dashboard/cases/${item.id}`} className="font-bold text-primary hover:underline">
                      {item.applicantName}
                    </Link>
                  </td>
                  <td className="py-3">{item.caseType}</td>
                  <td className="py-3">{priorityOf(item.priority).label}</td>
                  <td className="py-3">{lifecycleOf(item.lifecycleStatus).label}</td>
                  <td className="py-3">{item.volunteer ?? "—"}</td>
                  <td className="py-3 text-on-surface-variant">
                    {[
                      !item.newFamily && "أسرة مسجلة من قبل",
                      !item.hasNationalId && "من غير رقم قومي",
                      item.late && "وصلت متأخر",
                    ]
                      .filter(Boolean)
                      .join("، ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
