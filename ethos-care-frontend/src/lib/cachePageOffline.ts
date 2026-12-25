/**
 * المتطوع يفتح اللينك مرة ثم ينزل مكانًا بلا نت. أول زيارة تُحمَّل قبل أن يبدأ
 * الـ service worker فلا يُخزَّن منها شيء، فنخزّن الصفحة وملفاتها هنا
 * حتى تفتح بدون نت لو الموبايل أعاد تحميلها.
 */
export async function cachePageOffline() {
  if (process.env.NODE_ENV !== "production") return;
  if (!("serviceWorker" in navigator) || !("caches" in window)) return;
  try {
    await navigator.serviceWorker.ready;
    const cache = await caches.open(`ethos-shell-${process.env.NEXT_PUBLIC_BUILD_ID ?? "v1"}`);
    const assets = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((url) => url.startsWith(`${location.origin}/_next/static`));
    await Promise.allSettled(
      [location.pathname, ...new Set(assets)].map((url) => cache.add(url)),
    );
  } catch {
    // بدون كاش تظل الصفحة تعمل طالما هي مفتوحة
  }
}
