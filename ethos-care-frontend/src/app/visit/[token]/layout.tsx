import type { Metadata } from "next";

// لينك خاص بالمتطوعين: لا يُفهرس ولا يُرسل في Referer
export const metadata: Metadata = {
  title: "نزولة إدارة الحالة — صناع الحياة",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function VisitLayout({ children }: { children: React.ReactNode }) {
  return children;
}
