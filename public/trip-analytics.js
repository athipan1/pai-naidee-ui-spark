(() => {
  'use strict';
  if (
    location.origin !== 'https://pai-naidee-ui-spark.vercel.app' ||
    navigator.globalPrivacyControl === true ||
    navigator.doNotTrack === '1' ||
    window.doNotTrack === '1'
  ) return;

  const endpoint = 'https://painaidee-api-production.up.railway.app/api/trip-metrics/kanchanaburi';
  const groups = {
    search: /^(?:google\.(?:com(?:\.th)?|co\.th)|bing\.com|search\.yahoo\.com)$/,
    facebook: /^(?:facebook\.com|fb\.com|fb\.me)$/,
    instagram: /^(?:instagram\.com|instagr\.am)$/,
    tiktok: /^tiktok\.com$/,
    line: /^(?:line\.me|line\.biz)$/,
  };
  const campaign = new URL(location.href).searchParams.get('utm_source')?.toLowerCase();
  let source = ['google', 'bing', 'yahoo'].includes(campaign) ? 'search'
    : ['facebook', 'instagram', 'tiktok', 'line'].includes(campaign) ? campaign : '';
  if (!source && document.referrer) {
    try {
      const referring = new URL(document.referrer);
      const hostname = referring.hostname.toLowerCase();
      source = referring.origin === location.origin
        ? 'internal'
        : Object.keys(groups).find(key => {
          const parts = hostname.split('.');
          return parts.some((_, index) => groups[key].test(parts.slice(index).join('.')));
        }) || 'other';
    } catch { source = 'other'; }
  }
  source ||= 'direct';

  const sent = new Set();
  function record(event) {
    if (sent.has(event)) return;
    sent.add(event);
    fetch(endpoint, {
      method: 'POST', body: event + ':' + source,
      credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
    }).catch(() => {});
  }

  record('view');
  for (const event of ['click', 'auxclick']) {
    document.addEventListener(event, ({ target, button }) => {
      if (event === 'auxclick' && button !== 1) return;
      const action = target instanceof Element
        ? target.closest('a[data-trip-action]')?.dataset.tripAction : undefined;
      if (action === 'directions' || action === 'place') record(action);
    }, { passive: true });
  }
})();
