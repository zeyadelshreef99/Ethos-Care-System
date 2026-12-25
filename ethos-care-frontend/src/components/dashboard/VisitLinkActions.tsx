"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import { formatVisitTime, toLocalInput } from "@/lib/visitTime";
import { serverMessage, Visit, visitsService } from "@/services/visits.service";

const button =
  "inline-flex items-center gap-2 rounded-xl border border-outline-variant/40 bg-white px-4 py-2 text-sm font-bold text-on-surface hover:bg-surface-container-low disabled:opacity-60";

const Icon = ({ name }: { name: string }) => (
  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
    {name}
  </span>
);

/** نسخ اللينك وإرساله، ومدّ الوقت أو القفل */
export default function VisitLinkActions({
  visit,
  onChange,
}: {
  visit: Visit;
  onChange: () => void | Promise<void>;
}) {
  const { toast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [extending, setExtending] = useState(false);
  const [endsAt, setEndsAt] = useState("");
  const [busy, setBusy] = useState(false);

  const url = () => `${window.location.origin}/visit/${visit.token}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
      toast("اللينك اتنسخ", "success");
    } catch {
      window.prompt("انسخ اللينك:", url());
    }
  };

  const share = () => {
    const text = `نزولة «${visit.name}»${visit.place ? ` — ${visit.place}` : ""}\nسجل الحالات من هنا لحد ${formatVisitTime(visit.endsAt)}:\n${url()}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast(done, "success");
      setExtending(false);
      await onChange();
    } catch (error) {
      toast(serverMessage(error, "التعديل ما تمّش. جرب تاني."), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {visit.open && (
          <>
            <button type="button" onClick={copy} className={button}>
              <Icon name="content_copy" /> نسخ اللينك
            </button>
            <button type="button" onClick={share} className={button}>
              <Icon name="share" /> واتساب
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => {
            const from = Math.max(Date.now(), new Date(visit.endsAt).getTime());
            setEndsAt(toLocalInput(new Date(from + 2 * 3_600_000)));
            setExtending((current) => !current);
          }}
          className={button}
        >
          <Icon name="more_time" /> {visit.open ? "تغيير الوقت" : "فتح من جديد"}
        </button>
        {visit.open && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirming(true)}
            className={`${button} text-error`}
          >
            <Icon name="lock" /> قفل اللينك
          </button>
        )}
      </div>

      {extending && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () => visitsService.extend(visit.id, new Date(endsAt).toISOString()),
              "الوقت الجديد اتحفظ",
            );
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <label className="text-sm font-bold">
            <span className="mb-1 block">ينتهي في</span>
            <input
              required
              type="datetime-local"
              value={endsAt}
              onChange={(event) => setEndsAt(event.target.value)}
              className="rounded-xl border border-outline-variant/50 bg-white px-3 py-2"
            />
          </label>
          <button type="submit" disabled={busy} className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary disabled:opacity-60">
            حفظ
          </button>
        </form>
      )}

      <ConfirmDialog
        open={confirming}
        title="قفل اللينك"
        message="المتطوعين مش هيقدروا يسجلوا حالات جديدة. الحالات اللي كتبوها قبل القفل من غير نت هتوصل لحد 24 ساعة."
        confirmLabel="قفل"
        variant="danger"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void run(() => visitsService.close(visit.id), "اللينك اتقفل والتقرير جاهز");
        }}
      />
    </div>
  );
}
