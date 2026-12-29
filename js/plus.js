/* ==========================================================================
   DRAFT XI · 연승 도전, 오늘의 드래프트, 기록실(도감·득점·업적), 스쿼드 카드,
   아이콘, 뒤로 가기, 키보드, 앱 설치
   저장은 모두 S 안에 둔다: run, runBest, runs, daily, dex, gl, dexC, ach
   ========================================================================== */
const noBuf = () => {
  if(U.match) return U.match.mode === 'daily' || U.match.mode === 'duo';
  if(U.tab === 'duo') return true;
  if(U.tab !== 'squad' && U.tab !== 'stadium') return false;
  return !!((S.draft && S.draft.daily) || (S.squad && S.squadInfo && S.squadInfo.daily));
};
function plusSani(s){
  if(!s) return s;
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const okI = i => Number.isInteger(+i) && +i >= 0 && +i < P.length;
  s.dex = obj(s.dex); Object.keys(s.dex).forEach(k => { if(!okI(k) || !(s.dex[k] > 0)) delete s.dex[k]; });
  s.gl = obj(s.gl); Object.keys(s.gl).forEach(k => { if(!okI(k) || !(s.gl[k] > 0)) delete s.gl[k]; });
  s.dexC = obj(s.dexC); s.ach = obj(s.ach);
  s.runBest = Math.max(0, Math.round(+s.runBest || 0));
  s.runs = Array.isArray(s.runs) ? s.runs.filter(x => x && x.n > 0).slice(0, 5) : [];
  s.daily = obj(s.daily);
  if(s.run){
    const r = s.run;
    const ok = r && FORMS[r.f] && Array.isArray(r.sq) && r.sq.length === 11 && r.sq.every(x => x && okI(x.i)) && r.opp && OPP[r.opp.club];
    if(!ok) s.run = null;
  } else s.run = null;
  const d = s.duo;
  if(!(d && FORMS[d.f] && Array.isArray(d.a) && Array.isArray(d.b) && Array.isArray(d.opts) && d.a.concat(d.b, d.opts).every(x => x && okI(x.i)))) s.duo = null;
  return s;
}
{ const base = sanitize; sanitize = s => plusSani(base(s)); }
S = plusSani(S);   /* 화면 코드가 바로 쓰는 값만 먼저 채운다. 전체 검증은 boot.js */

/* ---------- 같은 날이면 모두 같은 난수 ---------- */
function withSeed(txt, fn){
  let h = 2166136261;
  for(const c of String(txt)){ h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const keep = Math.random;
  Math.random = () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try{ return fn(); } finally{ Math.random = keep; }
}

/* ---------- 오늘의 드래프트 ---------- */
const DAY_OVR = [93, 87, 88, 89, 90, 91, 92];   /* 일요일이 가장 셉니다 */
function dailyState(){
  const day = kstDay(), D = S.daily || {}, d = kstDate(0);
  const done = D.day === day && !!D.done;
  return {day, md:(d.getUTCMonth() + 1) + '.' + d.getUTCDate(), dow:DOW_KR[d.getUTCDay()], done, me:D.me, op:D.op, score:D.score ? fmt(D.score) : ''};
}
function dailyOpp(day){
  return withSeed('opp' + day, () => {
    const club = pick(Object.keys(OPP).filter(k => OPP[k].o >= 80).sort());
    const o = opponentOf(club), to = DAY_OVR[new Date(day + 'T00:00:00Z').getUTCDay()], add = to - o.base;
    return {...o, base:to, att:o.att + add, mid:o.mid + add, def:o.def + add};
  });
}
function dailyOptions(d){
  const k = d.picks.length, got = d.picks.map(p => p.i);
  return withSeed('d' + d.daily + '-' + k, () => sampleOptions(d.f, k, [])).filter(o => got.indexOf(o.i) < 0);
}
function dailyStart(){
  const D = dailyState();
  if(D.done){ openDailySheet(); return; }
  if((S.draft && S.draft.daily) || (S.squad && S.squadInfo && S.squadInfo.daily)){ U.tab = S.draft ? 'squad' : 'stadium'; render(); return; }
  /* 뽑던 것과 이미 뽑은 11명은 맡아 두었다가 돌려준다 */
  S.daily.stash = {draft:S.draft, squad:S.squad, formation:S.formation, squadInfo:S.squadInfo};
  S.squad = null; S.formation = null; S.squadInfo = null;
  const f = withSeed('f' + D.day, () => pick(FORM_KEYS));
  S.draft = {f, slot:0, picks:[], opts:[], fb:0, daily:D.day};
  U.tab = 'squad';
  S.draft.opts = dailyOptions(S.draft);
  ensureQuests(); questAdd('draft', 1);
  save(); render();
}
function dailyUnstash(){
  const st = S.daily && S.daily.stash;
  if(!st) return;
  S.draft = st.draft || null; S.squad = st.squad || null; S.formation = st.formation || null; S.squadInfo = st.squadInfo || null;
  delete S.daily.stash;
}
/* 날이 바뀌면 어제 하던 오늘의 드래프트는 접고 맡아 둔 것을 돌려준다 */
function dailyExpire(){
  const day = kstDay();
  const cur = (S.draft && S.draft.daily) || (S.squad && S.squadInfo && S.squadInfo.daily);
  if(!cur || cur === day || U.match) return;
  S.draft = null; S.squad = null; S.formation = null; S.squadInfo = null;
  dailyUnstash(); save();
}
function dailyScore(){
  const e = squadEntries(), sy = synergyOf(S.squad);
  return e.reduce((s, x) => s + x.ovr + x.c * 3, 0) + sy.add * 11;
}
function dailyShareText(){
  const D = S.daily;
  return 'DRAFT XI 오늘의 드래프트 ' + D.day.slice(5).replace('-', '.') + '\n' + D.f + ' · 드래프트 점수 ' + fmt(D.score) + '\n'
    + D.me + ' : ' + D.op + ' ' + D.club + (D.me > D.op ? ' 승' : D.me < D.op ? ' 패' : ' 무') + (D.streak > 1 ? '\n' + D.streak + '일 연속' : '') + '\nhttps://tarrypotter.github.io/draftxi/';
}
function openDailySheet(){
  const D = S.daily, b = D.best || {};
  sheet(`<div class="sht">오늘의 드래프트</div>
    <div class="dres"><b>${D.me} : ${D.op}</b><span>${esc(D.club || '')}</span></div>
    <div class="grid2"><div class="gcard"><span>드래프트 점수</span><b>${fmt(D.score)}</b><small>최고 ${fmt(b.score || D.score)}</small></div>
      <div class="gcard"><span>연속</span><b>${D.streak || 1}일</b><small>${D.n || 1}번 참가 · ${D.w || 0}승</small></div></div>
    <div class="stack" style="margin-top:12px"><button class="btn primary wide" data-act="daily-share">결과 공유</button><button class="btn dark wide" data-act="close-sheet">닫기</button></div>`);
}

/* ---------- 경기 뒤 공통 기록 ---------- */
function plusSettled(M, res){
  const sq = M.sq || S.squad || [];
  const names = {};
  M.fresh = [];
  sq.forEach(x => {
    if(!S.dex[x.i]) M.fresh.push(x.i);
    S.dex[x.i] = (S.dex[x.i] || 0) + 1; names[P[x.i][0]] = x.i;
  });
  const by = {};
  (M.goals || []).forEach(g => { if(g.side === 'me' && names[g.name] != null){ const i = names[g.name]; S.gl[i] = (S.gl[i] || 0) + 1; by[i] = (by[i] || 0) + 1; } });
  const top = Math.max(0, ...Object.values(by));
  if(top >= 3) S.hat = (S.hat || 0) + 1;
  if(res === 'w'){ S.wrow = (S.wrow || 0) + 1; S.wrowBest = Math.max(S.wrowBest || 0, S.wrow); } else S.wrow = 0;
  if(res === 'w' && M.op === 0) S.clean = (S.clean || 0) + 1;
  S.maxG = Math.max(S.maxG || 0, M.me);
  if(M.mode === 'daily'){
    const y = kstDay(-1), D = S.daily, day = S.squadInfo.daily, score = dailyScore();
    const keep = {stash:D.stash, n:(D.n || 0) + 1, w:(D.w || 0) + (res === 'w' ? 1 : 0), streak:D.day === y ? (D.streak || 0) + 1 : 1};
    keep.best = !D.best || score > D.best.score ? {score, day} : D.best;
    keep.long = Math.max(D.long || 0, keep.streak);
    S.daily = {...keep, day, done:true, me:M.me, op:M.op, club:M.opp.club, f:S.formation, score};
    addTickets(1);
  }
  M.ach = achReady().filter(a => !(M.ach0 || []).includes(a.id)).slice(0, 3);
}
function plusAfter(M){ if(M.mode === 'daily') dailyUnstash(); }
function plusNewsHTML(M){
  const out = [];
  if(M.mode === 'daily') out.push(['오늘의 드래프트', (S.daily.streak > 1 ? S.daily.streak + '일 연속 · ' : '') + '🎫 +1']);
  if(M.fresh && M.fresh.length) out.push(['도감 +' + M.fresh.length, M.fresh.slice(0, 4).map(i => shortNm(P[i][0])).join(', ') + (M.fresh.length > 4 ? ' 외 ' + (M.fresh.length - 4) + '명' : '')]);
  (M.ach || []).forEach(a => out.push(['업적', a.n]));
  if(!out.length) return '';
  return `<button class="news" data-act="go-club">${out.map(x => `<span><b>${esc(x[0])}</b>${esc(x[1])}</span>`).join('')}</button>`;
}

/* ---------- 연승 도전 ---------- */
const RUN_BOSS = 5;
function runTeam(R){
  const slots = FORMS[R.f];
  const e = R.sq.map((inst, k) => { const fit = fitOf(inst, slots[k][0]); return {inst, role:slots[k][0], fit, ovr:ovrOf(inst) - (fit ? 0 : 3), c:inst.c || 0}; });
  const sy = synergyOf(R.sq), t = aggregate(e, sy.add), a = R.add;
  return {...t, ovr:t.ovr + Math.round((a.att + a.mid + a.def) / 3), att:t.att + a.att, mid:t.mid + a.mid, def:t.def + a.def, chemi:sy};
}
function runNextOpp(R){
  const n = R.n, boss = (n + 1) % RUN_BOSS === 0;
  const lo = clamp(70 + n * 2, 70, 84), pool = Object.keys(OPP).filter(k => boss ? OPP[k].o >= 85 : OPP[k].o >= lo && OPP[k].o <= lo + 9 && k !== (R.opp && R.opp.club));
  const o = opponentOf(pick(pool.length ? pool : Object.keys(OPP)));
  const to = Math.round(R.base0 - 7 + n * 0.95 + (boss ? 1.5 : 0));
  const add = to - o.base;
  return {club:o.club, base:to, att:o.att + add, mid:o.mid + add, def:o.def + add, boss};
}
const runPrize = n => (140 + 70 * n) * (n % RUN_BOSS === 0 ? 2 : 1);
function runStart(){
  if(S.run){ openConfirm('진행 중인 연승 도전이 있습니다', S.run.n + '연승 중인 도전을 멈추고 상금 ' + fmt(S.run.pot) + '코인을 받은 뒤 새로 시작합니다.', '멈추고 새로 시작', 'run-restart'); return; }
  if(!S.squad || (S.squadInfo && S.squadInfo.daily)) return;
  const R = {f:S.formation, sq:S.squad.map(x => ({i:x.i, b:x.b, c:x.c || 0})), n:0, pot:0, dr:0, add:{att:0, mid:0, def:0}, pick:null, opp:null, base0:0, w:0};
  R.base0 = runTeam(R).ovr;
  R.opp = runNextOpp(R);
  S.run = R; S.squad = null; S.formation = null; S.squadInfo = null;
  save(); $('#sheetHost').classList.remove('on'); U.runView = 1; U.tab = 'stadium'; render();
}
function runPlay(){
  const R = S.run; if(!R || R.pick) return;
  const t = runTeam(R), o = R.opp, base = OPP[o.club];
  const roster = t.entries.map(x => ({name:P[x.inst.i][0], role:x.role, ovr:x.ovr}));
  const opp = {club:o.club, league:base.l, base:o.base, att:o.att, mid:o.mid, def:o.def, xi:base.xi};
  if(o.boss) opp.ai = {tier:8, smart:true, ovr:0, cond:0, applied:{att:0, def:0}, tactic:'probe'};
  startMatch('run', opp, {team:t, roster, f:R.f, round:(R.n + 1) + '번째' + (o.boss ? ' · 강적' : '')});
}
function runOffers(R){
  const slots = FORMS[R.f], taken = R.sq.map(x => x.i), top = synergyOf(R.sq).club, out = [];
  const weak = R.sq.map((x, k) => ({k, o:ovrOf(x) + (x.c || 0) * 1.5 - (fitOf(x, slots[k][0]) ? 0 : 3)})).sort((a, b) => a.o - b.o);
  const sign = w => {
    const role = slots[w.k][0];
    let pool = P.map((p, i) => i).filter(i => taken.indexOf(i) < 0 && fitOf({i}, role));
    const mates = pool.filter(i => P[i][1] === top);
    if(mates.length && Math.random() < .45) pool = mates;
    const i = pick(pool.sort((a, b) => baseOvrOf(b) - baseOvrOf(a)).slice(0, Math.max(3, Math.round(pool.length * .5))));
    const c = {i, b:clamp(Math.round((R.sq[w.k].b || 85) + 3 + Math.random() * 6), 86, 97), c:Math.random() < .6 ? 2 : 1};
    return {k:'sign', at:w.k, p:c};
  };
  out.push(sign(weak[0]));
  const lines = ['att','mid','def'].sort((a, b) => R.add[a] - R.add[b] + (Math.random() - .5) * 3);
  out.push(Math.random() < .5 ? {k:'train', l:lines[0], v:3} : sign(weak[1 + Math.floor(Math.random() * 3)]));
  const cond = R.sq.reduce((s, x) => s + (x.c || 0), 0) / 11;
  out.push(cond < .2 || Math.random() < .5 ? {k:'rest'} : {k:'cash', v:Math.round(runPrize(R.n) * .8 / 10) * 10});
  if(out[0].k === 'sign' && out[1].k === 'sign' && out[0].p.i === out[1].p.i) out[1] = {k:'train', l:lines[0], v:3};
  return out;
}
function runTake(k){
  const R = S.run, o = R && R.pick && R.pick[k]; if(!o) return;
  if(o.k === 'sign') R.sq[o.at] = {i:o.p.i, b:o.p.b, c:o.p.c};
  else if(o.k === 'train') R.add[o.l] += o.v;
  else if(o.k === 'rest') R.sq.forEach(x => { x.c = clamp((x.c || 0) + 2, -2, 2); });
  else if(o.k === 'cash') R.pot += o.v;
  R.pick = null; R.opp = runNextOpp(R);
  save(); U.match = null; U.tab = 'stadium'; render();
}
function runEnd(full){
  const R = S.run; if(!R) return 0;
  const got = full ? R.pot : Math.floor(R.pot / 2);
  S.coins += got;
  if(R.n > 0) S.runs = [{n:R.n, f:R.f, o:runTeam(R).ovr, at:kstDay()}].concat(S.runs || []).sort((a, b) => b.n - a.n).slice(0, 5);
  S.run = null; save(); paintHud();
  return got;
}
function runFinish(M){
  const R = S.run;
  const res = M.me > M.op ? 'w' : M.me === M.op ? 'd' : 'l';
  M.over = true; M.sq = R.sq.slice(); M.runN = R.n;
  S.record[res] = (S.record[res] || 0) + 1; S.matches = (S.matches || 0) + 1;
  ensureQuests(); questAdd('game', 1); questAdd('g11', 1);
  if(res === 'w'){ questAdd('win', 1); if(M.me >= 4) questAdd('big', 1); if(M.burn) questAdd('burn', 1); }
  M.mvp = pickMVP(M);
  S.recent = [{m:'run', o:M.opp.club, me:M.me, op:M.op, res}].concat(S.recent || []).slice(0, 4);
  if(res === 'w'){
    R.n += 1; M.prize = Math.round(runPrize(R.n) * (M.burn ? BURN_COIN : 1)); R.pot += M.prize;
    M.newBest = R.n > (S.runBest || 0); if(M.newBest) S.runBest = R.n;
    R.sq.forEach(x => { if(Math.random() < .42) x.c = Math.max(-2, (x.c || 0) - 1); });
    R.pick = runOffers(R);
  } else if(res === 'd' && !R.dr){
    R.dr = 1; R.sq.forEach(x => { if(Math.random() < .3) x.c = Math.max(-2, (x.c || 0) - 1); });
  } else { M.runEnd = {n:R.n, pot:R.pot}; }
  plusSettled(M, res);
  if(M.runEnd) M.runEnd.got = runEnd(false);
  save(); paintHud(); renderResult();
}
function offerHTML(o, k){
  const R = S.run;
  if(o.k === 'sign'){
    const out = R.sq[o.at], role = FORMS[R.f][o.at][0], nw = ovrOf(o.p), od = ovrOf(out), sy = synergyOf(R.sq), after = R.sq.slice(); after[o.at] = o.p;
    const s2 = synergyOf(after), cd = condOf(o.p.c);
    return `<button class="offer" data-act="run-take" data-k="${k}"><span class="ov"><b>${nw}</b><small>${role}</small></span>
      <span class="ot"><b>${esc(P[o.p.i][0])}</b><small>${esc(P[o.p.i][1])} · <i style="color:${cd.col}">${cd.n}</i>${s2.add !== sy.add ? ` · <i class="${s2.add > sy.add ? 'gd' : 'bd'}">케미 ${s2.add > sy.add ? '+' : ''}${s2.add - sy.add}</i>` : ''}</small><small>${esc(shortNm(P[out.i][0]))} ${od} 대신</small></span><span class="og">영입</span></button>`;
  }
  const T = {train:['훈련', ({att:'공격', mid:'중원', def:'수비'})[o.l] + ' +' + o.v, '이번 도전 내내'], rest:['회복', '전원 컨디션 두 단계 위로', '지금 ' + R.sq.filter(x => (x.c || 0) < 0).length + '명이 지쳤습니다'], cash:['상금', '+' + fmt(o.v) + '코인', '상금에 더합니다']}[o.k];
  return `<button class="offer" data-act="run-take" data-k="${k}"><span class="ov ic2">${{train:'🎯', rest:'❤️', cash:'🪙'}[o.k]}</span><span class="ot"><b>${T[1]}</b><small>${T[2]}</small></span><span class="og">${T[0]}</span></button>`;
}
function runPathHTML(R){
  const from = Math.max(0, R.n - 2);
  return `<div class="rpath">${Array.from({length:7}, (_, k) => { const n = from + k + 1, b = n % RUN_BOSS === 0; return `<i class="${n <= R.n ? 'ok' : n === R.n + 1 ? 'now' : ''} ${b ? 'boss' : ''}"><b>${n}</b><small>${fmt(runPrize(n))}</small></i>`; }).join('')}</div>`;
}
function runTicketHTML(){
  const R = S.run;
  return `<button class="runtk" data-act="run-open"><span class="rn"><b>${R.n}</b><small>연승</small></span><span class="rt"><b>연승 도전</b><small>상금 ${fmt(R.pot)} · 다음 ${esc(R.opp.club)}</small></span><span class="dg">계속</span></button>`;
}
function runHTML(){
  const R = S.run, t = runTeam(R), o = R.opp;
  const slots = FORMS[R.f];
  const dots = slots.map((s, k) => {
    const x = t.entries[k], cd = condOf(x.c);
    return `<div class="pdot ${x.fit ? '' : 'off'}" data-y="${s[2]}" style="left:${dotX(s[1])}%"><div class="bead">${x.ovr}</div><div class="pn">${esc(shortNm(P[x.inst.i][0]))}</div><div class="pp">${s[0]} <b style="color:${cd.col}">${cd.s}</b></div></div>`;
  }).join('');
  const adds = [['공격', R.add.att], ['중원', R.add.mid], ['수비', R.add.def]].filter(x => x[1]).map(x => `<span class="tag lime">${x[0]} +${x[1]}</span>`).join('');
  const body = R.pick
    ? `<div class="sect-h"><b class="h3">하나를 고르세요</b></div><div class="offers">${R.pick.map(offerHTML).join('')}</div>`
    : `<div class="vsbox ${o.boss ? 'boss' : ''}"><div><small>우리</small><b>${t.ovr}</b><span>${R.f}</span></div><i>vs</i><div><small>${o.boss ? '강적' : (R.n + 1) + '번째 상대'}</small><b>${o.base}</b><span>${esc(o.club)}</span></div></div>
      <div class="tacbar" id="mTacBar">${tacBarHTML(false)}</div>
      <button class="btn primary wide big" data-act="run-play">경기 시작</button>`;
  return `<div class="between"><h2 class="title">연승 도전 <em>${R.n}연승</em></h2><div class="pot"><small>상금</small><b>${fmt(R.pot)}</b></div></div>
    ${runPathHTML(R)}
    <div class="duo runduo"><div class="ca">
      <div class="pitch runpitch"><div class="pl-line"></div><div class="pl-circ"></div><div class="pl-box t"></div><div class="pl-box b"></div><div class="pl-arc"></div>${dots}</div>
      <div class="tags">${adds}${t.chemi.add ? `<span class="tag lime">${esc(t.chemi.club)} ${t.chemi.n}명 +${t.chemi.add}</span>` : ''}${R.dr ? '<span class="tag amber">한 번 더 비기면 끝</span>' : ''}</div>
    </div><div class="cb stack">${body}
      <button class="btn dark wide" data-act="run-bank">${R.pot ? '멈추고 ' + fmt(R.pot) + '코인 받기' : '그만하기'}</button>
      <button class="linkbtn" data-act="run-hide">다른 경기 하기</button>
    </div></div>`;
}
function runResultHTML(M, res){
  const R = S.run;
  if(M.runEnd){
    return `<div class="rewards"><div><span>이번 도전</span><b class="up">${M.runEnd.n}연승</b><small>최고 ${S.runBest || 0}연승</small></div><div><span>받은 상금</span><b>+${fmt(M.runEnd.got)}</b><small>쌓은 ${fmt(M.runEnd.pot)}의 절반</small></div></div>
      <div class="racts"><button class="btn primary wide" data-act="next-draft">새 드래프트</button><button class="btn dark sm wide" data-act="quit-result">경기장으로</button></div>`;
  }
  if(res === 'd') return `<div class="rewards"><div><span>지금</span><b>${R.n}연승</b></div><div><span>상금</span><b>${fmt(R.pot)}</b></div></div><div class="halfbox">비겼습니다. 같은 상대와 한 번 더 하고, 또 비기면 끝입니다.</div>
    <div class="racts"><button class="btn primary wide" data-act="run-open">다시 붙기</button></div>`;
  return `<div class="rewards"><div><span>${M.newBest ? '최고 기록' : '연승'}</span><b class="up">${R.n}연승</b></div><div><span>상금</span><b class="up">${fmt(R.pot)}</b><small>+${fmt(M.prize)}</small></div></div>
    <div class="sect-h" style="margin-top:12px"><b class="h3">하나를 고르세요</b></div><div class="offers">${R.pick.map(offerHTML).join('')}</div>
    <div class="racts"><button class="btn dark sm wide" data-act="run-bank">멈추고 ${fmt(R.pot)}코인 받기</button></div>`;
}

/* ---------- 둘이서: 여섯 명을 펼쳐 놓고 번갈아 한 명씩 ---------- */
function duoOpts(D){
  const used = D.a.concat(D.b).map(p => p.i);
  const one = sampleOptions(D.f, D.a.length, used), two = sampleOptions(D.f, D.a.length, used.concat(one.map(o => o.i)));
  return one.concat(two).slice(0, 6).sort((x, y) => ovrOf(y) - ovrOf(x));
}
function duoStart(){
  U.tab = 'duo';
  if(!S.duo){ S.duo = {f:pick(FORM_KEYS), a:[], b:[], opts:[], t:0}; S.duo.opts = duoOpts(S.duo); }
  save(); render();
}
function duoPick(k){
  const D = S.duo, o = D && D.opts[k]; if(!o || o.by != null) return;
  o.by = D.t; (D.t ? D.b : D.a).push({i:o.i, b:o.b, c:o.c});
  if(D.a.length !== D.b.length) D.t = 1 - D.t;            /* 같은 자리를 상대가 고를 차례 */
  else if(D.a.length < 11){ D.t = D.a.length % 2; D.opts = duoOpts(D); }   /* 다음 자리는 먼저 고르는 사람이 바뀐다 */
  save(); render();
}
function duoTeam(D, side){
  const sq = side ? D.b : D.a, sl = FORMS[D.f];
  const e = sq.map((inst, k) => { const fit = fitOf(inst, sl[k][0]); return {inst, role:sl[k][0], fit, ovr:ovrOf(inst) - (fit ? 0 : 3), c:inst.c || 0}; });
  const sy = synergyOf(sq);
  return {...aggregate(e, sy.add), chemi:sy};
}
function duoPlay(){
  const D = S.duo, a = duoTeam(D, 0), b = duoTeam(D, 1);
  const roster = a.entries.map(x => ({name:P[x.inst.i][0], role:x.role, ovr:x.ovr}));
  startMatch('duo', {club:'2P', league:'MIX', base:b.ovr, att:b.att, mid:b.mid, def:b.def, cond:b.cond, f:D.f, xi:b.entries.map(x => [P[x.inst.i][0], x.role])}, {team:a, roster, f:D.f, myName:'1P'});
}
function duoFinish(M){
  M.over = true; M.mvp = pickMVP(M);
  const r = S.duoRec = S.duoRec || {a:0, b:0, d:0};
  r[M.me > M.op ? 'a' : M.me < M.op ? 'b' : 'd'] += 1;
  S.duo = null; save(); renderResult();
}
function duoHTML(){
  const D = S.duo; if(!D) return introHTML();
  const n = Math.min(10, Math.min(D.a.length, D.b.length)), role = FORMS[D.f][n][0], done = D.b.length === 11 && D.a.length === 11;
  const side = (sq, k) => { const t = sq.length ? Math.round(sq.reduce((s, p) => s + ovrOf(p), 0) / sq.length) : 0, sy = synergyOf(sq);
    return `<div class="dside s${k} ${!done && D.t === k ? 'on' : ''}"><small>${k + 1}P</small><b>${t ? t + sy.add : '—'}</b><span>${sy.add ? esc(sy.club) + ' +' + sy.add : sq.length + '명'}</span></div>`; };
  const dots = (sq, k) => FORMS[D.f].map((s, j) => { const p = sq[j]; return `<div class="mdot ${p ? 'f s' + k : ''}" style="left:${dotX(s[1])}%;top:${s[0] === 'GK' ? 91 : Math.round(5 + s[2] * .9)}%">${p ? ovrOf(p) : ''}<em>${p ? esc(shortNm(P[p.i][0])) : s[0]}</em></div>`; }).join('');
  const pitch = k => `<div class="mini"><div class="line"></div><div class="circ"></div><div class="box t"></div><div class="box b"></div>${dots(k ? D.b : D.a, k)}</div>`;
  return `<div class="duovs">${side(D.a, 0)}<i>${done ? 'vs' : role}</i>${side(D.b, 1)}</div>
    <div class="duopitch">${pitch(0)}${pitch(1)}</div>
    ${done ? '<button class="btn primary wide big" style="margin-top:14px" data-act="duo-play">경기 시작</button><div class="tiny ct" style="margin-top:9px">찬스가 오면 그 팀 사람이 골대를 누릅니다</div>'
    : `<div class="picks duop">${D.opts.map((o, k) => { const cd = condOf(o.c), off = !fitOf(o, role), same = (D.t ? D.b : D.a).filter(p => P[p.i][1] === P[o.i][1]).length;
      return `<button class="pick ${off ? 'off' : ''} ${o.by != null ? 'by s' + o.by : ''}" data-act="duo-pick" data-k="${k}" ${o.by != null ? 'disabled' : ''}><span class="ov"><b>${ovrOf(o)}</b><small>${off ? '임시 ' : ''}${posOf(o.i)}</small></span><span class="pi"><span class="nm">${esc(P[o.i][0])}</span><span class="cl">${esc(P[o.i][1])}${same && o.by == null ? `<em>${same + 1}명째</em>` : ''}</span></span><span class="cd" style="color:${cd.col}">${o.by != null ? (o.by + 1) + 'P' : cd.s}</span></button>`; }).join('')}</div>`}
    <button class="linkbtn" data-act="duo-quit">그만두기</button>`;
}

/* ---------- 기록실: 도감 · 득점 · 업적 ---------- */
const dexCount = () => Object.keys(S.dex || {}).length;
const CLUBS = (() => { const m = {}; P.forEach((p, i) => { (m[p[1]] = m[p[1]] || {l:p[2], ids:[]}).ids.push(i); }); return m; })();
const dexPrize = c => 60 * CLUBS[c].ids.length;
const dexGot = c => CLUBS[c].ids.filter(i => S.dex[i]).length;
const dexFull = c => dexGot(c) === CLUBS[c].ids.length;
const sumDone = o => Object.values(o || {}).reduce((s, v) => s + v, 0);
const ACH = [
  {id:'w1', n:'첫 승리', c:200, g:1, v:() => S.record.w}, {id:'w10', n:'10승', c:400, g:10, v:() => S.record.w},
  {id:'w50', n:'50승', c:1200, g:50, v:() => S.record.w}, {id:'w200', n:'200승', c:4000, g:200, v:() => S.record.w},
  {id:'s5', n:'5경기 연속 승리', c:600, g:5, v:() => S.wrowBest || 0}, {id:'s10', n:'10경기 연속 승리', c:2000, g:10, v:() => S.wrowBest || 0},
  {id:'r3', n:'연승 도전 3연승', c:400, g:3, v:() => S.runBest}, {id:'r5', n:'연승 도전 5연승', c:900, g:5, v:() => S.runBest},
  {id:'r10', n:'연승 도전 10연승', c:3000, g:10, v:() => S.runBest}, {id:'r15', n:'연승 도전 15연승', c:8000, g:15, v:() => S.runBest},
  {id:'g10', n:'직접 10골', c:400, g:10, v:() => liveSet().goals}, {id:'g100', n:'직접 100골', c:3000, g:100, v:() => liveSet().goals},
  {id:'v10', n:'직접 선방 10번', c:400, g:10, v:() => liveSet().saves}, {id:'v100', n:'직접 선방 100번', c:3000, g:100, v:() => liveSet().saves},
  {id:'hat', n:'한 선수가 한 경기 3골', c:500, g:1, v:() => S.hat || 0}, {id:'six', n:'한 경기 6골', c:700, g:6, v:() => S.maxG || 0},
  {id:'cs', n:'무실점 승리 10번', c:800, g:10, v:() => S.clean || 0}, {id:'gl', n:'한 선수 통산 10골', c:600, g:10, v:() => Math.max(0, ...Object.values(S.gl))},
  {id:'d50', n:'도감 50명', c:500, g:50, v:dexCount}, {id:'d200', n:'도감 200명', c:2000, g:200, v:dexCount}, {id:'dall', n:'도감 전원', c:10000, g:P.length, v:dexCount},
  {id:'dd3', n:'오늘의 드래프트 3일 연속', c:500, g:3, v:() => S.daily.long || 0}, {id:'dd7', n:'오늘의 드래프트 7일 연속', c:1500, g:7, v:() => S.daily.long || 0},
  {id:'gold', n:'랭킹전 골드', c:800, g:1250, v:() => S.rank.r}, {id:'dia', n:'랭킹전 다이아', c:3000, g:1550, v:() => S.rank.r},
  {id:'cup', n:'레전드 컵 우승', c:1000, g:1, v:() => tCups('cup').length}, {id:'nat', n:'국대전 우승', c:1000, g:1, v:() => tCups('nat').length + tCups('natleg').length},
  {id:'lg', n:'리그 우승', c:1500, g:1, v:() => (S.leagueCups || []).length}, {id:'up10', n:'키우기 +10강', c:1000, g:10, v:() => (S.grow && S.grow.best) || 0}
];
const achReady = () => ACH.filter(a => !S.ach[a.id] && a.v() >= a.g);
const clubClaims = () => achReady().length + Object.keys(CLUBS).filter(c => !S.dexC[c] && dexFull(c)).length;
function clubHTML(){
  const seg = U.clubSeg || 'dex', L = U.dexLg || 'EPL';
  const segs = [['dex','도감'], ['goal','득점'], ['ach','업적']];
  let body = '';
  if(seg === 'dex'){
    const cs = Object.keys(CLUBS).filter(c => CLUBS[c].l === L).sort((a, b) => dexGot(b) / CLUBS[b].ids.length - dexGot(a) / CLUBS[a].ids.length || a.localeCompare(b));
    body = `<div class="dexsum"><b>${dexCount()}</b><span>/ ${P.length}명</span><i><s style="width:${dexCount() / P.length * 100}%"></s></i></div>
      <div class="chips">${Object.keys(LG).map(l => `<button class="chip ${l === L ? 'on' : ''}" data-act="dex-lg" data-l="${l}">${LG[l]}</button>`).join('')}</div>
      <div class="dexgrid">${cs.map(c => { const n = CLUBS[c].ids.length, g = dexGot(c), full = g === n, cl = S.dexC[c];
        return `<button class="dexc ${full ? 'full' : ''}" data-act="dex-club" data-c="${esc(c)}"><b>${esc(c)}</b><span>${full ? (cl ? '완성' : '보상 받기') : g + ' / ' + n}</span><i><s style="width:${g / n * 100}%"></s></i></button>`; }).join('')}</div>`;
  } else if(seg === 'goal'){
    const r = Object.keys(S.gl).map(i => ({i:+i, g:S.gl[i], n:S.dex[i] || 0})).sort((a, b) => b.g - a.g || a.n - b.n).slice(0, 20);
    const m = Object.keys(S.dex).map(i => ({i:+i, n:S.dex[i]})).sort((a, b) => b.n - a.n).slice(0, 5);
    body = r.length ? `<div class="flow2"><div><div class="sect-h"><div class="eyebrow g">득점 순위</div></div><div class="slst">${r.map((x, k) => `<div><i>${k + 1}</i><b>${esc(P[x.i][0])}</b><small>${esc(P[x.i][1])} · ${x.n}경기</small><span>${x.g}골</span></div>`).join('')}</div></div>
      <div><div class="sect-h"><div class="eyebrow g">가장 많이 뛴 선수</div></div><div class="slst">${m.map((x, k) => `<div><i>${k + 1}</i><b>${esc(P[x.i][0])}</b><small>${esc(P[x.i][1])}</small><span>${x.n}경기</span></div>`).join('')}</div>
      ${S.runs.length ? `<div class="sect-h" style="margin-top:14px"><div class="eyebrow g">연승 도전 기록</div></div><div class="slst">${S.runs.map((x, k) => `<div><i>${k + 1}</i><b>${x.n}연승</b><small>${x.f} · OVR ${x.o}</small><span>${x.at.slice(5).replace('-', '.')}</span></div>`).join('')}</div>` : ''}</div></div>`
      : '<div class="empty"><b>아직 넣은 골이 없습니다</b><div class="muted">경기를 뛰면 우리 선수의 골이 쌓입니다.</div></div>';
  } else {
    const list = ACH.map(a => ({a, v:a.v()})).sort((x, y) => (S.ach[x.a.id] ? 2 : x.v >= x.a.g ? 0 : 1) - (S.ach[y.a.id] ? 2 : y.v >= y.a.g ? 0 : 1) || y.v / y.a.g - x.v / x.a.g);
    body = `<div class="achs">${list.map(({a, v}) => { const ok = v >= a.g, cl = S.ach[a.id];
      return `<button class="achv ${cl ? 'cl' : ok ? 'ok' : ''}" data-act="ach" data-id="${a.id}" ${ok && !cl ? '' : 'disabled'}><b>${a.n}</b><small>${cl ? '완료' : fmt(Math.min(v, a.g)) + ' / ' + fmt(a.g)}</small><i><s style="width:${clamp(v / a.g * 100, 0, 100)}%"></s></i><span>${cl ? '' : '+' + fmt(a.c)}</span></button>`; }).join('')}</div>`;
  }
  return `<h2 class="title">기록실</h2><div class="seg3">${segs.map(s => `<button class="${seg === s[0] ? 'on' : ''}" data-act="club-seg" data-k="${s[0]}">${s[1]}${s[0] === 'ach' && achReady().length ? '<u></u>' : ''}</button>`).join('')}</div>${body}`;
}
function openDexClub(c){
  if(dexFull(c) && !S.dexC[c]){ S.dexC[c] = 1; addCoins(dexPrize(c)); toast(c + ' 완성 · +' + fmt(dexPrize(c)) + '코인'); render(true); return; }
  const ids = CLUBS[c].ids.slice().sort((a, b) => baseOvrOf(b) - baseOvrOf(a));
  sheet(`<div class="between"><div class="sht">${esc(c)}</div><span class="tag ${dexFull(c) ? 'lime' : ''}">${dexGot(c)} / ${ids.length}</span></div>
    <div class="slst pl2">${ids.map(i => `<div class="${S.dex[i] ? '' : 'no'}"><i>${posOf(i)}</i><b>${esc(P[i][0])}</b><small>${S.dex[i] ? S.dex[i] + '경기' + (S.gl[i] ? ' · ' + S.gl[i] + '골' : '') : '아직'}</small><span>${baseOvrOf(i)}</span></div>`).join('')}</div>
    <div class="tiny" style="margin-top:10px">${S.dexC[c] ? '보상을 받았습니다' : '모두 뛰면 +' + fmt(dexPrize(c)) + '코인'}</div>
    <button class="btn dark wide" style="margin-top:12px" data-act="close-sheet">닫기</button>`);
}

/* ---------- 드래프트 도우미 ---------- */
function draftUndo(){
  const d = S.draft; if(!d || !d.prev || !d.picks.length || d.daily) return;
  d.picks.pop(); d.opts = d.prev.opts; d.low = d.prev.low; d.prev = null;
  save(); render();
}
/* 케미를 셈에 넣고 고른다 */
function draftBest(d){
  const role = FORMS[d.f][d.picks.length][0], m = clubTally(d.picks);
  let best = null, bs = -1e9;
  d.opts.forEach(o => {
    const fit = fitOf(o, role) ? 0 : -3, n = m[P[o.i][1]] || 0;
    const s = ovrOf(o) + fit + (o.c || 0) * 1.6 + (n && n < 5 ? n * 1.7 : 0);
    if(s > bs){ bs = s; best = o; }
  });
  return best;
}
function draftAuto(){
  let guard = 0;
  while(S.draft && !S.draft.daily && guard++ < 12){
    const d = S.draft, last = d.picks.length === 10, o = draftBest(d);
    if(last){ choosePick(o); return; }
    d.prev = null; d.picks.push({i:o.i, b:o.b, c:o.c});
    d.opts = sampleOptions(d.f, d.picks.length, d.picks.map(p => p.i));
  }
}

/* ---------- 스쿼드 카드 그림 ---------- */
function squadCard(){
  const run = !S.squad && S.run, sq = run ? S.run.sq : S.squad, f = run ? S.run.f : S.formation;
  if(!sq) return null;
  const t = run ? runTeam(S.run) : teamStats(), W = 1080, H = 1350, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = W; c.height = H;
  const F = (w, s) => { g.font = w + ' ' + s + 'px Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'; };
  g.fillStyle = '#07100c'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#cdf95f'; g.fillRect(0, 0, W, 12);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  F(900, 54); g.fillStyle = '#edf6f0'; g.fillText('DRAFT', 60, 108); const dw = g.measureText('DRAFT').width; g.fillStyle = '#cdf95f'; g.fillText('XI', 60 + dw + 6, 108);
  F(700, 32); g.fillStyle = '#8ba399'; g.fillText(f + (run ? ' · 연승 도전 ' + S.run.n + '연승' : '') + (t.chemi.add ? ' · ' + t.chemi.club + ' ' + t.chemi.n + '명' : ''), 60, 160);
  g.textAlign = 'right'; F(900, 120); g.fillStyle = '#cdf95f'; g.fillText(t.ovr, W - 60, 150);
  const x0 = 60, y0 = 200, w = W - 120, h = 1070;
  g.save(); g.beginPath(); if(g.roundRect) g.roundRect(x0, y0, w, h, 34); else g.rect(x0, y0, w, h); g.clip();
  for(let i = 0; i < 10; i++){ g.fillStyle = i % 2 ? '#14402b' : '#174a32'; g.fillRect(x0, y0 + i * h / 10, w, h / 10 + 1); }
  g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(x0, y0 + h / 2); g.lineTo(x0 + w, y0 + h / 2); g.stroke();
  g.beginPath(); g.arc(W / 2, y0 + h / 2, 120, 0, 7); g.stroke();
  g.strokeRect(W / 2 - 220, y0 - 4, 440, 130); g.strokeRect(W / 2 - 220, y0 + h - 126, 440, 130);
  g.restore();
  t.entries.forEach((e, k) => {
    const s = FORMS[f][k], x = x0 + (.09 + s[1] / 100 * .82) * w, y = y0 + 60 + (s[2] - 12) / 82 * (h - 190), nm = shortNm(P[e.inst.i][0]);
    g.fillStyle = '#07140d'; g.beginPath(); g.arc(x, y, 46, 0, 7); g.fill(); g.strokeStyle = e.fit ? '#cdf95f' : '#ffb43a'; g.lineWidth = 5; g.stroke();
    g.textAlign = 'center'; F(900, 40); g.fillStyle = '#fff'; g.fillText(e.ovr, x, y + 14);
    F(800, 30); const nw = Math.min(210, g.measureText(nm).width) + 26;
    g.fillStyle = 'rgba(4,12,8,.78)'; g.beginPath(); if(g.roundRect) g.roundRect(x - nw / 2, y + 54, nw, 42, 12); else g.rect(x - nw / 2, y + 54, nw, 42); g.fill();
    g.fillStyle = '#edf6f0'; g.fillText(nm, x, y + 86, 210);
  });
  F(700, 26); g.fillStyle = '#5e7469'; g.textAlign = 'center'; g.fillText('tarrypotter.github.io/draftxi', W / 2, H - 34);
  return c;
}
function openCard(){
  const c = squadCard(); if(!c) return;
  U.card = c;
  sheet(`<img class="cardimg" alt="스쿼드 카드" src="${c.toDataURL('image/png')}">
    <div class="row two" style="margin-top:12px"><button class="btn primary" data-act="card-share">공유</button><button class="btn dark" data-act="card-save">그림 저장</button></div>
    <button class="linkbtn" data-act="close-sheet">닫기</button>`);
}
function cardOut(share){
  const c = U.card; if(!c) return;
  c.toBlob(b => {
    if(!b) return;
    const file = new File([b], 'draftxi.png', {type:'image/png'});
    if(share && navigator.canShare && navigator.canShare({files:[file]})){ navigator.share({files:[file]}).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'draftxi.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('그림을 저장했습니다');
  }, 'image/png');
}
function shareTextOut(txt){
  if(navigator.share){ navigator.share({text:txt}).catch(() => {}); return; }
  copyText(txt).then(() => toast('결과를 복사했습니다'), () => toast('복사하지 못했습니다'));
}

/* ---------- 누르기 ---------- */
function sheet(html){ $('#sheet').innerHTML = '<div class="grab"></div>' + html; $('#sheet').scrollTop = 0; $('#sheetHost').classList.add('on'); }
function plusAct(act, el){
  const go = tab => { $('#sheetHost').classList.remove('on'); if(U.match && U.match.timer) clearInterval(U.match.timer); U.match = null; U.tab = tab; render(); };
  switch(act){
    case 'daily-go': dailyStart(); return true;
    case 'daily-play': if(S.squad && S.squadInfo && S.squadInfo.daily) startMatch('daily', dailyOpp(S.squadInfo.daily)); return true;
    case 'daily-share': shareTextOut(dailyShareText()); return true;
    case 'draft-undo': draftUndo(); return true;
    case 'draft-auto': draftAuto(); return true;
    case 'run-start': runStart(); return true;
    case 'run-restart': { const g = runEnd(true); runStart(); toast('+' + fmt(g) + '코인'); return true; }
    case 'run-open': U.runView = 1; go('stadium'); return true;
    case 'run-hide': U.runView = 0; render(); return true;
    case 'run-play': runPlay(); return true;
    case 'run-take': runTake(+el.dataset.k); return true;
    case 'run-bank': if(S.run) openConfirm(S.run.n + '연승에서 멈출까요?', S.run.pot ? '상금 ' + fmt(S.run.pot) + '코인을 받고 11명은 돌아갑니다.' : '11명이 돌아갑니다.', '멈추기', 'run-bank2'); return true;
    case 'run-bank2': { const n = S.run ? S.run.n : 0, g = runEnd(true); go('stadium'); toast(n + '연승 · +' + fmt(g) + '코인'); return true; }
    case 'duo-go': duoStart(); return true;
    case 'duo-pick': duoPick(+el.dataset.k); return true;
    case 'duo-play': duoPlay(); return true;
    case 'duo-again': U.match = null; S.duo = null; duoStart(); return true;
    case 'duo-quit': S.duo = null; save(); go('squad'); return true;
    case 'go-club': case 'menu-club': go('club'); return true;
    case 'club-seg': U.clubSeg = el.dataset.k; render(); return true;
    case 'dex-lg': U.dexLg = el.dataset.l; render(); return true;
    case 'dex-club': openDexClub(el.dataset.c); return true;
    case 'ach': { const a = ACH.find(x => x.id === el.dataset.id); if(a && !S.ach[a.id] && a.v() >= a.g){ S.ach[a.id] = 1; addCoins(a.c); toast(a.n + ' · +' + fmt(a.c) + '코인'); render(true); } return true; }
    case 'share-card': openCard(); return true;
    case 'card-share': cardOut(true); return true;
    case 'card-save': cardOut(false); return true;
    case 'nav-back': navBack(); return true;
  }
  return false;
}

/* ---------- 뒤로 가기: 열린 것부터 하나씩 닫는다 ---------- */
let navHeld = false, navSkip = false;
function navDepth(){
  if($('#sheetHost').classList.contains('on')) return 'sheet';
  if(U.match) return 'match';
  if(U.skip) return 'skip';
  if(U.tab === 'stadium' && U.friendly.open) return 'friendly';
  return U.tab === 'squad' ? '' : 'tab';
}
function navBack(){
  const d = navDepth();
  if(d === 'sheet') $('#sheetHost').classList.remove('on');
  else if(d === 'match'){
    const b = document.querySelector('[data-act="quit-match"],[data-act="quit-duel"],[data-act="quit-result"],[data-act="tour-next"],[data-act="lg-next"],[data-act="duel-goto-grow"]');
    if(b) b.click();
    else if(U.match.over){ U.match = null; render(); }
  }
  else if(d === 'skip'){ U.skip = null; U.tab = 'stadium'; render(); }
  else if(d === 'friendly'){ U.friendly.open = false; render(true); }
  else if(d === 'tab'){ U.tab = 'squad'; render(); }
}
function navSync(){
  const need = !!navDepth();
  if(need && !navHeld){ navHeld = true; history.pushState({dx:1}, ''); }
  else if(!need && navHeld){ navHeld = false; navSkip = true; history.back(); }
}
window.addEventListener('popstate', () => {
  if(navSkip){ navSkip = false; return; }
  if(!navHeld) return;
  navHeld = false; navBack(); setTimeout(navSync, 0);
});
document.addEventListener('click', () => setTimeout(navSync, 30));

/* ---------- 키보드 ---------- */
document.addEventListener('keydown', e => {
  if(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if(e.ctrlKey || e.metaKey || e.altKey) return;
  if(e.key === 'Escape'){ if(navDepth()){ navBack(); setTimeout(navSync, 0); } return; }
  const on = $('#sheetHost').classList.contains('on');
  if(/^[1-5]$/.test(e.key) && !on){ const b = document.querySelectorAll('.pick,.offer')[+e.key - 1]; if(b){ b.click(); e.preventDefault(); } }
  if(e.key === 'z' && !on && S.draft && U.tab === 'squad' && !U.match) draftUndo();
});

/* ---------- 그림 문자 대신 선 아이콘 ---------- */
const ICO = {
  flame:'M12 3c1 3.5 5 5.5 5 10a5 5 0 01-10 0c0-2 1-3.4 2.2-4.6.3 1.6 1 2.3 1.8 2.6C10.6 8.200 10.800 5.500 12 3z',
  ticket:'M4 7h16v3.500a1.500 1.500 0 000 3V17H4v-3.500a1.500 1.500 0 000-3zM14 7v2M14 11v2M14 15v2',
  scale:'M12 4v16M7 20h10M5 7h14M5 7l-2.500 6a2.700 2.700 0 005 0zM19 7l-2.500 6a2.700 2.700 0 005 0z',
  shield:'M12 3l7 3v6c0 4.200-2.900 7.600-7 9-4.100-1.400-7-4.800-7-9V6z',
  swords:'M4 4l11 11M20 4L9 15M13 17l4-4M7 13l4 4M5.500 18.500l2-2M18.500 18.500l-2-2',
  users:'M9 11a3.200 3.200 0 100-6.400A3.200 3.200 0 009 11zM3 19c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500M16 5a3 3 0 010 5.600M17.500 14c2.100.700 3.500 2.500 3.500 5',
  cup:'M8 21h8M12 16v5M7 4h10v5a5 5 0 01-10 0zM17 5h3v2a3 3 0 01-3 3M7 5H4v2a3 3 0 003 3',
  ball:'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 8l3.600 2.600-1.400 4.200H9.800L8.400 10.600zM12 8V3.600M15.600 10.600l4.200-1.400M14.200 14.800l2.600 3.600M9.800 14.800l-2.600 3.600M8.400 10.600L4.200 9.200',
  globe:'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17',
  medal:'M8 3l4 6 4-6M12 21a6 6 0 100-12 6 6 0 000 12zM12 12.500l.900 1.700 1.900.300-1.400 1.300.300 1.900-1.700-.900-1.700.900.300-1.900-1.400-1.300 1.900-.300z',
  glove:'M7 20v-5L5 11.500a1.300 1.300 0 012.200-1.300L8.500 12V5.500a1.300 1.300 0 012.600 0V11 4.500a1.300 1.300 0 012.600 0V11 5.500a1.300 1.300 0 012.600 0V12 8.500a1.200 1.200 0 012.400 0V15l-1.700 5z',
  target:'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 7.500a4.500 4.500 0 100 9 4.500 4.500 0 000-9zM12 12h.010',
  bolt:'M13 3L5 13.500h6L10 21l8-10.500h-6z',
  wave:'M3 8c3-3 6 3 9 0s6 3 9 0M3 16c3-3 6 3 9 0s6 3 9 0',
  wall:'M4 6h16v12H4zM4 10h16M4 14h16M10 6v4M15 10v4M9 14v4',
  crown:'M4 18h16M4 15l-1-8 5 3.500L12 5l4 5.500L21 7l-1 8z',
  clock:'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 7.500V12l3 2',
  redo:'M20 11a8 8 0 10-2.300 6M20 5v6h-6', link:'M10 14a4 4 0 005.700 0l3-3A4 4 0 0013 5.300l-1 1M14 10a4 4 0 00-5.700 0l-3 3A4 4 0 0011 18.700l1-1',
  dice:'M5 5h14v14H5zM9 9h.010M15 15h.010M12 12h.010M15 9h.010M9 15h.010', find:'M11 4.500a6.500 6.500 0 100 13 6.500 6.500 0 000-13zM16 16l4.500 4.500',
  hammer:'M4 20l8-8M10 6l4-3 6 6-3 4z', save:'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6', trash:'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
  list:'M8 6h12M8 12h12M8 18h12M4 6h.010M4 12h.010M4 18h.010', spark:'M12 3l1.800 6.200L20 11l-6.200 1.800L12 19l-1.800-6.200L4 11l6.200-1.800z',
  heart:'M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0112 7.500 4.200 4.200 0 0119.500 10c0 5.400-7.500 10-7.500 10z', broken:'M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0112 7.500 4.200 4.200 0 0119.500 10c0 5.400-7.500 10-7.500 10zM12 7.500l-2 4 3.500 1.500-2 4',
  card:'M7 4h10v16H7zM12 9l2 3-2 3-2-3z', boot:'M4 7l5 1 2 4 7 2.500c1.500.500 2 1.500 2 3.500H4zM8 18v2M12 18v2M16 18v2', star:'M12 4l2.400 5 5.600.700-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z',
  up:'M6 14l6-6 6 6M6 19l6-6 6 6', flag:'M6 21V4M6 5h12l-3 4 3 4H6', rocket:'M12 3c3.500 2 5 5.500 5 9l-2 4H9l-2-4c0-3.500 1.500-7 5-9zM12 9h.010M9 16l-2 4M15 16l2 4',
  fist:'M6 10h12v5a4 4 0 01-4 4h-4a4 4 0 01-4-4zM9 10V7.500a1.500 1.500 0 013 0V10M12 7.500a1.500 1.500 0 013 0V10', next:'M5 6l7 6-7 6zM13 6l7 6-7 6z', pause:'M8 5v14M16 5v14',
  warn:'M12 4l9 16H3zM12 10v4M12 17h.010', cal:'M5 6h14v14H5zM5 10h14M9 4v4M15 4v4', coin:'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v8M9.500 10h5M9.500 14h5', bang:'M12 3l2 5 5-2-2 5 5 1-5 2 2 5-5-2-2 5-2-5-5 2 2-5-5-2 5-1-2-5 5 2z'
};
const EMO = {'🔥':'flame','🎫':'ticket','⚖️':'scale','🛡️':'shield','🛡':'shield','⚔️':'swords','🤝':'users','👥':'users','🏆':'cup','⚽':'ball','🌍':'globe','🏅':'medal','🥇':'medal','🧤':'glove','🎯':'target','⚡':'bolt','🎩':'spark','🌀':'wave','🧱':'wall','👑':'crown','⏳':'clock','🔄':'redo','🔗':'link','🎲':'dice','🔎':'find','🔨':'hammer','💾':'save','🗑':'trash','📋':'list','✨':'spark','❤️':'heart','❤':'heart','🤍':'heart','💔':'broken','🃏':'card','👟':'boot','⭐':'star','★':'star','🐴':'up','🏁':'flag','🚩':'flag','🚀':'rocket','💪':'fist','✊':'fist','🪤':'target','🗿':'up','📡':'wave','💥':'bang','⏩':'next','⏸':'pause','⚠️':'warn','📅':'cal','🪙':'coin'};
const EMO_RE = new RegExp(Object.keys(EMO).sort((a, b) => b.length - a.length).join('|'), 'g');
function icoSwap(root){
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), hit = [];
  if(root.nodeType === 3) hit.push(root); else while(w.nextNode()) hit.push(w.currentNode);
  hit.forEach(n => {
    const p = n.parentElement; if(!p || p.closest('.share,textarea,style,script')) return;
    const t = n.data; EMO_RE.lastIndex = 0; if(!EMO_RE.test(t)) return;
    const f = document.createDocumentFragment(); let at = 0;
    t.replace(EMO_RE, (m, i) => { if(i > at) f.append(t.slice(at, i)); const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'em' + (m === '❤️' || m === '❤' ? ' fill' : '')); s.setAttribute('aria-hidden', 'true'); const d = document.createElementNS('http://www.w3.org/2000/svg', 'path'); d.setAttribute('d', ICO[EMO[m]]); s.append(d); f.append(s); at = i + m.length; return m; });
    if(at < t.length) f.append(t.slice(at));
    n.replaceWith(f);
  });
}
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if(n.isConnected && (n.nodeType === 1 || n.nodeType === 3)) icoSwap(n); }))).observe(document.getElementById('app'), {childList:true, subtree:true});
icoSwap(document.getElementById('app'));

setInterval(() => { const a = S.draft && S.draft.daily, b = S.squadInfo && S.squadInfo.daily; if(a || b){ const k = JSON.stringify([a, b]); dailyExpire(); if(JSON.stringify([S.draft && S.draft.daily, S.squadInfo && S.squadInfo.daily]) !== k && !U.match) render(); } }, 30000);
dailyExpire();
if('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
