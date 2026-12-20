// Splash screen saat halaman pertama dibuka: gambar ruangan, judul, dan bar loading.
// Hilang sendiri setelah model 3D selesai dimuat (minimal 1,8 detik, paling lama 9 detik).
(() => {
  const s = document.currentScript;
  const color = s.dataset.color || '#ffb86b';
  const el = document.createElement('div');
  el.id = 'splash';
  el.setAttribute('role', 'status');
  el.innerHTML = `
    <style>
      #splash { position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center;
        background: radial-gradient(120% 80% at 50% 20%, color-mix(in srgb, ${color} 38%, #0c0a0b) 0%, #0c0a0b 70%);
        color: #fff; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif;
        transition: opacity .6s ease, visibility .6s; }
      #splash.out { opacity: 0; visibility: hidden; }
      #splash .sp-box { display: flex; flex-direction: column; align-items: center; gap: 18px; padding: 24px; text-align: center; }
      #splash .sp-img { width: min(62vw, 260px); aspect-ratio: 1; border-radius: 34px; overflow: hidden;
        background: rgba(255,255,255,.06); box-shadow: 0 24px 70px color-mix(in srgb, ${color} 45%, transparent), inset 0 0 0 1px rgba(255,255,255,.12);
        animation: sp-pop .9s cubic-bezier(.2,1.2,.4,1)  backwards; }
      #splash .sp-img img { width: 100%; height: 100%; object-fit: cover; }
      #splash h1 { margin: 6px 0 0; font-size: clamp(1.8rem, 8vw, 2.6rem); letter-spacing: -.03em; animation: sp-up .7s .15s  backwards; }
      #splash p { margin: 0; color: rgba(255,255,255,.72); font-size: .98rem; max-width: 30ch; animation: sp-up .7s .25s  backwards; }
      #splash .sp-bar { width: min(60vw, 220px); height: 6px; border-radius: 99px; background: rgba(255,255,255,.14); overflow: hidden; margin-top: 10px; animation: sp-up .7s .35s  backwards; }
      #splash .sp-bar span { display: block; height: 100%; width: 8%; border-radius: inherit; background: ${color}; transition: width .3s ease; }
      #splash small { color: rgba(255,255,255,.5); font-size: .78rem; animation: sp-up .7s .4s  backwards; }
      @keyframes sp-pop { from { transform: scale(.75); } }
      @keyframes sp-up { from { transform: translateY(14px); } }
      @media (prefers-reduced-motion: reduce) { #splash * { animation: none !important; } }
    </style>
    <div class="sp-box">
      <div class="sp-img"><img src="${s.dataset.img}" alt=""></div>
      <h1>${s.dataset.title}</h1>
      <p>${s.dataset.sub}</p>
      <div class="sp-bar"><span></span></div>
      <small>Memuat ruangan 3D…</small>
    </div>`;
  document.body.prepend(el);
  const bar = el.querySelector('.sp-bar span');
  const t0 = Date.now();
  let done = false;
  const hide = () => {
    if (done) return;
    done = true;
    bar.style.width = '100%';
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 700); }, Math.max(0, 1800 - (Date.now() - t0)));
  };
  const hook = () => {
    const v = document.getElementById('viewer');
    if (!v) return hide();
    v.addEventListener('progress', (e) => { bar.style.width = `${Math.max(8, Math.round(e.detail.totalProgress * 100))}%`; });
    v.addEventListener('load', hide, { once: true });
    v.addEventListener('error', hide, { once: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  setTimeout(hide, 9000);
})();
