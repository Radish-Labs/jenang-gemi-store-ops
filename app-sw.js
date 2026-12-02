// Store Ops app (whole site, so the board and scanner both open without
// Chrome's bar). Always loads the live page; only shows a simple
// message when the phone is offline. Nothing is cached, so scans and order
// data never come from a stale copy.
const offlinePage = `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Store Ops</title>
<script>try{var t=localStorage.getItem('jg-admin-theme');if(t==='light'||(t!=='dark'&&matchMedia('(prefers-color-scheme: light)').matches))document.documentElement.className='light'}catch(e){}</script>
<style>
:root{--panel:#141414;--card:#1a1a1a;--ink:#ededed;--ink2:#a8a8a8;--ink3:#8c8c8c;--line:rgba(255,255,255,.08);--sh:inset 0 1px 0 rgba(255,255,255,.06),0 30px 60px -24px rgba(0,0,0,.9),0 2px 8px rgba(0,0,0,.4)}
.light{--panel:#f2f2f2;--card:#ffffff;--ink:#161616;--ink2:#525252;--ink3:#6b6b6b;--line:rgba(0,0,0,.08);--sh:0 30px 60px -28px rgba(0,0,0,.4),0 2px 8px rgba(0,0,0,.08)}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100svh;display:flex;flex-direction:column;background:var(--panel);color:var(--ink);font-family:Geist,Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}
main{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;padding:0 32px 40px;text-align:center}
.icon{display:grid;place-items:center;width:92px;height:92px;border-radius:30px;background:var(--card);box-shadow:var(--sh);color:var(--ink2);animation:rise .8s cubic-bezier(.22,1,.36,1) both,drift 6s ease-in-out .8s infinite}
.icon svg{width:42px;height:42px;overflow:visible;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.slash{color:var(--ink);transition:opacity .4s cubic-bezier(.22,1,.36,1)}
.busy .slash{opacity:0}
.busy .w{animation:breathe 1.2s ease-in-out infinite}
.busy .w:nth-child(2){animation-delay:.15s}.busy .w:nth-child(3){animation-delay:.3s}.busy .w:nth-child(4){animation-delay:.45s}
h1{margin:0;font-size:19px;font-weight:650;letter-spacing:-.02em;animation:rise .7s cubic-bezier(.22,1,.36,1) 80ms both}
footer{display:flex;padding:0 14px max(14px,env(safe-area-inset-bottom))}
button{flex:1;height:52px;border:1px solid transparent;border-radius:999px;background:var(--ink);color:var(--panel);font:650 15px Geist,Inter,system-ui,sans-serif;cursor:pointer;animation:rise .6s cubic-bezier(.22,1,.36,1) 140ms both;transition:background-color .3s,color .3s,border-color .3s,transform .35s cubic-bezier(.22,1,.36,1)}
button:active{transform:scale(.97);transition-duration:.08s}
button:focus-visible{outline:2px solid var(--ink2);outline-offset:2px}
.busy button{background:transparent;color:var(--ink3);border-color:var(--line);cursor:progress}
@keyframes rise{from{opacity:0;transform:translate3d(0,14px,0) scale(.985)}to{opacity:1;transform:none}}
@keyframes drift{0%,100%{transform:translate3d(0,0,0) rotate(-3deg)}50%{transform:translate3d(0,-10px,0) rotate(2deg)}}
@keyframes breathe{0%,100%{opacity:.4}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head>
<body><main role="status"><span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="w" d="M12 19h.01"/><path class="w" d="M8.9 15.5a5 5 0 0 1 6.2 0"/><path class="w" d="M5.6 12.2a9.5 9.5 0 0 1 12.8 0"/><path class="w" d="M2.5 8.8a14 14 0 0 1 19 0"/><path class="slash" d="M4 4l16 16"/></svg></span>
<h1>No internet connection</h1></main>
<footer><button type="button" onclick="document.body.className='busy';this.disabled=true;location.reload()">Try again</button></footer></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => new Response(offlinePage, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  })));
});
