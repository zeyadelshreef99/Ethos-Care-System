"use client";

import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import OverviewStats from "@/components/dashboard/OverviewStats";
import ImmediateSearch from "@/components/dashboard/ImmediateSearch";
import DashboardGreeting from "@/components/dashboard/DashboardGreeting";
import LiveOverview from "@/components/dashboard/LiveOverview";
import VisitStats from "@/components/dashboard/VisitStats";
import FormStats from "@/components/dashboard/FormStats";

export default function Home() {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* ترحيب + الإجراءات الأساسية (تسلسل واضح: زر أساسي واحد) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <DashboardGreeting />
        <div className="flex flex-wrap gap-3">
          {/* الأسرة أولًا: الحالات تُضاف من داخل ملف الأسرة — خدمة المستفيدين عرض فقط */}
          {user?.role !== "CALL_CENTER" && <Link
            href="/dashboard/families/new"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary shadow-sm transition-colors hover:bg-primary/90"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              group_add
            </span>
            ملف أسرة جديد
          </Link>}
        </div>
      </div>

      <OverviewStats />
      <ImmediateSearch />
      <LiveOverview />
      <VisitStats />
      <FormStats />
    </div>
  );
}
