"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import VisitLinkActions from "@/components/dashboard/VisitLinkActions";
import VisitStats from "@/components/dashboard/VisitStats";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { isDirector } from "@/lib/roles";
import { formatVisitTime, toLocalInput } from "@/lib/visitTime";
import { serverMessage, VisitListItem, visitsService } from "@/services/visits.service";

const field =
  "w-full rounded-xl border border-outline-variant/50 bg-white px-4 py-2.5 text-sm outline-none focus:border-primary";
const DEFAULT_HOURS = 6;

export default function VisitsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [visits, setVisits] = useState<VisitListItem[] | null>(null);
  const [error, setError] = useState(false);
  const [form, setForm] = useState<{ name: string; place: string; endsAt: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    () =>
      visitsService
        .list()
        .then((rows) => {
          setVisits(rows);
          setError(false);
        })
        .catch((err) => {
          console.error(err);
          setError(true);
        }),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      await visitsService.create({
        name: form.name.trim(),
        place: form.place.trim() || undefined,
        endsAt: new Date(form.endsAt).toISOString(),
      });
      setForm(null);
      toast("النزولة اتفتحت. انسخ اللينك وابعته للمتطوعين.", "success");
      await load();
    } catch (err) {
      toast(serverMessage(err, "النزولة ما اتفتحتش. راجع البيانات وجرب تاني."), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">النزولات</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            افتح لينك مؤقت للمتطوعين، ولما يتقفل تلاقي تقرير النزولة جاهز.
          </p>
        </div>
        {!form && (
          <button
            type="button"
            onClick={() =>
              setForm({
                name: "",
                place: "",
                endsAt: toLocalInput(new Date(Date.now() + DEFAULT_HOURS * 3_600_000)),
              })
            }
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              add_link
            </span>
            نزولة جديدة
          </button>
        )}
      </div>

      {form && (
        <form
          onSubmit={create}
          className="grid gap-4 rounded-3xl border border-outline-variant/30 bg-white p-6 md:grid-cols-3"
        >
          <label>
            <span className="mb-2 block text-sm font-bold">اسم النزولة</span>
            <input
              required
              autoFocus
              maxLength={120}
              placeholder="نزولة إهناسيا"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className={field}
            />
          </label>
          <label>
            <span className="mb-2 block text-sm font-bold">المكان</span>
            <input
              maxLength={200}
              placeholder="المركز أو القرية"
              value={form.place}
              onChange={(event) => setForm({ ...form, place: event.target.value })}
              className={field}
            />
          </label>
          <label>
            <span className="mb-2 block text-sm font-bold">اللينك ينتهي في</span>
            <input
              required
              type="datetime-local"
              value={form.endsAt}
              onChange={(event) => setForm({ ...form, endsAt: event.target.value })}
              className={field}
            />
          </label>
          <div className="flex gap-3 md:col-span-3">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-on-primary disabled:opacity-60"
            >
              {saving ? "جاري الفتح..." : "فتح النزولة"}
            </button>
            <button type="button" onClick={() => setForm(null)} className="rounded-xl px-5 py-2.5 text-sm font-bold">
              إلغاء
            </button>
          </div>
        </form>
      )}

      {error ? (
        <p role="alert" className="rounded-3xl border border-outline-variant/30 bg-white p-6 text-sm">
          تعذّر تحميل النزولات.{" "}
          <button type="button" onClick={load} className="font-bold text-primary underline">
            حاول مرة أخرى
          </button>
        </p>
      ) : !visits ? (
        <div className="h-32 animate-pulse rounded-3xl bg-surface-container-low" aria-busy="true" />
      ) : visits.length === 0 ? (
        <p className="rounded-3xl border border-outline-variant/30 bg-white p-8 text-center text-sm text-on-surface-variant">
          مفيش نزولات لسه. افتح أول نزولة وابعت اللينك للمتطوعين.
        </p>
      ) : (
        <ul className="space-y-3">
          {visits.map((visit) => (
            <li key={visit.id} className="space-y-4 rounded-3xl border border-outline-variant/30 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link href={`/dashboard/visits/${visit.id}`} className="text-lg font-bold text-primary hover:underline">
                    {visit.name}
                  </Link>
                  <p className="mt-1 text-sm text-on-surface-variant">
                    {[
                      visit.place,
                      visit.open
                        ? `مفتوحة لحد ${formatVisitTime(visit.endsAt)}`
                        : `اتقفلت ${formatVisitTime(visit.endedAt ?? visit.endsAt)}`,
                      isDirector(user?.role) ? visit.createdBy : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-sm">
                  <span>
                    <strong className="tabular-nums">{visit.volunteers}</strong> متطوع
                  </span>
                  <span>
                    <strong className="tabular-nums">{visit.cases}</strong> حالة
                  </span>
                  <Link href={`/dashboard/visits/${visit.id}`} className="font-bold text-primary">
                    التقرير
                  </Link>
                </div>
              </div>
              <VisitLinkActions visit={visit} onChange={load} />
            </li>
          ))}
        </ul>
      )}

      {/* المدير يشوفها في الرئيسية؛ الباحث ليس له صفحة رئيسية */}
      {!isDirector(user?.role) && <VisitStats />}
    </div>
  );
}
