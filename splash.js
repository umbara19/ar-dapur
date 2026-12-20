// Splash screen saat link dibuka: logo, nama, bar loading, lalu tombol "Masuk".
// Tetap tampil sampai tombol diketuk (atau otomatis masuk 4 detik setelah model 3D siap, paling lama 12 detik).
(() => {
  const s = document.currentScript;
  const color = s.dataset.color || '#ffb86b';
  const ICONS = {
    // kasur
    bed: '<path d="M8 40V18M8 32h48v8M56 40V30a6 6 0 0 0-6-6H28v8"/><rect x="13" y="22" width="11" height="8" rx="3"/><path d="M8 40v4M56 40v4"/>',
    // panci + uap
    kitchen: '<path d="M12 30h40v10a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8z"/><path d="M6 32h6M52 32h6M20 30v-3h24v3"/><path d="M24 20c0-3 3-3 3-6M32 20c0-3 3-3 3-6M40 20c0-3 3-3 3-6"/>',
    // rumah dengan rolling door
    garage: '<path d="M6 28 32 10l26 18"/><path d="M12 24v26h40V24"/><path d="M18 50V32h28v18M18 37h28M18 42h28M18 47h28"/>',
  };
  const icon = ICONS[s.dataset.icon] || ICONS.bed;
  const el = document.createElement('div');
  el.id = 'splash';
  el.innerHTML = `
    <style>
      #splash { position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center;
        background: radial-gradient(110% 75% at 50% 30%, color-mix(in srgb, ${color} 45%, #0c0a0b) 0%, #0c0a0b 72%);
        color: #fff; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif;
        transition: opacity .6s ease, visibility .6s; }
      #splash.out { opacity: 0; visibility: hidden; }
      #splash .sp-box { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 24px; text-align: center; }
      #splash .sp-logo { width: 132px; height: 132px; border-radius: 36px; display: grid; place-items: center;
        background: linear-gradient(145deg, color-mix(in srgb, ${color} 80%, #fff) 0%, ${color} 55%, color-mix(in srgb, ${color} 70%, #000) 100%);
        box-shadow: 0 26px 70px color-mix(in srgb, ${color} 55%, transparent), inset 0 1px 0 rgba(255,255,255,.5);
        animation: sp-pop 1s cubic-bezier(.2,1.3,.4,1) backwards, sp-float 3.2s 1s ease-in-out infinite; }
      #splash .sp-logo svg { width: 78px; height: 78px; fill: none; stroke: #fff; stroke-width: 3.4; stroke-linecap: round; stroke-linejoin: round;
        filter: drop-shadow(0 2px 4px rgba(0,0,0,.25)); }
      #splash .sp-tag { margin-top: 14px; font-size: .72rem; font-weight: 600; letter-spacing: .22em; text-transform: uppercase; color: ${color}; }
      #splash h1 { margin: 0; font-size: clamp(2rem, 9vw, 2.8rem); letter-spacing: -.03em; line-height: 1.05; animation: sp-up .7s .15s backwards; }
      #splash p { margin: 0; color: rgba(255,255,255,.72); font-size: 1rem; max-width: 28ch; animation: sp-up .7s .25s backwards; }
      #splash .sp-bar { width: 210px; height: 6px; border-radius: 99px; background: rgba(255,255,255,.14); overflow: hidden; margin-top: 18px; }
      #splash .sp-bar span { display: block; height: 100%; width: 6%; border-radius: inherit; background: ${color}; transition: width .35s ease; }
      #splash small { color: rgba(255,255,255,.55); font-size: .8rem; min-height: 1.2em; }
      #splash button { margin-top: 6px; border: 0; border-radius: 99px; padding: 14px 44px; font: 600 1.05rem/1 inherit; font-family: inherit;
        color: #1a0d12; background: ${color}; box-shadow: 0 12px 30px color-mix(in srgb, ${color} 45%, transparent);
        cursor: pointer; transform: scale(.9); opacity: 0; pointer-events: none; transition: transform .35s cubic-bezier(.2,1.3,.4,1), opacity .3s; }
      #splash.ready button { transform: none; opacity: 1; pointer-events: auto; }
      #splash.ready .sp-bar { opacity: 0; height: 0; margin-top: 0; transition: opacity .3s, height .3s, margin .3s; }
      #splash .sp-foot { position: absolute; bottom: max(22px, env(safe-area-inset-bottom)); font-size: .74rem; color: rgba(255,255,255,.4); }
      @keyframes sp-pop { from { transform: scale(.5) rotate(-12deg); } }
      @keyframes sp-up { from { transform: translateY(16px); } }
      @keyframes sp-float { 50% { transform: translateY(-8px); } }
      @media (prefers-reduced-motion: reduce) { #splash * { animation: none !important; } }
    </style>
    <div class="sp-box">
      <div class="sp-logo"><svg viewBox="0 0 64 64" aria-hidden="true">${icon}</svg></div>
      <div class="sp-tag">WebAR · tanpa aplikasi</div>
      <h1>${s.dataset.title}</h1>
      <p>${s.dataset.sub}</p>
      <div class="sp-bar"><span></span></div>
      <small>Memuat ruangan 3D…</small>
      <button type="button">Masuk</button>
    </div>
    <div class="sp-foot">Tugas kuliah · AR</div>`;
  document.body.prepend(el);
  document.documentElement.style.overflow = 'hidden';
  const bar = el.querySelector('.sp-bar span');
  const note = el.querySelector('small');
  const btn = el.querySelector('button');
  const t0 = Date.now();
  let ready = false, gone = false;
  const enter = () => {
    if (gone) return;
    gone = true;
    el.classList.add('out');
    document.documentElement.style.overflow = '';
    setTimeout(() => el.remove(), 700);
  };
  const setReady = () => {
    if (ready) return;
    ready = true;
    bar.style.width = '100%';
    setTimeout(() => {
      el.classList.add('ready');
      note.textContent = 'Siap! Ketuk Masuk';
      setTimeout(enter, 4000);
    }, Math.max(0, 1600 - (Date.now() - t0)));
  };
  btn.addEventListener('click', enter);
  const hook = () => {
    const v = document.getElementById('viewer');
    if (!v) return setReady();
    v.addEventListener('progress', (e) => { bar.style.width = `${Math.max(6, Math.round(e.detail.totalProgress * 100))}%`; });
    v.addEventListener('load', setReady, { once: true });
    v.addEventListener('error', setReady, { once: true });
    if (v.loaded) setReady();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  setTimeout(setReady, 8000);
})();
