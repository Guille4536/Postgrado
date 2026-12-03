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
const fmtDate = s => parse(s).toLocaleDateString("es", { day: "numeric", month: "short" }).replace(".", "");
const longDate = s => parse(s).toLocaleDateString("es", { day: "numeric", month: "long" });
const ivLabel = n => n <= 0 ? "hoy" : n < 30 ? `${n} d` : n < 365 ? `${Math.round(n / 30)} m` : `${(n / 365).toFixed(1)} a`;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* ───────────── temario plano ───────────── */
/* Colores de área apagados, pensados para fondo claro */
const AREA_COLORS = { basicas: "#7467A6", preventiva: "#3E8A80", cirugia: "#A84B5C", interna: "#3F6FA6", obgin: "#A65F8C", pediatria: "#B38427" };
const ALL = [];
const AREAS = TEMARIO.map((a, ai) => {
  a.color = AREA_COLORS[a.id] || a.color;
  a.groups.forEach(g => g.topics.forEach(t => {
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
const ts = id => S.topics[id];
const mut = id => (S.topics[id] ||= { studied: false, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: today(), notes: "", cards: [], checks: {}, star: false, minutes: 0 });
const lg = () => (S.log[today()] ||= { reviews: 0, minutes: 0, fresh: 0 });
const isDue = t => { const s = ts(t.id); return !!s && s.studied && s.due <= today(); };
const stageOf = t => { const s = ts(t.id); if (!s || !s.studied) return "new"; return s.interval >= 21 ? "mastered" : s.reps >= 1 ? "review" : "learning"; };
const STAGE = { new: "Sin ver", learning: "Primera pasada hecha", review: "En repaso", mastered: "Dominado" };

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
const orderQueue = items => S.settings.interleave ? shuffle(items) : items;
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
  return { days, remaining: c.new, perDay: Math.ceil(c.new / learnDays), learnDays, finish: addDays(ex, -S.settings.bufferDays) };
}

/* ───────────── navegación ───────────── */
let tab = "hoy";
let openSet = new Set();
let sess = null;
const view = $("#view");
function go(t) { tab = t; render(); window.scrollTo(0, 0); }
function render() {
  $$("#nav button").forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-current", on ? "page" : "false"); });
  const n = dueCount(), badge = $("#dueBadge");
  badge.hidden = !n; badge.textContent = n;
  const p = plan();
  $("#countdown").textContent = p ? (p.days > 0 ? `${plural(p.days, "día", "días")} para el examen` : p.days === 0 ? "El examen es hoy" : "Examen pasado") : "Fijar fecha del examen";
  ({ hoy: rHoy, temario: rTemario, repaso: rRepaso, enfoque: rEnfoque, mas: rMas })[tab]();
}
$("#nav").addEventListener("click", e => { const b = e.target.closest("button"); if (b) go(b.dataset.tab); });
$("#countdown").addEventListener("click", () => go("mas"));
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, 2400); }

/* ───────────── piezas compartidas ───────────── */
const dot = t => `<span class="dot ${stageOf(t)}" style="--c:${AREA[t.area].color}"></span>`;
const dueLabel = t => { const s = ts(t.id); return isDue(t) ? `<span class="r due">Repasar</span>` : s?.studied ? `<span class="r">${fmtDate(s.due)}</span>` : ""; };
function mapHtml() {
  return `<div class="map">${AREAS.map(a => {
    const all = ALL.filter(t => t.area === a.id), seen = all.filter(t => stageOf(t) !== "new").length;
    const cells = a.groups.map(g => all.filter(t => t.group === g.name).map(t =>
      `<button class="cell ${stageOf(t)} ${isDue(t) ? "due" : ""}" data-open="${t.id}" title="${esc(t.title)}" aria-label="${esc(t.title)}, ${STAGE[stageOf(t)]}"></button>`).join("")).join("<i></i>");
    return `<section style="--c:${a.color}"><div class="map-head"><span style="color:var(--ink)">${esc(a.name)}</span><span>${seen} de ${all.length}</span></div><div class="cells" style="--c:${a.color}">${cells}</div></section>`;
  }).join("")}</div>
  <div class="legend"><span><i class="cell"></i>Sin ver</span><span><i class="cell learning"></i>Primera pasada</span><span><i class="cell review"></i>En repaso</span><span><i class="cell mastered"></i>Dominado</span><span><i class="cell due" style="--c:var(--line)"></i>Toca repasar</span></div>`;
}

/* ───────────── HOY ───────────── */
function rHoy() {
  const t0 = today(), c = totals(), p = plan(), l = S.log[t0] || { reviews: 0, minutes: 0, fresh: 0 };
  const quota = Math.max(0, S.settings.newPerDay - l.fresh);
  const news = nextNew(quota), due = dueCount();
  const weak = ALL.filter(t => ts(t.id)?.studied && ts(t.id).lapses > 0).sort((a, b) => ts(b.id).lapses - ts(a.id).lapses).slice(0, 4);

  let lead;
  if (!c.new && !due) lead = "Ya viste todo el temario y no hay repasos pendientes. Usa la práctica libre para afianzar.";
  else if (due && news.length) lead = `Tienes <b>${plural(due, "repaso", "repasos")}</b> y <b>${plural(news.length, "tema nuevo", "temas nuevos")}</b> para hoy.`;
  else if (due) lead = `Tienes <b>${plural(due, "repaso", "repasos")}</b> pendientes. Los temas nuevos de hoy ya están hechos.`;
  else if (news.length) lead = `Sin repasos pendientes. Hoy tocan <b>${plural(news.length, "tema nuevo", "temas nuevos")}</b>.`;
  else lead = "Terminaste lo de hoy. Si te queda energía, adelanta desde el temario.";

  let pace = "";
  if (p && p.days > 0) {
    const ok = p.perDay <= S.settings.newPerDay;
    pace = ok
      ? `Con ${S.settings.newPerDay} temas nuevos al día terminas la primera pasada antes del ${longDate(p.finish)} y te quedan ${S.settings.bufferDays} días solo para repasar.`
      : `Para terminar la primera pasada antes del ${longDate(p.finish)} necesitas ${p.perDay} temas nuevos al día. Tu meta actual es ${S.settings.newPerDay}; súbela en Ajustes.`;
  }
  const st = streak();
  const extra = [st ? `${plural(st, "día", "días")} seguidos estudiando` : "", l.minutes ? `${l.minutes} min de enfoque hoy` : ""].filter(Boolean).join(". ");

  view.innerHTML = `
  <h1 class="date">${cap(new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" }))}</h1>
  <p class="lead">${lead}</p>
  <div class="actions">
    ${due ? `<button class="btn" data-act="startDue">Empezar repaso</button>` : ""}
    <button class="btn quiet" data-go="enfoque">Iniciar pomodoro</button>
  </div>

  ${news.length ? `<div class="section"><h2>Temas nuevos <small>${l.fresh} de ${S.settings.newPerDay} hechos</small></h2><div class="list">
    ${news.map(t => `<button class="item" data-open="${t.id}">${dot(t)}<span class="t">${esc(t.title)}<small>${esc(AREA[t.area].name)}, ${esc(t.group)}</small></span></button>`).join("")}</div></div>` : ""}

  <div class="section"><h2>Mapa del temario <small>${ALL.length - c.new} de ${ALL.length} vistos</small></h2>${mapHtml()}</div>

  ${pace || extra ? `<div class="section"><h2>Ritmo</h2>${pace ? `<p class="note" style="color:var(--ink)">${pace}</p>` : ""}${extra ? `<p class="note" style="margin-top:8px">${extra}.</p>` : ""}</div>` : ""}

  ${weak.length ? `<div class="section"><h2>Donde más fallas</h2><div class="list">${weak.map(t => `<button class="item" data-open="${t.id}">${dot(t)}<span class="t">${esc(t.title)}</span><span class="r due">${plural(ts(t.id).lapses, "fallo", "fallos")}</span></button>`).join("")}</div></div>` : ""}`;
}

/* ───────────── TEMARIO ───────────── */
let q = "", filt = "all";
const FILTERS = [["all", "Todos"], ["new", "Sin ver"], ["due", "Por repasar"], ["review", "En repaso"], ["mastered", "Dominados"], ["star", "Marcados"]];
function rTemario() {
  view.innerHTML = `<input type="search" class="search" id="q" placeholder="Buscar un tema" value="${esc(q)}" aria-label="Buscar un tema">
    <div class="filters" role="group" aria-label="Filtrar">${FILTERS.map(([k, n]) => `<button class="${filt === k ? "on" : ""}" data-f="${k}">${n}</button>`).join("")}</div><div id="tlist"></div>`;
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
  const force = q || filt !== "all";
  let html = "";
  for (const a of AREAS) {
    const all = ALL.filter(t => t.area === a.id), seen = all.filter(t => stageOf(t) !== "new").length;
    let inner = "";
    for (const g of a.groups) {
      const rows = all.filter(t => t.group === g.name && matches(t)); if (!rows.length) continue;
      const k = a.id + "/" + g.name, gAll = all.filter(t => t.group === g.name), gSeen = gAll.filter(t => stageOf(t) !== "new").length;
      inner += `<details class="grp" data-k="${esc(k)}" ${force || openSet.has(k) ? "open" : ""}><summary>${esc(g.name)}<small>${gSeen} de ${gAll.length}</small></summary><div class="rows">
        ${rows.map(t => `<button class="item" data-open="${t.id}">${dot(t)}<span class="t">${esc(t.title)}</span>${ts(t.id)?.star ? `<span class="r" aria-label="Marcado">★</span>` : ""}${dueLabel(t)}</button>`).join("")}</div></details>`;
    }
    if (!inner) continue;
    html += `<section class="area" style="--c:${a.color}"><div class="area-head"><h2>${esc(a.name)}</h2><span>${seen} de ${all.length}</span></div><div class="meter"><i style="width:${seen / all.length * 100}%"></i></div>${inner}</section>`;
  }
  $("#tlist").innerHTML = html || `<p class="empty">Ningún tema coincide. Prueba con otra palabra o quita el filtro.</p>`;
}
document.addEventListener("toggle", e => {
  const d = e.target; if (!d.dataset || !d.dataset.k || q || filt !== "all") return;
  d.open ? openSet.add(d.dataset.k) : openSet.delete(d.dataset.k);
}, true);

/* ───────────── hoja de tema ───────────── */
const CHECKS = [["leer", "Estudié la fuente (clase, libro o guía)"], ["resumen", "Hice mi propio resumen, mapa o cuadro"], ["preguntas", "Escribí preguntas en vez de solo releer"], ["feynman", "Lo expliqué en voz alta sin mirar"], ["casos", "Practiqué casos o preguntas tipo examen"]];
function openTopic(id) {
  const t = BY_ID[id], s = ts(id) || {}, a = AREA[t.area], st = stageOf(t);
  const m = $("#modal");
  m.hidden = false; m.dataset.id = id;
  const status = s.studied
    ? `<b>${STAGE[st]}</b>. ${isDue(t) ? `<span class="due">Toca repasarlo hoy.</span>` : `Próximo repaso el ${longDate(s.due)}.`}${s.lapses ? ` ${plural(s.lapses, "fallo", "fallos")} hasta ahora.` : ""}`
    : `<b>Sin ver.</b> Cuando termines la primera pasada, programo el primer repaso para mañana.`;
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle" style="--c:${a.color}">
    <div class="grab"></div>
    <div class="sheet-top"><span class="crumb">${esc(a.name)}, ${esc(t.group)}</span><button class="link" data-act="close">Cerrar</button></div>
    <h1 id="sheetTitle">${esc(t.title)}</h1>
    ${t.detail ? `<p class="detail">${esc(t.detail)}</p>` : ""}
    <p class="status">${status}</p>
    <div class="actions">
      ${s.studied ? `<button class="btn" data-act="selftest">Autoevaluarme ahora</button>` : `<button class="btn" data-act="studied">Terminé la primera pasada</button>`}
      <button class="link" data-act="star" style="padding:0 8px">${s.star ? "Quitar marca" : "Marcar"}</button>
      ${s.studied ? `<button class="link danger" data-act="unstudy" style="padding:0 8px">Reiniciar</button>` : ""}
    </div>

    <div class="section"><h2>Notas</h2>
      <textarea id="notes" aria-label="Notas del tema" placeholder="Puntos clave, mnemotecnias, errores que no quieres repetir. Las verás al comparar en el repaso.">${esc(s.notes || "")}</textarea></div>

    <div class="section"><h2>Tarjetas <small>${(s.cards || []).length}</small></h2>
      <div id="cards">${cardsHtml(s)}</div>
      <label class="f" for="cq">Pregunta</label><input type="text" id="cq" placeholder="Ej. ¿Tríada de Beck?">
      <label class="f" for="ca">Respuesta</label><textarea id="ca" style="min-height:70px"></textarea>
      <div class="actions" style="margin-top:12px"><button class="btn quiet" data-act="addCard">Agregar tarjeta</button></div></div>

    <div class="section"><h2>Cómo lo estudiaste</h2>
      ${CHECKS.map(([k, n]) => `<label class="check"><input type="checkbox" data-chk="${k}" ${s.checks?.[k] ? "checked" : ""}>${n}</label>`).join("")}</div>
  </div>`;
  $(".sheet", m).focus?.();
}
const cardsHtml = s => (s.cards || []).map(c => `<div class="qa"><div>${esc(c.q)}<small>${esc(c.a)}</small></div><small class="muted">${c.due <= today() ? "hoy" : fmtDate(c.due)}</small><button class="del" data-delcard="${c.id}" aria-label="Borrar tarjeta">Borrar</button></div>`).join("") || `<p class="note">Escribe preguntas que te obliguen a recordar. Cada tarjeta tiene su propio calendario de repaso.</p>`;
function closeModal() { $("#modal").hidden = true; $("#modal").dataset.id = ""; render(); }

/* ───────────── REPASO ───────────── */
function startSession(items) {
  if (!items.length) return toast("No hay nada para repasar");
  sess = { queue: orderQueue(items), i: 0, shown: false, n: 0, again: 0 };
  go("repaso");
}
function rRepaso() {
  if (!sess) {
    const due = dueItems(), studied = ALL.filter(t => ts(t.id)?.studied).length;
    const nt = due.filter(i => i.type === "topic").length, nc = due.length - nt;
    view.innerHTML = `<h1 class="date">Repaso</h1>
      <p class="lead">${due.length ? `Tienes <b>${plural(nt, "tema", "temas")}</b> y <b>${plural(nc, "tarjeta", "tarjetas")}</b> por repasar.` : "No hay repasos pendientes hoy."}</p>
      <div class="actions">${due.length ? `<button class="btn" data-act="startDue">Empezar repaso</button>` : ""}</div>
      <p class="note" style="margin-top:14px">Primero recuerda sin mirar, luego compara y califica con honestidad. Lo que fallas vuelve pronto; lo que dominas se espacia.</p>

      <div class="section"><h2>Práctica libre</h2>
        <p class="note">Repasa sin esperar al calendario. Solo incluye temas que ya viste (${studied}).</p>
        <label class="f" for="pArea">Área</label><select id="pArea"><option value="">Todas las áreas</option>${AREAS.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select>
        <div class="row2"><div><label class="f" for="pKind">Qué practicar</label><select id="pKind"><option value="mix">Temas y tarjetas</option><option value="topic">Solo temas</option><option value="card">Solo tarjetas</option><option value="weak">Donde más fallo</option></select></div>
        <div><label class="f" for="pN">Cantidad</label><select id="pN"><option>10</option><option>20</option><option>40</option></select></div></div>
        <div class="actions"><button class="btn quiet" data-act="startFree">Empezar práctica</button></div></div>`;
    return;
  }
  if (sess.i >= sess.queue.length) {
    view.innerHTML = `<div class="done"><h1>Repaso terminado</h1><p class="muted">${plural(sess.n, "respuesta", "respuestas")}, ${sess.again} para volver a ver.</p><div class="actions" style="justify-content:center"><button class="btn" data-act="endSess">Volver</button></div></div>`;
    return;
  }
  const it = sess.queue[sess.i], T = BY_ID[it.id], s = ts(it.id), A = AREA[T.area];
  const obj = it.type === "topic" ? s : s.cards.find(c => c.id === it.cid);
  if (!obj) { sess.i++; return rRepaso(); }
  let body;
  if (it.type === "card") {
    body = `<p class="crumb" style="--c:${A.color};margin-top:26px">Tarjeta de ${esc(T.title)}</p>
      <h1 class="q-title" style="margin-top:8px">${esc(obj.q)}</h1>
      <textarea id="blurt" aria-label="Tu respuesta" placeholder="Escribe tu respuesta antes de verla" style="margin-top:14px;min-height:80px"></textarea>
      ${sess.shown ? `<div class="compare"><span class="lbl">Respuesta</span>${esc(obj.a).replace(/\n/g, "<br>")}</div>` : ""}`;
  } else {
    sess.prompts ||= shuffle(PROMPTS[T.kind]).slice(0, 4);
    body = `<p class="crumb" style="--c:${A.color};margin-top:26px">${esc(A.name)}, ${esc(T.group)}</p>
      <h1 class="q-title" style="margin-top:8px">${esc(T.title)}</h1>
      <p class="note">Escribe todo lo que recuerdes, sin mirar. Puedes guiarte por:</p>
      <ul class="guide">${sess.prompts.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
      <textarea id="blurt" aria-label="Lo que recuerdas" placeholder="Lo que recuerdo…" style="min-height:160px"></textarea>
      ${sess.shown ? `<div class="compare">
        ${T.detail ? `<p><span class="lbl">Según el temario</span>${esc(T.detail)}</p>` : ""}
        <p style="white-space:pre-wrap"><span class="lbl">Tus notas</span>${s.notes ? esc(s.notes) : `<span class="muted">Aún no tienes notas. Revisa tu fuente y anota lo que olvidaste.</span>`}</p>
        <p><button class="link" data-open="${T.id}" style="min-height:0">Abrir el tema</button></p></div>` : ""}`;
  }
  const foot = !sess.shown
    ? `<div class="actions"><button class="btn block" data-act="reveal">${it.type === "card" ? "Ver respuesta" : "Comparar con mis notas"}</button></div>`
    : `<p class="note" style="margin-top:22px">¿Qué tan bien lo recordaste?</p><div class="rate">${[1, 2, 3, 4].map(n => `<button class="r${n}" data-rate="${n}">${["Otra vez", "Difícil", "Bien", "Fácil"][n - 1]}<small>${ivLabel(schedule(obj, n, it.type).interval)}</small></button>`).join("")}</div>`;
  view.innerHTML = `<div class="progress"><i style="width:${Math.round(sess.i / sess.queue.length * 100)}%"></i></div>
    <div class="sess-top"><span>${sess.i + 1} de ${sess.queue.length}</span><button class="link" data-act="endSess" style="min-height:36px">Terminar</button></div>${body}${foot}`;
}
function rate(n) {
  const it = sess.queue[sess.i], s = mut(it.id);
  const obj = it.type === "topic" ? s : s.cards.find(c => c.id === it.cid);
  applyRate(obj, n, it.type);
  lg().reviews++; sess.n++;
  if (n === 1) { sess.again++; sess.queue.push(it); }
  sess.i++; sess.shown = false; sess.prompts = null; save(); render(); window.scrollTo(0, 0);
}

/* ───────────── ENFOQUE ───────────── */
const P = { mode: "work", running: false, end: 0, left: S.settings.work * 60, topic: "", h: null };
const mmss = s => `${z(Math.floor(s / 60))}:${z(s % 60)}`;
const mmssHtml = s => `<span>${z(Math.floor(s / 60))}</span>:<span>${z(s % 60)}</span>`;
const pLeft = () => P.running ? Math.max(0, Math.round((P.end - Date.now()) / 1000)) : P.left;
function rEnfoque() {
  const l = S.log[today()] || { minutes: 0 };
  const week = [...Array(7)].map((_, i) => addDays(today(), -i)).reduce((a, d) => a + (S.log[d]?.minutes || 0), 0);
  view.innerHTML = `<div class="timer" id="tm" aria-live="off">${mmssHtml(pLeft())}</div>
    <p class="mode">${P.mode === "work" ? `Bloque de enfoque de ${S.settings.work} min` : `Descanso de ${S.settings.rest} min`}</p>
    <div class="actions">
      <button class="btn" data-act="pToggle">${P.running ? "Pausar" : P.left < (P.mode === "work" ? S.settings.work : S.settings.rest) * 60 ? "Continuar" : "Iniciar"}</button>
      <button class="btn quiet" data-act="pReset">Reiniciar</button>
      <button class="link" data-act="pSkip" style="padding:0 8px">${P.mode === "work" ? "Ir al descanso" : "Saltar descanso"}</button>
    </div>
    <label class="f" for="pTopic">Tema en el que trabajas</label>
    <select id="pTopic"><option value="">Ninguno en particular</option>${AREAS.map(a => `<optgroup label="${esc(a.name)}">${ALL.filter(t => t.area === a.id && stageOf(t) !== "mastered").map(t => `<option value="${t.id}" ${P.topic === t.id ? "selected" : ""}>${esc(t.title.length > 70 ? t.title.slice(0, 68) + "…" : t.title)}</option>`).join("")}</optgroup>`).join("")}</select>

    <div class="section"><h2>Tu actividad <small>${l.minutes} min hoy, ${week} min en 7 días</small></h2>${heat()}</div>
    <p class="note" style="margin-top:18px">Un bloque, una sola tarea. Deja el celular lejos y descansa de verdad al sonar; cada cuatro bloques toma una pausa larga.</p>`;
  $("#pTopic").onchange = e => P.topic = e.target.value;
}
function heat() {
  const t0 = today(), dow = (parse(t0).getDay() + 6) % 7;
  const start = addDays(t0, -dow - 7 * 15), cells = [];
  for (let i = 0; i < 112; i++) {
    const d = addDays(start, i); if (d > t0) { cells.push(`<i class="x"></i>`); continue; }
    const a = act(d), lv = a === 0 ? "" : a < 4 ? "l1" : a < 10 ? "l2" : a < 20 ? "l3" : "l4";
    cells.push(`<i class="${lv}" title="${d}"></i>`);
  }
  return `<div class="heat" aria-label="Actividad de las últimas 16 semanas">${cells.join("")}</div>`;
}
function tick() {
  const el = $("#tm"); if (el) el.innerHTML = mmssHtml(pLeft());
  document.title = P.running ? `${mmss(pLeft())} · Postgrado UCV` : "Postgrado UCV · Estudio";
  if (P.running && pLeft() <= 0) pDone();
}
function pDone() {
  clearInterval(P.h); P.running = false; beep();
  if (P.mode === "work") {
    lg().minutes += S.settings.work;
    if (P.topic) mut(P.topic).minutes = (ts(P.topic).minutes || 0) + S.settings.work;
    save(); P.mode = "rest"; P.left = S.settings.rest * 60; toast("Bloque completado. Toca descansar.");
  } else { P.mode = "work"; P.left = S.settings.work * 60; toast("Descanso terminado"); }
  document.title = "Postgrado UCV · Estudio";
  if (tab === "enfoque") rEnfoque();
}
function beep() {
  try { navigator.vibrate?.([200, 100, 200]); const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = .15; o.start(); setTimeout(() => { o.stop(); c.close(); }, 450); } catch (e) {}
}

/* ───────────── AJUSTES ───────────── */
function rMas() {
  const s = S.settings;
  view.innerHTML = `<h1 class="date">Ajustes</h1>
  <label class="f" for="sExam">Fecha del examen</label><input type="date" id="sExam" value="${esc(s.examDate)}">
  <div class="row2">
    <div><label class="f" for="sNew">Temas nuevos por día</label><input type="number" id="sNew" min="0" max="30" value="${s.newPerDay}"></div>
    <div><label class="f" for="sBuf">Días finales solo de repaso</label><input type="number" id="sBuf" min="0" max="60" value="${s.bufferDays}"></div>
  </div>
  <label class="f" for="sFocus">Empezar los temas nuevos por</label><select id="sFocus"><option value="">El orden del temario</option>${AREAS.map(a => `<option value="${a.id}" ${s.focusArea === a.id ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select>
  <div class="row2">
    <div><label class="f" for="sWork">Bloque de enfoque (min)</label><input type="number" id="sWork" min="5" max="90" value="${s.work}"></div>
    <div><label class="f" for="sRest">Descanso (min)</label><input type="number" id="sRest" min="1" max="30" value="${s.rest}"></div>
  </div>
  <label class="check" style="margin-top:14px"><input type="checkbox" id="sInter" ${s.interleave ? "checked" : ""}>Mezclar áreas en el repaso</label>

  <div class="section"><h2>Tus datos</h2>
    <p class="note">Tu progreso vive solo en este navegador. Exporta una copia de vez en cuando, o para pasarlo a otro dispositivo.</p>
    <div class="actions"><button class="btn quiet" data-act="export">Exportar</button><button class="btn quiet" data-act="import">Importar</button><button class="link danger" data-act="reset" style="padding:0 8px">Borrar todo</button></div>
    <input type="file" id="file" accept="application/json" hidden></div>

  <div class="section method"><h2>Cómo estudiar con la app</h2><dl>
    <dt>Repaso espaciado</dt><dd>Cada tema vuelve justo antes de que lo olvides: a 1, 3, 7, 17 días y cada vez más lejos. Si fallas, vuelve el mismo día. Nada se programa después del examen.</dd>
    <dt>Recuerdo activo</dt><dd>Recuperar de memoria fija más que releer. Por eso escribes antes de ver la respuesta.</dd>
    <dt>Blurting</dt><dd>Vuelca todo lo que recuerdes de un tema, compara con tus notas y convierte lo que faltó en tarjetas.</dd>
    <dt>Explicar en voz alta</dt><dd>Explica el tema como a un colega de otra especialidad. Donde te trabas está el hueco.</dd>
    <dt>Intercalado</dt><dd>Mezclar áreas cuesta más, pero mejora la retención y ayuda a distinguir cuadros parecidos.</dd>
    <dt>Fase final</dt><dd>Los últimos ${s.bufferDays} días no hay temas nuevos: solo repaso, práctica libre y lo que más fallas.</dd>
  </dl></div>`;
  const bind = (id, f) => { const el = $("#" + id); el.onchange = () => { f(el); save(); const y = window.scrollY; render(); window.scrollTo(0, y); }; };
  bind("sExam", e => S.settings.examDate = e.value);
  bind("sNew", e => S.settings.newPerDay = Math.max(0, +e.value || 0));
  bind("sBuf", e => S.settings.bufferDays = Math.max(0, +e.value || 0));
  bind("sFocus", e => S.settings.focusArea = e.value);
  bind("sWork", e => { S.settings.work = Math.max(1, +e.value || 25); if (!P.running && P.mode === "work") P.left = S.settings.work * 60; });
  bind("sRest", e => { S.settings.rest = Math.max(1, +e.value || 5); if (!P.running && P.mode === "rest") P.left = S.settings.rest * 60; });
  bind("sInter", e => S.settings.interleave = e.checked);
}

/* ───────────── eventos ───────────── */
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act],[data-go],[data-open],[data-f],[data-rate],[data-delcard]");
  if (!el) return;
  const d = el.dataset, mid = $("#modal").dataset.id;
  if (d.go) return go(d.go);
  if (d.f) { filt = d.f; return rTemario(); }
  if (d.rate) return rate(+d.rate);
  if (d.open) return openTopic(d.open);
  if (d.delcard) { const s = mut(mid); s.cards = s.cards.filter(c => c.id !== d.delcard); save(); return openTopic(mid); }
  switch (d.act) {
    case "close": return closeModal();
    case "star": { const s = mut(mid); s.star = !s.star; save(); return openTopic(mid); }
    case "studied": { const s = mut(mid); s.studied = true; s.interval = 1; s.reps = 0; s.due = addDays(today(), 1); s.checks.leer = true; lg().fresh++; save(); toast("Primer repaso programado para mañana"); return openTopic(mid); }
    case "unstudy": if (confirm("¿Reiniciar este tema como sin ver? Se pierde su calendario de repaso.")) { const s = mut(mid); Object.assign(s, { studied: false, ease: 2.5, interval: 0, reps: 0, lapses: 0 }); save(); openTopic(mid); } return;
    case "selftest": { const s = mut(mid); const items = [{ type: "topic", id: mid }, ...s.cards.map(c => ({ type: "card", id: mid, cid: c.id }))]; $("#modal").hidden = true; return startSession(items); }
    case "addCard": { const qv = $("#cq").value.trim(), av = $("#ca").value.trim(); if (!qv || !av) return toast("Escribe la pregunta y la respuesta"); const s = mut(mid); s.cards.push({ id: uid(), q: qv, a: av, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: today() }); save(); toast("Tarjeta agregada"); return openTopic(mid); }
    case "startDue": return startSession(dueItems());
    case "startFree": {
      const area = $("#pArea").value, kind = $("#pKind").value, n = +$("#pN").value; const items = [];
      for (const T of ALL) { const s = ts(T.id); if (!s || (area && T.area !== area)) continue;
        if (s.studied && (kind === "mix" || kind === "topic" || (kind === "weak" && s.lapses > 0))) items.push({ type: "topic", id: T.id });
        if (kind === "mix" || kind === "card" || kind === "weak") for (const c of s.cards) if (kind !== "weak" || c.lapses > 0) items.push({ type: "card", id: T.id, cid: c.id }); }
      return startSession(shuffle(items).slice(0, n));
    }
    case "reveal": if (sess) { const keep = $("#blurt")?.value || ""; sess.shown = true; rRepaso(); const b = $("#blurt"); if (b) b.value = keep; } return;
    case "endSess": sess = null; return render();
    case "pToggle":
      if (P.running) { P.left = pLeft(); P.running = false; clearInterval(P.h); }
      else { P.end = Date.now() + P.left * 1000; P.running = true; clearInterval(P.h); P.h = setInterval(tick, 500); }
      return rEnfoque();
    case "pReset": clearInterval(P.h); P.running = false; P.left = (P.mode === "work" ? S.settings.work : S.settings.rest) * 60; document.title = "Postgrado UCV · Estudio"; return rEnfoque();
    case "pSkip": clearInterval(P.h); P.running = false; P.mode = P.mode === "work" ? "rest" : "work"; P.left = (P.mode === "work" ? S.settings.work : S.settings.rest) * 60; document.title = "Postgrado UCV · Estudio"; return rEnfoque();
    case "export": { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: "application/json" })); a.download = `estudios-postgrado-${today()}.json`; a.click(); return toast("Copia exportada"); }
    case "import": return $("#file").click();
    case "reset": if (confirm("Esto borra todo tu progreso en este navegador. ¿Continuar?") && confirm("Última confirmación: ¿borrar todo?")) { localStorage.removeItem(KEY); S = load(); render(); toast("Progreso borrado"); } return;
  }
});
document.addEventListener("change", e => {
  const mid = $("#modal").dataset.id;
  if (e.target.id === "file") {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => { try { const o = JSON.parse(t); if (!o.topics) throw 0; if (!confirm("Esto reemplaza tu progreso actual. ¿Continuar?")) return; S = { ...o, settings: { ...DEF_SETTINGS, ...o.settings }, log: o.log || {} }; save(); render(); toast("Copia importada"); } catch (_) { toast("Ese archivo no es una copia válida de la app"); } });
  }
  if (e.target.dataset.chk && mid) { const s = mut(mid); s.checks[e.target.dataset.chk] = e.target.checked; save(); }
});
document.addEventListener("input", e => { if (e.target.id === "notes") { const mid = $("#modal").dataset.id; mut(mid).notes = e.target.value; save(); } });
$("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });

render();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
