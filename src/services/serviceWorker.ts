/** רישום Service Worker – רק בבניית הייצור, ורק בכתובת http(s) (לא בקובץ יחיד / file://). */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || import.meta.env.VITE_STANDALONE === 'true') return;
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* בלי SW האפליקציה עדיין עובדת, רק לא offline */
    });
  });
}
