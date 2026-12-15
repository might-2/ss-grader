/* 수업실연 스터디 채점표 (개인용)
   - 채점 화면과 결과 이미지는 원본(moduefe-apps/haeinmanse)의 로직을 그대로 따름
   - 바뀐 점: 초등특수만 보이기, '스터디' 묶음에 내 문제 추가·수정·삭제, 기출 항목 수정(원본 되돌리기 가능),
     내 문제를 브라우저에 저장하고 파일로 내보내기·가져오기
   문제 데이터(LIST, COMMON_CHO 등)는 js/problems.js 에서 옵니다. */
(() => {
"use strict";

const $ = s => document.querySelector(s);
function esc(s){ return String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove("show"),2600); }

/* ===== 원본 기출 데이터: 초등특수만 ===== */
const REG = {p:"평가원",s:"서울",d:"대구",c:"충북",g:"경기",j:"세종",i:"인천"};
const STUDY = "스터디";
const REG_ORDER = ["평가원","서울","대구","충북","경기","세종","인천","모의고사",STUDY];
const BASE = LIST.filter(x => x.id[0] === "c").map(x => {
  const o = {id:x.id, title:x.title, groups:x.groups.map(([name, items]) => ({name, items:items.slice()}))};
  if (x.id[1] === "m") { o.reg = "모의고사"; o.yr = x.id[2] + "회"; }
  else { o.reg = REG[x.id[3]] || "기타"; o.yr = "20" + x.id.slice(1, 3); }
  return o;
});
const BASE_BY_ID = Object.fromEntries(BASE.map(b => [b.id, b]));
const COMMON_ITEMS = (typeof COMMON_CHO !== "undefined" && Array.isArray(COMMON_CHO[1])) ? COMMON_CHO[1].slice() : [];
const baseShort = title => title.replace(/^(모의고사 \d회|\d{4} \S+) · /, "");

/* ===== 내 문제 저장소 (브라우저 localStorage) ===== */
const KEY = "suupGrader.mine.v1";
const str = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const newId = () => "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function cleanGroups(gs){
  if (!Array.isArray(gs)) return null;
  const out = gs.map(g => ({
    name: str(g && g.name, 60) || "묶음",
    items: (Array.isArray(g && g.items) ? g.items : []).map(x => str(x, 300)).filter(Boolean)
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
    if (!BASE_BY_ID[id] || !ov[id]) return;
    const groups = cleanGroups(ov[id].groups); if (!groups) return;
    st.overrides[id] = {title: str(ov[id].title, 160) || BASE_BY_ID[id].title, groups, updated: +ov[id].updated || Date.now()};
  });
  return st;
}
let storageOk = true;
function loadStore(){
  try {
    localStorage.removeItem("pp_draft"); localStorage.removeItem("pp_inbox"); // 원본 예전 버전이 남긴 기록
    const raw = localStorage.getItem(KEY);
    return raw ? normalize(JSON.parse(raw)) : normalize(null);
  } catch (e) { storageOk = false; return normalize(null); }
}
function persist(){
  try { localStorage.setItem(KEY, JSON.stringify(store)); storageOk = true; }
  catch (e) { storageOk = false; toast("이 브라우저에는 저장이 안 돼요. ‘파일로 내보내기’로 꼭 백업해 두세요"); }
  drawMine();
}
let store = loadStore();

/* ===== 화면에 쓰는 문제 목록 = 기출(수정 반영) + 스터디 ===== */
let ALL = [], BYID = {};
function rebuild(){
  const base = BASE.map(b => {
    const ov = store.overrides[b.id];
    const p = ov ? {...b, title:ov.title, groups:ov.groups, edited:true} : {...b};
    p.kind = "base"; p.short = baseShort(p.title);
    return p;
  });
  const mine = store.custom.map(c => ({
    id:c.id, kind:"custom", reg:STUDY, yr: c.label || c.name,
    title: c.label && c.name ? `${c.label} · ${c.name}` : (c.label || c.name),
    short: c.name || c.label, groups:c.groups
  }));
  ALL = base.concat(mine);
  BYID = Object.fromEntries(ALL.map(p => [p.id, p]));
}
rebuild();

/* ===== 채점 상태 (원본과 같음: 기록은 저장하지 않음) ===== */
function flatItems(pid){ const out=[]; BYID[pid].groups.forEach(g=>g.items.forEach(t=>out.push({g:g.name, t}))); return out; }
function blank(pid){ const n = flatItems(pid).length; return {p:pid, who:"", by:"", s:Array(n).fill(-1), m:Array(n).fill(""), o:""}; }
let cur = blank(ALL[0].id);

/* 문제 항목이 바뀌어도, 글자가 같은 항목은 채점·메모를 그대로 살림 */
function remapScores(oldFlat){
  const keep = new Map();
  oldFlat.forEach((it, i) => { if (!keep.has(it.t)) keep.set(it.t, {s:cur.s[i], m:cur.m[i]}); });
  const nf = flatItems(cur.p);
  cur.s = nf.map(it => keep.has(it.t) ? keep.get(it.t).s : -1);
  cur.m = nf.map(it => keep.has(it.t) ? keep.get(it.t).m : "");
}

/* ===== 문제 고르기: 지역 → 연도(스터디는 버튼 이름) ===== */
function chips(el, list, onKey, fn){
  el.innerHTML = list.map(v =>
    `<button class="chip ${v.key===onKey?"on":""} ${v.cls||""}" title="${esc(v.title||v.label)}">${esc(v.label)}${v.mark?'<i class="dotmark" aria-label="수정함"></i>':""}</button>`
  ).join("");
  [...el.children].forEach((b, i) => b.onclick = () => fn(list[i].key));
}
function drawPick(){
  const P = BYID[cur.p];
  const regs = REG_ORDER.filter(r => r === STUDY || ALL.some(x => x.reg === r));
  chips($("#cReg"), regs.map(r => ({label:r, key:r, cls: r===STUDY ? "study" : ""})), P.reg, r => {
    if (r === P.reg) return;
    const first = ALL.find(x => x.reg === r);
    if (first) choose(first.id);
    else openEditor({mode:"new"});
  });
  const yrs = ALL.filter(x => x.reg === P.reg);
  chips($("#cYear"), yrs.map(x => ({label:x.yr, key:x.id, mark:x.edited, title:x.title})), P.id, id => choose(id));
  $("#ptitle").innerHTML = esc(P.short) + (P.edited ? ' <span class="tag">항목 수정함</span>' : "");
  $("#mailWrap").hidden = P.kind !== "base";
}
function choose(id, force){
  if (id === cur.p) return true;
  if (!force && cur.s.some(v => v >= 0) && !confirm("다른 문제로 바꾸면 지금 채점이 지워져요. 바꿀까요?")) return false;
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
  BYID[cur.p].groups.forEach(g => {
    html += `<div class="card"><h2>${esc(g.name)}<span class="count">${g.items.length}항목</span></h2>`;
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
  summary();
}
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
$("#sheet").addEventListener("input", e => {
  const item = e.target.closest(".item"); if (!item) return;
  cur.m[+item.dataset.i] = e.target.value; summary();
});

function summary(){
  const items = flatItems(cur.p);
  const d = new Date();
  $("#meta").textContent = `${BYID[cur.p].title} · 실연자 ${cur.who||"-"} · 채점자 ${cur.by||"-"} · ${d.getMonth()+1}월 ${d.getDate()}일`;
  const scored = cur.s.filter(v => v===2 || v===0);
  const pct = scored.length ? Math.round(scored.filter(v => v===2).length / scored.length * 100) : 0;
  $("#pct").textContent = pct + "%";
  $("#barfill").style.width = pct + "%";
  $("#done").textContent = `${cur.s.filter(v=>v>=0).length} / ${items.length} 항목 체크 · 모르겠음 ${cur.s.filter(v=>v===1).length}개`;
  const row = (it,i,cls,ch) => `<li><span class="dot ${cls}">${ch}</span> ${esc(it.t)}${cur.m[i]?`<div class="note">${esc(cur.m[i])}</div>`:""}</li>`;
  const xs = items.map((it,i) => cur.s[i]===0 ? row(it,i,"d0","X") : "").join("");
  const qs = items.map((it,i) => cur.s[i]===1 ? row(it,i,"d1","?") : "").join("");
  const ms = items.map((it,i) => (cur.s[i]===2||cur.s[i]===-1)&&cur.m[i] ? row(it,i,cur.s[i]===2?"d2":"dn",cur.s[i]===2?"O":"–") : "").join("");
  $("#missbox").innerHTML =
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
$("#mail").onclick = () => {
  const t = BYID[cur.p].title;
  $("#mail").href = `mailto:yeonjaaaa@naver.com?subject=${encodeURIComponent(`[채점표 수정 건의] ${t}`)}&body=${encodeURIComponent(`문제: ${t}\n고칠 항목:\n건의 내용:\n`)}`;
};

/* ===== 문제 편집 창 ===== */
let ed = null; // {mode, kind:'custom'|'base', id, snap}
const lines = text => String(text || "").split(/\r?\n/).map(s => str(s, 300)).filter(Boolean);

function openEditor(opt){
  let kind, id = null, label = "", name = "", groups;
  if (opt.mode === "new") {
    kind = "custom";
    groups = [{name:"문제 조건", items:[]}, {name:"학생 특성 반영", items:[]}, {name:"수업 전반", items:COMMON_ITEMS.slice()}];
  } else {
    const P = BYID[opt.id];
    groups = P.groups.map(g => ({name:g.name, items:g.items.slice()}));
    if (opt.mode === "dup") { kind = "custom"; name = P.short; }
    else if (P.kind === "custom") { kind = "custom"; id = P.id; const c = store.custom.find(x => x.id === id); label = c.label; name = c.name; }
    else { kind = "base"; id = P.id; name = P.title; }
  }
  ed = {mode:opt.mode, kind, id};
  $("#edTitle").textContent = opt.mode === "new" ? "새 문제 만들기" : opt.mode === "dup" ? "복제해서 새 문제" : kind === "base" ? "기출 항목 수정" : "스터디 문제 수정";
  $("#edLabelWrap").hidden = kind !== "custom";
  $("#edLabel").value = label; $("#edName").value = name;
  $("#edNote").textContent = kind === "base"
    ? "원본 데이터는 그대로 두고, 고친 내용만 이 브라우저에 따로 저장돼요. 언제든 ‘원본으로 되돌리기’를 할 수 있어요."
    : "‘스터디’ 묶음에 버튼 이름으로 보여요. 결과 이미지에는 ‘버튼 이름 · 문제 이름’으로 나와요.";
  drawGroups(groups.map(g => ({name:g.name, text:g.items.join("\n")})));
  $("#edDelete").hidden = !(kind === "custom" && id);
  $("#edRevert").hidden = !(kind === "base" && store.overrides[id]);
  ed.snap = JSON.stringify(collect());
  $("#editor").hidden = false; document.body.classList.add("noscroll");
  $("#edGroups").querySelectorAll("textarea").forEach(autosize); // 보이는 상태에서 높이 계산
  $("#editor .ed-body").scrollTop = 0;
  setTimeout(() => (kind === "custom" ? $("#edLabel") : $("#edName")).focus(), 0);
}
function autosize(ta){ ta.style.height = "auto"; ta.style.height = Math.max(72, ta.scrollHeight + 2) + "px"; }
function drawGroups(gs){
  $("#edGroups").innerHTML = gs.map((g, i) => `
    <div class="eg" data-k="${i}">
      <div class="eg-top">
        <input type="text" class="eg-name" value="${esc(g.name)}" placeholder="묶음 이름" maxlength="60" aria-label="묶음 이름">
        <span class="eg-cnt">${lines(g.text).length}항목</span>
        <button class="ib" data-act="up" title="위로" aria-label="위로" ${i===0?"disabled":""}>↑</button>
        <button class="ib" data-act="down" title="아래로" aria-label="아래로" ${i===gs.length-1?"disabled":""}>↓</button>
        <button class="ib" data-act="del" title="묶음 삭제" aria-label="묶음 삭제">삭제</button>
      </div>
      <textarea aria-label="항목 (한 줄에 하나)" placeholder="한 줄에 한 항목">${esc(g.text)}</textarea>
    </div>`).join("");
  $("#edGroups").querySelectorAll("textarea").forEach(autosize);
}
function collect(){
  return {
    label: $("#edLabel").value, name: $("#edName").value,
    groups: [...$("#edGroups").querySelectorAll(".eg")].map(el => ({name: el.querySelector(".eg-name").value, text: el.querySelector("textarea").value}))
  };
}
$("#edGroups").addEventListener("input", e => {
  if (e.target.tagName !== "TEXTAREA") return;
  autosize(e.target);
  e.target.closest(".eg").querySelector(".eg-cnt").textContent = lines(e.target.value).length + "항목";
});
$("#edGroups").addEventListener("click", e => {
  const b = e.target.closest(".ib"); if (!b) return;
  const gs = collect().groups, i = +b.closest(".eg").dataset.k, act = b.dataset.act;
  if (act === "up" && i > 0) [gs[i-1], gs[i]] = [gs[i], gs[i-1]];
  else if (act === "down" && i < gs.length - 1) [gs[i+1], gs[i]] = [gs[i], gs[i+1]];
  else if (act === "del") {
    const n = lines(gs[i].text).length;
    if (n && !confirm(`‘${gs[i].name || "이름 없는 묶음"}’ 묶음과 항목 ${n}개를 지울까요?`)) return;
    gs.splice(i, 1);
  } else return;
  drawGroups(gs);
});
$("#edAddGroup").onclick = () => {
  const gs = collect().groups; gs.push({name:"", text:""}); drawGroups(gs);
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
  const groups = d.groups.map(g => ({name: str(g.name, 60) || "묶음", items: lines(g.text)})).filter(g => g.items.length);
  if (!groups.length) { toast("항목을 하나 이상 써 주세요"); return; }
  const label = str(d.label, 30), name = str(d.name, 160);
  if (ed.kind === "base") {
    store.overrides[ed.id] = {title: name || BASE_BY_ID[ed.id].title, groups, updated: Date.now()};
    persist(); const id = ed.id; closeEditor(true); refreshAfterChange(id);
    toast("기출 항목을 고쳤어요");
    return;
  }
  if (!label && !name) { toast("버튼 이름이나 문제 이름을 써 주세요"); $("#edLabel").focus(); return; }
  if (ed.id) {
    const c = store.custom.find(x => x.id === ed.id);
    Object.assign(c, {label, name, groups, updated: Date.now()});
    persist(); const id = ed.id; closeEditor(true); refreshAfterChange(id);
    toast("스터디 문제를 고쳤어요");
  } else {
    const id = newId();
    store.custom.push({id, label, name, groups, updated: Date.now()});
    persist(); closeEditor(true); rebuild(); drawMine();
    if (choose(id)) toast("새 문제를 만들었어요");
    else { drawPick(); toast(`저장했어요. ‘${STUDY} › ${label || name}’에서 찾을 수 있어요`); }
  }
};
$("#edDelete").onclick = () => {
  const c = store.custom.find(x => x.id === ed.id); if (!c) return;
  if (!confirm(`‘${c.label || c.name}’ 문제를 지울까요?\n내보낸 파일이 없으면 되돌릴 수 없어요.`)) return;
  const id = ed.id;
  store.custom = store.custom.filter(x => x.id !== id);
  persist(); closeEditor(true); rebuild();
  if (cur.p === id || !BYID[cur.p]) {
    const next = ALL.find(x => x.reg === STUDY) || ALL[0];
    const w = cur.who, b = cur.by; cur = blank(next.id); cur.who = w; cur.by = b; $("#overall").value = "";
  }
  render(); drawPick(); drawMine();
  toast("문제를 지웠어요");
};
$("#edRevert").onclick = () => {
  if (!confirm("고친 내용을 버리고 원본 항목으로 되돌릴까요?")) return;
  const id = ed.id;
  delete store.overrides[id];
  persist(); closeEditor(true); refreshAfterChange(id);
  toast("원본으로 되돌렸어요");
};

$("#editBtn").onclick = () => openEditor({mode:"edit", id:cur.p});
$("#dupBtn").onclick = () => openEditor({mode:"dup", id:cur.p});
$("#newBtn").onclick = () => openEditor({mode:"new"});

/* ===== 내 문제 관리: 내보내기 · 가져오기 ===== */
function drawMine(){
  const n = store.custom.length, m = Object.keys(store.overrides).length;
  $("#mineInfo").textContent = `스터디 문제 ${n}개 · 항목을 고친 기출 ${m}개` + (storageOk ? "" : " · 지금 이 브라우저에는 저장이 안 되고 있어요");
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
  // id를 그대로 살려야 같은 문제를 덮어쓸 수 있으므로 기존 id 목록과 맞춰 봄
  const keepIds = new Set((Array.isArray(inc.custom) ? inc.custom : []).map(p => p && p.id));
  const got = normalize(inc);
  const nc = got.custom.length, no = Object.keys(got.overrides).length;
  if (!nc && !no) { toast("가져올 문제가 없어요"); return; }
  const same = got.custom.filter(p => keepIds.has(p.id) && store.custom.some(x => x.id === p.id)).length
             + Object.keys(got.overrides).filter(id => store.overrides[id]).length;
  if (!confirm(`스터디 문제 ${nc}개, 항목을 고친 기출 ${no}개를 가져올까요?` + (same ? `\n이미 있는 ${same}개는 가져온 내용으로 바뀌어요.` : ""))) return;
  const oldFlat = flatItems(cur.p), curId = cur.p;
  got.custom.forEach(p => {
    const i = store.custom.findIndex(x => x.id === p.id);
    if (i >= 0) store.custom[i] = p; else store.custom.push(p);
  });
  Object.assign(store.overrides, got.overrides);
  persist(); rebuild();
  if (BYID[curId]) remapScores(oldFlat);
  render(); drawPick(); drawMine();
  toast(`가져왔어요 (스터디 ${nc}개 · 기출 수정 ${no}개)`);
};

/* ===== 시작 ===== */
$("#who").value = cur.who; $("#by").value = cur.by; $("#overall").value = cur.o;
drawPick(); render(); drawMine();
if (!storageOk) toast("이 브라우저에는 저장이 안 돼요. ‘파일로 내보내기’로 백업해 두세요");
})();
