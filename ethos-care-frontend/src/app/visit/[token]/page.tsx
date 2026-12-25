"use client";

import Image from "next/image";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import CaseIntakeForm from "@/components/dashboard/cases/CaseIntakeForm";
import { useToast } from "@/components/ui/Toast";
import { cachePageOffline } from "@/lib/cachePageOffline";
import { readCache, writeCache } from "@/lib/offlineCache";
import {
  serverMessage,
  statusOf,
  VisitLinkInfo,
  visitLinkService,
} from "@/services/visits.service";

interface Session {
  session: string;
  name: string;
  sent: number;
}

const REFRESH_MS = 60_000;
const field =
  "w-full rounded-2xl border border-outline-variant/50 bg-white px-4 py-3 text-base outline-none focus:border-primary";

export default function VisitPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { toast } = useToast();
  const infoKey = `visit-info-${token}`;
  const sessionKey = `visit-session-${token}`;

  const [ready, setReady] = useState(false);
  const [info, setInfo] = useState<VisitLinkInfo | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);

  const saveSession = useCallback(
    (next: Session | null) => {
      setSession(next);
      writeCache(sessionKey, next);
    },
    [sessionKey],
  );
  const setSent = useCallback(
    (sent: number) =>
      setSession((current) => {
        if (!current) return current;
        const next = { ...current, sent };
        writeCache(sessionKey, next);
        return next;
      }),
    [sessionKey],
  );

  const refresh = useCallback(async () => {
    setNow(Date.now());
    try {
      const next = await visitLinkService.info(token);
      setInfo(next);
      writeCache(infoKey, next);
      setError("");
    } catch (err) {
      // بدون نت نكمل بآخر بيانات محفوظة
      if (statusOf(err) === 404) setError(serverMessage(err, "اللينك غير صحيح."));
      else if (!readCache(infoKey)) setError("مفيش اتصال بالنت. افتح النت وجرب تاني.");
    } finally {
      setReady(true);
    }
  }, [token, infoKey]);

  useEffect(() => {
    const cachedInfo = readCache<VisitLinkInfo>(infoKey);
    const cachedSession = readCache<Session>(sessionKey);
    // localStorage غير متاح على الخادم، فيُقرأ بعد العرض الأول
    setInfo(cachedInfo);
    setSession(cachedSession);
    if (cachedInfo) setReady(true);
    void refresh();
    void cachePageOffline();
    if (cachedSession) {
      visitLinkService
        .me(token, cachedSession.session)
        .then(({ sent }) => setSent(sent))
        .catch((err) => statusOf(err) === 401 && saveSession(null));
    }

    const tick = () => document.visibilityState === "visible" && void refresh();
    const poll = setInterval(tick, REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [infoKey, sessionKey, refresh, saveSession, setSent, token]);

  const closed = !!info && (!info.open || new Date(info.endsAt).getTime() <= now);
  const jwt = session?.session;

  const visit = useMemo(
    () => ({
      key: token,
      closed,
      loadLocations: () => visitLinkService.locations(token),
      submit: async (
        payload: Parameters<typeof visitLinkService.submit>[2],
        meta: Parameters<typeof visitLinkService.submit>[3],
      ) => {
        try {
          const { sent } = await visitLinkService.submit(token, jwt ?? "", payload, meta);
          setSent(sent);
          toast("الحالة وصلت. شكرًا!", "success");
          window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (err) {
          const status = statusOf(err);
          if (status) {
            toast(serverMessage(err, "الحالة مااتبعتتش. راجع البيانات وجرب تاني."), "error");
          }
          if (status === 401) saveSession(null);
          if (status === 403) void refresh();
          throw err;
        }
      },
    }),
    [token, closed, jwt, setSent, saveSession, refresh, toast],
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-outline-variant/30 bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Image src="/logo.png" alt="صناع الحياة" width={44} height={44} className="h-11 w-11 object-contain" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-on-surface">{info?.name ?? "نزولة إدارة الحالة"}</p>
            {info && (
              <p className="truncate text-xs text-on-surface-variant">
                {info.place ? `${info.place} · ` : ""}
                {closed
                  ? "اتقفلت"
                  : `مفتوحة لحد ${new Date(info.endsAt).toLocaleString("ar-EG", {
                      weekday: "long",
                      hour: "numeric",
                      minute: "2-digit",
                    })}`}
              </p>
            )}
          </div>
          {session && (
            <div className="shrink-0 rounded-2xl bg-primary/10 px-4 py-2 text-center text-primary">
              <strong className="block text-lg leading-none tabular-nums">{session.sent}</strong>
              <span className="text-xs">حالة بعتها</span>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {error ? (
          <Message icon="link_off" title={error} />
        ) : !ready || !info ? (
          <p className="py-16 text-center text-on-surface-variant">جاري التحميل...</p>
        ) : (
          <>
            {closed && (
              <Message
                icon="lock_clock"
                title="النزولة اتقفلت"
                body={
                  session
                    ? "شكرًا على مجهودك. لو فيه حالات محفوظة على الموبايل، سيب الصفحة مفتوحة والنت شغال لحد ما تتبعت."
                    : "مبقاش ينفع تسجل من اللينك ده. كلم مسؤول النزولة لو محتاج يمد الوقت."
                }
              />
            )}
            {session ? (
              <CaseIntakeForm
                mode="create"
                currentUserName={session.name}
                currentUserRole="VOLUNTEER"
                onSubmit={async () => {}}
                visit={visit}
              />
            ) : (
              !closed && <JoinForm token={token} onJoin={saveSession} />
            )}
          </>
        )}
      </main>
    </div>
  );
}

function Message({ icon, title, body }: { icon: string; title: string; body?: string }) {
  return (
    <div className="rounded-3xl border border-outline-variant/30 bg-white p-8 text-center">
      <span className="material-symbols-outlined text-4xl text-primary" aria-hidden="true">
        {icon}
      </span>
      <h1 className="mt-3 text-xl font-bold text-on-surface">{title}</h1>
      {body && <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-on-surface-variant">{body}</p>}
    </div>
  );
}

function JoinForm({ token, onJoin }: { token: string; onJoin: (session: Session) => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const joined = await visitLinkService.join(token, { name: name.trim(), phone });
      onJoin({ ...joined, name: name.trim() });
    } catch (err) {
      setError(serverMessage(err, "معرفناش ندخلك دلوقتي. راجع الاسم والنت وجرب تاني."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="mx-auto max-w-md space-y-5 rounded-3xl border border-outline-variant/30 bg-white p-6"
    >
      <div>
        <h1 className="text-xl font-bold text-on-surface">أهلًا بيك في النزولة</h1>
        <p className="mt-1 text-sm text-on-surface-variant">اكتب اسمك وموبايلك وابدأ تسجيل الحالات.</p>
      </div>
      <label className="block">
        <span className="mb-2 block text-sm font-bold">الاسم</span>
        <input
          required
          minLength={2}
          maxLength={100}
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={field}
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-bold">رقم الموبايل</span>
        <input
          required
          type="tel"
          dir="ltr"
          maxLength={30}
          autoComplete="tel"
          placeholder="01xxxxxxxxx"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className={field}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm font-medium text-error">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-2xl bg-primary px-6 py-3 font-bold text-on-primary disabled:opacity-60"
      >
        {busy ? "جاري الدخول..." : "ابدأ"}
      </button>
    </form>
  );
}
