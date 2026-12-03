/* Control de Estudios – Postgrado UCV. Sin dependencias; datos en localStorage. */
(() => {
"use strict";

/* ───────────── utilidades ───────────── */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const z = n => String(n).padStart(2, "0");
const fmt = d => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const today = () => fmt(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return fmt(d); };
const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 864e5);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uid = () => Math.random().toString(36).slice(2, 9);
const hash = s => { let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); };
const fmtDate = s => parse(s).toLocaleDateString("es", { day: "numeric", month: "short" });
const ivLabel = n => n <= 0 ? "hoy" : n < 30 ? `${n} d` : n < 365 ? `${Math.round(n / 30)} m` : `${(n / 365).toFixed(1)} a`;

/* ───────────── temario plano ───────────── */
const ALL = [];
const AREAS = TEMARIO.map((a, ai) => {
  a.groups.forEach((g, gi) => g.topics.forEach(t => {
    const [title, detail] = Array.isArray(t) ? t : [t, ""];
    ALL.push({ id: hash(a.id + "|" + g.name + "|" + title), title, detail, area: a.id, areaIdx: ai, group: g.name, kind: g.kind || a.kind, order: ALL.length });
  }));
  return a;
});
const BY_ID = Object.fromEntries(ALL.map(t => [t.id, t]));
const AREA = Object.fromEntries(AREAS.map(a => [a.id, a]));

/* ───────────── estado ───────────── */
const KEY = "postgrado-ucv-v1";
const DEF_SETTINGS = { examDate: "2027-07-25", newPerDay: 3, interleave: true, focusArea: "", work: 25, rest: 5, bufferDays: 14 };
let S = load();
function load() {
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.topics) { o.settings = { ...DEF_SETTINGS, ...o.settings }; o.log ||= {}; return o; } } catch (e) {}
  return { settings: { ...DEF_SETTINGS }, topics: {}, log: {} };
}
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const ts = id => S.topics[id];                                   // lectura
const mut = id => (S.topics[id] ||= { studied: false, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: today(), notes: "", cards: [], checks: {}, star: false, minutes: 0 });
const lg = () => (S.log[today()] ||= { reviews: 0, minutes: 0, fresh: 0 });
const isDue = t => { const s = ts(t.id); return !!s && s.studied && s.due <= today(); };
const stageOf = t => { const s = ts(t.id); if (!s || !s.studied) return "new"; return s.interval >= 21 ? "mastered" : s.reps >= 1 ? "review" : "learning"; };
const STAGE = { new: "Sin estudiar", learning: "1.ª pasada", review: "En repaso", mastered: "Dominado" };

/* ───────────── repaso espaciado (SM-2 adaptado) ───────────── */
const TBL = { topic: { 0: [1, 3, 5], 1: [3, 7, 10] }, card: { 0: [1, 2, 4], 1: [3, 6, 9] } };
function schedule(o, q, kind) {                 // q: 1 otra vez · 2 difícil · 3 bien · 4 fácil
  const r = { ease: o.ease, interval: o.interval, reps: o.reps, lapses: o.lapses };
  if (q === 1) { r.reps = 0; r.lapses++; r.interval = 0; r.ease = Math.max(1.3, r.ease - 0.2); }
  else {
    const tbl = TBL[kind][r.reps];
    if (tbl) r.interval = tbl[q - 2];
    else {
      const mult = q === 2 ? 1.2 : q === 3 ? r.ease : r.ease * 1.35;
      r.interval = Math.max(r.interval + 1, Math.round(r.interval * mult));
    }
    r.ease = Math.max(1.3, r.ease + (q === 2 ? -0.15 : q === 4 ? 0.15 : 0));
    r.reps++;
  }
  let due = addDays(today(), r.interval);
  const ex = S.settings.examDate;
  if (r.interval > 0 && ex && due >= ex) { due = addDays(ex, -1); if (due <= today()) due = addDays(today(), 1); r.interval = Math.max(1, diffDays(due, today())); }
  r.due = due;
  return r;
}
const applyRate = (o, q, kind) => Object.assign(o, schedule(o, q, kind));

/* ───────────── colas ───────────── */
function dueItems() {
  const t = today(), out = [];
  for (const T of ALL) {
    const s = ts(T.id); if (!s) continue;
    if (s.studied && s.due <= t) out.push({ type: "topic", id: T.id });
    for (const c of s.cards) if (c.due <= t) out.push({ type: "card", id: T.id, cid: c.id });
  }
  return out;
}
const dueCount = () => dueItems().length;
function orderQueue(items) { return S.settings.interleave ? shuffle(items) : items; }
function nextNew(n) {
  const fa = S.settings.focusArea;
  const pool = ALL.filter(t => stageOf(t) === "new");
  return [...pool.filter(t => t.area === fa), ...pool.filter(t => t.area !== fa)].slice(0, n);
}

/* ───────────── estadísticas ───────────── */
const act = d => { const l = S.log[d]; return l ? l.reviews + l.fresh * 2 + l.minutes / 5 : 0; };
function streak() {
  let d = today(), n = 0;
  if (!act(d)) d = addDays(d, -1);
  while (act(d) > 0) { n++; d = addDays(d, -1); }
  return n;
}
function totals() {
  const c = { new: 0, learning: 0, review: 0, mastered: 0 };
  ALL.forEach(t => c[stageOf(t)]++);
  return c;
}
function plan() {
  const ex = S.settings.examDate; if (!ex) return null;
  const days = diffDays(ex, today()), c = totals();
  const learnDays = Math.max(1, days - S.settings.bufferDays);
  return { days, remaining: c.new, perDay: Math.ceil(c.new / learnDays), learnDays };
}

/* ───────────── navegación / render ───────────── */
let tab = "hoy";
let openSet = new Set(["basicas"]);
let sess = null;
const view = $("#view");
function go(t) { tab = t; render(); window.scrollTo(0, 0); }
function render() {
  $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  const n = dueCount(), badge = $("#dueBadge");
  badge.hidden = !n; badge.textContent = n;
  const p = plan(), cd = $("#countdown");
  cd.textContent = p ? (p.days > 0 ? `Examen en ${p.days} d` : p.days === 0 ? "¡Examen hoy!" : "Examen pasado") : "Fija la fecha del examen";
  cd.style.cursor = "pointer"; cd.onclick = () => go("mas");
  ({ hoy: rHoy, temario: rTemario, repaso: rRepaso, enfoque: rEnfoque, mas: rMas })[tab]();
}
$("#nav").addEventListener("click", e => { const b = e.target.closest("button"); if (b) go(b.dataset.tab); });
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, 2400); }

/* ───────────── HOY ───────────── */
function rHoy() {
  const c = totals(), total = ALL.length, p = plan(), l = S.log[today()] || { reviews: 0, minutes: 0, fresh: 0 };
  const quota = Math.max(0, S.settings.newPerDay - l.fresh);
  const news = nextNew(quota), due = dueCount();
  const weak = ALL.filter(t => ts(t.id)?.studied && ts(t.id).lapses > 0).sort((a, b) => ts(b.id).lapses - ts(a.id).lapses).slice(0, 5);
  let planHtml = "";
  if (p) {
    const warn = p.perDay > S.settings.newPerDay;
    planHtml = `<div class="card"><h3>📅 Plan hacia el examen</h3>
      <p>Faltan <b>${p.days}</b> días (${fmtDate(S.settings.examDate)}). Quedan <b>${p.remaining}</b> temas sin ver.
      Para verlos todos y dejar ${S.settings.bufferDays} días solo de repaso necesitas <b>${p.perDay} temas nuevos/día</b>.</p>
      ${warn ? `<p class="hint">⚠️ Tu meta actual es ${S.settings.newPerDay}/día: no alcanza. Súbela en Método → Ajustes.</p>` : `<p class="tag ok" style="display:inline-block">Vas en ritmo con tu meta de ${S.settings.newPerDay}/día</p>`}</div>`;
  } else planHtml = `<div class="card"><h3>📅 Fija la fecha del examen</h3><p class="muted">Con la fecha calculo cuántos temas nuevos debes ver cada día y evito programar repasos después del examen.</p><button class="btn" data-go="mas">Configurar fecha</button></div>`;

  view.innerHTML = `
  <div class="card">
    <div class="stats">
      <div class="stat"><b>${due}</b><small>repasos hoy</small></div>
      <div class="stat"><b>${streak()}🔥</b><small>racha</small></div>
      <div class="stat"><b>${l.minutes}</b><small>min hoy</small></div>
      <div class="stat"><b>${Math.round((total - c.new) / total * 100)}%</b><small>visto</small></div>
    </div>
    <div class="row" style="margin-top:12px">
      <button class="btn grow" data-act="startDue" ${due ? "" : "disabled"}>🧠 Repasar ahora (${due})</button>
      <button class="btn ghost" data-go="enfoque">⏱️ Pomodoro</button>
    </div>
  </div>
  ${planHtml}
  <div class="card"><div class="row sb"><h3>🆕 Temas nuevos de hoy</h3><span class="tag">${l.fresh}/${S.settings.newPerDay}</span></div>
    ${news.length ? news.map(t => `<div class="topic" style="padding-left:0;padding-right:0" data-open="${t.id}"><span class="dot" style="background:${AREA[t.area].color}"></span><div class="t">${esc(t.title)}<br><small>${esc(AREA[t.area].name)} · ${esc(t.group)}</small></div>›</div>`).join("") :
      `<p class="muted">${c.new ? "Cuota diaria completa. ¡Buen trabajo! Puedes abrir más desde el Temario." : "🎉 Ya viste todo el temario. Ahora a repasar."}</p>`}
  </div>
  <div class="card"><h3>📊 Progreso por área</h3>
    ${AREAS.map(a => {
      const ts_ = ALL.filter(t => t.area === a.id), seen = ts_.filter(t => stageOf(t) !== "new").length, m = ts_.filter(t => stageOf(t) === "mastered").length;
      return `<div class="area-row" data-area="${a.id}"><div class="row sb"><span>${a.icon} ${esc(a.name)}</span><small>${seen}/${ts_.length} vistos · ${m} dominados</small></div>
        <div class="bar dbl"><i style="width:${seen / ts_.length * 100}%;background:${a.color}"></i><i style="width:${m / ts_.length * 100}%;background:${a.color};opacity:1"></i></div></div>`;
    }).join("")}
    <p class="prog">Barra clara = visto · barra sólida = dominado (intervalo ≥ 21 días).</p>
  </div>
  ${weak.length ? `<div class="card"><h3>⚠️ Puntos débiles</h3><p class="muted">Temas donde más has fallado en el repaso:</p>${weak.map(t => `<div class="topic" style="padding-left:0;padding-right:0" data-open="${t.id}"><div class="t">${esc(t.title)}</div><span class="tag bad">${ts(t.id).lapses} ${ts(t.id).lapses === 1 ? "fallo" : "fallos"}</span></div>`).join("")}</div>` : ""}
  <div class="card"><h3>🗓️ Actividad (12 semanas)</h3>${heat()}</div>`;
}
function heat() {
  const t0 = today(), dow = (parse(t0).getDay() + 6) % 7;          // lunes=0
  const start = addDays(t0, -dow - 77), cells = [];
  for (let i = 0; i < 84; i++) {
    const d = addDays(start, i); if (d > t0) { cells.push(`<i style="opacity:0"></i>`); continue; }
    const a = act(d), lv = a === 0 ? "" : a < 4 ? "l1" : a < 10 ? "l2" : a < 20 ? "l3" : "l4";
    cells.push(`<i class="${lv} ${d === t0 ? "today" : ""}" title="${d}"></i>`);
  }
  return `<div class="heat">${cells.join("")}</div>`;
}

/* ───────────── TEMARIO ───────────── */
let q = "", filt = "all";
const FILTERS = [["all", "Todos"], ["new", "Sin ver"], ["due", "Vencidos"], ["review", "En repaso"], ["mastered", "Dominados"], ["star", "⭐"]];
function rTemario() {
  view.innerHTML = `<input type="text" id="q" placeholder="Buscar tema… (ej. diabetes, vacuna, cesárea)" value="${esc(q)}">
    <div class="chips">${FILTERS.map(([k, n]) => `<button class="chip ${filt === k ? "on" : ""}" data-f="${k}">${n}</button>`).join("")}</div><div id="tlist"></div>`;
  $("#q").oninput = e => { q = e.target.value; tlist(); };
  tlist();
}
function matches(t) {
  if (q && !(t.title + " " + t.detail + " " + t.group + " " + AREA[t.area].name).toLowerCase().includes(q.toLowerCase())) return false;
  const st = stageOf(t);
  if (filt === "new") return st === "new";
  if (filt === "due") return isDue(t);
  if (filt === "review") return st === "learning" || st === "review";
  if (filt === "mastered") return st === "mastered";
  if (filt === "star") return !!ts(t.id)?.star;
  return true;
}
function tlist() {
  const box = $("#tlist"), force = q || filt !== "all";
  let html = "";
  for (const a of AREAS) {
    const all = ALL.filter(t => t.area === a.id), seen = all.filter(t => stageOf(t) !== "new").length;
    let inner = "", any = 0;
    for (const g of a.groups) {
      const ts_ = all.filter(t => t.group === g.name && matches(t)); if (!ts_.length) continue; any += ts_.length;
      const gOpen = force || openSet.has(a.id + "/" + g.name);
      const gAll = all.filter(t => t.group === g.name), gSeen = gAll.filter(t => stageOf(t) !== "new").length;
      inner += `<details class="grp" data-k="${esc(a.id + "/" + g.name)}" ${gOpen ? "open" : ""}><summary><span>${esc(g.name)}</span><small>${gSeen}/${gAll.length}</small></summary>
        ${ts_.map(t => { const st = stageOf(t), s = ts(t.id);
          return `<div class="topic" data-open="${t.id}"><span class="dot ${st} ${isDue(t) ? "due" : ""}"></span><div class="t">${esc(t.title)}</div>${s?.star ? "⭐" : ""}${s?.cards?.length ? `<span class="tag">🃏${s.cards.length}</span>` : ""}${isDue(t) ? `<span class="tag bad">repasar</span>` : s?.studied ? `<span class="tag">${fmtDate(s.due)}</span>` : ""}</div>`; }).join("")}</details>`;
    }
    if (!any) continue;
    html += `<details class="area" data-k="${a.id}" ${force || openSet.has(a.id) ? "open" : ""}><summary><span style="font-size:1.4rem">${a.icon}</span><div class="sum">${esc(a.name)}<div class="bar"><i style="width:${seen / all.length * 100}%;background:${a.color}"></i></div></div><small>${seen}/${all.length}</small></summary>${inner}</details>`;
  }
  box.innerHTML = html || `<div class="empty">Sin resultados</div>`;
}
document.addEventListener("toggle", e => {
  const d = e.target; if (!d.dataset || !d.dataset.k || q || filt !== "all") return;
  d.open ? openSet.add(d.dataset.k) : openSet.delete(d.dataset.k);
}, true);

/* ───────────── detalle de tema ───────────── */
const CHECKS = [["leer", "Estudié la fuente (clase, libro, guía)"], ["resumen", "Hice mi propio resumen / mapa / cuadro comparativo"], ["preguntas", "Creé preguntas (tarjetas) en vez de solo releer"], ["feynman", "Lo expliqué en voz alta sin mirar (técnica Feynman)"], ["casos", "Practiqué casos clínicos / preguntas tipo examen"]];
function openTopic(id) {
  const t = BY_ID[id], s = ts(id) || {}, a = AREA[t.area], st = stageOf(t);
  const m = $("#modal");
  m.hidden = false; m.dataset.id = id;
  m.innerHTML = `<div class="sheet"><button class="x" data-act="close">✕</button>
    <small>${a.icon} ${esc(a.name)} › ${esc(t.group)}</small>
    <h2>${esc(t.title)}</h2>${t.detail ? `<p class="muted">${esc(t.detail)}</p>` : ""}
    <div class="row" style="margin:8px 0 12px"><span class="tag ${st === "mastered" ? "ok" : isDue(t) ? "bad" : ""}">${STAGE[st]}</span>
      ${s.studied ? `<span class="tag">Próximo repaso: ${isDue(t) ? "hoy" : fmtDate(s.due)}</span><span class="tag">Intervalo ${ivLabel(s.interval)}</span>` : ""}
      ${s.lapses ? `<span class="tag bad">${s.lapses} ${s.lapses === 1 ? "fallo" : "fallos"}</span>` : ""}
      <button class="btn ghost sm" data-act="star">${s.star ? "⭐ Quitar" : "☆ Marcar"}</button></div>
    ${s.studied ? `<div class="row"><button class="btn grow" data-act="selftest">🧠 Autoprueba ahora</button><button class="btn ghost" data-act="unstudy">Reiniciar</button></div>`
      : `<button class="btn" style="width:100%" data-act="studied">✅ Terminé la 1.ª pasada → programar repaso mañana</button>`}
    <h3 style="margin-top:18px">Estrategias aplicadas</h3>
    ${CHECKS.map(([k, n]) => `<label class="check"><input type="checkbox" data-chk="${k}" ${s.checks?.[k] ? "checked" : ""}><span style="color:var(--text);font-size:.9rem">${n}</span></label>`).join("")}
    <h3 style="margin-top:14px">Mis notas / resumen</h3>
    <textarea id="notes" placeholder="Puntos clave, reglas mnemotécnicas, errores que cometiste… (esto es lo que verás al comparar en el repaso)">${esc(s.notes || "")}</textarea>
    <h3 style="margin-top:14px">🃏 Tarjetas de recuerdo activo</h3>
    <p class="muted" style="font-size:.85rem">Escribe preguntas que te obliguen a recordar (“¿Triada de…?”, “Tratamiento de 1.ª línea de…”). Cada una se repasa con su propio intervalo.</p>
    <div id="cards">${cardsHtml(s)}</div>
    <label>Pregunta</label><input type="text" id="cq"><label>Respuesta</label><textarea id="ca" style="min-height:60px"></textarea>
    <button class="btn sm" style="margin-top:8px" data-act="addCard">+ Agregar tarjeta</button>
  </div>`;
}
const cardsHtml = s => (s.cards || []).map(c => `<div class="qa"><div><b>${esc(c.q)}</b><br><small>${esc(c.a)}</small></div><small>${c.due <= today() ? "hoy" : fmtDate(c.due)}</small><button class="btn ghost sm" data-delcard="${c.id}">🗑</button></div>`).join("") || `<p class="muted" style="font-size:.85rem">Aún no hay tarjetas.</p>`;
function closeModal() { $("#modal").hidden = true; render(); }
function logFresh() { lg().fresh++; }

/* ───────────── REPASO / recuerdo activo ───────────── */
function startSession(items, label) {
  if (!items.length) return toast("No hay nada para repasar");
  sess = { queue: orderQueue(items), i: 0, shown: false, n: 0, again: 0, label };
  go("repaso");
}
function rRepaso() {
  if (!sess) {
    const due = dueItems(), studied = ALL.filter(t => ts(t.id)?.studied).length;
    view.innerHTML = `<div class="card"><h2>🧠 Repaso</h2>
      <p>Tienes <b>${due.length}</b> ítems vencidos (${due.filter(i => i.type === "topic").length} temas · ${due.filter(i => i.type === "card").length} tarjetas).</p>
      <button class="btn" data-act="startDue" ${due.length ? "" : "disabled"}>Empezar repaso del día</button>
      <p class="muted" style="margin-top:10px;font-size:.85rem">${S.settings.interleave ? "Modo intercalado activo: mezclo áreas y temas (mejora la discriminación y la retención)." : "Orden por temario."}</p></div>
    <div class="card"><h3>Práctica libre (sin esperar al calendario)</h3>
      <label>Área</label><select id="pArea"><option value="">Todas</option>${AREAS.map(a => `<option value="${a.id}">${a.icon} ${esc(a.name)}</option>`).join("")}</select>
      <label>Qué practicar</label><select id="pKind"><option value="mix">Temas y tarjetas</option><option value="topic">Solo temas (blurting)</option><option value="card">Solo tarjetas</option><option value="weak">Solo puntos débiles</option></select>
      <label>Cantidad</label><select id="pN"><option>10</option><option>20</option><option>40</option></select>
      <button class="btn ghost" style="margin-top:12px" data-act="startFree">Empezar práctica (${studied} temas vistos)</button></div>
    <div class="card hint"><b>¿Cómo repasar bien?</b><ul><li>Primero <b>intenta recordar</b> sin mirar nada (escribe o di en voz alta).</li><li>Luego compara y califica con honestidad: “Otra vez” es información útil, no un fracaso.</li><li>Lo que fallas vuelve pronto; lo que dominas se espacia cada vez más.</li></ul></div>`;
    return;
  }
  if (sess.i >= sess.queue.length) {
    view.innerHTML = `<div class="card empty"><div style="font-size:3rem">🎉</div><h2>Sesión completa</h2><p>${sess.n} respuestas · ${sess.again} a repetir.</p><button class="btn" data-act="endSess">Volver</button></div>`;
    return;
  }
  const it = sess.queue[sess.i], T = BY_ID[it.id], s = ts(it.id);
  const obj = it.type === "topic" ? s : s.cards.find(c => c.id === it.cid);
  if (!obj) { sess.i++; return rRepaso(); }
  const pct = Math.round(sess.i / sess.queue.length * 100);
  let body;
  if (it.type === "card") {
    body = `<p class="prog">Tarjeta · ${esc(T.title)}</p><div class="big">${esc(obj.q)}</div>
      <textarea id="blurt" placeholder="Escribe tu respuesta antes de revelar (recuerdo activo)…" style="margin-top:12px;min-height:70px"></textarea>
      ${sess.shown ? `<div class="hint" style="margin-top:10px"><b>Respuesta:</b><br>${esc(obj.a).replace(/\n/g, "<br>")}</div>` : ""}`;
  } else {
    sess.prompts ||= shuffle(PROMPTS[T.kind]).slice(0, 4);
    body = `<p class="prog">Tema · ${AREA[T.area].icon} ${esc(AREA[T.area].name)} › ${esc(T.group)}</p><div class="big">${esc(T.title)}</div>
      <div class="hint" style="margin:12px 0"><b>Blurting:</b> escribe todo lo que recuerdes, sin mirar. Guía:<ul>${sess.prompts.map(p => `<li>${esc(p)}</li>`).join("")}</ul></div>
      <textarea id="blurt" placeholder="Vuelca aquí todo lo que recuerdes…" style="min-height:150px"></textarea>
      ${sess.shown ? `<div class="card" style="margin:12px 0 0;background:var(--panel2)"><b>Compara con tu material</b>
        ${T.detail ? `<p style="font-size:.88rem">📋 <i>Temario:</i> ${esc(T.detail)}</p>` : ""}
        <p style="font-size:.88rem;white-space:pre-wrap">${s.notes ? "📝 " + esc(s.notes) : "<span class='muted'>No tienes notas en este tema; revisa tu fuente y agrega lo que olvidaste.</span>"}</p>
        ${(s.cards || []).length ? `<small>🃏 ${(s.cards || []).length} tarjetas asociadas</small>` : ""}
        <button class="btn ghost sm" data-open="${T.id}" style="margin-top:6px">Abrir tema</button></div>` : ""}`;
  }
  let foot;
  if (!sess.shown) foot = `<button class="btn" style="width:100%;margin-top:14px" data-act="reveal">${it.type === "card" ? "Mostrar respuesta" : "Comparar con mi material"}</button>`;
  else {
    const kind = it.type === "topic" ? "topic" : "card";
    const lab = [1, 2, 3, 4].map(n => `<button class="r${n}" data-rate="${n}">${["Otra vez", "Difícil", "Bien", "Fácil"][n - 1]}<small>${ivLabel(schedule(obj, n, kind).interval)}</small></button>`).join("");
    foot = `<p class="prog" style="margin-top:12px">¿Qué tan bien lo recordaste?</p><div class="rate">${lab}</div>`;
  }
  view.innerHTML = `<div class="row sb"><span class="prog">${sess.i + 1} / ${sess.queue.length}</span><button class="btn ghost sm" data-act="endSess">Terminar</button></div>
    <div class="bar" style="margin:6px 0 12px"><i style="width:${pct}%;background:var(--accent)"></i></div><div class="card">${body}${foot}</div>`;
}
function rate(n) {
  const it = sess.queue[sess.i], s = mut(it.id);
  const obj = it.type === "topic" ? s : s.cards.find(c => c.id === it.cid);
  applyRate(obj, n, it.type);
  lg().reviews++; sess.n++;
  if (n === 1) { sess.again++; sess.queue.push(it); }
  sess.i++; sess.shown = false; sess.prompts = null; save(); render();
}

/* ───────────── ENFOQUE (pomodoro) ───────────── */
const P = { mode: "work", running: false, end: 0, left: S.settings.work * 60, topic: "", h: null };
const mmss = s => `${z(Math.floor(s / 60))}:${z(s % 60)}`;
function pLeft() { return P.running ? Math.max(0, Math.round((P.end - Date.now()) / 1000)) : P.left; }
function rEnfoque() {
  const l = S.log[today()] || { minutes: 0 };
  const week = [...Array(7)].map((_, i) => addDays(today(), -i)).reduce((a, d) => a + (S.log[d]?.minutes || 0), 0);
  view.innerHTML = `<div class="card"><div class="row sb"><h2>${P.mode === "work" ? "🎯 Enfoque" : "☕ Descanso"}</h2><span class="tag">${S.settings.work}/${S.settings.rest} min</span></div>
    <div class="timer" id="tm">${mmss(pLeft())}</div>
    <div class="row" style="justify-content:center"><button class="btn" data-act="pToggle" id="pBtn">${P.running ? "⏸ Pausar" : "▶ Iniciar"}</button><button class="btn ghost" data-act="pReset">↺ Reiniciar</button><button class="btn ghost" data-act="pSkip">⏭ Saltar</button></div>
    <label>Tema en el que trabajas (opcional)</label>
    <select id="pTopic"><option value="">—</option>${ALL.filter(t => stageOf(t) !== "mastered").map(t => `<option value="${t.id}" ${P.topic === t.id ? "selected" : ""}>${esc(AREA[t.area].name.split(" ")[0])} · ${esc(t.title.slice(0, 70))}</option>`).join("")}</select></div>
    <div class="stats" style="grid-template-columns:repeat(2,1fr)"><div class="stat"><b>${l.minutes}</b><small>min hoy</small></div><div class="stat"><b>${week}</b><small>min últimos 7 días</small></div></div>
    <div class="card hint" style="margin-top:14px"><b>Cómo usarlo</b><ul><li>Un bloque = una sola tarea (p. ej. “blurting de Fisiología renal”).</li><li>Celular lejos. Al sonar, descansa de verdad; cada 4 bloques haz 20-30 min.</li><li>Lo mejor para los bloques: <b>recordar y practicar</b>, no releer.</li></ul></div>`;
  $("#pTopic").onchange = e => P.topic = e.target.value;
}
function tick() {
  const el = $("#tm"); if (el) el.textContent = mmss(pLeft());
  document.title = P.running ? `${mmss(pLeft())} · Estudio` : "Control de Estudios · Postgrado UCV";
  if (P.running && pLeft() <= 0) pDone();
}
function pDone() {
  clearInterval(P.h); P.running = false;
  beep();
  if (P.mode === "work") {
    lg().minutes += S.settings.work;
    if (P.topic) mut(P.topic).minutes = (ts(P.topic).minutes || 0) + S.settings.work;
    save(); P.mode = "rest"; P.left = S.settings.rest * 60; toast("¡Bloque completo! Descansa 😌");
  } else { P.mode = "work"; P.left = S.settings.work * 60; toast("Descanso terminado"); }
  if (tab === "enfoque") rEnfoque();
}
function beep() {
  try { navigator.vibrate?.([200, 100, 200]); const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = .15; o.start(); setTimeout(() => { o.stop(); c.close(); }, 450); } catch (e) {}
}

/* ───────────── MÉTODO + AJUSTES ───────────── */
function rMas() {
  const s = S.settings;
  view.innerHTML = `
  <div class="card"><h2>⚙️ Ajustes</h2>
    <label>Fecha del examen</label><input type="date" id="sExam" value="${esc(s.examDate)}">
    <label>Temas nuevos por día (meta)</label><input type="number" id="sNew" min="0" max="30" value="${s.newPerDay}">
    <label>Días finales solo de repaso (sin temas nuevos)</label><input type="number" id="sBuf" min="0" max="60" value="${s.bufferDays}">
    <label>Priorizar área en los temas nuevos</label><select id="sFocus"><option value="">Orden del temario</option>${AREAS.map(a => `<option value="${a.id}" ${s.focusArea === a.id ? "selected" : ""}>${a.icon} ${esc(a.name)}</option>`).join("")}</select>
    <div class="row"><div class="grow"><label>Pomodoro: foco (min)</label><input type="number" id="sWork" min="5" max="90" value="${s.work}"></div><div class="grow"><label>Descanso (min)</label><input type="number" id="sRest" min="1" max="30" value="${s.rest}"></div></div>
    <label class="check" style="margin-top:10px"><input type="checkbox" id="sInter" ${s.interleave ? "checked" : ""}><span style="color:var(--text)">Repaso intercalado (mezclar áreas)</span></label>
  </div>
  <div class="card"><h3>💾 Tus datos</h3><p class="muted" style="font-size:.85rem">Todo se guarda solo en este navegador. Exporta una copia de vez en cuando (y para pasar de celular a computadora).</p>
    <div class="row"><button class="btn" data-act="export">Exportar</button><button class="btn ghost" data-act="import">Importar</button><button class="btn bad" data-act="reset">Borrar todo</button></div><input type="file" id="file" accept="application/json" hidden></div>
  <div class="card method"><h2>🧪 El método</h2>
    <h3>🔁 Repaso espaciado</h3><p>Cada tema y tarjeta reaparece justo cuando estás por olvidarlo: 1 → 3 → 7 → ~17 → ~40 días… Si fallas, vuelve hoy mismo. Los repasos nunca se programan después de la fecha del examen.</p>
    <h3>🎯 Recuerdo activo (active recall)</h3><p>Recuperar de memoria vale más que releer. La app te pide <b>escribir antes de ver</b> la respuesta y califica tu recuerdo.</p>
    <h3>🧾 Blurting</h3><ul><li>Cierra todo, vuelca en papel lo que recuerdes del tema.</li><li>Compara con tu fuente y marca en otro color lo que faltó.</li><li>Lo que faltó → nuevas tarjetas.</li></ul>
    <h3>🧒 Técnica Feynman</h3><p>Explica el tema como a un colega de otra especialidad. Donde te trabes, ahí está el hueco.</p>
    <h3>🔀 Intercalado</h3><p>Mezclar áreas (Fisiología, Cirugía, Pediatría…) se siente más difícil pero mejora la retención y la capacidad de discriminar diagnósticos parecidos.</p>
    <h3>🍅 Pomodoro</h3><p>Bloques de ${s.work} min de foco + ${s.rest} de descanso. Registra tus minutos reales.</p>
    <h3>📝 Práctica tipo examen</h3><p>Resuelve preguntas de selección múltiple por área al terminar cada pasada; los fallos se vuelven tarjetas.</p>
    <h3>🗓️ Ritmo sugerido</h3><ul><li><b>Fase 1 – Primera pasada:</b> ${s.newPerDay} temas nuevos/día + repasos del día.</li><li><b>Fase 2 – Consolidación:</b> últimos ${s.bufferDays} días sin temas nuevos; solo repaso, práctica libre y puntos débiles.</li><li><b>Hábito:</b> primero los repasos vencidos, luego temas nuevos; sueño y descanso protegidos.</li></ul>
  </div>`;
  const bind = (id, f) => { const el = $("#" + id); el.onchange = () => { f(el); save(); render_keepScroll(); }; };
  bind("sExam", e => S.settings.examDate = e.value);
  bind("sNew", e => S.settings.newPerDay = Math.max(0, +e.value || 0));
  bind("sBuf", e => S.settings.bufferDays = Math.max(0, +e.value || 0));
  bind("sFocus", e => S.settings.focusArea = e.value);
  bind("sWork", e => { S.settings.work = Math.max(1, +e.value || 25); if (!P.running && P.mode === "work") P.left = S.settings.work * 60; });
  bind("sRest", e => { S.settings.rest = Math.max(1, +e.value || 5); if (!P.running && P.mode === "rest") P.left = S.settings.rest * 60; });
  bind("sInter", e => S.settings.interleave = e.checked);
}
function render_keepScroll() { const y = window.scrollY; render(); window.scrollTo(0, y); }

/* ───────────── eventos globales ───────────── */
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act],[data-go],[data-open],[data-area],[data-f],[data-rate],[data-delcard]");
  if (!el) { if (e.target.id === "modal") closeModal(); return; }
  const d = el.dataset, mid = $("#modal").dataset.id;
  if (d.go) return go(d.go);
  if (d.area) { openSet = new Set([d.area]); q = ""; filt = "all"; return go("temario"); }
  if (d.f) { filt = d.f; return rTemario(); }
  if (d.rate) return rate(+d.rate);
  if (d.open) return openTopic(d.open);
  if (d.delcard) { const s = mut(mid); s.cards = s.cards.filter(c => c.id !== d.delcard); save(); return $("#cards").innerHTML = cardsHtml(s); }
  switch (d.act) {
    case "close": return closeModal();
    case "star": { const s = mut(mid); s.star = !s.star; save(); return openTopic(mid); }
    case "studied": { const s = mut(mid); s.studied = true; s.interval = 1; s.reps = 0; s.due = addDays(today(), 1); s.checks.leer = true; logFresh(); save(); toast("Repaso programado para mañana ✔"); return openTopic(mid); }
    case "unstudy": if (confirm("¿Reiniciar este tema como “sin estudiar”?")) { const s = mut(mid); Object.assign(s, { studied: false, ease: 2.5, interval: 0, reps: 0, lapses: 0 }); save(); openTopic(mid); } return;
    case "selftest": { const s = mut(mid); const items = [{ type: "topic", id: mid }, ...s.cards.map(c => ({ type: "card", id: mid, cid: c.id }))]; $("#modal").hidden = true; return startSession(items, "tema"); }
    case "addCard": { const qv = $("#cq").value.trim(), av = $("#ca").value.trim(); if (!qv || !av) return toast("Escribe pregunta y respuesta"); const s = mut(mid); s.cards.push({ id: uid(), q: qv, a: av, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: today() }); save(); $("#cq").value = $("#ca").value = ""; return $("#cards").innerHTML = cardsHtml(s); }
    case "startDue": return startSession(dueItems(), "día");
    case "startFree": {
      const area = $("#pArea").value, kind = $("#pKind").value, n = +$("#pN").value; let items = [];
      for (const T of ALL) { const s = ts(T.id); if (!s || (area && T.area !== area)) continue;
        if (s.studied && (kind === "mix" || kind === "topic" || (kind === "weak" && s.lapses > 0))) items.push({ type: "topic", id: T.id });
        if (kind === "mix" || kind === "card" || kind === "weak") for (const c of s.cards) if (kind !== "weak" || c.lapses > 0) items.push({ type: "card", id: T.id, cid: c.id }); }
      return startSession(shuffle(items).slice(0, n), "libre");
    }
    case "reveal": if (sess) { const b = $("#blurt"); sess.blurt = b ? b.value : ""; sess.shown = true; const keep = sess.blurt; rRepaso(); const b2 = $("#blurt"); if (b2) b2.value = keep; } return;
    case "endSess": sess = null; return render();
    case "pToggle":
      if (P.running) { P.left = pLeft(); P.running = false; clearInterval(P.h); }
      else { P.end = Date.now() + P.left * 1000; P.running = true; clearInterval(P.h); P.h = setInterval(tick, 500); }
      return rEnfoque();
    case "pReset": clearInterval(P.h); P.running = false; P.left = (P.mode === "work" ? S.settings.work : S.settings.rest) * 60; return rEnfoque();
    case "pSkip": clearInterval(P.h); P.running = false; P.mode = P.mode === "work" ? "rest" : "work"; P.left = (P.mode === "work" ? S.settings.work : S.settings.rest) * 60; return rEnfoque();
    case "export": { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: "application/json" })); a.download = `estudios-postgrado-${today()}.json`; a.click(); return; }
    case "import": return $("#file").click();
    case "reset": if (confirm("Esto borra todo tu progreso en este navegador. ¿Seguro?") && confirm("Última confirmación: ¿borrar todo?")) { localStorage.removeItem(KEY); S = load(); render(); } return;
  }
});
document.addEventListener("change", e => {
  const mid = $("#modal").dataset.id;
  if (e.target.id === "file") {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => { try { const o = JSON.parse(t); if (!o.topics) throw 0; if (!confirm("Esto reemplaza tu progreso actual. ¿Continuar?")) return; S = { ...o, settings: { ...DEF_SETTINGS, ...o.settings }, log: o.log || {} }; save(); render(); toast("Datos importados"); } catch (_) { toast("Archivo no válido"); } });
  }
  if (e.target.dataset.chk && mid) { const s = mut(mid); s.checks[e.target.dataset.chk] = e.target.checked; save(); }
});
document.addEventListener("input", e => { if (e.target.id === "notes") { const mid = $("#modal").dataset.id; mut(mid).notes = e.target.value; save(); } });
$("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });

render();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
