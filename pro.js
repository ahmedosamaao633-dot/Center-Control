/* ================= pro.js — صلاحيات + رسائل الأهالي + تقرير شهري + تحليل الأداء + شهادة المتفوق ================= */
'use strict';

Object.assign(DEF, { asstNoMobile: true, teacherEmail: '', asstEmails: '' });

/* ---------- أدوات مشتركة ---------- */
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const pct = v => v == null ? '—' : Math.round(v) + '%';
const prevMonth = m => { let [y, mm] = m.split('-').map(Number); mm--; if (!mm) { mm = 12; y--; } return y + '-' + pad(mm); };
const chkb = (id, v, t) => `<label style="display:inline-flex;gap:6px;align-items:center;margin:0 0 6px 14px"><input type="checkbox" id="${id}" ${v ? 'checked' : ''} style="width:auto">${t}</label>`;
const proRoutes = () => {
  if (routes.messages) return;
  const ent = Object.entries(routes); Object.keys(routes).forEach(k => delete routes[k]);
  ent.forEach(([k, r]) => {
    if (k === 'platform') {
      routes.insights = { t: 'تحليل الأداء', i: '🧠', g: 'المتابعة' };
      routes.monthly = { t: 'التقرير الشهري', i: '🗓', g: 'المتابعة', teacherOnly: true };
      routes.star = { t: 'متفوق الأسبوع', i: '🏆', g: 'المتابعة', teacherOnly: true };
      routes.messages = { t: 'رسائل الأهالي', i: '📨', g: 'المتابعة', teacherOnly: true };
    }
    routes[k] = r;
  });
};
proRoutes();

/* ---------- محرك التحليل (إحصاء على بيانات السنتر — بدون إرسال بيانات لأي جهة) ---------- */
function perf(s, from, to) {
  const att = all('attendance').filter(a => a.date >= from && a.date <= to);
  const gAtt = att.filter(a => a.groupId === s.groupId);
  const dates = [...new Set(gAtt.map(a => a.date))].sort();
  const mine = att.filter(a => a.studentId === s.id);
  const pres = new Set(mine.filter(a => a.status === 'p').map(a => a.date));
  const sessions = dates.length, present = dates.filter(d => pres.has(d)).length;
  let streak = 0; for (let i = dates.length - 1; i >= 0 && !pres.has(dates[i]); i--) streak++;
  const exams = all('scores').filter(x => x.studentId === s.id).map(x => { const e = get('exams', x.examId); return e && e.date >= from && e.date <= to && num(e.max) > 0 ? { pct: num(x.score) / num(e.max) * 100, name: e.name, date: e.date } : null; }).filter(Boolean);
  // الواجب اليومي: بيتسجل على سجل الحضور (d كامل / h ناقص / n لم يحل)
  const hwR = mine.filter(a => a.status === 'p' && a.hw).sort((a, b) => a.date.localeCompare(b.date)), c = k => hwR.filter(a => a.hw === k).length;
  const hw = { d: c('d'), h: c('h'), n: c('n'), total: hwR.length, last3n: hwR.length >= 3 && hwR.slice(-3).every(a => a.hw === 'n') };
  hw.rate = hw.total ? (hw.d + .5 * hw.h) / hw.total * 100 : null;
  return { sessions, present, absent: sessions - present, rate: sessions ? present / sessions * 100 : null, streak, late: mine.filter(a => a.status === 'p' && a.late).length, exams, exam: avg(exams.map(e => e.pct)), hw };
}
const AI = { days: +localStorage.getItem('aiDays') || 7 };
/* التقييم مبني على: الامتحانات (55%) ثم الواجب اليومي (30%) ثم الحضور (15%).
   الحضور وحده لا يطلّع تقييم ولا مستوى "متقدّم". لو مفيش امتحانات ولا واجب كفاية: "بيانات غير كافية". */
const EV_W = { exam: .55, hw: .30, att: .15 }, HW_MIN = 4;
function examEvidence(s, t, D) {
  const from = addDays(t, -((D <= 7 ? 45 : 90) - 1));
  const grp = {};
  const gMean = e => { // متوسط المجموعة في نفس الامتحان (لو 4 طلاب أو أكتر)
    const k = e.id + '|' + s.groupId; if (k in grp) return grp[k];
    const v = all('scores').filter(x => x.examId === e.id && get('students', x.studentId)?.groupId === s.groupId).map(x => num(x.score) / num(e.max) * 100);
    return grp[k] = v.length >= 4 ? avg(v) : null;
  };
  const list = all('scores').filter(x => x.studentId === s.id).map(x => { const e = get('exams', x.examId); if (!e || !(num(e.max) > 0) || e.date < from || e.date > t) return null; const p = num(x.score) / num(e.max) * 100, gm = gMean(e); return { pct: p, name: e.name, date: e.date, rel: gm == null ? null : p - gm }; }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
  const rec = list.slice(-3), prv = list.slice(-6, -3), w = rec.map((_, i) => i + 1);
  const recent = rec.length ? rec.reduce((a, x, i) => a + x.pct * w[i], 0) / w.reduce((a, b) => a + b, 0) : null;
  return { n: list.length, recent, prev: prv.length ? avg(prv.map(x => x.pct)) : null, rel: avg(rec.map(x => x.rel).filter(x => x != null)), last: list[list.length - 1] || null };
}
function analyze(s) {
  const t = today(), D = AI.days, cur = perf(s, addDays(t, -(D - 1)), t), prv = perf(s, addDays(t, -(2 * D - 1)), addDays(t, -D)), pay = payState(s, curMonth());
  const ex = examEvidence(s, t, D), hw = cur.hw, hwOk = hw.total >= HW_MIN, attOk = cur.rate != null && cur.sessions >= 3;
  const flags = [], tips = [], good = [];
  const add = (lv, txt, tip) => { flags.push({ lv, txt }); if (tip && !tips.includes(tip)) tips.push(tip); };
  // 1) الامتحانات (الأولوية)
  if (ex.n) {
    const few = ex.n < 2 ? ' (امتحان واحد فقط)' : '';
    if (ex.recent < 50) add(ex.n >= 2 ? 'hi' : 'md', 'مستوى الامتحانات ' + pct(ex.recent) + few, 'راجع أساسيات الدروس اللي اتخطأ فيها ومعاه تمارين إضافية، وحصة تقوية صغيرة لو أمكن.');
    else if (ex.recent < 65) add('md', 'مستوى الامتحانات ' + pct(ex.recent) + few, 'تمارين متدرجة وتصحيح أخطاء آخر امتحان معاه.');
    if (ex.prev != null && ex.n >= 2 && ex.prev - ex.recent >= 15) add('hi', 'الدرجات نزلت ' + Math.round(ex.prev - ex.recent) + ' نقطة عن الامتحانات اللي قبلها', 'قارن آخر الامتحانات وحدد الدروس اللي اتأثرت.');
    if (ex.rel != null && ex.rel <= -15) add('md', 'أقل من متوسط مجموعته بـ ' + Math.round(-ex.rel) + ' نقطة', 'ركّز عليه في الحصة وتابع مستواه مع المجموعة.');
    if (ex.n >= 2 && ex.recent >= 85) good.push('مستوى ممتاز في الامتحانات ' + pct(ex.recent));
    if (ex.prev != null && ex.n >= 2 && ex.recent - ex.prev >= 10) good.push('تحسّن ' + Math.round(ex.recent - ex.prev) + ' نقطة في الامتحانات');
    if (ex.rel != null && ex.rel >= 12 && ex.n >= 2) good.push('أعلى من متوسط مجموعته بـ ' + Math.round(ex.rel) + ' نقطة');
  }
  // 2) الواجب اليومي
  if (hwOk) {
    if (hw.rate < 50) add('hi', 'الواجب: ' + pct(hw.rate) + ' (' + hw.n + ' مرة ماحلش من ' + hw.total + ')', 'اتفق مع ولي الأمر على متابعة الواجب يوميًا.');
    else if (hw.rate < 70) add('md', 'الواجب ' + pct(hw.rate) + ' (ناقص أو غير محلول)', 'ذكّره بالواجب أول كل حصة.');
    if (hw.rate >= 90 && hw.total >= 6) good.push('مواظب على الواجب ' + pct(hw.rate));
  }
  if (hw.last3n) add('hi', 'ماحلش الواجب آخر 3 حصص ورا بعض', 'كلّم ولي الأمر النهارده قبل ما الواجب يتراكم.');
  // 3) الحضور (وزنه أقل، بيظهر كتنبيه بس)
  if (attOk) {
    if (cur.streak >= 3) add('hi', 'غايب ' + cur.streak + ' حصص ورا بعض', 'اتصل بولي الأمر النهارده قبل ما الغياب يتحول لتسرّب.');
    else if (cur.rate < 60) add('md', 'حضور ضعيف ' + pct(cur.rate) + ' (' + cur.present + '/' + cur.sessions + ')', 'اعرف سبب الغياب وحدد حصة تعويضية.');
    if (prv.rate != null && prv.sessions >= 3 && prv.rate - cur.rate >= 25) add('md', 'الحضور نزل ' + Math.round(prv.rate - cur.rate) + ' نقطة', 'اسأل ولي الأمر لو حصل تغيير في ظروفه.');
  }
  if ((pay.k === 'er' || pay.k === 'wa') && +today().slice(8) > 10) add('lo', 'اشتراك الشهر ' + (pay.k === 'er' ? 'غير مسدد' : 'مسدد جزئيًا'), 'ذكّر ولي الأمر بالاشتراك بلطف.');
  // التقييم والثقة: من الأدلة الأكاديمية فقط
  const parts = [[EV_W.exam, ex.n ? ex.recent : null], [EV_W.hw, hwOk ? hw.rate : null]].filter(x => x[1] != null), academic = parts.length > 0;
  if (academic && attOk) parts.push([EV_W.att, cur.rate]);
  const score = academic ? parts.reduce((a, x) => a + x[0] * x[1], 0) / parts.reduce((a, x) => a + x[0], 0) : null;
  const conf = !academic ? 'none' : (ex.n >= 3 && hw.total >= 8) || ex.n >= 4 ? 'high' : (ex.n >= 2 || hw.total >= 8) ? 'mid' : 'low';
  const hasHi = flags.some(f => f.lv === 'hi'), hasMd = flags.some(f => f.lv === 'md');
  const level = hasHi ? 'risk' : hasMd ? 'watch' : good.length ? 'good' : academic ? 'ok' : 'new';
  const sev = flags.reduce((a, f) => a + (f.lv === 'hi' ? 3 : f.lv === 'md' ? 2 : 0.5), 0);
  cur.exam = ex.recent; prv.exam = ex.prev; // للتوافق مع باقي الشاشات: متوسط آخر امتحانات (مرجّح للأحدث)
  return { s, cur, prv, pay, flags, tips, good, level, sev, score, conf, ex, hw, hwOk, attOk };
}
const CONF = { high: 'ثقة عالية', mid: 'ثقة متوسطة', low: 'ثقة منخفضة (أدلة قليلة)', none: '' };
const basis = x => [x.ex.n ? `${x.ex.n} امتحان (آخرهم ${pct(x.ex.recent)})` : 'لا امتحانات', x.hwOk ? `واجب ${pct(x.hw.rate)} من ${x.hw.total}` : (x.hw.total ? `واجب (${x.hw.total} تسجيل فقط)` : 'لا واجب مسجل'), x.attOk ? `حضور ${pct(x.cur.rate)}` : null].filter(Boolean).join(' · ');
const LV = { risk: ['er', 'محتاج تدخل'], watch: ['wa', 'تحت المتابعة'], good: ['ok', 'متقدّم'], ok: ['ok', 'مستقر'], new: ['', 'بيانات غير كافية'] };
const analyzeAll = () => activeStudents().map(analyze);
function parentNote(a) {
  const n = a.s.name;
  if (a.level === 'risk' || a.level === 'watch') return `السلام عليكم، بخصوص ${n}: ${a.flags.filter(f => f.lv !== 'lo').map(f => f.txt).join('، ')}. نحب نتعاون مع حضرتكم لتحسين المستوى.`;
  return `السلام عليكم، ${n} مستواه ${a.good.length ? 'ممتاز (' + a.good[0] + ')' : 'مستقر'}، بارك الله فيه.`;
}

/* ---------- لوحة التحليل في الشاشة الرئيسية ---------- */
const _vDash = V.dashboard;
V.dashboard = () => {
  const base = _vDash(); let panel = '';
  try { panel = aiPanel(); } catch (e) { console.error(e); }
  const i = base.indexOf('<div class="grid2">');
  return i < 0 ? base + panel : base.slice(0, i) + panel + base.slice(i);
};

V.insights = () => `<div class="bar"><select id="ig">${groupOpts(V._ig || '', 'كل المجموعات')}</select><select id="il"><option value="">كل المستويات</option><option value="risk">محتاج تدخل</option><option value="watch">تحت المتابعة</option><option value="good">متقدّم</option></select></div><div id="ilist"></div>`;
M.insights = () => {
  const draw = () => {
    const g = $('#ig').value, lv = $('#il').value; V._ig = g;
    const r = analyzeAll().filter(x => (!g || x.s.groupId === g) && (!lv || x.level === lv)).sort((a, b) => b.sev - a.sev);
    const ex = all('exams').map(e => { const v = all('scores').filter(x => x.examId === e.id).map(x => num(x.score) / (num(e.max) || 100) * 100); return v.length >= 3 ? { e, m: avg(v) } : null; }).filter(Boolean).sort((a, b) => a.m - b.m);
    const gs = all('groups').map(gr => { const v = activeStudents().filter(s => s.groupId === gr.id).map(s => perf(s, addDays(today(), -29), today()).rate).filter(x => x != null); return v.length ? { gr, m: avg(v) } : null; }).filter(Boolean).sort((a, b) => a.m - b.m);
    $('#ilist').innerHTML = `<div class="card"><h3>ملاحظات على مستوى السنتر</h3>
      ${ex[0] && ex[0].m < 60 ? `<div class="row"><div class="g">📝 أضعف نتيجة: <b>${esc(ex[0].e.name)}</b> (متوسط ${pct(ex[0].m)}) — يُفضَّل مراجعتها في الحصة.</div></div>` : ''}
      ${gs[0] ? `<div class="row"><div class="g">👥 أقل مجموعة حضورًا: <b>${esc(gs[0].gr.name)}</b> (${pct(gs[0].m)})${gs.length > 1 ? ` — أعلى مجموعة: ${esc(gs[gs.length - 1].gr.name)} (${pct(gs[gs.length - 1].m)})` : ''}</div></div>` : ''}
      ${!ex.length && !gs.length ? '<div class="empty">لسه مفيش بيانات كفاية.</div>' : ''}</div>
    <div class="card"><h3>الطلاب (${r.length})</h3>${r.slice(0, 150).map(x => {
      const wa = waLink(x.s.parentPhone || x.s.phone, parentNote(x));
      return `<div class="row" style="align-items:flex-start"><div class="g"><b>${esc(x.s.name)}</b> <span class="pill ${LV[x.level][0]}">${LV[x.level][1]}</span>
      <small>${esc(groupName(x.s.groupId))} · حضور ${pct(x.cur.rate)} (${x.cur.present}/${x.cur.sessions}) · امتحانات ${pct(x.cur.exam)}${x.prv.exam != null ? ' (قبلها ' + pct(x.prv.exam) + ')' : ''}</small>
      ${x.flags.map(f => `<small style="display:block;color:var(--${f.lv === 'hi' ? 'er' : f.lv === 'md' ? 'wa' : 'mu'})">• ${esc(f.txt)}</small>`).join('')}
      ${x.good.map(t => `<small style="display:block;color:var(--ok)">✔ ${esc(t)}</small>`).join('')}
      ${x.tips.map(t => `<small style="display:block;color:var(--pr)">💡 ${esc(t)}</small>`).join('')}</div>${wa ? `<a class="btn sm ghost" href="${wa}" target="_blank" rel="noopener">واتساب</a>` : ''}</div>`;
    }).join('') || '<div class="empty">لا يوجد</div>'}</div>
    <p style="font-size:12px;color:var(--mu)">التحليل بيعتمد على الحضور والامتحانات والاشتراك المسجّلين في البرنامج، وبيتحسب على جهازك.</p>`;
  };
  $('#ig').onchange = $('#il').onchange = draw; draw();
};

/* ---------- التقرير الشهري ---------- */
const monthDefault = () => +today().slice(8) <= 7 ? prevMonth(curMonth()) : curMonth();
function monthLast(m) { const [y, mm] = m.split('-').map(Number), t = today(); const end = y + '-' + pad(mm) + '-' + pad(new Date(y, mm, 0).getDate()); return end > t ? t : end; }
function monthReport(s, m) {
  const p = perf(s, m + '-01', monthLast(m)), pay = payState(s, m), a = analyze(s);
  const attS = p.sessions ? `حضر ${p.present} من ${p.sessions} حصة (${pct(p.rate)})${p.late ? ' منها ' + p.late + ' تأخير' : ''}` : 'لا توجد حصص مسجلة';
  const exS = p.exams.length ? `${p.exams.length} امتحان بمتوسط ${pct(p.exam)}` : 'لا توجد امتحانات';
  const payS = pay.k === 'na' ? 'بدون رسوم' : pay.k === 'ok' ? 'مسدد بالكامل' : `متبقي ${money(Math.max(0, pay.fee - pay.paid))}`;
  let rec = a.tips[0] || 'مستوى مستقر، نشجعه على الاستمرار والمذاكرة المنتظمة.';
  if (a.level === 'good') rec = 'أداء متميز، نشجعه على الاستمرار وحل مسائل أصعب.';
  return { p, params: [s.name, monthName(m), attS, exS, payS, rec, S().center], rec };
}
const monthStudents = g => activeStudents().filter(s => !g || s.groupId === g).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
function queueMonthly(m, list) {
  const r = { review: 0, queued: 0, skip: 0, dup: 0, cap: 0 };
  list.forEach(s => { const k = qWA('monthly', s, monthReport(s, m).params, 'mo_' + m + '_' + s.id); r[k] = (r[k] || 0) + 1; });
  return r;
}
V.monthly = () => {
  const m = V._mm || monthDefault();
  return `<div class="card"><h3>🗓 التقرير الشهري لولي الأمر</h3><div class="bar"><input type="month" id="mm" value="${m}" style="max-width:170px"><select id="mg">${groupOpts(V._mg || '', 'كل المجموعات')}</select><button class="btn" data-act="queueMonthly">جهّز رسائل الشهر</button></div>
  <small style="color:var(--mu)">الرسائل بتظهر في «رسائل الأهالي» للمراجعة قبل الإرسال (حسب نمط الإرسال في الإعدادات). الطالب ياخد رسالة واحدة للشهر.</small></div><div class="card" id="mlist"></div>`;
};
M.monthly = () => {
  const draw = () => {
    const m = $('#mm').value || monthDefault(), g = $('#mg').value; V._mm = m; V._mg = g;
    $('#mlist').innerHTML = monthStudents(g).slice(0, 200).map(s => {
      const r = monthReport(s, m), sent = mem.outbox.get('wa_mo_' + m + '_' + s.id), txt = waText('monthly', r.params), wa = waLink(s.parentPhone || s.phone, txt);
      return `<div class="row" style="align-items:flex-start"><div class="g"><b>${esc(s.name)}</b><small>${esc(r.params[2])} · ${esc(r.params[3])} · ${esc(r.params[4])}</small><small style="color:var(--pr)">💡 ${esc(r.rec)}</small>${sent ? `<small>الرسالة: ${esc(OB_ST[sent.status] || sent.status)}</small>` : ''}</div>${wa ? `<a class="btn sm ghost" href="${wa}" target="_blank" rel="noopener">يدوي</a>` : ''}</div>`;
    }).join('') || '<div class="empty">لا يوجد طلاب</div>';
  };
  $('#mm').onchange = $('#mg').onchange = draw; draw();
};
A.queueMonthly = () => {
  const m = $('#mm').value || monthDefault(), g = $('#mg').value;
  if (!S().waUrl) return toast('اضبط واتساب من الإعدادات الأول (أو استخدم زر «يدوي» لكل طالب)', true);
  const r = queueMonthly(m, monthStudents(g));
  toast(`تم تجهيز ${r.review + r.queued} رسالة${r.dup ? ' · موجودة قبل كده ' + r.dup : ''}${r.skip ? ' · مستبعد ' + r.skip : ''}`); ui.render();
};
setInterval(() => {
  try {
    const c = S(); if (!idb || !c.monthlyAuto || !waHere()) return;
    const t = today(), pm = prevMonth(curMonth()), k = 'moauto_' + pm;
    if (+t.slice(8) !== +c.monthlyDay || nowTime() < (c.monthlyTime || '10:00') || localStorage.getItem(k)) return;
    localStorage.setItem(k, '1'); const sv = STAGE; STAGE = ''; try { queueMonthly(pm, activeStudents()); } finally { STAGE = sv; }
  } catch (e) { }
}, 60000);
setInterval(() => { try { flushWA(); } catch (e) { } }, 20000);

/* ---------- مركز رسائل الأهالي ---------- */
const OB_ST = { review: 'تنتظر موافقتك', pending: 'في الإرسال', sent: 'اتبعتت ✅', failed: 'فشلت', cancelled: 'ملغية' };
const KIND_T = Object.fromEntries(WA_KINDS.map(([k, t]) => [k.toLowerCase(), t]));
V.messages = () => {
  const ob = [...mem.outbox.values()].filter(o => !o.deleted), by = s => ob.filter(o => o.status === s).sort((a, b) => b.at - a.at);
  const row = (o, acts) => `<div class="row" style="align-items:flex-start"><div class="g"><b>${esc(o.name || o.to)}</b> <span class="pill">${esc(KIND_T[o.kind] || o.kind)}</span><small style="white-space:normal">${esc(o.text || '')}</small><small>${new Date(o.at).toLocaleString('ar-EG')}${o.error ? ' · ' + esc(o.error) : ''}</small></div><div class="acts">${acts}</div></div>`;
  const rev = by('review'), pen = by('pending'), fail = by('failed'), sent = by('sent').slice(0, 25);
  const excl = activeStudents().filter(s => s.noWA);
  return `<div class="card"><h3>📨 تنتظر موافقتك (${rev.length})</h3>
    ${rev.length ? `<div class="bar"><button class="btn" data-act="waOkAll">✅ وافق على الكل</button><button class="btn er" data-act="waNoAll">إلغاء الكل</button></div>` : ''}
    ${rev.slice(0, 100).map(o => row(o, `<button class="btn sm" data-act="waOk" data-id="${o.id}">إرسال</button><button class="btn sm er" data-act="waNo" data-id="${o.id}">إلغاء</button>`)).join('') || '<div class="empty">مفيش رسائل منتظرة</div>'}
    <small style="color:var(--mu)">الرسائل بعد موافقتك بتتبعت من جهاز السنتر (المفعّل عليه الإرسال).${waHere() ? '' : ' <b>الجهاز ده مش جهاز الإرسال.</b>'}</small></div>
  ${pen.length ? `<div class="card"><h3>⏳ في الإرسال (${pen.length})</h3>${pen.slice(0, 30).map(o => row(o, `<button class="btn sm er" data-act="waNo" data-id="${o.id}">إلغاء</button>`)).join('')}</div>` : ''}
  ${fail.length ? `<div class="card"><h3>⚠️ فشلت (${fail.length})</h3>${fail.slice(0, 30).map(o => row(o, '')).join('')}<button class="btn sm ghost" data-act="retryWA">إعادة المحاولة</button></div>` : ''}
  <div class="card"><h3>📣 إعلان لأولياء الأمور</h3>
    <div class="bar"><select id="nt_g">${groupOpts('', 'كل المجموعات')}</select></div>
    <div class="f"><label>نص الإعلان (سطر واحد)</label><input id="nt_t" maxlength="300" placeholder="مثال: الحصة بكرة هتبدأ الساعة 5 بدل 4"></div>
    <button class="btn" data-act="sendNotice">جهّز الإعلان</button><small style="display:block;color:var(--mu);margin-top:4px">لازم قالب «center_notice» معتمد من Meta (راجع WHATSAPP-SETUP.md).</small></div>
  <div class="card"><h3>🚫 طلاب مستثنون من الرسائل (${excl.length})</h3>
    <div class="bar"><select id="ex_s">${optList(activeStudents().sort((a, b) => a.name.localeCompare(b.name, 'ar')).map(s => ({ v: s.id, t: s.name + ' — ' + s.code })), '', 'اختار طالب')}</select><button class="btn" data-act="exAdd">استثناء</button></div>
    ${excl.map(s => `<div class="row"><div class="g"><b>${esc(s.name)}</b></div><button class="btn sm ghost" data-act="exDel" data-id="${s.id}">رجّعه</button></div>`).join('')}</div>
  ${sent.length ? `<div class="card"><h3>✅ آخر ما اتبعت</h3>${sent.map(o => row(o, '')).join('')}</div>` : ''}`;
};
const setOb = (id, st) => { const o = mem.outbox.get(id); if (o) save('outbox', { ...o, status: st }); };
A.waOk = a => { setOb(a.id, 'pending'); flushWA(); ui.render(); };
A.waNo = a => { setOb(a.id, 'cancelled'); ui.render(); };
A.waOkAll = () => confirmBox('إرسال كل الرسائل المنتظرة؟', () => { [...mem.outbox.values()].filter(o => o.status === 'review').forEach(o => save('outbox', { ...o, status: 'pending' })); flushWA(); ui.render(); }, 'إرسال');
A.waNoAll = () => confirmBox('إلغاء كل الرسائل المنتظرة؟ (مش هتتبعت)', () => { [...mem.outbox.values()].filter(o => o.status === 'review').forEach(o => save('outbox', { ...o, status: 'cancelled' })); ui.render(); }, 'إلغاء الكل');
A.sendNotice = () => {
  const t = $('#nt_t').value.trim(), g = $('#nt_g').value; if (!t) return toast('اكتب نص الإعلان', true); if (!S().waUrl) return toast('اضبط واتساب من الإعدادات', true);
  const id = uid(), list = activeStudents().filter(s => !g || s.groupId === g), r = { review: 0, queued: 0 };
  list.forEach(s => { const k = qWA('notice', s, [S().center, t], 'nt_' + id + '_' + s.id); if (r[k] !== undefined) r[k]++; });
  toast(`تم تجهيز ${r.review + r.queued} رسالة`); ui.render();
};
A.exAdd = () => { const id = $('#ex_s').value; if (!id) return; const s = get('students', id); save('students', { ...s, noWA: true }); ui.render(); };
A.exDel = a => { const s = get('students', a.id); if (s) save('students', { ...s, noWA: false }); ui.render(); };

/* ---------- متفوق الأسبوع ---------- */
function weekRank(end, g) {
  const from = addDays(end, -6);
  return activeStudents().filter(s => !g || s.groupId === g).map(s => {
    const p = perf(s, from, end); if (!p.sessions || p.present === 0) return null;
    const ex = p.exam, a = p.rate, sc = ex != null ? 0.65 * ex + 0.35 * a : 0.7 * a;
    return { s, p, ex, att: a, score: sc - p.late * 1.5 };
  }).filter(Boolean).sort((a, b) => b.score - a.score || (b.att - a.att));
}
function drawCert(name, week, note) {
  const W = 1600, H = 1131, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.direction = 'rtl'; x.textAlign = 'center';
  const F = (w, sz) => `${w} ${sz}px Tajawal, Tahoma, "Segoe UI", sans-serif`, gold = '#b8860b', navy = '#14305c';
  x.fillStyle = '#fffdf6'; x.fillRect(0, 0, W, H);
  x.strokeStyle = navy; x.lineWidth = 14; x.strokeRect(40, 40, W - 80, H - 80); x.strokeStyle = gold; x.lineWidth = 4; x.strokeRect(68, 68, W - 136, H - 136);
  [[68, 68], [W - 68, 68], [68, H - 68], [W - 68, H - 68]].forEach(([a, b]) => { x.fillStyle = gold; x.beginPath(); x.arc(a, b, 16, 0, 7); x.fill(); });
  x.fillStyle = navy; x.font = F('700', 44); x.fillText(S().center || '', W / 2, 190);
  x.fillStyle = gold; x.font = F('800', 120); x.fillText('شهادة تقدير', W / 2, 340);
  x.fillStyle = '#444'; x.font = F('500', 44); x.fillText('تتشرف إدارة السنتر بمنح هذه الشهادة للطالب المتفوق', W / 2, 450);
  x.fillStyle = navy; let sz = 100; x.font = F('800', sz); while (x.measureText(name).width > W - 300 && sz > 40) { sz -= 4; x.font = F('800', sz); } x.fillText(name, W / 2, 600);
  x.strokeStyle = gold; x.lineWidth = 3; x.beginPath(); x.moveTo(400, 640); x.lineTo(W - 400, 640); x.stroke();
  x.fillStyle = '#333'; x.font = F('500', 46); x.fillText(note || 'تقديرًا لتفوقه والتزامه', W / 2, 740);
  x.fillStyle = gold; x.font = F('700', 44); x.fillText('متفوق الأسبوع — ' + week, W / 2, 830);
  x.fillStyle = navy; x.font = F('600', 40); x.fillText('مستر ' + (S().teacher || ''), W - 360, 990); x.fillText('التوقيع', 360, 990);
  x.strokeStyle = '#999'; x.lineWidth = 2; x.beginPath(); x.moveTo(W - 560, 1010); x.lineTo(W - 160, 1010); x.moveTo(160, 1010); x.lineTo(560, 1010); x.stroke();
  return c;
}
V.star = () => `<div class="card"><h3>🏆 متفوق الأسبوع</h3><div class="bar"><input type="date" id="sd" value="${V._sd || today()}" style="max-width:170px"><select id="sg">${groupOpts(V._sg || '', 'كل المجموعات')}</select></div>
  <small style="color:var(--mu)">الترتيب بيعتمد على امتحانات وحضور آخر 7 أيام (التأخير بيخصم شوية). اختار الطالب واكتب عبارة التقدير.</small><div id="srank"></div></div>
  <div class="card"><div class="f"><label>عبارة التقدير</label><input id="sn" value="تقديرًا لتفوقه والتزامه وحسن أخلاقه"></div><canvas id="scv" style="width:100%;border:1px solid var(--br);border-radius:10px"></canvas>
  <div class="bar" style="margin-top:10px"><button class="btn" data-act="starDl">⬇️ تنزيل الصورة</button><button class="btn ghost" data-act="starPrint">🖨 طباعة</button><button class="btn" data-act="starSend">📲 إرسال لولي الأمر</button><a class="btn ghost" id="swa" target="_blank" rel="noopener">واتساب يدوي</a></div></div>`;
let STAR = { sid: '' };
M.star = () => {
  const paint = async () => {
    const s = get('students', STAR.sid), cv = $('#scv'); if (!cv) return;
    if (!s) { cv.width = 10; cv.height = 10; return; }
    try { await document.fonts?.ready; } catch (e) { }
    const end = V._sd || today(), wk = addDays(end, -6) + ' إلى ' + end, c = drawCert(s.name, wk, $('#sn').value); cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0);
    const wa = waLink(s.parentPhone || s.phone, waText('star', [s.name, wk, $('#sn').value])), a = $('#swa'); if (a) { a.href = wa || '#'; a.style.display = wa ? '' : 'none'; }
  };
  const draw = () => {
    const end = $('#sd').value || today(), g = $('#sg').value; V._sd = end; V._sg = g;
    const r = weekRank(end, g).slice(0, 8); if (!r.find(x => x.s.id === STAR.sid)) STAR.sid = r[0]?.s.id || '';
    $('#srank').innerHTML = r.map((x, i) => `<label class="row" style="cursor:pointer"><input type="radio" name="sp" value="${x.s.id}" ${x.s.id === STAR.sid ? 'checked' : ''} style="width:auto"><div class="g"><b>${i + 1}. ${esc(x.s.name)}</b><small>${esc(groupName(x.s.groupId))} · امتحانات ${pct(x.ex)} · حضور ${pct(x.att)}</small></div><span class="pill ok">${Math.round(x.score)}</span></label>`).join('') || '<div class="empty">مفيش بيانات حضور في الأسبوع ده</div>';
    $$('input[name=sp]').forEach(e => e.onchange = () => { STAR.sid = e.value; paint(); }); paint();
  };
  $('#sd').onchange = $('#sg').onchange = draw; $('#sn').oninput = paint; draw();
};
const certBlob = (type = 'image/jpeg') => new Promise(r => $('#scv').toBlob(r, type, 0.92));
A.starDl = async () => { const s = get('students', STAR.sid); if (!s) return; const b = await certBlob(), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'شهادة_' + s.name + '.jpg'; a.click(); };
A.starPrint = () => { const s = get('students', STAR.sid); if (!s) return; printHtml(`<img src="${$('#scv').toDataURL('image/jpeg', .92)}" style="width:100%">`, 'A4 landscape'); };
A.starSend = async () => {
  const s = get('students', STAR.sid); if (!s) return toast('اختار طالب', true);
  const c = S(); if (!c.waUrl || !c.waSecret) return toast('اضبط رابط الـ Worker والرمز السري في الإعدادات', true);
  if (!intlPhone(s.parentPhone || s.phone)) return toast('مفيش رقم لولي الأمر', true);
  const end = V._sd || today(), week = addDays(end, -6) + ' إلى ' + end, note = $('#sn').value;
  toast('جاري رفع الشهادة...');
  try {
    const b = await certBlob(), data = await new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(b); });
    const r = await fetch(c.waUrl.replace(/\/+$/, '') + '/media', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Secret': c.waSecret }, body: JSON.stringify({ mime: 'image/jpeg', data }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.id) throw new Error(j.error?.message || r.status);
    const k = qWA('star', s, [s.name, week, note], 'star_' + end + '_' + s.id, { mediaId: j.id });
    toast(k === 'review' ? 'الرسالة في «رسائل الأهالي» تنتظر موافقتك ✅' : k === 'queued' ? 'في الإرسال ✅' : k === 'dup' ? 'اتبعتت قبل كده لنفس الطالب والأسبوع' : 'الرسالة مستبعدة (راجع إعدادات الإرسال)', k === 'skip');
  } catch (e) { toast('تعذر رفع الشهادة: ' + (e.message || e), true); }
};

/* ---------- الإعدادات: الصلاحيات + التحكم في الرسائل ---------- */
const _vSet2 = V.settings;
V.settings = () => {
  const s = S(), m = k => s['waMode' + k] || 'auto';
  return _vSet2() + `
  <div class="card"><h3>👥 المدرس والمساعدين</h3>
    <p style="color:var(--mu);font-size:13px;margin-bottom:8px">المدرس: كل الصلاحيات. المساعد: يضيف ويعدّل بس — <b>أي مسح</b> للمدرس فقط، وصفحات الإعدادات والمنصة ورسائل الأهالي مخفية عنه.</p>
    <div class="row"><div class="g"><b>الرقم السري للمدرس</b><small>${localStorage.pin ? 'مفعّل ✅' : 'غير مفعّل — فعّله من «القفل» الأول'}</small></div></div>
    <div class="grid2">${fld('الرقم السري للمساعد', 'pa', '', 'password', 'placeholder="' + (localStorage.pinA ? '•••• (اكتب جديد للتغيير)' : 'اتركه فاضي لو مفيش') + '" autocomplete="new-password"')}<div class="f"><label>&nbsp;</label><button class="btn" data-act="setPinA">حفظ رقم المساعد</button></div></div>
    <div>${chkb('as_nm', s.asstNoMobile !== false, 'منع المساعد من الدخول من الموبايل (التطبيق للمدرس فقط)')}</div>
    <small style="color:var(--mu)">الأرقام السرية محفوظة على كل جهاز لوحده: اضبط رقم المساعد على جهازه وإنت مسجّل دخول كمدرس.</small>
    <hr style="margin:10px 0;border:0;border-top:1px solid var(--br)">
    <b style="font-size:13px">حماية حقيقية على السحابة (Firebase)</b>
    <div class="grid2">${fld('إيميل المدرس', 'te', s.teacherEmail, 'email')}${fld('إيميلات المساعدين (مفصولة بفاصلة)', 'ae', s.asstEmails)}</div>
    <div class="bar"><button class="btn" data-act="saveRoles">حفظ</button><button class="btn ghost" data-act="genRules">توليد قواعد Firestore</button></div></div>
  <div class="card"><h3>🎛 التحكم في رسائل الأهالي</h3>
    <p style="color:var(--mu);font-size:13px;margin-bottom:8px">لكل نوع رسالة: <b>تلقائي</b> (تتبعت فورًا) · <b>بعد موافقتي</b> (تظهر في «رسائل الأهالي») · <b>مقفول</b>.</p>
    ${WA_KINDS.filter(([k]) => k !== 'Daily').map(([k, t]) => `<div class="row"><div class="g"><b>${t}</b></div><select id="cm_${k}" style="max-width:150px">${['auto|تلقائي', 'approve|بعد موافقتي', 'off|مقفول'].map(o => { const [v, l] = o.split('|'); return `<option value="${v}"${m(k) === v ? ' selected' : ''}>${l}</option>`; }).join('')}</select></div>`).join('')}
    <div style="margin-top:8px">${chkb('cq_on', s.waQuiet, 'ساعات هدوء (مفيش إرسال فيها، وبتتبعت بعدها)')}</div>
    <div class="grid2">${fld('من', 'cq_f', s.waQuietFrom, 'time')}${fld('إلى', 'cq_t', s.waQuietTo, 'time')}</div>
    ${fld('أقصى عدد رسائل حضور/دفع للطالب في اليوم (0 = بدون حد)', 'cc_cap', s.waCapDay, 'number')}
    <b style="font-size:13px">مجموعات مستثناة من الرسائل:</b><div>${all('groups').map(g => chkb('cx_' + g.id, (s.waExclGroups || []).includes(g.id), esc(g.name))).join('') || '<small>لا توجد مجموعات</small>'}</div>
    <hr style="margin:10px 0;border:0;border-top:1px solid var(--br)"><b style="font-size:13px">التقرير الشهري التلقائي</b>
    <div>${chkb('cm_auto', s.monthlyAuto, 'جهّز تقرير الشهر اللي فات تلقائي (على جهاز الإرسال)')}</div>
    <div class="grid2">${fld('يوم الشهر', 'cm_day', s.monthlyDay, 'number')}${fld('الوقت', 'cm_time', s.monthlyTime, 'time')}</div>
    <button class="btn" data-act="saveCtl">حفظ التحكم</button></div>`;
};
A.setPinA = () => {
  const p = $('#pa').value; if (!p) { localStorage.removeItem('pinA'); toast('تم إلغاء رقم المساعد'); return; }
  if (!localStorage.pin) return toast('فعّل رقم المدرس الأول (القفل)', true);
  if (hashPin(p) === localStorage.pin) return toast('لازم يختلف عن رقم المدرس', true);
  localStorage.pinA = hashPin(p); $('#pa').value = ''; toast('تم حفظ رقم المساعد ✅');
};
A.saveRoles = () => { setS({ asstNoMobile: $('#as_nm').checked, teacherEmail: $('#te').value.trim(), asstEmails: $('#ae').value.trim() }); toast('تم الحفظ ✅'); };
A.saveCtl = () => {
  const p = { waQuiet: $('#cq_on').checked, waQuietFrom: $('#cq_f').value || '22:00', waQuietTo: $('#cq_t').value || '07:00', waCapDay: num($('#cc_cap').value), waExclGroups: all('groups').filter(g => $('#cx_' + g.id)?.checked).map(g => g.id), monthlyAuto: $('#cm_auto').checked, monthlyDay: num($('#cm_day').value) || 1, monthlyTime: $('#cm_time').value || '10:00' };
  WA_KINDS.filter(([k]) => k !== 'Daily').forEach(([k]) => { p['waMode' + k] = $('#cm_' + k).value; });
  setS(p); toast('تم الحفظ ✅'); flushWA();
};
function rulesText() {
  const s = S(), q = e => "'" + String(e).trim().toLowerCase().replace(/'/g, '') + "'", T = q(s.teacherEmail || 'teacher@example.com');
  const A_ = String(s.asstEmails || '').split(',').map(x => x.trim()).filter(Boolean).map(q).join(', ');
  const col = t => `    match /edu_${t}/{id} {
      allow read: if isTeacher() || isAsst();
      allow create: if isTeacher() || isAsst();
      allow update: if isTeacher() || (isAsst() && request.resource.data.get('deleted', false) == false);
      allow delete: if isTeacher();
    }`;
  return `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isTeacher() { return request.auth != null && request.auth.token.email.lower() == ${T}; }
    function isAsst() { return request.auth != null && request.auth.token.email.lower() in [${A_}]; }
${SYNC.map(col).join('\n')}
  }
}`;
}
A.genRules = () => {
  if (!S().teacherEmail) return toast('اكتب إيميل المدرس واحفظ الأول', true);
  modal('قواعد Firestore', `<p style="font-size:13px;margin-bottom:6px">انسخها في Firebase ← Firestore ← Rules ← Publish. بتمنع المساعد من المسح أو تعليم أي سجل «محذوف» حتى لو فتح أدوات المتصفح.</p><textarea readonly id="rtxt" style="width:100%;height:260px;direction:ltr;font-family:monospace;font-size:12px">${esc(rulesText())}</textarea>`, [{ t: 'نسخ', f: () => { $('#rtxt').select(); document.execCommand('copy'); toast('تم النسخ ✅'); return false; } }, { t: 'إغلاق', cls: 'ghost' }]);
};

/* ---------- الدفع: شهر كامل أو بالحصة ---------- */
A.payFor = a => {
  const s = get('students', a.id), g = get('groups', s.groupId), st = payState(s, PY.m), rest = Math.max(0, st.fee - st.paid), price0 = num(g?.sessionFee) || num((S().yearCfg || {})[s.yearId || g?.yearId]?.sessionFee) || num(S().sessionFee) || '';
  modal('دفع — ' + esc(s.name), `<p>${esc(monthName(PY.m))} · المطلوب ${money(st.fee)} · المدفوع ${money(st.paid)}</p>
    ${sel('طريقة الدفع', 'mode', '<option value="month">شهر كامل / المتبقي</option><option value="session">بالحصة</option>')}
    <div id="pm_month">${fld('المبلغ', 'amount', rest || st.fee || '', 'number', 'inputmode="decimal"')}</div>
    <div id="pm_sess" hidden><div class="grid2">${fld('عدد الحصص', 'sessions', 1, 'number', 'min="1" inputmode="numeric"')}${fld('سعر الحصة', 'price', price0, 'number', 'inputmode="decimal"')}</div><p>الإجمالي: <b id="pm_tot">—</b></p></div>
    ${fld('خصم خاص للطالب %', 'sdisc', s.disc || 0, 'number', 'min="0" max="100"')}${fld('ملاحظة', 'note', '')}`,
    [{ t: 'تسجيل + وصل', fn: d => {
      if (num(d.sdisc) !== num(s.disc)) save('students', { ...s, disc: Math.max(0, Math.min(100, num(d.sdisc))) });
      const ses = d.mode === 'session', n = Math.max(1, Math.round(num(d.sessions))), price = num(d.price), amt = ses ? n * price : num(d.amount);
      if (amt <= 0) return toast(ses ? 'اكتب عدد الحصص وسعر الحصة' : 'اكتب المبلغ', true);
      const rec = { id: uid(), studentId: s.id, month: PY.m, amount: amt, date: today(), time: nowTime(), receiptNo: nextReceipt(), type: 'fee', note: d.note };
      if (ses) { rec.mode = 'session'; rec.sessions = n; rec.price = price; if (g && price && num(g.sessionFee) !== price) save('groups', { ...g, sessionFee: price }); }
      const p = save('payments', rec); toast('تم تسجيل الدفع ✅');
      qWA('pay', s, [s.name, ses ? n + ' حصة — ' + monthName(PY.m) : monthName(PY.m), money(amt)], 'pay_' + p.id); drawPay(); showReceipt(p);
    } }]);
  const upd = () => { const ses = $('#modal [name=mode]').value === 'session'; $('#pm_month').hidden = ses; $('#pm_sess').hidden = !ses; $('#pm_tot').textContent = money(num($('#modal [name=sessions]').value) * num($('#modal [name=price]').value)); };
  $$('#modal [name=mode],#modal [name=sessions],#modal [name=price]').forEach(e => { e.onchange = e.oninput = upd; });
};

/* ---------- المصروفات: اسم الموظف + تقرير المرتبات ---------- */
V.expenses = () => {
  const l = all('expenses').filter(e => e.date?.slice(0, 7) === EX.m).sort((a, b) => b.date.localeCompare(a.date));
  const sal = {}; l.filter(e => e.category === 'مرتبات').forEach(e => { const k = e.staff || 'بدون اسم'; sal[k] = (sal[k] || 0) + num(e.amount); });
  const byCat = {}; l.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + num(e.amount); });
  return `<div class="bar"><input type="month" id="em" value="${EX.m}" style="max-width:170px"><button class="btn" data-act="addExp">+ مصروف</button></div>
  <div class="stats"><div class="stat"><small>إجمالي الشهر</small><b>${money(l.reduce((a, e) => a + num(e.amount), 0))}</b></div></div>
  ${Object.keys(byCat).length ? `<div class="card"><h3>حسب الفئة</h3>${Object.entries(byCat).map(([k, v]) => `<div class="row"><div class="g">${esc(k)}</div><b>${money(v)}</b></div>`).join('')}</div>` : ''}
  ${Object.keys(sal).length ? `<div class="card"><h3>👥 المرتبات حسب الموظف</h3>${Object.entries(sal).map(([k, v]) => `<div class="row"><div class="g">${esc(k)}</div><b>${money(v)}</b></div>`).join('')}</div>` : ''}
  <div class="card">${l.map(e => `<div class="row"><div class="g"><b>${esc(e.category)}${e.staff ? ' — ' + esc(e.staff) : ''} — ${money(e.amount)}</b><small>${esc(e.date)} ${esc(e.note || '')}</small></div><div class="acts"><button class="ib" data-act="expPrint" data-id="${e.id}" title="إيصال صرف">🖨</button><button class="ib" data-act="delExp" data-id="${e.id}">🗑</button></div></div>`).join('') || '<div class="empty">لا توجد مصروفات</div>'}</div>`;
};
A.addExp = () => {
  const names = [...new Set(all('expenses').map(e => e.staff).filter(Boolean))];
  modal('مصروف جديد', sel('الفئة', 'category', optList(['إيجار', 'مرتبات', 'تصوير وطباعة', 'كهرباء ومياه', 'أخرى'].map(x => ({ v: x, t: x })), ''))
    + `<div id="ex_st" hidden>${fld('اسم الموظف / المساعد', 'staff', '', 'text', 'list="ex_names" autocomplete="off"')}<datalist id="ex_names">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>`
    + fld('المبلغ', 'amount', '', 'number') + fld('التاريخ', 'date', today(), 'date') + sel('المرحلة', 'yearId', yearOpts(STAGE, 'عام (بدون مرحلة)')) + fld('ملاحظة', 'note', ''),
    [{ t: 'حفظ + إيصال', fn: d => { if (num(d.amount) <= 0) return toast('اكتب المبلغ', true); const e = save('expenses', { id: uid(), category: d.category, amount: num(d.amount), date: d.date || today(), note: d.note, staff: d.category === 'مرتبات' ? d.staff : '', yearId: d.yearId || '', voucherNo: nextVoucher() }); closeModal(); ui.render(); showVoucher(e); } }]);
  const c = $('#modal [name=category]'); c.onchange = () => { $('#ex_st').hidden = c.value !== 'مرتبات'; };
};

/* ---------- مفاتيح الوصول السريع (بتتخصص من الإعدادات) ---------- */
const QK_CAT = [
  { id: 'attendance', t: 'تسجيل حضور', i: '✅', go: 'attendance' }, { id: 'payments', t: 'تسجيل دفع', i: '💰', go: 'payments' }, { id: 'students', t: 'الطلاب', i: '👥', go: 'students' },
  { id: 'addStudent', t: '+ طالب', i: '➕', act: 'addStudent' }, { id: 'addExp', t: '+ مصروف', i: '🧾', act: 'addExp' }, { id: 'otherPay', t: 'دفعة أخرى', i: '💵', act: 'otherPay' },
  { id: 'addExam', t: '+ امتحان', i: '📝', act: 'addExam' }, { id: 'addGroup', t: '+ مجموعة', i: '🗂', act: 'addGroup' },
  { id: 'groups', t: 'المجموعات', i: '🗂', go: 'groups' }, { id: 'treasury', t: 'الخزنة اليومية', i: '🏦', go: 'treasury' }, { id: 'expenses', t: 'المصروفات', i: '🧾', go: 'expenses' },
  { id: 'exams', t: 'الامتحانات', i: '📝', go: 'exams' }, { id: 'reports', t: 'التقارير', i: '📊', go: 'reports' }, { id: 'cards', t: 'طباعة الكروت', i: '🪪', go: 'cards' }, { id: 'codes', t: 'أكواد الطلاب', i: '🔑', go: 'codes' },
  { id: 'insights', t: 'تحليل الأداء', i: '🧠', go: 'insights' }, { id: 'monthly', t: 'التقرير الشهري', i: '🗓', go: 'monthly', teacher: 1 }, { id: 'star', t: 'متفوق الأسبوع', i: '🏆', go: 'star', teacher: 1 },
  { id: 'messages', t: 'رسائل الأهالي', i: '📨', go: 'messages', teacher: 1 }, { id: 'settings', t: 'الإعدادات', i: '⚙️', go: 'settings', teacher: 1 }
];
const QK_DEF = [{ id: 'attendance', key: 'A' }, { id: 'payments', key: 'P' }, { id: 'addStudent', key: 'N' }, { id: 'addExp', key: 'E' }, { id: 'insights', key: 'I' }];
let qkList = () => { const q = S().quick; return (Array.isArray(q) ? q : QK_DEF).map(x => ({ ...x, c: QK_CAT.find(c => c.id === x.id) })).filter(x => x.c && (isTeacher() || !x.c.teacher)); };
function qkRun(c) { if (c.go) location.hash = '#/' + c.go; else if (A[c.act]) A[c.act]({}, null); }
A.qk = a => { const c = QK_CAT.find(x => x.id === a.id); if (c) qkRun(c); };
document.addEventListener('keydown', e => {
  if (!e.altKey || e.ctrlKey || e.metaKey || !/^(Key|Digit)/.test(e.code) || !$('#lock')?.hidden) return;
  const k = e.code.replace(/^(Key|Digit)/, ''), x = qkList().find(q => (q.key || '').toUpperCase() === k);
  if (x) { e.preventDefault(); if ($('#modal .ov')) closeModal(); qkRun(x.c); }
});
const _vDash2 = V.dashboard;
V.dashboard = () => {
  const h = new Date().getHours(), hi = h < 12 ? 'صباح الخير' : h < 18 ? 'مساء الخير' : 'مساء النور', q = qkList();
  const head = `<div class="hero"><div><small>${new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })}</small><h2>${hi}${isTeacher() && S().teacher ? '، مستر ' + esc(S().teacher) : ''} 👋</h2></div></div>`
    + (q.length ? `<div class="qk">${q.map(x => `<button class="qk-i" data-act="qk" data-id="${x.id}"><span class="qk-ic">${x.c.i}</span><b>${esc(x.c.t)}</b>${x.key ? `<kbd>Alt+${esc(String(x.key).toUpperCase())}</kbd>` : ''}</button>`).join('')}</div>` : '');
  return head + _vDash2();
};
const _vSet3 = V.settings;
V.settings = () => {
  const cur = Array.isArray(S().quick) ? S().quick : QK_DEF, on = new Map(cur.map(x => [x.id, x.key || ''])), ord = [...cur.map(x => x.id), ...QK_CAT.map(c => c.id).filter(id => !on.has(id))];
  return _vSet3() + `<div class="card"><h3>⚡ مفاتيح الوصول السريع</h3>
    <p style="color:var(--mu);font-size:13px;margin-bottom:8px">اختار الأزرار اللي تظهر في أول الشاشة الرئيسية ورتّبها، وحدد حرف لكل واحد (اختصار <b>Alt + الحرف</b> على الكمبيوتر).</p>
    <div id="qk_list">${ord.map(id => { const c = QK_CAT.find(x => x.id === id); return c ? `<div class="row qk-row" data-id="${id}"><input type="checkbox" class="qk-on" ${on.has(id) ? 'checked' : ''} style="width:auto"><span>${c.i}</span><div class="g">${esc(c.t)}</div><input class="qk-key" maxlength="1" value="${esc(on.get(id) || '')}" placeholder="حرف" style="width:64px;text-align:center;text-transform:uppercase"><button class="ib" data-act="qkUp">▲</button><button class="ib" data-act="qkDn">▼</button></div>` : ''; }).join('')}</div>
    <div class="bar" style="margin-top:8px"><button class="btn" data-act="qkSave">حفظ</button><button class="btn ghost" data-act="qkReset">الافتراضي</button></div></div>`;
};
A.qkUp = (a, e) => { const r = e.target.closest('.qk-row'), p = r.previousElementSibling; if (p) r.parentNode.insertBefore(r, p); };
A.qkDn = (a, e) => { const r = e.target.closest('.qk-row'), n = r.nextElementSibling; if (n) r.parentNode.insertBefore(n, r); };
A.qkSave = () => {
  const q = [], used = new Set();
  for (const r of $$('#qk_list .qk-row')) {
    if (!r.querySelector('.qk-on').checked) continue;
    const key = r.querySelector('.qk-key').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (key && used.has(key)) return toast('الحرف ' + key + ' مكرر', true);
    if (key) used.add(key); q.push({ id: r.dataset.id, key });
  }
  setS({ quick: q }); toast('تم الحفظ ✅'); ui.render();
};
A.qkReset = () => { setS({ quick: QK_DEF }); ui.render(); };
