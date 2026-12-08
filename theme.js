/* ===== ثيمات وشكل الواجهة (على هذا الجهاز) ===== */
const SKINS = [
  ['default', 'الافتراضي', 'light', '#f4f5fb', '#ffffff', '#4f46e5'],
  ['dark', 'داكن', 'dark', '#0f1020', '#191a30', '#818cf8'],
  ['glass', 'زجاجي', 'dark', '#05060f', '#1b2340', '#38bdf8'],
  ['ocean', 'محيط', 'dark', '#071526', '#0d2238', '#38bdf8'],
  ['forest', 'غابة', 'dark', '#0b1a14', '#12261d', '#34d399'],
  ['midnight', 'أسود', 'dark', '#000000', '#0b0b0f', '#a78bfa'],
  ['sand', 'رملي', 'light', '#faf6ef', '#fffdf8', '#c2410c'],
  ['mono', 'رمادي هادئ', 'light', '#f1f2f4', '#ffffff', '#111827']
];
const LOOK_KEYS = ['skin', 'radius', 'dense', 'wide', 'motion'];
const lk = (k, d = '') => { try { return localStorage.getItem('look_' + k) ?? d; } catch (e) { return d; } };
const lkSet = (k, v) => { try { v === '' || v == null ? localStorage.removeItem('look_' + k) : localStorage.setItem('look_' + k, v); } catch (e) { } };
function applyCustomAccent() {
  const r = document.documentElement.style, c = lk('accent');
  if (/^#[0-9a-f]{6}$/i.test(c)) { r.setProperty('--pr', c); r.setProperty('--gr', `linear-gradient(135deg,${c},color-mix(in srgb,${c} 70%,#7c3aed))`); r.setProperty('--pr2', c + '1f'); }
}
function applyLookExtra() {
  const h = document.documentElement, sk = SKINS.find(s => s[0] === lk('skin')) || null;
  if (sk && sk[0] !== 'default' && sk[0] !== 'dark') h.dataset.skin = sk[0]; else delete h.dataset.skin;
  if (sk) h.dataset.theme = sk[2];
  const set = (n, v) => v ? h.setAttribute('data-' + n, v) : h.removeAttribute('data-' + n);
  set('radius', lk('radius')); set('dense', lk('dense') === '1' ? 'on' : ''); set('wide', lk('wide') === '1' ? 'on' : ''); set('motion', lk('motion') === '1' ? 'off' : '');
  applyCustomAccent();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', sk ? sk[3] : (h.dataset.theme === 'dark' ? '#0f1020' : '#4f46e5'));
}
function lookCard() {
  const cur = lk('skin') || (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default'), rad = lk('radius', ''), acc = lk('accent');
  return `<div class="card" id="lk_card" data-tab="look"><h3>🖼 الثيمات وشكل الواجهة</h3>
    <p style="color:var(--mu);font-size:13px;margin-bottom:10px">اختار الشكل اللي يريّحك. بيتغير فورًا ومحفوظ على هذا الجهاز بس.</p>
    <div class="skins">${SKINS.map(([k, n, , bg, cd, ac]) => `<button class="skin${cur === k ? ' on' : ''}" data-act="skin" data-k="${k}"><span class="sk-pv" style="background:${bg}"><i style="background:${cd}"></i><i style="background:${cd}"></i><b style="background:${ac}"></b></span><span>${n}</span></button>`).join('')}</div>
    <div class="f" style="margin-top:12px"><label>استدارة الحواف</label><div class="seg">${[['sharp', 'حادة'], ['', 'متوسطة'], ['round', 'دائرية']].map(([k, t]) => `<button class="${rad === k ? 'on' : ''}" data-act="radius" data-k="${k}">${t}</button>`).join('')}</div></div>
    <div class="f"><label>لون مخصص</label><div class="bar" style="align-items:center"><input type="color" id="lk_acc" value="${/^#[0-9a-f]{6}$/i.test(acc) ? acc : '#4f46e5'}" style="width:52px;height:38px;padding:2px"><button class="btn ghost" data-act="accentReset">رجوع للألوان الجاهزة</button></div></div>
    <div style="margin-top:6px">
      <label class="chk"><input type="checkbox" id="lk_dense" ${lk('dense') === '1' ? 'checked' : ''}> عرض مضغوط (مسافات أقل)</label>
      <label class="chk"><input type="checkbox" id="lk_wide" ${lk('wide') === '1' ? 'checked' : ''}> عرض الصفحة بالكامل (للشاشات الكبيرة)</label>
      <label class="chk"><input type="checkbox" id="lk_motion" ${lk('motion') === '1' ? 'checked' : ''}> إيقاف الحركات والانتقالات</label>
    </div>
    <div class="bar"><button class="btn ghost" data-act="lookReset">↺ رجوع للشكل الافتراضي</button></div></div>`;
}
const _vSetLook = V.settings;
V.settings = () => _vSetLook() + lookCard();
A.skin = a => {
  const sk = SKINS.find(s => s[0] === a.k) || SKINS[0];
  lkSet('skin', sk[0] === 'default' ? '' : sk[0]);
  try { localStorage.theme = sk[2]; } catch (e) { }
  document.documentElement.dataset.theme = sk[2]; applyLookExtra();
  $$('.skin').forEach(b => b.classList.toggle('on', b.dataset.k === sk[0]));
};
A.radius = a => { lkSet('radius', a.k || ''); applyLookExtra(); $$('.seg button').forEach(b => b.classList.toggle('on', (b.dataset.k || '') === (a.k || ''))); };
A.accentReset = () => { lkSet('accent', ''); localStorage.setItem('accent', ''); document.documentElement.style.removeProperty('--pr'); document.documentElement.style.removeProperty('--gr'); document.documentElement.style.removeProperty('--pr2'); try { applyLook(); } catch (e) { } applyLookExtra(); toast('رجعت الألوان الجاهزة'); };
A.lookReset = () => { LOOK_KEYS.concat('accent').forEach(k => lkSet(k, '')); localStorage.setItem('accent', ''); try { applyLook(); } catch (e) { } applyLookExtra(); ui.render(); toast('رجع الشكل الافتراضي'); };
document.addEventListener('change', e => {
  const id = e.target.id;
  if (id === 'lk_acc') { lkSet('accent', e.target.value); localStorage.setItem('accent', ''); applyLookExtra(); $$('.sw').forEach(b => b.classList.remove('on')); }
  else if (id === 'lk_dense' || id === 'lk_wide' || id === 'lk_motion') { lkSet(id.slice(3), e.target.checked ? '1' : ''); applyLookExtra(); }
  else if (id === 'ui_zoom') applyCustomAccent();
});
const _aTheme = A.theme; A.theme = (...x) => { if (lk('skin') && lk('skin') !== 'default') { lkSet('skin', ''); } _aTheme(...x); applyLookExtra(); };
const _aAccent = A.accent; A.accent = (...x) => { lkSet('accent', ''); _aAccent(...x); };
const _renderLook = ui.render; ui.render = function () { const r = _renderLook.apply(this, arguments); applyCustomAccent(); const c = $('#lk_card'), f = $('#view .card[data-tab=look]'); if (c && f && f !== c) f.after(c); return r; };
applyLookExtra(); window.addEventListener('load', applyLookExtra);
