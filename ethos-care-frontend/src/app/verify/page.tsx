"use client";

import { publicService } from "@/services/public.service";
import PublicFooter from "@/components/layout/PublicFooter";
import PublicHeader from "@/components/layout/PublicHeader";
import { lifecycleOf } from "@/lib/caseLabels";
import { AxiosError } from "axios";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

function VerifyContent() {
  const searchParams = useSearchParams();
  const type = searchParams.get("type");
  const id = searchParams.get("id");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stage, setStage] = useState("");

  useEffect(() => {
    const loadVerification = async () => {
      if (!type || !id) {
        setError("أدخل نوع التحقق والرقم المطلوب في رابط الصفحة.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      setStage("");

      try {
        const { lifecycleStatus } =
          type === "member"
            ? await publicService.verifyMember(id)
            : await publicService.verifyRequest(id);
        setStage(lifecycleStatus);
      } catch (loadError) {
        console.error(loadError);
        const message =
          loadError instanceof AxiosError
            ? loadError.response?.data?.message
            : "تعذر تنفيذ عملية التحقق الآن.";
        setError(typeof message === "string" ? message : "تعذر تنفيذ عملية التحقق الآن.");
      } finally {
        setLoading(false);
      }
    };

    void loadVerification();
  }, [id, type]);

  if (loading) {
    return (
      <div className="bg-white p-12 rounded-3xl border border-outline-variant/30 shadow-sm text-center max-w-2xl mx-auto">
        <p className="text-lg font-bold text-on-surface">جارٍ التحقق من البيانات...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white p-12 rounded-3xl border border-outline-variant/30 shadow-sm text-center max-w-2xl mx-auto">
        <span className="material-symbols-outlined text-6xl text-error mb-6">error</span>
        <h2 className="text-3xl font-bold text-on-surface mb-4">تعذر العثور على نتيجة</h2>
        <p className="text-lg text-on-surface-variant mb-6">{error}</p>
        <div className="bg-surface-container-low p-6 rounded-2xl border border-outline-variant/50 text-sm text-on-surface-variant">
          تأكد من الرقم المدخل أو أعد المحاولة لاحقًا.
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white p-12 rounded-3xl border border-outline-variant/30 shadow-sm max-w-2xl mx-auto text-center">
      <span className="material-symbols-outlined text-6xl text-primary mb-6">verified</span>
      <h2 className="text-3xl font-bold text-on-surface mb-4">
        {type === "member" ? "مرحلة آخر طلب" : "مرحلة الطلب"}
      </h2>
      <p className="inline-flex rounded-full bg-primary/10 px-5 py-2 text-lg font-bold text-primary">
        {lifecycleOf(stage).label}
      </p>
      <p className="mt-6 text-sm text-on-surface-variant">
        حفاظًا على الخصوصية لا تظهر هنا أي بيانات شخصية. لأي تفاصيل تواصل مع الجمعية.
      </p>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <div className="min-h-screen bg-surface-container-lowest font-body flex flex-col">
      <PublicHeader />
      <main className="flex-1 px-6 py-24">
        <Suspense fallback={<div className="text-center">جار التحميل...</div>}>
          <VerifyContent />
        </Suspense>
      </main>
      <PublicFooter />
    </div>
  );
}
