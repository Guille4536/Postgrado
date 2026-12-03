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
const hash = s => { let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); };
const fmtDate = s => parse(s).toLocaleDateString("es", { day: "numeric", month: "short" }).replace(".", "");
const longDate = s => parse(s).toLocaleDateString("es", { day: "numeric", month: "long" });
const ivLabel = n => n <= 0 ? "hoy" : n < 30 ? `${n} d` : n < 365 ? `${Math.round(n / 30)} m` : `${(n / 365).toFixed(1)} a`;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const CHECK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg>`;
const CLOSE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

/* ───────────── temario plano ───────────── */
const AREA_COLORS = { basicas: "#7B5BD6", preventiva: "#159A87", cirugia: "#E04E4A", interna: "#2F73E8", obgin: "#D6408C", pediatria: "#E39612" };
const ALL = [];
const AREAS = TEMARIO.map((a, ai) => {
  a.color = AREA_COLORS[a.id] || a.color;
  a.groups.forEach(g => g.topics.forEach(t => {
    const [title, detail] = Array.isArray(t) ? t : [t, ""];
    ALL.push({ id: hash(a.id + "|" + g.name + "|" + title), title, detail, area: a.id, areaIdx: ai, group: g.name, kind: g.kind || a.kind });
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
const lg = () => (S.log[today()] ||= { reviews: 0, minutes: 0, fresh: 0, ids: [] });
const seen = t => !!ts(t.id)?.studied;
const isDue = t => { const s = ts(t.id); return !!s && s.studied && s.due <= today(); };
const stageOf = t => { const s = ts(t.id); if (!s || !s.studied) return "new"; return s.interval >= 21 ? "mastered" : s.reps >= 1 ? "review" : "learning"; };
const STAGE = { new: "Sin ver", learning: "Visto", review: "En repaso", mastered: "Dominado" };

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

/* Marcar / desmarcar visto, con deshacer */
function toggleSeen(id) {
  const s = mut(id), prev = { ...s }, wasFresh = !s.studied;
  if (!s.studied) { Object.assign(s, { studied: true, interval: 1, reps: 0, due: addDays(today(), 1) }); const L = lg(); L.fresh++; (L.ids ||= []).includes(id) || L.ids.push(id); }
  else Object.assign(s, { studied: false, ease: 2.5, interval: 0, reps: 0, lapses: 0 });
  save();
  const undo = () => { Object.assign(mut(id), prev); if (wasFresh) { const L = lg(); L.fresh = Math.max(0, L.fresh - 1); L.ids = (L.ids || []).filter(x => x !== id); } save(); refresh(); if (!$("#modal").hidden) openTopic(id, true); };
  toast(wasFresh ? "Visto. Primer repaso mañana" : "Marcado como sin ver", undo);
  return wasFresh;
}

/* ───────────── colas ───────────── */
function dueItems() {
  const t = today(), out = [];
  for (const T of ALL) {
    const s = ts(T.id); if (!s) continue;
    if (s.studied && s.due <= t) out.push({ type: "topic", id: T.id });
    for (const c of s.cards || []) if (c.due <= t) out.push({ type: "card", id: T.id, cid: c.id });
  }
  return out;
}
const dueCount = () => dueItems().length;
function nextNew(n) {
  const fa = S.settings.focusArea, pool = ALL.filter(t => !seen(t));
  return [...pool.filter(t => t.area === fa), ...pool.filter(t => t.area !== fa)].slice(0, n);
}

/* ───────────── estadísticas ───────────── */
const act = d => { const l = S.log[d]; return l ? l.reviews + l.fresh * 2 + l.minutes / 5 : 0; };
function streak() { let d = today(), n = 0; if (!act(d)) d = addDays(d, -1); while (act(d) > 0) { n++; d = addDays(d, -1); } return n; }
function plan() {
  const ex = S.settings.examDate; if (!ex) return null;
  const days = diffDays(ex, today()), remaining = ALL.filter(t => !seen(t)).length;
  return { days, remaining, perDay: Math.ceil(remaining / Math.max(1, days - S.settings.bufferDays)), finish: addDays(ex, -S.settings.bufferDays) };
}

/* ───────────── navegación ───────────── */
let tab = "hoy", sess = null, openSet = new Set();
const view = $("#view"), hero = $("#hero");
const TAB_COLOR = { hoy: "#2E8B75", temario: "#4F5BD5", repaso: "#D2416A", enfoque: "#E0820E", mas: "#5D6B82" };
function go(t) { if (sess && sess.i >= sess.queue.length && t !== "repaso") sess = null; tab = t; render(true); window.scrollTo(0, 0); }
function refresh() { const y = window.scrollY; render(false); window.scrollTo(0, y); }
function heroHtml(title, lead, extra = "") {
  const p = plan();
  const cd = p ? (p.days > 0 ? `${plural(p.days, "día", "días")} para el examen` : p.days === 0 ? "El examen es hoy" : "Examen pasado") : "Fijar fecha del examen";
  return `<div class="hero-in"><div class="top"><span class="brand">Postgrado UCV</span><button class="countdown" data-go="mas">${cd}</button></div>
    <h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}${extra}</div>`;
}
function render(animate) {
  document.body.dataset.tab = tab;
  $('meta[name="theme-color"]').content = TAB_COLOR[tab];
  $$("#nav button").forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-current", on ? "page" : "false"); });
  const n = dueCount(), badge = $("#dueBadge"); badge.hidden = !n; badge.textContent = n;
  ({ hoy: rHoy, temario: rTemario, repaso: rRepaso, enfoque: rEnfoque, mas: rMas })[tab]();
  [hero, view].forEach(el => el.classList.remove("anim"));
  if (animate) {
    [...$(".hero-in", hero)?.children || []].forEach((c, i) => c.style.setProperty("--i", i));
    [...view.children].forEach((c, i) => c.style.setProperty("--i", i + 2));
    void view.offsetWidth; hero.classList.add("anim"); view.classList.add("anim");
  }
}
$("#nav").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (sess && sess.i >= sess.queue.length) sess = null; go(b.dataset.tab); });
function toast(msg, undo) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button type="button">Deshacer</button>` : ""}`;
  t.hidden = false; t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
  if (undo) $("button", t).onclick = () => { t.hidden = true; undo(); };
  clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, undo ? 4500 : 2400);
}

/* ───────────── piezas compartidas ───────────── */
const chk = t => `<button class="chk ${seen(t) ? "on" : ""}" data-check="${t.id}" style="--k:${AREA[t.area].color}" aria-pressed="${seen(t)}" aria-label="${seen(t) ? "Desmarcar" : "Marcar como visto"}: ${esc(t.title)}">${CHECK_SVG}</button>`;
const when = t => { const s = ts(t.id); return isDue(t) ? `<span class="when due">Repasar</span>` : s?.studied ? `<span class="when">${fmtDate(s.due)}</span>` : ""; };
const row = (t, sub) => `<div class="row ${seen(t) ? "seen" : ""}">${chk(t)}<button class="t" data-open="${t.id}"><span>${esc(t.title)}</span>${sub ? `<small>${sub}</small>` : ""}</button>${ts(t.id)?.star ? `<span class="star" aria-label="Marcado">★</span>` : ""}${when(t)}</div>`;
const areaStats = a => { const all = ALL.filter(t => t.area === a.id); return { all, n: all.length, seen: all.filter(seen).length }; };

/* ───────────── HOY ───────────── */
function rHoy() {
  const l = S.log[today()] || { reviews: 0, minutes: 0, fresh: 0 }, p = plan();
  const doneToday = (l.ids || []).map(i => BY_ID[i]).filter(t => t && seen(t));
  const quota = Math.max(0, S.settings.newPerDay - l.fresh), news = nextNew(quota), due = dueCount();
  const todayList = [...doneToday, ...news];
  const weak = ALL.filter(t => seen(t) && ts(t.id).lapses > 0).sort((a, b) => ts(b.id).lapses - ts(a.id).lapses).slice(0, 4);
  let lead;
  if (due && news.length) lead = `Tienes <b>${plural(due, "repaso", "repasos")}</b> y <b>${plural(news.length, "tema nuevo", "temas nuevos")}</b> para hoy.`;
  else if (due) lead = `Tienes <b>${plural(due, "repaso", "repasos")}</b> pendientes.`;
  else if (news.length) lead = `Hoy tocan <b>${plural(news.length, "tema nuevo", "temas nuevos")}</b>. Márcalos al terminarlos.`;
  else lead = "Terminaste lo de hoy. Buen trabajo.";
  hero.innerHTML = heroHtml(cap(new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })), lead,
    `<div class="actions">${due ? `<button class="btn" data-act="startDue">Empezar repaso</button>` : ""}<button class="btn ghost" data-go="enfoque">Iniciar pomodoro</button></div>`);

  let pace = "";
  if (p && p.days > 0) pace = p.perDay <= S.settings.newPerDay
    ? `Con ${S.settings.newPerDay} temas nuevos al día terminas la primera vuelta antes del ${longDate(p.finish)}, y te quedan ${S.settings.bufferDays} días solo para repasar.`
    : `Para terminar la primera vuelta antes del ${longDate(p.finish)} necesitas ${p.perDay} temas nuevos al día. Tu meta es ${S.settings.newPerDay}; súbela en Ajustes.`;
  const st = streak();

  view.innerHTML = `
  ${todayList.length ? `<section class="block"><h2>Temas nuevos de hoy <small>${l.fresh} de ${S.settings.newPerDay}</small></h2><div class="list">${todayList.map(t => row(t, esc(AREA[t.area].name))).join("")}</div></section>` : ""}
  <section class="block"><h2>Tu avance por área <small>${ALL.filter(seen).length} de ${ALL.length} temas vistos</small></h2>
    <div class="areas">${AREAS.map((a, j) => { const s = areaStats(a); return `<button class="atile" data-area="${a.id}" style="--k:${a.color};--j:${j}"><b>${esc(a.name)}</b><span>${s.seen} <small>de ${s.n}</small></span><div class="bar"><i style="width:${s.seen / s.n * 100}%"></i></div></button>`; }).join("")}</div></section>
  ${pace ? `<section class="block tint" style="--k:var(--c-enfoque)"><h2>Ritmo${st ? ` <small>${plural(st, "día seguido", "días seguidos")}</small>` : ""}</h2><p class="note" style="color:var(--ink)">${pace}</p></section>` : ""}
  ${weak.length ? `<section class="block tint" style="--k:var(--c-repaso)"><h2>Donde más fallas</h2><div class="list">${weak.map(t => row(t, plural(ts(t.id).lapses, "fallo", "fallos"))).join("")}</div></section>` : ""}`;
}

/* ───────────── TEMARIO ───────────── */
let q = "", areaF = "", hideSeen = false;
function rTemario() {
  hero.innerHTML = heroHtml("Temario", `${ALL.length} temas en 6 áreas. Toca el círculo para marcar un tema como visto.`,
    `<input type="search" class="search" id="q" placeholder="Buscar un tema" value="${esc(q)}" aria-label="Buscar un tema">`);
  view.innerHTML = `<div class="chips" role="group" aria-label="Filtrar por área">
      <button class="chip ${areaF ? "" : "on"}" data-areaf="">Todas</button>
      ${AREAS.map(a => `<button class="chip ${areaF === a.id ? "on" : ""}" style="--k:${a.color}" data-areaf="${a.id}">${esc(a.name)}</button>`).join("")}</div>
    <label class="toggle"><input type="checkbox" id="hideSeen" ${hideSeen ? "checked" : ""}>Ocultar los temas vistos</label>
    <div id="tlist"></div>`;
  $("#q").oninput = e => { q = e.target.value; tlist(); };
  $("#hideSeen").onchange = e => { hideSeen = e.target.checked; tlist(); };
  tlist();
}
function matches(t) {
  if (areaF && t.area !== areaF) return false;
  if (hideSeen && seen(t)) return false;
  return !q || (t.title + " " + t.detail + " " + t.group).toLowerCase().includes(q.toLowerCase());
}
function tlist() {
  const force = !!q || !!areaF;
  let html = "";
  for (const a of AREAS) {
    const s = areaStats(a);
    let inner = "";
    for (const g of a.groups) {
      const rows = s.all.filter(t => t.group === g.name && matches(t)); if (!rows.length) continue;
      const k = a.id + "/" + g.name, gAll = s.all.filter(t => t.group === g.name), gSeen = gAll.filter(seen).length;
      inner += `<details class="grp" data-k="${esc(k)}" ${force || openSet.has(k) ? "open" : ""}><summary>${esc(g.name)}<small class="${gSeen === gAll.length ? "full" : ""}">${gSeen} de ${gAll.length}</small></summary><div class="list">${rows.map(t => row(t)).join("")}</div></details>`;
    }
    if (!inner) continue;
    html += `<section class="area-sec" style="--k:${a.color}"><div class="area-top"><h2>${esc(a.name)}<small>${s.seen} de ${s.n}</small></h2><div class="bar"><i style="width:${s.seen / s.n * 100}%"></i></div></div>${inner}</section>`;
  }
  $("#tlist").innerHTML = html || `<p class="empty">Ningún tema coincide. Prueba con otra palabra o quita el filtro.</p>`;
}
document.addEventListener("toggle", e => {
  const d = e.target; if (!d.dataset || !d.dataset.k || q || areaF) return;
  d.open ? openSet.add(d.dataset.k) : openSet.delete(d.dataset.k);
}, true);

/* ───────────── hoja de tema ───────────── */
function openTopic(id, quiet) {
  const t = BY_ID[id], s = ts(id) || {}, a = AREA[t.area], st = stageOf(t), m = $("#modal");
  m.hidden = false; m.dataset.id = id;
  const sub = s.studied
    ? (isDue(t) ? "Toca repasarlo hoy" : `${st === "learning" ? "" : STAGE[st] + ". "}Próximo repaso el ${longDate(s.due)}`) + (s.lapses ? `. ${plural(s.lapses, "fallo", "fallos")}` : "")
    : "Tócalo cuando termines de estudiarlo";
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle" style="--k:${a.color};${quiet ? "animation:none" : ""}">
    <div class="sheet-head"><div class="grab"></div>
      <div class="sheet-top"><span class="crumb">${esc(a.name)}, ${esc(t.group)}</span><button class="close" data-act="close" aria-label="Cerrar">${CLOSE_SVG}</button></div>
      <h1 id="sheetTitle">${esc(t.title)}</h1>${t.detail ? `<p class="detail">${esc(t.detail)}</p>` : ""}</div>
    <div class="sheet-body">
      <button class="seen-btn ${s.studied ? "on" : ""}" data-act="seen" aria-pressed="${!!s.studied}">
        <span class="chk ${s.studied ? "on" : ""}" style="--k:${a.color}">${CHECK_SVG}</span>
        <span><b>${s.studied ? "Visto" : "Marcar como visto"}</b><small>${sub}</small></span></button>
      <div class="actions">
        ${s.studied ? `<button class="btn" data-act="selftest">Autoevaluarme ahora</button>` : ""}
        <button class="link" data-act="star">${s.star ? "Quitar de marcados" : "Marcar como importante"}</button>
      </div>
      <h2>Notas</h2>
      <textarea id="notes" aria-label="Notas del tema" placeholder="Puntos clave, mnemotecnias, errores que no quieres repetir. Las verás al autoevaluarte.">${esc(s.notes || "")}</textarea>
    </div></div>`;
}
function closeModal() { $("#modal").hidden = true; $("#modal").dataset.id = ""; refresh(); }

/* ───────────── REPASO ───────────── */
function startSession(items) {
  if (!items.length) return toast("No hay nada para repasar");
  sess = { queue: S.settings.interleave ? shuffle(items) : items, i: 0, shown: false, n: 0, again: 0 };
  go("repaso");
}
function rRepaso() {
  if (!sess) {
    const due = dueItems(), studied = ALL.filter(seen).length;
    hero.innerHTML = heroHtml("Repaso", due.length ? `Tienes <b>${plural(due.length, "tema", "temas")}</b> por repasar hoy.` : "No hay repasos pendientes hoy.",
      due.length ? `<div class="actions"><button class="btn" data-act="startDue">Empezar repaso</button></div>` : "");
    view.innerHTML = `
      <section class="block"><h2>Cómo funciona</h2><p class="note">Recuerda sin mirar, compara con tus notas y califica con honestidad. Lo que fallas vuelve pronto; lo que dominas se espacia cada vez más.</p></section>
      <section class="block"><h2>Práctica libre <small>${plural(studied, "tema visto", "temas vistos")}</small></h2>
        <p class="note" style="padding-bottom:0">Repasa sin esperar al calendario.</p>
        <label class="f" for="pArea">Área</label><select id="pArea"><option value="">Todas las áreas</option>${AREAS.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select>
        <div class="two"><div><label class="f" for="pKind">Qué temas</label><select id="pKind"><option value="all">Todos los vistos</option><option value="weak">Donde más fallo</option></select></div>
        <div><label class="f" for="pN">Cantidad</label><select id="pN"><option>5</option><option selected>10</option><option>20</option></select></div></div>
        <div class="actions" style="padding:16px 0 12px"><button class="btn soft" data-act="startFree">Empezar práctica</button></div></section>`;
    return;
  }
  if (sess.i >= sess.queue.length) {
    hero.innerHTML = heroHtml("Repaso terminado", `${plural(sess.n, "respuesta", "respuestas")}${sess.again ? `, ${sess.again} para volver a ver` : ""}.`, `<div class="actions"><button class="btn" data-act="endSess">Volver</button></div>`);
    view.innerHTML = `<div class="done" style="text-align:center"><span class="big" aria-hidden="true">✓</span></div>`;
    return;
  }
  const it = sess.queue[sess.i], T = BY_ID[it.id], s = ts(it.id), A = AREA[T.area];
  const obj = it.type === "topic" ? s : (s.cards || []).find(c => c.id === it.cid);
  if (!obj) { sess.i++; return rRepaso(); }
  hero.innerHTML = heroHtml(`${sess.i + 1} de ${sess.queue.length}`, "", `<div class="progress"><i style="width:${Math.round(sess.i / sess.queue.length * 100)}%"></i></div><div class="actions" style="margin-top:12px"><button class="btn ghost" data-act="endSess" style="min-height:38px">Terminar</button></div>`);
  let body;
  if (it.type === "card") {
    body = `<span class="crumb plain">${esc(T.title)}</span><h2 class="q-title">${esc(obj.q)}</h2>
      <textarea id="blurt" aria-label="Tu respuesta" placeholder="Escribe tu respuesta antes de verla" style="margin-top:10px;min-height:90px"></textarea>
      ${sess.shown ? `<div class="compare"><span class="lbl">Respuesta</span>${esc(obj.a).replace(/\n/g, "<br>")}</div>` : ""}`;
  } else {
    sess.prompts ||= shuffle(PROMPTS[T.kind]).slice(0, 4);
    body = `<span class="crumb plain">${esc(A.name)}, ${esc(T.group)}</span><h2 class="q-title">${esc(T.title)}</h2>
      <p class="note">Escribe todo lo que recuerdes sin mirar. Guíate por:</p>
      <ul class="guide">${sess.prompts.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
      <textarea id="blurt" aria-label="Lo que recuerdas" placeholder="Lo que recuerdo…" style="min-height:150px"></textarea>
      ${sess.shown ? `<div class="compare">
        ${T.detail ? `<p><span class="lbl">Según el temario</span>${esc(T.detail)}</p>` : ""}
        <p style="white-space:pre-wrap"><span class="lbl">Tus notas</span>${s.notes ? esc(s.notes) : `<span class="muted">Aún no tienes notas en este tema.</span>`}</p>
        <p><button class="link" data-open="${T.id}" style="min-height:0;padding:0">Abrir el tema</button></p></div>` : ""}`;
  }
  const foot = !sess.shown
    ? `<div class="actions" style="margin-top:16px"><button class="btn full" data-act="reveal">${it.type === "card" ? "Ver respuesta" : "Comparar con mis notas"}</button></div>`
    : `<div class="rate">${[1, 2, 3, 4].map(n => `<button class="r${n}" data-rate="${n}">${["Otra vez", "Difícil", "Bien", "Fácil"][n - 1]}<small>${ivLabel(schedule(obj, n, it.type).interval)}</small></button>`).join("")}</div>`;
  view.innerHTML = `<div class="qcard" style="--k:${A.color}">${body}${foot}</div>`;
}
function rate(n) {
  const it = sess.queue[sess.i], s = mut(it.id);
  const obj = it.type === "topic" ? s : s.cards.find(c => c.id === it.cid);
  applyRate(obj, n, it.type);
  lg().reviews++; sess.n++;
  if (n === 1) { sess.again++; sess.queue.push(it); }
  sess.i++; sess.shown = false; sess.prompts = null; save(); render(true); window.scrollTo(0, 0);
}

/* ───────────── ENFOQUE ───────────── */
const P = { mode: "work", running: false, end: 0, left: S.settings.work * 60, topic: "", h: null };
const mmss = s => `${z(Math.floor(s / 60))}:${z(s % 60)}`;
const mmssHtml = s => `<span>${z(Math.floor(s / 60))}</span>:<span>${z(s % 60)}</span>`;
const pLeft = () => P.running ? Math.max(0, Math.round((P.end - Date.now()) / 1000)) : P.left;
const pTotal = () => (P.mode === "work" ? S.settings.work : S.settings.rest) * 60;
const R = 52, CIRC = 2 * Math.PI * R;
const ringOffset = () => CIRC * (1 - pLeft() / pTotal());
function rEnfoque() {
  const l = S.log[today()] || { minutes: 0 };
  const week = [...Array(7)].map((_, i) => addDays(today(), -i)).reduce((a, d) => a + (S.log[d]?.minutes || 0), 0);
  hero.innerHTML = heroHtml("Enfoque", P.mode === "work" ? `Bloques de ${S.settings.work} minutos con una sola tarea.` : `Descanso de ${S.settings.rest} minutos. Levántate y estira.`);
  view.innerHTML = `
    <section class="block" style="padding-bottom:18px">
      <div class="ring ${P.running ? "running" : ""}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="trk" cx="60" cy="60" r="${R}"/><circle class="val" id="ringVal" cx="60" cy="60" r="${R}" stroke-dasharray="${CIRC}" stroke-dashoffset="${ringOffset()}"/></svg>
        <div class="tm"><div id="tm">${mmssHtml(pLeft())}</div><p>${P.mode === "work" ? "Enfoque" : "Descanso"}</p></div></div>
      <div class="actions center" style="margin-top:14px">
        <button class="btn" data-act="pToggle">${P.running ? "Pausar" : P.left < pTotal() ? "Continuar" : "Iniciar"}</button>
        <button class="btn soft" data-act="pReset">Reiniciar</button>
        <button class="link" data-act="pSkip">${P.mode === "work" ? "Ir al descanso" : "Saltar descanso"}</button>
      </div>
      <label class="f" for="pTopic">Tema en el que trabajas</label>
      <select id="pTopic"><option value="">Ninguno en particular</option>${AREAS.map(a => `<optgroup label="${esc(a.name)}">${ALL.filter(t => t.area === a.id && stageOf(t) !== "mastered").map(t => `<option value="${t.id}" ${P.topic === t.id ? "selected" : ""}>${esc(t.title.length > 70 ? t.title.slice(0, 68) + "…" : t.title)}</option>`).join("")}</optgroup>`).join("")}</select>
    </section>
    <section class="block"><h2>Tu actividad <small>${l.minutes} min hoy y ${week} en la semana</small></h2>${heat()}</section>`;
  $("#pTopic").onchange = e => P.topic = e.target.value;
}
function heat() {
  const t0 = today(), dow = (parse(t0).getDay() + 6) % 7, start = addDays(t0, -dow - 7 * 15), cells = [];
  for (let i = 0; i < 112; i++) {
    const d = addDays(start, i); if (d > t0) { cells.push(`<i class="x"></i>`); continue; }
    const a = act(d); cells.push(`<i class="${a === 0 ? "" : a < 4 ? "l1" : a < 10 ? "l2" : a < 20 ? "l3" : "l4"}" title="${d}"></i>`);
  }
  return `<div class="heat" aria-label="Actividad de las últimas 16 semanas">${cells.join("")}</div>`;
}
function tick() {
  const el = $("#tm"); if (el) el.innerHTML = mmssHtml(pLeft());
  const rv = $("#ringVal"); if (rv) rv.setAttribute("stroke-dashoffset", ringOffset());
  document.title = P.running ? `${mmss(pLeft())} · Postgrado UCV` : "Postgrado UCV · Estudio";
  if (P.running && pLeft() <= 0) pDone();
}
function pDone() {
  clearInterval(P.h); P.running = false; beep();
  if (P.mode === "work") {
    lg().minutes += S.settings.work;
    if (P.topic) mut(P.topic).minutes = (ts(P.topic).minutes || 0) + S.settings.work;
    save(); P.mode = "rest"; P.left = S.settings.rest * 60; toast("Bloque completado. Toca descansar");
  } else { P.mode = "work"; P.left = S.settings.work * 60; toast("Descanso terminado"); }
  document.title = "Postgrado UCV · Estudio";
  if (tab === "enfoque") render(false);
}
function beep() {
  try { navigator.vibrate?.([200, 100, 200]); const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = .15; o.start(); setTimeout(() => { o.stop(); c.close(); }, 450); } catch (e) {}
}

/* ───────────── AJUSTES ───────────── */
function rMas() {
  const s = S.settings;
  hero.innerHTML = heroHtml("Ajustes", "Tu fecha, tu ritmo y tus datos.");
  view.innerHTML = `
  <section class="block" style="--k:var(--c-mas);padding-bottom:6px"><h2>Plan</h2>
    <label class="f" for="sExam">Fecha del examen</label><input type="date" id="sExam" value="${esc(s.examDate)}">
    <div class="two">
      <div><label class="f" for="sNew">Temas nuevos por día</label><input type="number" id="sNew" min="0" max="30" value="${s.newPerDay}"></div>
      <div><label class="f" for="sBuf">Días finales de repaso</label><input type="number" id="sBuf" min="0" max="60" value="${s.bufferDays}"></div>
    </div>
    <label class="f" for="sFocus">Empezar los temas nuevos por</label><select id="sFocus"><option value="">El orden del temario</option>${AREAS.map(a => `<option value="${a.id}" ${s.focusArea === a.id ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select>
    <label class="check"><input type="checkbox" id="sInter" ${s.interleave ? "checked" : ""}>Mezclar áreas en el repaso</label></section>

  <section class="block tint" style="--k:var(--c-enfoque);padding-bottom:16px"><h2>Pomodoro</h2>
    <div class="two">
      <div><label class="f" for="sWork">Enfoque (min)</label><input type="number" id="sWork" min="5" max="90" value="${s.work}"></div>
      <div><label class="f" for="sRest">Descanso (min)</label><input type="number" id="sRest" min="1" max="30" value="${s.rest}"></div>
    </div></section>

  <section class="block tint" style="--k:var(--c-temario)"><h2>Tus datos</h2>
    <p class="note" style="padding-bottom:0">Tu progreso vive solo en este navegador. Exporta una copia de vez en cuando, o para pasarlo a otro dispositivo.</p>
    <div class="actions" style="padding:14px 0 14px;--tc:var(--c-temario)"><button class="btn soft" data-act="export">Exportar</button><button class="btn soft" data-act="import">Importar</button><button class="link danger" data-act="reset">Borrar todo</button></div>
    <input type="file" id="file" accept="application/json" hidden></section>

  <section class="block tint method" style="--k:var(--c-hoy)"><h2>Cómo estudiar con la app</h2><dl>
    <dt>Repaso espaciado</dt><dd>Cada tema vuelve justo antes de que lo olvides: a 1, 3, 7, 17 días y cada vez más lejos. Si fallas, vuelve el mismo día.</dd>
    <dt>Recuerdo activo</dt><dd>Escribe lo que recuerdas antes de mirar tus notas. Recuperar de memoria fija más que releer.</dd>
    <dt>Intercalado</dt><dd>Mezclar áreas cuesta más, pero ayuda a distinguir cuadros parecidos.</dd>
    <dt>Fase final</dt><dd>Los últimos ${s.bufferDays} días no hay temas nuevos: solo repaso y lo que más fallas.</dd>
  </dl></section>`;
  const bind = (id, f) => { const el = $("#" + id); el.onchange = () => { f(el); save(); refresh(); }; };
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
  const el = e.target.closest("[data-act],[data-go],[data-open],[data-check],[data-area],[data-areaf],[data-rate]");
  if (!el) return;
  const d = el.dataset, mid = $("#modal").dataset.id;
  if (d.go) return go(d.go);
  if (d.check) {
    toggleSeen(d.check); refresh();
    const b = $(`[data-check="${d.check}"]`); if (b) { b.classList.add("pop"); b.addEventListener("animationend", () => b.classList.remove("pop"), { once: true }); }
    return;
  }
  if (d.area !== undefined) { areaF = d.area; q = ""; hideSeen = false; return go("temario"); }
  if (d.areaf !== undefined) { areaF = d.areaf; rTemario(); return; }
  if (d.rate) return rate(+d.rate);
  if (d.open) return openTopic(d.open);
  switch (d.act) {
    case "close": return closeModal();
    case "seen": { toggleSeen(mid); openTopic(mid, true); const c = $(".seen-btn .chk"); c?.classList.add("pop"); return; }
    case "star": { const s = mut(mid); s.star = !s.star; save(); return openTopic(mid, true); }
    case "selftest": { $("#modal").hidden = true; $("#modal").dataset.id = ""; return startSession([{ type: "topic", id: mid }]); }
    case "startDue": return startSession(dueItems());
    case "startFree": {
      const area = $("#pArea").value, weak = $("#pKind").value === "weak", n = +$("#pN").value;
      const items = ALL.filter(T => seen(T) && (!area || T.area === area) && (!weak || ts(T.id).lapses > 0)).map(T => ({ type: "topic", id: T.id }));
      return startSession(shuffle(items).slice(0, n));
    }
    case "reveal": if (sess) { const keep = $("#blurt")?.value || ""; sess.shown = true; rRepaso(); const b = $("#blurt"); if (b) b.value = keep; } return;
    case "endSess": sess = null; return go("repaso");
    case "pToggle":
      if (P.running) { P.left = pLeft(); P.running = false; clearInterval(P.h); }
      else { P.end = Date.now() + P.left * 1000; P.running = true; clearInterval(P.h); P.h = setInterval(tick, 500); }
      return render(false);
    case "pReset": clearInterval(P.h); P.running = false; P.left = pTotal(); document.title = "Postgrado UCV · Estudio"; return render(false);
    case "pSkip": clearInterval(P.h); P.running = false; P.mode = P.mode === "work" ? "rest" : "work"; P.left = pTotal(); document.title = "Postgrado UCV · Estudio"; return render(false);
    case "export": { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: "application/json" })); a.download = `estudios-postgrado-${today()}.json`; a.click(); return toast("Copia exportada"); }
    case "import": return $("#file").click();
    case "reset": if (confirm("Esto borra todo tu progreso en este navegador. ¿Continuar?") && confirm("Última confirmación: ¿borrar todo?")) { localStorage.removeItem(KEY); S = load(); render(true); toast("Progreso borrado"); } return;
  }
});
document.addEventListener("change", e => {
  if (e.target.id !== "file") return;
  const f = e.target.files[0]; if (!f) return;
  f.text().then(t => { try { const o = JSON.parse(t); if (!o.topics) throw 0; if (!confirm("Esto reemplaza tu progreso actual. ¿Continuar?")) return; S = { ...o, settings: { ...DEF_SETTINGS, ...o.settings }, log: o.log || {} }; save(); render(true); toast("Copia importada"); } catch (_) { toast("Ese archivo no es una copia válida de la app"); } });
});
document.addEventListener("input", e => { if (e.target.id === "notes") { mut($("#modal").dataset.id).notes = e.target.value; save(); } });
$("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });

render(true);
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
