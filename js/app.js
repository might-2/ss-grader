/* 수업실연 스터디 채점표
   - 채점 화면과 결과 이미지는 원본(moduefe-apps/haeinmanse)의 로직을 그대로 따름
   - 문제: js/study-problems.js 의 스터디 기본 문제(모든 기기 공통) + 이 기기에서 만든 문제
   - 묶음 방식 두 가지
     · O/X 묶음: 항목마다 O / X / ? + 메모 (원본과 같음)
     · 체크박스 묶음: 한 줄이
         "라벨: 옵션 | 옵션"        체크박스 여러 개 (|| 뒤 옵션은 '아쉬움'으로 빨갛게)
         "라벨:"                    적는 칸 (예: 시간:, 피드백:)
         "조건: 옵션 | 옵션"        조건마다 체크박스 + 답변 메모 칸, 채움/전체를 셈
         "누적 시간:"               분·초 칸. 스톱워치 누적 시간을 적으면 앞 문항과의 차이로 그 문항 시간을 계산
         "그냥 글"                  체크박스 하나
   - '조건' 라벨 줄의 옵션, '조건 ·'으로 시작하는 항목은 묶음마다 채움/전체를 셈
   - 기본 문제 항목 수정(되돌리기 가능), 새 문제 만들기·복제·삭제, 파일로 내보내기·가져오기 */
(() => {
"use strict";

const $ = s => document.querySelector(s);
function esc(s){ return String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove("show"),2600); }
const titleOf = (label, name) => label && name ? `${label} · ${name}` : (label || name);
const isCond = t => /^조건\s*·/.test(t);
const SEP = "␟";
const CUM = "누적 시간";  // 체크박스 묶음의 "누적 시간:" 줄 = 분·초 칸, 앞 문항과의 차이로 걸린 시간 계산

/* ===== 체크박스 묶음의 한 줄 읽기 ===== */
function parseLine(line){
  const m = String(line).match(/^([^:|]{1,30}):\s*(.*)$/);
  if (!m) return {kind:"one", label:"", opts:[{t:line, good:false, bad:false}], cond:isCond(line)};
  const label = m[1].trim(), rest = m[2].trim();
  if (!rest) return label === CUM ? {kind:"cum", label} : {kind:"text", label};
  const parts = rest.split("||");
  const split = s => (s || "").split("|").map(x => x.trim()).filter(Boolean);
  const two = parts.length > 1;
  const opts = split(parts[0]).map(t => ({t, good:two, bad:false}))
    .concat(two ? split(parts.slice(1).join("|")).map(t => ({t, good:false, bad:true})) : []);
  return {kind:"row", label, opts, cond: label === "조건"};
}
// 체크박스는 C, 적는 칸은 T로 시작하는 글자 키 (HTML 속성에 그대로 들어가도 안전한 문자만 사용)
const okey = (g, r, o) => "C" + SEP + g.name + SEP + r.label + SEP + o.t;
const tkey = (g, r) => "T" + SEP + g.name + SEP + r.label;
const nkey = (g, r, o) => "N" + SEP + g.name + SEP + r.label + SEP + o.t;  // 조건별 답변 메모
const TEXT_PH = {"시간":"예: 4분 15초", "피드백":"짧게 메모"};

/* ===== 누적 시간 (스톱워치를 멈추지 않고 잰 시간) ===== */
const fmtSec = t => { const m = Math.floor(t / 60), sec = t % 60; return m ? `${m}분 ${sec}초` : `${sec}초`; };
function cumValue(g, r){
  const k = tkey(g, r), m = (cur.tx[k + SEP + "m"] || "").trim(), sec = (cur.tx[k + SEP + "s"] || "").trim();
  if (!m && !sec) return {state:"empty"};
  if (+sec > 59) return {state:"bad"};
  return {state:"ok", sec:(+m || 0) * 60 + (+sec || 0)};
}
/* 문제 안의 누적 시간 칸을 순서대로 보고, 칸마다 그 문항에 걸린 시간을 계산 */
function cumTimes(P){
  const rows = new Map(); let prev = {state:"ok", sec:0}, total = null;
  if (P) P.groups.forEach(g => {
    if (g.mode !== "check") return;
    g.items.forEach(line => {
      const r = parseLine(line); if (r.kind !== "cum") return;
      const v = cumValue(g, r); let res;
      if (v.state === "empty") res = {state:"empty"};
      else if (v.state === "bad") res = {state:"bad", msg:"초는 0~59로 적어 주세요"};
      else if (prev.state !== "ok") res = {state:"wait", cum:v.sec, msg: prev.state === "bad" ? "앞 문항 시간을 확인해 주세요" : "앞 문항 누적 시간을 적어 주세요"};
      else if (v.sec < prev.sec) res = {state:"neg", cum:v.sec, msg:`앞 문항(누적 ${fmtSec(prev.sec)})보다 작아요`};
      else res = {state:"ok", cum:v.sec, dur:v.sec - prev.sec};
      if (v.state === "ok") total = v.sec;
      rows.set(tkey(g, r), res);
      prev = v;
    });
  });
  return {rows, total};
}

/* ===== 스터디 기본 문제 (js/study-problems.js) ===== */
const BASE = (typeof STUDY_LIST !== "undefined" && Array.isArray(STUDY_LIST) ? STUDY_LIST : []).map(x => ({
  id: x.id, label: x.label || "", name: x.name || "", limit: +x.limit || 0,
  groups: x.groups.map(([name, items, mode]) => ({name, items: items.slice(), mode: mode === "check" ? "check" : "ox"}))
}));
const BASE_BY_ID = Object.fromEntries(BASE.map(b => [b.id, b]));
const TEMPLATE_COMMON = (typeof COMMON_ITEMS !== "undefined" && Array.isArray(COMMON_ITEMS)) ? COMMON_ITEMS.slice() : [];

/* ===== 이 기기에 저장 (localStorage) ===== */
const KEY = "suupGrader.mine.v1";
const str = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const newId = () => "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function cleanGroups(gs){
  if (!Array.isArray(gs)) return null;
  const out = gs.map(g => ({
    name: str(g && g.name, 60) || "묶음",
    items: (Array.isArray(g && g.items) ? g.items : []).map(x => str(x, 400)).filter(Boolean),
    mode: g && g.mode === "check" ? "check" : "ox"
  })).filter(g => g.items.length);
  return out.length ? out : null;
}
function normalize(o){
  const st = {custom:[], overrides:{}};
  if (!o || typeof o !== "object") return st;
  const seen = new Set();
  (Array.isArray(o.custom) ? o.custom : []).forEach(p => {
    const groups = cleanGroups(p && p.groups); if (!groups) return;
    let id = String(p.id || "");
    if (!/^u[a-z0-9]{4,30}$/.test(id) || seen.has(id)) id = newId();
    seen.add(id);
    const label = str(p.label, 30), name = str(p.name, 160);
    st.custom.push({id, label, name: (label || name) ? name : "이름 없는 문제", groups, updated: +p.updated || Date.now()});
  });
  const ov = (o.overrides && typeof o.overrides === "object") ? o.overrides : {};
  Object.keys(ov).forEach(id => {
    const b = BASE_BY_ID[id]; if (!b || !ov[id]) return;   // 없어진 문제의 수정본은 버림
    const groups = cleanGroups(ov[id].groups); if (!groups) return;
    let label = str(ov[id].label, 30), name = str(ov[id].name, 160);
    if (!label && !name) { label = b.label; name = b.name; }
    st.overrides[id] = {label, name, groups, updated: +ov[id].updated || Date.now()};
  });
  return st;
}
let storageOk = true;
function loadStore(){
  try {
    localStorage.removeItem("pp_draft"); localStorage.removeItem("pp_inbox"); // 원본 예전 버전이 남긴 기록
    const raw = localStorage.getItem(KEY);
    return normalize(raw ? JSON.parse(raw) : null);
  } catch (e) { storageOk = false; return normalize(null); }
}
function persist(){
  try { localStorage.setItem(KEY, JSON.stringify(store)); storageOk = true; }
  catch (e) { storageOk = false; toast("이 브라우저에는 저장이 안 돼요. ‘파일로 내보내기’로 꼭 백업해 두세요"); }
  drawMine();
}
let store = loadStore();

/* ===== 화면에 쓰는 문제 목록 = 기본 문제(수정 반영) + 이 기기에서 만든 문제 ===== */
let ALL = [], BYID = {};
function rebuild(){
  const base = BASE.map(b => {
    const ov = store.overrides[b.id];
    const label = ov ? ov.label : b.label, name = ov ? ov.name : b.name;
    return {id:b.id, kind:"base", edited:!!ov, label, name, title:titleOf(label, name), short:name || label, limit:b.limit, groups: ov ? ov.groups : b.groups};
  });
  const mine = store.custom.map(c => ({
    id:c.id, kind:"custom", label:c.label, name:c.name, title:titleOf(c.label, c.name), short:c.name || c.label, groups:c.groups
  }));
  ALL = base.concat(mine);
  BYID = Object.fromEntries(ALL.map(p => [p.id, p]));
}
rebuild();

/* ===== 채점 상태 (원본과 같음: 채점 기록은 저장하지 않음) =====
   s/m: O/X 항목의 표시·메모, ck: 체크박스(글자 기준 키), tx: 적는 칸 */
function flatItems(pid){ const out=[]; if (BYID[pid]) BYID[pid].groups.forEach(g=>{ if (g.mode !== "check") g.items.forEach(t=>out.push({g:g.name, t})); }); return out; }
function blank(pid){ const n = flatItems(pid).length; return {p:pid, who:"", by:"", s:Array(n).fill(-1), m:Array(n).fill(""), o:"", ck:{}, tx:{}}; }
let cur = blank(ALL.length ? ALL[0].id : null);
const dirty = () => cur.s.some(v => v >= 0) || Object.keys(cur.ck).length > 0 || Object.values(cur.tx).some(v => v.trim());

/* 문제 항목이 바뀌어도, 글자가 같은 항목은 채점·메모를 그대로 살림 (체크박스는 글자 기준이라 그대로 유지) */
function remapScores(oldFlat){
  const keep = new Map();
  oldFlat.forEach((it, i) => { if (!keep.has(it.t)) keep.set(it.t, {s:cur.s[i], m:cur.m[i]}); });
  const nf = flatItems(cur.p);
  cur.s = nf.map(it => keep.has(it.t) ? keep.get(it.t).s : -1);
  cur.m = nf.map(it => keep.has(it.t) ? keep.get(it.t).m : "");
}

/* 묶음 하나의 조건 채움/전체 */
function condCount(g, gStart){
  let tot = 0, got = 0;
  if (g.mode === "check") {
    g.items.forEach(line => {
      const r = parseLine(line);
      if (r.kind === "text" || !r.cond) return;
      r.opts.forEach(o => { tot++; if (cur.ck[okey(g, r, o)]) got++; });
    });
  } else {
    g.items.forEach((t, j) => { if (isCond(t)) { tot++; if (cur.s[gStart + j] === 2) got++; } });
  }
  return {tot, got};
}

/* ===== 문제 고르기 ===== */
function drawPick(){
  const P = BYID[cur.p];
  const el = $("#cList");
  el.innerHTML = ALL.map(x =>
    `<button class="chip ${x.id===cur.p?"on":""} ${x.kind==="custom"?"local":""}" title="${esc(x.title)}${x.kind==="custom"?" (이 기기에만 저장)":""}">${esc(x.label || x.name)}${x.edited?'<i class="dotmark" aria-label="수정함"></i>':""}</button>`
  ).join("");
  [...el.children].forEach((b, i) => b.onclick = () => choose(ALL[i].id));
  const has = !!P;
  $("#editBtn").hidden = $("#dupBtn").hidden = !has;
  $("#ptitle").innerHTML = !has ? "문제가 없어요. ‘+ 새 문제’로 만들어 주세요."
    : esc(P.short) + (P.edited ? ' <span class="tag">항목 수정함</span>' : "") + (P.kind === "custom" ? ' <span class="tag">이 기기에만 저장</span>' : "");
  const hasOX = has && P.groups.some(g => g.mode !== "check");
  $("#legend").hidden = !hasOX;
}
function choose(id, force){
  if (id === cur.p) return true;
  if (!force && dirty() && !confirm("다른 문제로 바꾸면 지금 채점이 지워져요. 바꿀까요?")) return false;
  const w = cur.who, b = cur.by;
  cur = blank(id); cur.who = w; cur.by = b; $("#overall").value = "";
  render(); drawPick();
  return true;
}

$("#who").oninput = e => { cur.who = e.target.value; summary(); };
$("#by").oninput = e => { cur.by = e.target.value; summary(); };
$("#overall").oninput = e => { cur.o = e.target.value; };

const PEN = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';

/* ===== 채점 화면 ===== */
function render(){
  let idx = 0, html = "";
  const P = BYID[cur.p];
  if (P) P.groups.forEach((g, gi) => {
    const nc = condCount(g, idx).tot;
    const badge = nc ? `<span class="cond" data-cg="${gi}">조건 0/${nc}</span>` : "";
    if (g.mode === "check") {
      html += `<div class="card cg"><h2>${esc(g.name)}${badge}</h2>`;
      g.items.forEach(line => {
        const r = parseLine(line);
        if (r.kind === "cum") {
          const k = tkey(g, r), km = k + SEP + "m", ks = k + SEP + "s";
          html += `<div class="ckrow cumrow"><div class="cklabel">${esc(r.label)}</div><div class="cum">` +
            `<input type="text" class="cumin" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" enterkeyhint="next" data-k="${esc(km)}" value="${esc(cur.tx[km] || "")}" aria-label="${esc(g.name)} 누적 시간 분"><span class="cumu">분</span>` +
            `<input type="text" class="cumin sec" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" enterkeyhint="done" data-k="${esc(ks)}" value="${esc(cur.tx[ks] || "")}" aria-label="${esc(g.name)} 누적 시간 초"><span class="cumu">초</span>` +
            `<span class="cumout" data-cum="${esc(k)}" aria-live="polite"></span></div></div>`;
          return;
        }
        if (r.kind === "text") {
          const k = tkey(g, r);
          html += `<div class="ckrow"><div class="cklabel">${esc(r.label)}</div><textarea class="cktext" rows="1" data-k="${esc(k)}" placeholder="${esc(TEXT_PH[r.label] || "")}" aria-label="${esc(r.label)}">${esc(cur.tx[k] || "")}</textarea></div>`;
          return;
        }
        if (r.cond) {
          html += `<div class="ckrow condrow"><div class="cklabel">${esc(r.label)}</div><div class="condlist">` +
            r.opts.map(o => { const k = okey(g, r, o), nk = nkey(g, r, o);
              return `<label class="ck"><input type="checkbox" data-k="${esc(k)}" ${cur.ck[k] ? "checked" : ""}><span>${esc(o.t)}</span></label>` +
                `<textarea class="cknote" rows="1" data-k="${esc(nk)}" placeholder="면접자가 한 말" aria-label="${esc(o.t)} 답변 메모">${esc(cur.tx[nk] || "")}</textarea>`; }).join("") +
            `</div></div>`;
          return;
        }
        html += `<div class="ckrow ${r.label ? "" : "one"}">${r.label ? `<div class="cklabel">${esc(r.label)}</div>` : ""}<div class="ckopts">` +
          r.opts.map(o => { const k = okey(g, r, o);
            return `<label class="ck ${o.bad ? "bad" : o.good ? "good" : ""}"><input type="checkbox" data-k="${esc(k)}" ${cur.ck[k] ? "checked" : ""}><span>${esc(o.t)}</span></label>`; }).join("") +
          `</div></div>`;
      });
      html += `</div>`;
      return;
    }
    html += `<div class="card"><h2>${esc(g.name)}<span class="count">${g.items.length}항목</span>${badge}</h2>`;
    g.items.forEach(t => {
      const i = idx++, v = cur.s[i];
      html += `<div class="item ${cur.m[i]?"open":""}" data-i="${i}">
        <div class="itop"><div class="itext"><b>${esc(t)}</b><button class="memobtn" aria-label="메모" title="메모">${PEN}</button></div>
        <div class="marks">${[2,0,1].map(x=>`<button class="mk ${v===x?"on":""}" data-v="${x}">${x===2?"O":x===1?"?":"X"}</button>`).join("")}</div></div>
        <div class="memo"><textarea>${esc(cur.m[i])}</textarea></div></div>`;
    });
    html += `</div>`;
  });
  $("#sheet").innerHTML = html;
  $("#sheet").querySelectorAll(".cktext, .cknote").forEach(grow);
  summary();
}
function grow(ta){ ta.style.height = "auto"; ta.style.height = Math.max(38, ta.scrollHeight + 2) + "px"; }
$("#sheet").addEventListener("click", e => {
  const item = e.target.closest(".item"); if (!item) return;
  const i = +item.dataset.i;
  const mk = e.target.closest(".mk");
  if (mk) {
    const v = +mk.dataset.v; cur.s[i] = cur.s[i] === v ? -1 : v;
    item.querySelectorAll(".mk").forEach(b => b.classList.toggle("on", +b.dataset.v === cur.s[i]));
    summary();
  }
  if (e.target.closest(".memobtn")) item.classList.toggle("open");
});
$("#sheet").addEventListener("change", e => {
  const c = e.target;
  if (c.type !== "checkbox" || !c.dataset.k) return;
  if (c.checked) cur.ck[c.dataset.k] = true; else delete cur.ck[c.dataset.k];
  summary();
});
$("#sheet").addEventListener("input", e => {
  if (e.target.classList.contains("cumin")) {
    const max = e.target.classList.contains("sec") ? 2 : 3;
    const v = e.target.value.replace(/\D/g, "").slice(0, max);
    if (v !== e.target.value) e.target.value = v;
    if (v) cur.tx[e.target.dataset.k] = v; else delete cur.tx[e.target.dataset.k];
    summary(); return;
  }
  if (e.target.classList.contains("cktext") || e.target.classList.contains("cknote")) { cur.tx[e.target.dataset.k] = e.target.value; grow(e.target); summary(); return; }
  const item = e.target.closest(".item"); if (!item) return;
  cur.m[+item.dataset.i] = e.target.value; summary();
});

$("#sheet").addEventListener("keydown", e => {
  if (e.key !== "Enter" || !e.target.classList.contains("cumin")) return;
  e.preventDefault();
  if (e.target.classList.contains("sec")) e.target.blur();
  else e.target.parentElement.querySelector(".cumin.sec").focus();
});

function summary(){
  const P = BYID[cur.p];
  const items = flatItems(cur.p);
  const d = new Date();
  $("#meta").textContent = `${P ? P.title : "-"} · 실연자 ${cur.who||"-"} · 채점자 ${cur.by||"-"} · ${d.getMonth()+1}월 ${d.getDate()}일`;

  // 누적 시간 → 문항별 걸린 시간 (칸 옆에 바로 표시)
  const CT = cumTimes(P);
  document.querySelectorAll("#sheet .cumout").forEach(el => {
    const c = CT.rows.get(el.dataset.cum);
    el.classList.toggle("warn", !!c && c.state !== "ok" && c.state !== "empty");
    if (!c || c.state === "empty") el.textContent = "";
    else if (c.state === "ok") el.innerHTML = `→ 이 문항 <b>${fmtSec(c.dur)}</b>`;
    else el.textContent = c.msg;
  });
  document.querySelectorAll("#sheet .cumin.sec").forEach(el => el.classList.toggle("bad", +el.value > 59));

  // 묶음별 조건 채움/전체 + 체크박스 묶음 요약
  const conds = [], cres = [];
  let k = 0, cTot = 0, cGot = 0, nChecked = 0;
  if (P) P.groups.forEach((g, gi) => {
    const start = k;
    if (g.mode !== "check") k += g.items.length;
    const {tot, got} = condCount(g, start);
    cTot += tot; cGot += got;
    const el = document.querySelector(`#sheet .cond[data-cg="${gi}"]`);
    if (el) { el.textContent = `조건 ${got}/${tot}`; el.classList.toggle("full", tot > 0 && got === tot); }
    if (g.mode !== "check") { if (tot) conds.push({name:g.name, got, tot}); return; }

    let time = "", timeWarn = false, touched = false;
    const missed = [], lines = [], answers = [];
    g.items.forEach(line => {
      const r = parseLine(line);
      if (r.kind === "cum") {
        const c = CT.rows.get(tkey(g, r)); if (!c || c.state === "empty") return;
        touched = true; timeWarn = c.state !== "ok";
        time = c.state === "ok" ? `${fmtSec(c.dur)} (누적 ${fmtSec(c.cum)})` : (c.cum != null ? `누적 ${fmtSec(c.cum)} · ${c.msg}` : c.msg);
        return;
      }
      if (r.kind === "text") {
        const v = (cur.tx[tkey(g, r)] || "").trim(); if (!v) return;
        touched = true;
        if (r.label === "시간") time = v;
        else lines.push(`<div class="cr-line"><span class="cr-l">${esc(r.label)}</span>${esc(v)}</div>`);
        return;
      }
      const on = r.opts.filter(o => cur.ck[okey(g, r, o)]);
      nChecked += on.length; if (on.length) touched = true;
      if (r.cond) {
        r.opts.forEach(o => {
          const done = !!cur.ck[okey(g, r, o)];
          if (!done) missed.push(o.t);
          const n = (cur.tx[nkey(g, r, o)] || "").trim();
          if (n) { touched = true; answers.push(`<div class="cr-ans"><span class="cr-ck ${done ? "good" : "dim"}">${done ? "✓" : "–"} ${esc(o.t)}</span><span class="cr-note">${esc(n)}</span></div>`); }
        });
        return;
      }
      if (on.length) lines.push(`<div class="cr-line">${r.label ? `<span class="cr-l">${esc(r.label)}</span>` : ""}${on.map(o => `<span class="cr-ck ${o.bad ? "bad" : o.good ? "good" : ""}">✓ ${esc(o.t)}</span>`).join("")}</div>`);
    });
    if (!tot && !touched) return;
    cres.push(`<div class="cres"><div class="cr-h"><b>${esc(g.name)}</b>` +
      (tot ? `<span class="cr-c ${got === tot ? "full" : ""}">조건 ${got}/${tot}</span>` : "") +
      (time ? `<span class="cr-t ${timeWarn ? "warn" : ""}">${esc(time)}</span>` : "") + `</div>` +
      (touched && missed.length ? `<div class="cr-line cr-miss"><span class="cr-l">못 채운 조건</span>${missed.map(esc).join(", ")}</div>` : "") +
      (answers.length ? `<div class="cr-answers"><span class="cr-l">답변 메모</span>${answers.join("")}</div>` : "") +
      lines.join("") + `</div>`);
  });

  // 위쪽 큰 숫자: O/X 항목이 있으면 점수(%), 체크박스만 있으면 조건 채움/전체
  if (items.length || !cTot) {
    const scored = cur.s.filter(v => v===2 || v===0);
    const pct = scored.length ? Math.round(scored.filter(v => v===2).length / scored.length * 100) : 0;
    $("#pct").textContent = pct + "%";
    $("#barfill").style.width = pct + "%";
    $("#done").textContent = items.length
      ? `${cur.s.filter(v=>v>=0).length} / ${items.length} 항목 체크 · 모르겠음 ${cur.s.filter(v=>v===1).length}개`
      : `체크 ${nChecked}개`;
  } else {
    $("#pct").textContent = `${cGot}/${cTot}`;
    $("#barfill").style.width = Math.round(cGot / cTot * 100) + "%";
    $("#done").textContent = `조건 ${cGot} / ${cTot} 채움 · 체크 ${nChecked}개`;
  }

  const row = (it,i,cls,ch) => `<li><span class="dot ${cls}">${ch}</span> ${esc(it.t)}${cur.m[i]?`<div class="note">${esc(cur.m[i])}</div>`:""}</li>`;
  const xs = items.map((it,i) => cur.s[i]===0 ? row(it,i,"d0","X") : "").join("");
  const qs = items.map((it,i) => cur.s[i]===1 ? row(it,i,"d1","?") : "").join("");
  const ms = items.map((it,i) => (cur.s[i]===2||cur.s[i]===-1)&&cur.m[i] ? row(it,i,cur.s[i]===2?"d2":"dn",cur.s[i]===2?"O":"–") : "").join("");
  const cs = conds.map(c => `<li><span>${esc(c.name)}</span><b class="${c.got===c.tot?"full":""}">${c.got}/${c.tot}</b></li>`).join("");
  $("#missbox").innerHTML =
    (cres.length?`<p class="note" style="margin:10px 0 0">문항별 평가</p>${cres.join("")}`:"")+
    (CT.total != null ? `<div class="cr-total ${P.limit && CT.total > P.limit * 60 ? "over" : ""}"><span>전체 답변 시간</span><b>${fmtSec(CT.total)}${P.limit ? ` / ${P.limit}분` : ""}</b></div>` : "")+
    (cs?`<p class="note" style="margin:10px 0 0">문항별 조건 (채움/전체)</p><ul class="condsum">${cs}</ul>`:"")+
    (xs?`<p class="note" style="margin:10px 0 0">놓친 조건</p><ul class="miss">${xs}</ul>`:"")+
    (qs?`<p class="note" style="margin:10px 0 0">더 분명하게 보여 줄 것</p><ul class="miss">${qs}</ul>`:"")+
    (ms?`<p class="note" style="margin:10px 0 0">그 밖의 메모</p><ul class="miss">${ms}</ul>`:"");
}

/* ===== 결과 이미지 (원본과 같음) ===== */
async function makeImage(){
  if (!window.html2canvas) { toast("인터넷에 연결한 뒤 다시 눌러 주세요"); return null; }
  const c = await html2canvas($("#resultcard"), {backgroundColor:getComputedStyle(document.body).backgroundColor, scale:2,
    onclone: doc => { const ta = doc.querySelector("#overall"); const d = doc.createElement("div");
      d.textContent = cur.o.trim() || "-"; d.style.cssText = "white-space:pre-wrap;font-size:14px;color:inherit;margin-top:4px;line-height:1.6";
      ta.replaceWith(d); }});
  return new Promise(r => c.toBlob(r, "image/png"));
}
function fname(){ return `채점_${cur.who||"실연자"}_${cur.by||"채점자"}.png`; }
function download(blob, name){
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name || fname();
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$("#share").onclick = async () => {
  const blob = await makeImage(); if (!blob) return;
  const file = new File([blob], fname(), {type:"image/png"});
  if (navigator.canShare && navigator.canShare({files:[file]})) {
    try { await navigator.share({files:[file], title:"수업실연 채점 결과"}); }
    catch (e) { if (e.name !== "AbortError") { download(blob); toast("공유가 안 돼서 이미지로 저장했어요"); } }
  } else { download(blob); toast("이 브라우저는 바로 공유가 안 돼서 이미지로 저장했어요"); }
};
$("#img").onclick = async () => { const blob = await makeImage(); if (blob) { download(blob); toast("이미지를 저장했어요"); } };
$("#reset").onclick = () => {
  if (confirm("지금 채점을 지우고 새로 시작할까요?")) {
    const b = cur.by; cur = blank(cur.p); cur.by = b; $("#who").value = ""; $("#overall").value = ""; render();
  }
};

/* ===== 문제 편집 창 ===== */
let ed = null; // {mode, kind:'custom'|'base', id, snap}
const lines = text => String(text || "").split(/\r?\n/).map(s => str(s, 400)).filter(Boolean);
const cloneGroups = gs => gs.map(g => ({name:g.name, items:g.items.slice(), mode:g.mode}));

function openEditor(opt){
  let kind, id = null, label = "", name = "", groups;
  if (opt.mode === "new") {
    kind = "custom";
    groups = [{name:"수업 조건", items:[], mode:"ox"}, {name:"학생 특성 반영", items:[], mode:"ox"}, {name:"수업 전반", items:TEMPLATE_COMMON.slice(), mode:"ox"}];
  } else {
    const P = BYID[opt.id];
    groups = cloneGroups(P.groups);
    if (opt.mode === "dup") { kind = "custom"; name = P.name; label = P.label ? P.label + " 복사" : ""; }
    else { kind = P.kind; id = P.id; label = P.label; name = P.name; }
  }
  ed = {mode:opt.mode, kind, id};
  $("#edTitle").textContent = opt.mode === "new" ? "새 문제 만들기" : opt.mode === "dup" ? "복제해서 새 문제" : kind === "base" ? "스터디 기본 문제 항목 수정" : "문제 수정";
  $("#edLabel").value = label; $("#edName").value = name;
  $("#edNote").textContent = kind === "base"
    ? "사이트 기본 문제예요. 여기서 고친 내용은 이 기기에만 저장되고, 언제든 ‘원본으로 되돌리기’를 할 수 있어요."
    : "새로 만든 문제는 이 기기에만 저장돼요. 다른 기기나 스터디원과 나누려면 아래 ‘파일로 내보내기’를 쓰세요.";
  drawGroups(groups.map(g => ({name:g.name, text:g.items.join("\n"), mode:g.mode})));
  $("#edDelete").hidden = !(kind === "custom" && id);
  $("#edRevert").hidden = !(kind === "base" && store.overrides[id]);
  ed.snap = JSON.stringify(collect());
  $("#editor").hidden = false; document.body.classList.add("noscroll");
  $("#edGroups").querySelectorAll("textarea").forEach(autosize); // 보이는 상태에서 높이 계산
  $("#editor .ed-body").scrollTop = 0;
  setTimeout(() => $("#edLabel").focus(), 0);
}
function autosize(ta){ ta.style.height = "auto"; ta.style.height = Math.max(72, ta.scrollHeight + 2) + "px"; }
function drawGroups(gs){
  $("#edGroups").innerHTML = gs.map((g, i) => `
    <div class="eg" data-k="${i}">
      <div class="eg-top">
        <input type="text" class="eg-name" value="${esc(g.name)}" placeholder="묶음 이름" maxlength="60" aria-label="묶음 이름">
        <select class="eg-mode" aria-label="채점 방식">
          <option value="ox" ${g.mode !== "check" ? "selected" : ""}>O/X</option>
          <option value="check" ${g.mode === "check" ? "selected" : ""}>체크박스</option>
        </select>
        <span class="eg-cnt">${lines(g.text).length}줄</span>
        <button class="ib" data-act="up" title="위로" aria-label="위로" ${i===0?"disabled":""}>↑</button>
        <button class="ib" data-act="down" title="아래로" aria-label="아래로" ${i===gs.length-1?"disabled":""}>↓</button>
        <button class="ib" data-act="del" title="묶음 삭제" aria-label="묶음 삭제">삭제</button>
      </div>
      <textarea aria-label="항목 (한 줄에 하나)" placeholder="${g.mode === "check" ? "예: 평가: 가지수 | 근거 | 구체성\n시간:" : "한 줄에 한 항목"}">${esc(g.text)}</textarea>
    </div>`).join("");
  $("#edGroups").querySelectorAll("textarea").forEach(autosize);
}
function collect(){
  return {
    label: $("#edLabel").value, name: $("#edName").value,
    groups: [...$("#edGroups").querySelectorAll(".eg")].map(el => ({
      name: el.querySelector(".eg-name").value, text: el.querySelector("textarea").value, mode: el.querySelector(".eg-mode").value
    }))
  };
}
$("#edGroups").addEventListener("input", e => {
  if (e.target.tagName !== "TEXTAREA") return;
  autosize(e.target);
  e.target.closest(".eg").querySelector(".eg-cnt").textContent = lines(e.target.value).length + "줄";
});
$("#edGroups").addEventListener("change", e => {
  if (!e.target.classList.contains("eg-mode")) return;
  e.target.closest(".eg").querySelector("textarea").placeholder = e.target.value === "check" ? "예: 평가: 가지수 | 근거 | 구체성\n시간:" : "한 줄에 한 항목";
});
$("#edGroups").addEventListener("click", e => {
  const b = e.target.closest(".ib"); if (!b) return;
  const gs = collect().groups, i = +b.closest(".eg").dataset.k, act = b.dataset.act;
  if (act === "up" && i > 0) [gs[i-1], gs[i]] = [gs[i], gs[i-1]];
  else if (act === "down" && i < gs.length - 1) [gs[i+1], gs[i]] = [gs[i], gs[i+1]];
  else if (act === "del") {
    const n = lines(gs[i].text).length;
    if (n && !confirm(`‘${gs[i].name || "이름 없는 묶음"}’ 묶음과 ${n}줄을 지울까요?`)) return;
    gs.splice(i, 1);
  } else return;
  drawGroups(gs);
});
$("#edAddGroup").onclick = () => {
  const gs = collect().groups; gs.push({name:"", text:"", mode:"ox"}); drawGroups(gs);
  const last = $("#edGroups").lastElementChild; last.scrollIntoView({block:"nearest"}); last.querySelector(".eg-name").focus();
};
function closeEditor(force){
  if (!ed) return;
  if (!force && JSON.stringify(collect()) !== ed.snap && !confirm("저장하지 않은 내용이 있어요. 닫을까요?")) return;
  ed = null; $("#editor").hidden = true; document.body.classList.remove("noscroll");
}
$("#edClose").onclick = () => closeEditor();
$("#edCancel").onclick = () => closeEditor();
document.addEventListener("keydown", e => { if (e.key === "Escape" && ed) closeEditor(); });

/* 지금 채점 중인 문제가 바뀌면 화면을 다시 그림(같은 글자 항목의 채점은 유지) */
function refreshAfterChange(changedId){
  const oldFlat = cur.p === changedId ? flatItems(cur.p) : null;
  rebuild();
  if (oldFlat) remapScores(oldFlat);
  render(); drawPick(); drawMine();
}

$("#edSave").onclick = () => {
  const d = collect();
  const groups = d.groups.map(g => ({name: str(g.name, 60) || "묶음", items: lines(g.text), mode: g.mode === "check" ? "check" : "ox"})).filter(g => g.items.length);
  if (!groups.length) { toast("항목을 하나 이상 써 주세요"); return; }
  const label = str(d.label, 30), name = str(d.name, 160);
  if (!label && !name) { toast("버튼 이름이나 문제 이름을 써 주세요"); $("#edLabel").focus(); return; }
  if (ed.kind === "base") {
    store.overrides[ed.id] = {label, name, groups, updated: Date.now()};
    persist(); const id = ed.id; closeEditor(true); refreshAfterChange(id);
    toast("항목을 고쳤어요 (이 기기에 저장)");
    return;
  }
  if (ed.id) {
    const c = store.custom.find(x => x.id === ed.id);
    Object.assign(c, {label, name, groups, updated: Date.now()});
    persist(); const id = ed.id; closeEditor(true); refreshAfterChange(id);
    toast("문제를 고쳤어요");
  } else {
    const id = newId();
    store.custom.push({id, label, name, groups, updated: Date.now()});
    persist(); closeEditor(true); rebuild(); drawMine();
    if (!cur.p) { cur = blank(id); render(); drawPick(); toast("새 문제를 만들었어요"); }
    else if (choose(id)) toast("새 문제를 만들었어요");
    else { drawPick(); toast(`저장했어요. ‘${label || name}’ 버튼에서 찾을 수 있어요`); }
  }
};
$("#edDelete").onclick = () => {
  const c = store.custom.find(x => x.id === ed.id); if (!c) return;
  if (!confirm(`‘${c.label || c.name}’ 문제를 지울까요?\n내보낸 파일이 없으면 되돌릴 수 없어요.`)) return;
  const id = ed.id;
  store.custom = store.custom.filter(x => x.id !== id);
  persist(); closeEditor(true); rebuild();
  if (cur.p === id || !BYID[cur.p]) {
    const w = cur.who, b = cur.by; cur = blank(ALL.length ? ALL[0].id : null); cur.who = w; cur.by = b; $("#overall").value = "";
  }
  render(); drawPick(); drawMine();
  toast("문제를 지웠어요");
};
$("#edRevert").onclick = () => {
  if (!confirm("고친 내용을 버리고 원래 항목으로 되돌릴까요?")) return;
  const id = ed.id;
  delete store.overrides[id];
  persist(); closeEditor(true); refreshAfterChange(id);
  toast("원래 항목으로 되돌렸어요");
};

$("#editBtn").onclick = () => cur.p && openEditor({mode:"edit", id:cur.p});
$("#dupBtn").onclick = () => cur.p && openEditor({mode:"dup", id:cur.p});
$("#newBtn").onclick = () => openEditor({mode:"new"});

/* ===== 내 문제 관리: 내보내기 · 가져오기 ===== */
function drawMine(){
  const n = store.custom.length, m = Object.keys(store.overrides).length;
  $("#mineInfo").textContent = `이 기기에서 만든 문제 ${n}개 · 항목을 고친 기본 문제 ${m}개` + (storageOk ? "" : " · 지금 이 브라우저에는 저장이 안 되고 있어요");
}
$("#exportBtn").onclick = () => {
  if (!store.custom.length && !Object.keys(store.overrides).length) { toast("내보낼 문제가 아직 없어요"); return; }
  const d = new Date(), p = x => String(x).padStart(2, "0");
  const data = {app:"suup-grader", v:1, exported:d.toISOString(), custom:store.custom, overrides:store.overrides};
  download(new Blob([JSON.stringify(data, null, 2)], {type:"application/json"}), `채점표_내문제_${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}.json`);
  toast("파일로 내보냈어요");
};
$("#importBtn").onclick = () => $("#importFile").click();
$("#importFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  let inc;
  try { inc = JSON.parse(await f.text()); } catch (err) { toast("채점표에서 내보낸 파일이 아니에요"); return; }
  if (!inc || (inc.app && inc.app !== "suup-grader")) { toast("채점표에서 내보낸 파일이 아니에요"); return; }
  const got = normalize(inc);
  const nc = got.custom.length, no = Object.keys(got.overrides).length;
  if (!nc && !no) { toast("가져올 문제가 없어요"); return; }
  const same = got.custom.filter(p => store.custom.some(x => x.id === p.id)).length
             + Object.keys(got.overrides).filter(id => store.overrides[id]).length;
  if (!confirm(`만든 문제 ${nc}개, 항목을 고친 기본 문제 ${no}개를 가져올까요?` + (same ? `\n이미 있는 ${same}개는 가져온 내용으로 바뀌어요.` : ""))) return;
  const oldFlat = flatItems(cur.p), curId = cur.p;
  got.custom.forEach(p => {
    const i = store.custom.findIndex(x => x.id === p.id);
    if (i >= 0) store.custom[i] = p; else store.custom.push(p);
  });
  Object.assign(store.overrides, got.overrides);
  persist(); rebuild();
  if (!curId && ALL.length) cur = blank(ALL[0].id);
  else if (BYID[curId]) remapScores(oldFlat);
  render(); drawPick(); drawMine();
  toast(`가져왔어요 (만든 문제 ${nc}개 · 기본 문제 수정 ${no}개)`);
};

/* ===== 시작 ===== */
$("#who").value = cur.who; $("#by").value = cur.by; $("#overall").value = cur.o;
drawPick(); render(); drawMine();
if (!storageOk) toast("이 브라우저에는 저장이 안 돼요. ‘파일로 내보내기’로 백업해 두세요");
})();
