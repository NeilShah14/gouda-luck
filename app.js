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
  button('brag', 'Challenge a friend', $('toshop'), async b => flash(b, await share('I scored ' + $('os').textContent + ' in Gouda Luck. Beat that!')));

  const row = document.createElement('div'); row.className = 'pair'; const keys = document.querySelector('.keys'); keys.parentNode.insertBefore(row, keys);
  const mark = document.createElement('i'); mark.hidden = true; row.append(mark);
  let ask; const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!installed) button('install', 'Get the app', mark, async () => { if (ask) { ask.prompt(); ask = null; } else $('how').hidden = false; });
  button('invite', 'Send to a friend', mark, async b => flash(b, await share('Come balance a mouse on a cheese wheel with me:')));
  if (installed) row.style.gridTemplateColumns = '1fr';
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; }); addEventListener('appinstalled', () => { const b = $('install'); if (b) { b.remove(); row.style.gridTemplateColumns = '1fr'; } });

  const how = document.createElement('section'); how.id = 'how'; how.className = 'scr mid'; how.hidden = true;
  /* Safari has moved this button in almost every recent version, so show the steps for the one in use */
  const ua = navigator.userAgent, ver = +((ua.match(/Version\/(\d+)/) || [])[1] || 0), other = /CriOS|FxiOS|EdgiOS|GSA|Instagram|FBA[NV]/.test(ua);
  const ic = (d, l) => `<svg viewBox="0 0 24 24" role="img" aria-label="${l}" style="width:30px;height:30px;vertical-align:-9px;background:#fff;border:2px solid #4a1f1a;border-radius:8px;padding:3px" fill="none" stroke="#4a1f1a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const lines = ic('<path d="M4 7h16M4 12h16M4 17h10"/>', 'three lines'), dots = ic('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="4"/>', 'three dots'), box = ic('<path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/>', 'square with an arrow'), down = ic('<path d="M6 9l6 6 6-6"/>', 'down arrow'), plus = ic('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>', 'square with a plus');
  const more = [`If you don't see it, tap ${down} <b>View More</b>`, `Tap ${plus} <b>Add to Home Screen</b>, then <b>Add</b>`];
  const steps = !ios ? ['Open this page in Chrome', 'Open the three dot menu', 'Tap <b>Add to Home screen</b>, then <b>Install</b>']
    : other ? ['Copy this link and open it in <b>Safari</b>', 'Tap <b>Get the app</b> again there']
    : ver >= 27 ? [`Tap ${lines} on the left of Safari's address bar`, `Tap ${box} <b>Share</b> in that menu`, ...more]
    : ver === 26 ? [`Tap ${dots} next to Safari's address bar`, `Tap ${box} <b>Share</b> in that menu`, ...more]
    : [`Tap ${box} in Safari's own toolbar`, `Scroll down and tap ${plus} <b>Add to Home Screen</b>`, 'Tap <b>Add</b>'];
  how.innerHTML = '<div class="panel"><h2>Get the app</h2><ol style="text-align:left;padding-left:24px;display:grid;gap:12px;font-size:17px;line-height:1.5">' + steps.map(t => `<li>${t}</li>`).join('') + '</ol>' +
    (ios && !other ? `<p style="font-size:15px">${ver >= 26 ? `Already see ${box} in Safari's bar? Start there. ` : ''}<b>Send to a friend</b> only sends the link.</p>` : '') + '<button class="go" id="gotit">Got it</button></div>';
  document.body.append(how); $('gotit').onclick = () => how.hidden = true;
})();
