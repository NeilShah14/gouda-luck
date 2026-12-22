/* App-only extras: offline support, share button, "add to Home Screen" help. */
(function () {
  const $ = i => document.getElementById(i), web = location.protocol.startsWith('http') && !/^localhost$/.test(location.hostname);
  const url = web ? location.origin + location.pathname.replace(/index\.html$/, '') : ''; /* paste your public link between these quotes for the Xcode version */
  const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const installed = native || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  if ('serviceWorker' in navigator && !native && location.protocol.startsWith('http')) {
    /* check for a new build on every open; switch to it at the menu, never in the middle of a run */
    const had = !!navigator.serviceWorker.controller; let ready = false; const swap = () => { if (ready && !(window.__g && __g.busy())) { ready = false; location.reload(); } };
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { r.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); }).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { ready = true; swap(); } }); setInterval(swap, 1500);
  }

  async function share(text) {
    if (navigator.share) { try { await navigator.share(url ? { title: 'Gouda Luck', text, url } : { title: 'Gouda Luck', text }); } catch (e) {} return; }
    try { await navigator.clipboard.writeText(text + ' ' + url); return 'Link copied'; } catch (e) { return url; }
  }
  function button(id, label, before, fn) { const b = document.createElement('button'); b.id = id; b.className = 'sub'; b.textContent = label; before.parentNode.insertBefore(b, before); b.onclick = () => fn(b); return b; }
  const flash = (b, t) => { if (!t) return; const o = b.textContent; b.textContent = t; setTimeout(() => b.textContent = o, 1800); };
  button('brag', 'Challenge a friend', $('menu'), async b => flash(b, await share('I scored ' + $('os').textContent + ' in Gouda Luck. Beat that!')));

  const row = document.createElement('div'); row.className = 'pair'; const keys = document.querySelector('.keys'); keys.parentNode.insertBefore(row, keys);
  const mark = document.createElement('i'); mark.hidden = true; row.append(mark);
  let ask; const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!installed) button('install', 'Get the app', mark, async () => { if (ask) { ask.prompt(); ask = null; } else $('how').hidden = false; });
  button('invite', 'Share game', mark, async b => flash(b, await share('Come balance a mouse on a cheese wheel with me:')));
  if (installed) row.style.gridTemplateColumns = '1fr';
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; }); addEventListener('appinstalled', () => { const b = $('install'); if (b) { b.remove(); row.style.gridTemplateColumns = '1fr'; } });

  const how = document.createElement('section'); how.id = 'how'; how.className = 'scr mid'; how.hidden = true;
  how.innerHTML = '<div class="panel"><img src="icon-192.png" alt="" width="88" height="88" style="border-radius:20px;justify-self:center"><h2>Get the app</h2><ol style="text-align:left;padding-left:24px;display:grid;gap:8px;font-size:17px">' +
    (ios ? '<li>Open this page in Safari</li><li>Tap the Share button (you may need the three dots first)</li><li>Tap Add to Home Screen, then Add</li>' : '<li>Open this page in Chrome</li><li>Open the three dot menu</li><li>Tap Add to Home screen, then Install</li>') +
    '</ol><button class="go" id="gotit">Got it</button></div>';
  document.body.append(how); $('gotit').onclick = () => how.hidden = true;
})();
