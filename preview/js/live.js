/* ==========================================================================
   DRAFT XI · 라이브 경기 — 2D 피치 중계, 결정적 순간(직접 슛·선방), 효과음, 속도
   index.html 의 matchTick / renderMatchScreen 위에 얹는다. 저장 키는 S.live 하나.
   ========================================================================== */
const LIVE_TICK = 800, LIVE_SCENE = 640;
const LIVE_REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

/* ---------- 설정·기록 ---------- */
function liveSet(){
  if(!S.live || typeof S.live !== 'object') S.live = {};
  const L = S.live;
  if(L.spd !== 2) L.spd = 1;
  if(typeof L.hand !== 'boolean') L.hand = true;
  if(typeof L.snd !== 'boolean') L.snd = true;
  ['goals','shots','saves','faced','best'].forEach(k => { L[k] = Math.max(0, Math.round(+L[k] || 0)); });
  return L;
}
const liveTick = () => LIVE_TICK / liveSet().spd;
function liveClock(M){
  if(!M || M.over) return;
  if(M.timer) clearInterval(M.timer);
  M.timer = setInterval(matchTick, liveTick());
}

/* ---------- 소리: 파일 없이 바로 만든다 ---------- */
const LSnd = {
  ac:null, crowd:null, cg:null,
  on(){ return liveSet().snd; },
  init(){
    if(!this.on()) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    if(!this.ac){ try{ this.ac = new AC(); }catch(e){ return null; } }
    if(this.ac.state === 'suspended' && this.ac.resume) this.ac.resume();
    return this.ac;
  },
  noise(sec){
    const a = this.ac, b = a.createBuffer(1, Math.max(1, Math.floor(a.sampleRate * sec)), a.sampleRate), d = b.getChannelData(0);
    let l = 0;
    for(let i = 0; i < d.length; i++){ const w = Math.random() * 2 - 1; l = l * 0.86 + w * 0.14; d[i] = l * 3; }
    return b;
  },
  start(){
    if(!this.init() || this.crowd) return;
    const a = this.ac, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = this.noise(3); s.loop = true; f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 0.5; g.gain.value = 0.0001;
    s.connect(f); f.connect(g); g.connect(a.destination); s.start();
    g.gain.linearRampToValueAtTime(0.035, a.currentTime + 1.2);
    this.crowd = s; this.cg = g;
  },
  stop(){
    if(!this.crowd) return;
    const s = this.crowd, g = this.cg, a = this.ac;
    this.crowd = this.cg = null;
    try{ g.gain.cancelScheduledValues(a.currentTime); g.gain.setTargetAtTime(0.0001, a.currentTime, 0.35); s.stop(a.currentTime + 1.6); }catch(e){}
  },
  swell(v, t){
    if(!this.cg) return;
    const a = this.ac, g = this.cg.gain;
    g.cancelScheduledValues(a.currentTime);
    g.setTargetAtTime(v, a.currentTime, 0.08);
    g.setTargetAtTime(0.035, a.currentTime + (t || 1), 0.6);
  },
  tone(f, t0, dur, vol, type, f2){
    const a = this.ac, o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if(f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
  },
  play(k){
    if(!this.init()) return;
    if(k === 'whistle' || k === 'whistle3'){
      const n = k === 'whistle3' ? 3 : 1;
      for(let i = 0; i < n; i++){
        const d = i === n - 1 && n > 1 ? 0.55 : 0.2;
        this.tone(2350, i * 0.3, d, 0.05, 'square'); this.tone(2420, i * 0.3, d, 0.05, 'sine');
      }
    }
    else if(k === 'kick') this.tone(170, 0, 0.13, 0.32, 'sine', 55);
    else if(k === 'save'){ this.tone(120, 0, 0.18, 0.34, 'triangle', 48); this.swell(0.11, 0.6); }
    else if(k === 'post'){ this.tone(980, 0, 0.5, 0.12, 'triangle', 900); this.swell(0.1, 0.5); }
    else if(k === 'miss') this.swell(0.08, 0.5);
    else if(k === 'goal'){ this.swell(0.32, 2.2); [523, 659, 784, 1046].forEach((f, i) => this.tone(f, i * 0.09, 0.32, 0.06, 'triangle')); }
    else if(k === 'concede'){ this.swell(0.14, 1.1); this.tone(233, 0, 0.35, 0.07, 'triangle', 175); }
    else if(k === 'chance'){ this.swell(0.13, 1.4); this.tone(660, 0, 0.1, 0.05, 'triangle'); this.tone(880, 0.1, 0.16, 0.05, 'triangle'); }
  }
};
const liveBuzz = ms => { try{ if(navigator.vibrate) navigator.vibrate(ms); }catch(e){} };

/* ---------- 피치 상태 ---------- */
const LV = {M:null, raf:0, last:0, t:0, men:[], ball:{x:.5, y:.5, z:0}, fly:null, hold:null, side:'me', wait:0, shoot:null,
  flash:null, conf:[], shake:0, scene:null, mo:null, bg:null};
const lerp = (a, b, t) => a + (b - a) * t;
const easeO = t => 1 - Math.pow(1 - t, 3);

function liveMen(M){
  const mk = (slots, side) => slots.map(s => {
    let x = 0.035 + (92 - s[2]) / 77 * 0.63, y = 0.08 + s[1] / 100 * 0.84;
    if(side === 'op'){ x = 1 - x; y = 1 - y; }
    return {side, role:s[0], bx:x, by:y, x, y, p:Math.random() * 6.28, sp:0.75 + Math.random() * 0.5};
  });
  const mine = FORMS[M.f] || FORMS['4-3-3'], keys = Object.keys(FORMS);
  const opF = FORMS[M.opp && M.opp.f] || FORMS[keys[(String(M.opp && M.opp.club || '').length) % keys.length]] || FORMS['4-3-3'];
  return mk(mine, 'me').concat(mk(opF, 'op'));
}
function liveStart(M){
  cancelAnimationFrame(LV.raf);
  Object.assign(LV, {M, last:0, t:0, men:liveMen(M), ball:{x:.5, y:.5, z:0}, fly:null, hold:null, side:'me', wait:.5, shoot:null,
    flash:null, conf:[], shake:0, scene:null, mo:null, bg:null});
  M.plan = livePlan();
  M.hand = M.hand || {g:0, s:0, sv:0, f:0};
  LSnd.start(); LSnd.play('whistle');
  LV.raf = requestAnimationFrame(liveFrame);
}
/* 한 경기에 공격 2번, 수비 2번. 시간대를 나눠 뽑아 몰리지 않게 한다 */
function livePlan(){
  const slots = [pick([10,15,20]), pick([25,30,35]), pick([55,60,65]), pick([70,75,80])];
  const kinds = Math.random() < .5 ? ['atk','def','def','atk'] : ['def','atk','atk','def'];
  const out = {};
  slots.forEach((m, i) => { out[m] = kinds[i]; });
  return out;
}

/* ---------- 경기 시간 흐름 ---------- */
function liveSimTick(M){
  const kind = M.plan && M.plan[M.min];
  if(kind && liveSet().hand && document.getElementById('lvCv')){ delete M.plan[M.min]; liveMoment(M, kind); return; }
  const n = M.ev.length ? M.ev[0] : null;
  simulateMinute(M);
  const ev = M.ev[0];
  if(!ev || ev === n) return;
  liveScene(M, ev);
}
/* 슛 장면은 공이 도착한 뒤에 점수와 문자가 바뀐다 */
function liveScene(M, ev){
  if(LV.M !== M || !document.getElementById('lvCv')) return;
  const kind = ev.type;
  if(kind !== 'goal' && kind !== 'shot' && kind !== 'corner'){ LV.side = ev.side || LV.side; return; }
  const me = ev.side === 'me', gx = me ? 1 : 0;
  const pool = LV.men.filter(m => m.side === ev.side && m.role !== 'GK').sort((a, b) => Math.abs(a.x - gx) - Math.abs(b.x - gx)).slice(0, 4);
  const who = pick(pool);
  const d = LIVE_SCENE / liveSet().spd / 1000;
  if(kind === 'corner'){ LV.side = ev.side; liveFly(me ? .985 : .015, Math.random() < .5 ? .03 : .97, d * .6, .3); return; }
  who.tx = me ? .8 + Math.random() * .08 : .2 - Math.random() * .08; who.ty = .32 + Math.random() * .36; who.tt = d * 1.6;
  LV.side = ev.side;
  liveFly(who.tx, who.ty, d * .42, .05);
  const inGoal = kind === 'goal' || /골키퍼|막힙/.test(ev.text);
  const ty = inGoal ? .455 + Math.random() * .09 : pick([.36, .64]);
  LV.shoot = {at:LV.t + d * .46, x:kind === 'goal' ? gx + (me ? .012 : -.012) : inGoal ? gx + (me ? -.03 : .03) : gx + (me ? .015 : -.015), y:ty, d:d * .4, hot:kind === 'goal'};
  if(kind !== 'goal') { LV.after = {at:LV.t + d * .9, k:inGoal ? 'save' : 'miss'}; return; }
  /* 득점: 화면 표시만 늦춘다 (기록은 이미 반영) */
  M.ev.shift();
  const host = document.getElementById('tkHost');
  if(host && host.firstChild) host.firstChild.remove();
  M.late = ev;
  M.show = {me:M.me - (me ? 1 : 0), op:M.op - (me ? 0 : 1)};
  LV.scene = setTimeout(() => { if(U.match === M) liveFlush(M); }, d * 900);
}
function liveFlush(M){
  if(LV.scene){ clearTimeout(LV.scene); LV.scene = null; }
  if(!M || !M.late) return;
  const ev = M.late; M.late = null; M.show = null;
  if(U.match === M) pushEvent(ev); else M.ev.unshift(ev);
  if(!M.over){ paintMatch(); liveGoalFx(ev.side === 'me', (M.goals && M.goals.length) ? M.goals[M.goals.length - 1].name : ''); }
}
function liveGoalFx(mine, name){
  LV.flash = {t:0, mine, name};
  LV.shake = LIVE_REDUCE ? 0 : 1;
  LV.hold = null; LV.wait = 1.1;
  if(mine && !LIVE_REDUCE){
    const cols = ['#cdf95f','#ffb43a','#7fe3ff','#ffffff','#ff8f7a'];
    for(let i = 0; i < 46; i++) LV.conf.push({x:.5 + (Math.random() - .5) * .3, y:.42, vx:(Math.random() - .5) * 1.3, vy:-.5 - Math.random() * .9, r:Math.random() * 6, c:cols[i % 5], l:1.3 + Math.random() * .6});
  }
  const sc = document.getElementById(mine ? 'mMe' : 'mOp');
  if(sc){ sc.classList.remove('scpop'); void sc.offsetWidth; sc.classList.add('scpop'); }
  LSnd.play(mine ? 'goal' : 'concede'); if(mine) liveBuzz(40);
}
function liveFly(x, y, d, z){ LV.fly = {x0:LV.ball.x, y0:LV.ball.y, x, y, d:Math.max(.05, d), t:0, z:z || 0}; LV.hold = null; }

/* ---------- 결정적 순간 ---------- */
function liveMoment(M, kind){
  clearInterval(M.timer); M.timer = null;
  /* 둘이서: 2P의 찬스는 2P가 직접 찬다 */
  const p2 = M.mode === 'duo' && kind === 'def';
  const me = kind === 'atk';
  if(p2) kind = 'atk';
  const myC = (M.t.cond || 0) * 2.2, opC = (M.opp.cond || 0) * 2.2;
  const diff = clamp(me ? (M.t.att + myC) - (M.opp.def + opC) : (M.t.def + myC) - (M.opp.att + opC), -14, 14);
  const name = attackerName(M, me ? 'me' : 'op');
  LV.conf = []; LV.flash = null;
  LV.mo = {M, kind, p2, diff:p2 ? -diff : diff, name, t:0, st:kind === 'atk' ? 'aim' : 'wait', k:0, kx:0, dir:Math.random() < .5 ? -1 : 1, ph:Math.random() * 6.28,
    go:.9 + Math.random() * .9, fly:clamp(.74 + diff * .013, .56, .92), tap:null, res:null, spot:null,
    from:(Math.random() - .5) * .5};
  if(kind === 'def'){
    const r = Math.random();
    LV.mo.spot = {x:(Math.random() < .5 ? -1 : 1) * (.25 + r * .62), y:.2 + Math.random() * .62};
  }
  liveBar();
  LSnd.play('chance'); liveBuzz(25);
}
/* 골대 좌표: x -1(왼쪽 기둥)~1, y 0(땅)~1(크로스바) */
function liveShoot(x, y){
  const mo = LV.mo; if(!mo || mo.kind !== 'atk' || mo.st !== 'aim' || mo.t < .25) return;
  const acc = ringOf(mo);                 /* 0 정확 ~ 1 빗나감 */
  const sp = (.05 + acc * .52) * clamp(1 - mo.diff * .02, .75, 1.3);
  const a = Math.random() * 6.28, q = Math.sqrt(Math.random());
  mo.acc = acc;
  mo.spot = {x:x + Math.cos(a) * q * sp, y:Math.max(.03, y + Math.sin(a) * q * sp * .8)};
  mo.st = 'fly'; mo.k = 0; mo.fly = .46;
  /* 키퍼: 읽으면 공 쪽으로, 못 읽으면 가던 쪽으로 */
  const read = clamp(.7 - mo.diff * .02, .42, .92), reach = clamp(.74 - mo.diff * .012, .58, .92);
  const right = Math.random() < read, s = mo.spot;
  mo.k0 = mo.kx;
  mo.k1 = right ? clamp(s.x, mo.kx - reach, mo.kx + reach) : clamp(mo.kx + (Math.random() < .5 ? -1 : 1) * reach * .8, -1, 1);
  mo.ky = right ? clamp(s.y, .12, .86) : .2 + Math.random() * .5;
  const inX = Math.abs(s.x), wood = (inX > .97 && inX < 1.05 && s.y < 1.03) || (s.y > .97 && s.y < 1.05 && inX < 1.03);
  mo.res = wood ? 'post' : (inX >= 1.05 || s.y >= 1.05) ? 'miss' : Math.hypot(s.x - mo.k1, (s.y - mo.ky) * .6) < .29 ? 'save' : 'goal';
  LSnd.play('kick'); liveBuzz(15);
}
function ringOf(mo){ return .5 - .5 * Math.cos(mo.t * 4.6 + mo.ph); }
function liveDive(x, y){
  const mo = LV.mo; if(!mo || mo.kind !== 'def' || mo.tap || (mo.st !== 'fly' && mo.st !== 'wait')) return;
  if(mo.st === 'wait' && mo.t < .35) return;
  mo.tap = {x:clamp(x, -1.05, 1.05), y:clamp(y, .05, .98), at:mo.st === 'fly' ? mo.k : 0};
  liveBuzz(12);
}
/* mo.st: aim → fly → done / wait → fly → done */
function liveMoStep(dt){
  const mo = LV.mo; if(!mo) return;
  mo.t += dt;
  if(mo.kind === 'atk' && mo.st === 'aim'){
    const v = .75 + clamp(-mo.diff, 0, 14) * .03;
    mo.kx += mo.dir * v * dt; if(Math.abs(mo.kx) > .5){ mo.kx = clamp(mo.kx, -.5, .5); mo.dir *= -1; }
    if(mo.t > 7){ mo.t = Math.max(mo.t, .3); liveShoot((Math.random() - .5) * 1.5, .2 + Math.random() * .6); }
  }
  else if(mo.kind === 'def' && mo.st === 'wait'){
    if(mo.t > mo.go){ mo.st = 'fly'; mo.k = 0; LSnd.play('kick'); }
  }
  else if(mo.st === 'fly'){
    mo.k = Math.min(1, mo.k + dt / mo.fly);
    if(mo.k >= 1){
      if(mo.kind === 'def'){
        const s = mo.spot, t = mo.tap, reach = clamp(.31 + mo.diff * .008, .22, .42);
        if(!t && Math.random() < .3){ mo.tap = {x:s.x, y:s.y}; mo.dv = .6; mo.res = 'save'; }   /* 손을 안 대도 가끔은 막는다 */
        else mo.res = t && Math.hypot(s.x - t.x, (s.y - t.y) * .6) < reach ? 'save' : 'goal';
      }
      mo.st = 'done'; mo.k = 0;
      LSnd.play(mo.res === 'goal' ? (mo.kind === 'atk' ? 'goal' : 'concede') : mo.res);
      if(mo.res === 'goal' && mo.kind === 'atk'){ LV.shake = LIVE_REDUCE ? 0 : 1; liveBuzz(50); }
      if(mo.res === 'save' && mo.kind === 'def') liveBuzz(50);
    }
  }
  else if(mo.st === 'done'){
    mo.k += dt;
    if(mo.k > 1.15) liveMoEnd();
  }
}
function liveMoEnd(silent){
  const mo = LV.mo; if(!mo) return;
  LV.mo = null;
  const M = mo.M; if(U.match !== M || M.over) return;
  const mine = mo.kind === 'atk' && !mo.p2, duo = M.mode === 'duo', p = mo.name, mm = M.min + "'", L = liveSet(), H = M.hand;
  const mate = mateName(M, mine ? 'me' : 'op', p);
  M.poss = clamp(M.poss + (mine ? 2 : -2), 20, 80);
  if(mine){ M.shotsMe++; H.s++; if(!duo) L.shots++; } else { M.shotsOp++; H.f++; if(!duo) L.faced++; }
  if(mo.res === 'goal'){
    if(mine){ M.me++; H.g++; if(!duo){ questAdd('hgoal', 1); L.goals++; L.best = Math.max(L.best, H.g); } } else M.op++;
    (M.goals = M.goals || []).push({mm, min:M.min, side:mine ? 'me' : 'op', name:p, hand:mine});
    const low = mo.spot.y < .34, wide = Math.abs(mo.spot.x) > .62;
    const how = wide ? (low ? '구석으로 깔아 찹니다' : '골문 상단 구석에 꽂습니다') : low ? '낮게 깔아 골문을 엽니다' : '과감하게 한가운데로 찔러 넣습니다';
    pushEvent({type:'goal', side:mine ? 'me' : 'op', mm, cls:'goal', score:scoreText(M),
      text:(mate ? mate + '의 패스, ' : '') + p + ', ' + how + (mine ? '!' : '. 실점합니다.')});
    if(!silent) liveGoalFx(mine, p), LV.shake = 0;
  } else {
    if(!mine && !duo && mo.res === 'save'){ H.sv++; L.saves++; questAdd('hsave', 1); }
    pushEvent({type:'shot', side:mine ? 'me' : 'op', mm, cls:!mine && mo.res === 'save' ? 'big' : '', text:
      mo.res === 'save' ? (mine ? p + '의 결정적인 슛, 골키퍼가 막아 냅니다.' : p + '의 결정적인 슛을 골키퍼가 몸을 던져 막아 냅니다!')
      : mo.res === 'post' ? p + '의 슛이 골대를 때립니다!' : p + '의 슛, 골문을 벗어납니다.'});
  }
  save();
  liveBar();
  if(!silent){ LV.ball = {x:.5, y:.5, z:0}; LV.fly = null; LV.hold = null; LV.wait = .6; liveClock(M); paintMatch(); }
}
/* 바로 결과·나가기 전에 진행 중이던 장면을 정리 */
function liveSettle(M){
  liveFlush(M);
  const mo = LV.mo;
  if(!mo || mo.M !== M) return;
  if(!mo.res){
    const p = mo.kind === 'atk' ? clamp(.44 + mo.diff * .012, .28, .6) : clamp(.46 - mo.diff * .012, .28, .62);
    mo.res = Math.random() < p ? 'goal' : 'save';
    mo.spot = mo.spot || {x:.7, y:.3};
  }
  liveMoEnd(true);
}

/* ---------- 그리기 ---------- */
function liveFrame(ts){
  const M = LV.M;
  if(!M || U.match !== M || M.over){ LV.raf = 0; LSnd.stop(); return; }
  LV.raf = requestAnimationFrame(liveFrame);
  const dt = LV.last ? Math.min(.05, (ts - LV.last) / 1000) : .016;
  LV.last = ts;
  const cv = document.getElementById('lvCv');
  if(LV.mo && cv) liveMoStep(dt);
  if(!cv) return;
  const w = cv.clientWidth, h = cv.clientHeight; if(!w || !h) return;
  const dpr = Math.min(2.5, window.devicePixelRatio || 1), W = Math.round(w * dpr), H = Math.round(h * dpr);
  if(cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; LV.bg = null; }
  const g = cv.getContext('2d'); if(!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if(LV.shake > 0){ LV.shake = Math.max(0, LV.shake - dt * 2.4); g.translate(Math.sin(LV.shake * 40) * LV.shake * 4, Math.cos(LV.shake * 33) * LV.shake * 3); }
  if(LV.mo){ drawGoal(g, w, h, dt); drawConf(g, w, h, dt); return; }
  livePitchStep(M, dt * (M.half ? .35 : liveSet().spd === 2 ? 1.5 : 1));
  drawPitch(g, w, h, dt);
  drawConf(g, w, h, dt);
}
function livePitchStep(M, dt){
  LV.t += dt;
  const b = LV.ball;
  if(LV.shoot && LV.t >= LV.shoot.at){ const s = LV.shoot; LV.shoot = null; liveFly(s.x, s.y, s.d, .12); LSnd.play('kick'); LV.wait = .8; }
  if(LV.after && LV.t >= LV.after.at){ LSnd.play(LV.after.k); LV.after = null; }
  if(LV.fly){
    const f = LV.fly; f.t += dt / f.d;
    const t = Math.min(1, f.t);
    b.x = lerp(f.x0, f.x, t); b.y = lerp(f.y0, f.y, t); b.z = Math.sin(t * Math.PI) * f.z;
    if(f.t >= 1){ LV.fly = null; b.z = 0; if(f.to){ LV.hold = f.to; LV.side = f.to.side; LV.wait = .22 + Math.random() * .45; } }
  } else if(!LV.shoot && !M.half && (LV.wait -= dt) <= 0) livePass(M);
  const home = LV.side === 'me' ? 1 : -1, push = (b.x - .5) * .34;
  LV.men.forEach(m => {
    let tx = m.bx + push + home * .035, ty = m.by + (b.y - .5) * .16;
    if(M.half){ tx = m.bx; ty = m.by; }
    if(m.role === 'GK'){ tx = m.bx; ty = .5 + (b.y - .5) * .22; }
    tx += Math.sin(LV.t * m.sp + m.p) * .012; ty += Math.cos(LV.t * m.sp * 1.1 + m.p) * .02;
    if(m.role !== 'GK' && m.side !== LV.side && !M.half){            /* 가까운 수비가 붙는다 */
      const d = Math.hypot(b.x - m.x, b.y - m.y);
      if(d < .2){ tx = lerp(tx, b.x + (m.side === 'me' ? -.03 : .03), .55); ty = lerp(ty, b.y, .55); }
    }
    if(LV.hold === m && !M.half) tx += home * .05;
    if(m.tt > 0){ m.tt -= dt; tx = m.tx; ty = m.ty; }
    const k = Math.min(1, dt * (m.tt > 0 ? 7 : 2.6));
    m.x = clamp(lerp(m.x, tx, k), .015, .985); m.y = clamp(lerp(m.y, ty, k), .04, .96);
  });
  if(LV.hold && !LV.fly){ b.x = lerp(b.x, LV.hold.x + home * .014, .5); b.y = lerp(b.y, LV.hold.y + .012, .5); }
}
function livePass(M){
  const b = LV.ball;
  if(Math.random() > (LV.side === 'me' ? M.poss : 100 - M.poss) / 100 * .35 + .68) LV.side = LV.side === 'me' ? 'op' : 'me';
  const dir = LV.side === 'me' ? 1 : -1;
  const c = LV.men.filter(m => m.side === LV.side && m !== LV.hold && m.role !== 'GK')
    .map(m => ({m, s:Math.hypot(m.x - b.x, (m.y - b.y) * .7) - (m.x - b.x) * dir * .45 + Math.random() * .22})).sort((x, y) => x.s - y.s);
  if(!c.length) return;
  const to = c[0].m, d = Math.hypot(to.x - b.x, to.y - b.y);
  liveFly(to.x, to.y, .16 + d * .9, d > .32 ? .1 : .02);
  LV.fly.to = to;
}
function pitchBg(w, h){
  const c = document.createElement('canvas'), d = Math.min(2.5, window.devicePixelRatio || 1);
  c.width = Math.round(w * d); c.height = Math.round(h * d);
  const g = c.getContext('2d'); g.scale(d, d);
  for(let i = 0; i < 12; i++){ g.fillStyle = i % 2 ? '#1b5336' : '#1f5c3c'; g.fillRect(i * w / 12, 0, w / 12 + 1, h); }
  const v = g.createRadialGradient(w / 2, h / 2, h * .3, w / 2, h / 2, w * .62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.34)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 1.2;
  const mx = 9, my = 8, pw = w - mx * 2, ph = h - my * 2;
  g.strokeRect(mx, my, pw, ph);
  g.beginPath(); g.moveTo(w / 2, my); g.lineTo(w / 2, h - my); g.stroke();
  g.beginPath(); g.arc(w / 2, h / 2, ph * .15, 0, 7); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(w / 2, h / 2, 1.8, 0, 7); g.fill();
  [0, 1].forEach(s => {
    const X = a => s ? w - mx - a : mx + a, box = (a, b) => g.strokeRect(s ? w - mx - a : mx, h / 2 - b / 2, a, b);
    box(pw * .15, ph * .58); box(pw * .055, ph * .27);
    g.beginPath(); g.arc(X(pw * .105), h / 2, 1.4, 0, 7); g.fill();
    g.save(); g.beginPath(); g.rect(s ? 0 : X(pw * .15), 0, s ? X(pw * .15) : w, h); g.clip();
    g.beginPath(); g.arc(X(pw * .105), h / 2, ph * .14, 0, 7); g.stroke(); g.restore();
    g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(s ? w - mx : 2, h / 2 - ph * .07, mx - 2, ph * .14);
    g.strokeRect(s ? w - mx : 2, h / 2 - ph * .07, mx - 2, ph * .14); g.fillStyle = 'rgba(255,255,255,.5)';
  });
  return c;
}
const LV_ME = '#cdf95f', LV_OP = '#ff8a73';
function drawPitch(g, w, h, dt){
  if(!LV.bg) LV.bg = pitchBg(w, h);
  g.drawImage(LV.bg, 0, 0, w, h);
  const X = x => 9 + x * (w - 18), Y = y => 8 + y * (h - 16), r = Math.max(4.6, w * .0145);
  LV.men.forEach(m => {
    const x = X(m.x), y = Y(m.y);
    g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x + 1, y + r * .75, r * .95, r * .45, 0, 0, 7); g.fill();
    g.fillStyle = m.role === 'GK' ? (m.side === 'me' ? '#7fe3ff' : '#ffd166') : m.side === 'me' ? LV_ME : LV_OP;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.strokeStyle = 'rgba(6,16,11,.75)'; g.lineWidth = 1.3; g.stroke();
    if(LV.hold === m){ g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, r + 3, 0, 7); g.stroke(); }
  });
  const b = LV.ball, bx = X(b.x), by = Y(b.y);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(bx + 1, by + 2.5, 3, 1.6, 0, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(bx, by - b.z * h * .5, 3.1 + b.z * 5, 0, 7); g.fill();
  if(LV.flash){
    const f = LV.flash; f.t += dt;
    const a = f.t < .12 ? f.t / .12 : f.t > 1.15 ? Math.max(0, 1 - (f.t - 1.15) / .3) : 1, k = 1 + .5 * Math.max(0, 1 - f.t / .18);
    g.globalAlpha = a; g.fillStyle = 'rgba(5,14,9,.62)'; g.fillRect(0, h * .3, w, h * .4);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = f.mine ? LV_ME : LV_OP;
    g.font = '900 ' + Math.round(h * .17 * k) + 'px sans-serif'; g.fillText(f.mine ? '골!' : '실점', w / 2, h * .445);
    if(f.name){ g.fillStyle = '#fff'; g.font = '800 ' + Math.round(h * .068) + 'px sans-serif'; g.fillText(f.name, w / 2, h * .61); }
    g.globalAlpha = 1; if(f.t > 1.45) LV.flash = null;
  }
}
function drawConf(g, w, h, dt){
  if(!LV.conf.length) return;
  LV.conf = LV.conf.filter(c => (c.l -= dt) > 0);
  LV.conf.forEach(c => { c.vy += 1.9 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.r += dt * 7;
    g.save(); g.globalAlpha = Math.min(1, c.l * 2); g.translate(c.x * w, c.y * h); g.rotate(c.r); g.fillStyle = c.c; g.fillRect(-3, -1.8, 6, 3.6); g.restore(); });
}
/* 골대 정면 화면의 좌표 변환 */
function goalBox(w, h){ const gw = Math.min(w * .8, h * 1.75), gh = Math.min(h * .52, gw * .36); return {x:w / 2, y:h * .70, hw:gw / 2, gh}; }
function goalPt(b, p){ return [b.x + p.x * b.hw, b.y - p.y * b.gh]; }
function drawGoal(g, w, h, dt){
  const mo = LV.mo, b = goalBox(w, h), mine = mo.kind === 'atk';
  /* 관중석 */
  g.fillStyle = '#0c1a13'; g.fillRect(-6, -6, w + 12, h + 12);
  for(let i = 0; i < 90; i++){ const x = (i * 97) % 101 / 101 * w, y = (i * 53) % 47 / 47 * h * .34; g.fillStyle = i % 3 ? 'rgba(180,220,195,.10)' : 'rgba(205,249,95,.13)'; g.beginPath(); g.arc(x, y + (mo.st === 'done' ? Math.sin(mo.t * 16 + i) * 2 : 0), 2, 0, 7); g.fill(); }
  g.fillStyle = '#143a26'; g.fillRect(-6, h * .36, w + 12, 5);
  const gr = g.createLinearGradient(0, b.y - 8, 0, h); gr.addColorStop(0, '#1d5839'); gr.addColorStop(1, '#267049');
  g.fillStyle = gr; g.fillRect(-6, b.y - 6, w + 12, h - b.y + 14);
  g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, b.y); g.lineTo(w, b.y); g.stroke();
  g.beginPath(); g.moveTo(w * .5 - b.hw * 1.12, b.y); g.lineTo(w * .5 - b.hw * 1.3, b.y + (h - b.y) * .5); g.lineTo(w * .5 + b.hw * 1.3, b.y + (h - b.y) * .5); g.lineTo(w * .5 + b.hw * 1.12, b.y); g.stroke();
  /* 그물 */
  const L = b.x - b.hw, R = b.x + b.hw, T = b.y - b.gh, hit = mo.st === 'done' && mo.res === 'goal' ? Math.max(0, 1 - mo.k * 1.6) : 0, sp = mo.spot ? goalPt(b, mo.spot) : [0, 0];
  g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(L, T, b.hw * 2, b.gh);
  g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = .8;
  const bend = (x, y) => { if(!hit) return [x, y]; const dx = x - sp[0], dy = y - sp[1], k = Math.exp(-(dx * dx + dy * dy) / 900) * hit * 9; return [x + dx * .02 * k, y + dy * .02 * k + k * .7]; };
  for(let i = 0; i <= 16; i++){ g.beginPath(); for(let j = 0; j <= 6; j++){ const q = bend(L + i / 16 * b.hw * 2, T + j / 6 * b.gh); j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.stroke(); }
  for(let j = 0; j <= 6; j++){ g.beginPath(); for(let i = 0; i <= 16; i++){ const q = bend(L + i / 16 * b.hw * 2, T + j / 6 * b.gh); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.stroke(); }
  g.strokeStyle = '#f4fbf6'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(L, b.y); g.lineTo(L, T); g.lineTo(R, T); g.lineTo(R, b.y); g.stroke();
  /* 키퍼 */
  let kx = mo.kx, ky = .34, lean = 0;
  if(mine && mo.st !== 'aim'){ const t = mo.st === 'done' ? 1 : easeO(mo.k); kx = lerp(mo.k0, mo.k1, t); ky = lerp(.34, mo.ky, t); lean = clamp((mo.k1 - mo.k0) * 1.9, -1.35, 1.35) * t; }
  if(!mine){ kx = Math.sin(mo.t * 2.2) * .06;
    if(mo.tap){ mo.dv = Math.min(1, (mo.dv || 0) + dt * 5.2); const t = easeO(mo.dv); kx = lerp(kx, mo.tap.x, t); ky = lerp(.34, mo.tap.y, t); lean = clamp(mo.tap.x * 1.9, -1.35, 1.35) * t; } }
  drawKeeper(g, b, kx, ky, lean, mine ? '#ffd166' : '#7fe3ff');
  /* 공 */
  const s0 = mine ? [w / 2, h * .925] : [w * (.5 + mo.from * .5), h * .93];
  let ball = s0, br = Math.max(7, h * .042);
  if(mo.st === 'fly' || mo.st === 'done'){
    const t = mo.st === 'done' ? 1 : mo.k, e = mine ? easeO(t) : t;
    ball = [lerp(s0[0], sp[0], e), lerp(s0[1], sp[1], e) - Math.sin(e * Math.PI) * h * .05];
    br *= lerp(1, .62, e);
    if(mo.st === 'done'){
      if(mo.res === 'goal') ball = [sp[0], Math.min(b.y - br, sp[1] + mo.k * mo.k * h * .9)];
      else if(mo.res === 'miss') ball = [sp[0] + mo.spot.x * mo.k * 30, sp[1] - mo.k * 26];
      else ball = [sp[0] + (mo.spot.x > 0 ? 1 : -1) * mo.k * w * .3, Math.min(b.y + h * .12, sp[1] - mo.k * h * .2 + mo.k * mo.k * h * .8)];
    }
  }
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(ball[0], Math.max(b.y + 4, Math.min(h - 3, lerp(s0[1], b.y, mo.st === 'fly' ? mo.k : mo.st === 'done' ? 1 : 0) + br)), br * .9, br * .3, 0, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(ball[0], ball[1], br, 0, 7); g.fill(); g.strokeStyle = '#17261e'; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#1b2a22'; g.beginPath(); g.arc(ball[0] + Math.sin(mo.t * 9) * br * .25, ball[1], br * .3, 0, 7); g.fill();
  /* 조준 원 */
  if(mine && mo.st === 'aim'){
    const a = ringOf(mo), rr = br + 4 + a * h * .13;
    g.strokeStyle = a < .22 ? '#cdf95f' : a < .6 ? '#ffb43a' : '#ff6b5a'; g.lineWidth = a < .22 ? 4 : 2.6;
    g.beginPath(); g.arc(s0[0], s0[1] - 0, rr, 0, 7); g.stroke();
  }
  /* 글 */
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const cap = (t, y, sz, c) => { g.font = '900 ' + Math.round(sz) + 'px sans-serif'; g.lineWidth = 4; g.strokeStyle = 'rgba(4,12,8,.8)'; g.strokeText(t, w / 2, y); g.fillStyle = c; g.fillText(t, w / 2, y); };
  if(mo.st === 'done'){
    const t = mo.res === 'goal' ? (mine ? '골!' : '실점') : mo.res === 'save' ? (mine ? '막혔습니다' : '선방!') : mo.res === 'post' ? '골대!' : '빗나갔습니다';
    const good = mine ? mo.res === 'goal' : mo.res === 'save';
    cap(t, h * .115, h * .13 * (1 + .4 * Math.max(0, 1 - mo.k * 6)), good ? LV_ME : LV_OP);
    if(good && !mo.cf){ mo.cf = 1; if(!LIVE_REDUCE) for(let i = 0; i < 34; i++) LV.conf.push({x:.5 + (Math.random() - .5) * .5, y:.3, vx:(Math.random() - .5), vy:-.4 - Math.random() * .7, r:i, c:['#cdf95f','#ffb43a','#7fe3ff','#fff'][i % 4], l:1.2}); }
  } else {
    cap((mo.M.mode === 'duo' ? (mo.p2 ? '2P 찬스! ' : '1P 찬스! ') : mine ? '찬스! ' : '위기! ') + mo.name, h * .085, h * .078, mine && !mo.p2 ? LV_ME : LV_OP);
    if(mo.st === 'aim' || mo.st === 'wait') cap(mine ? '원이 작아질 때 골대를 누르세요' : '공이 오는 곳을 누르세요', h * .175, h * .056, '#e9f6ee');
    if(mine && mo.st === 'aim'){ g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(w * .3, h * .225, w * .4, 3); g.fillStyle = LV_ME; g.fillRect(w * .3, h * .225, w * .4 * clamp(1 - mo.t / 7, 0, 1), 3); }
  }
}
function drawKeeper(g, b, x, y, lean, col){
  const s = b.gh * .30, p = goalPt(b, {x, y});
  g.save(); g.translate(p[0], Math.min(p[1], b.y - s * .75)); g.rotate(lean);
  g.strokeStyle = '#0d1a13'; g.lineCap = 'round'; g.lineWidth = s * .34;
  g.beginPath(); g.moveTo(-s * .2, s * .5); g.lineTo(-s * .34, s * 1.15); g.moveTo(s * .2, s * .5); g.lineTo(s * .34, s * 1.15); g.stroke();
  g.strokeStyle = col; g.lineWidth = s * .28; const up = Math.abs(lean) > .2 ? -1.1 : -.25;
  g.beginPath(); g.moveTo(-s * .35, -s * .25); g.lineTo(-s * .85, s * up); g.moveTo(s * .35, -s * .25); g.lineTo(s * .85, s * up); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(-s * .88, s * (up - .05), s * .2, 0, 7); g.arc(s * .88, s * (up - .05), s * .2, 0, 7); g.fill();
  g.fillStyle = col; g.beginPath(); if(g.roundRect) g.roundRect(-s * .42, -s * .5, s * .84, s * 1.1, s * .2); else g.rect(-s * .42, -s * .5, s * .84, s * 1.1); g.fill();
  g.fillStyle = '#f0c9a4'; g.beginPath(); g.arc(0, -s * .82, s * .3, 0, 7); g.fill();
  g.fillStyle = '#2a1d15'; g.beginPath(); g.arc(0, -s * .9, s * .3, Math.PI, 0); g.fill();
  g.restore();
}

/* ---------- 조작 ---------- */
function liveHTML(){
  const L = liveSet();
  return `<div class="lvp"><canvas id="lvCv" aria-label="경기 화면"></canvas></div>
    <div class="lvbar" id="lvBar">${liveBarHTML(L)}</div>`;
}
function liveBarHTML(L){
  return `<button data-act="lv-spd" aria-label="경기 속도">${L.spd}배속</button>
    <button data-act="lv-hand" class="${L.hand ? 'on' : ''}">직접 플레이 ${L.hand ? '켬' : '끔'}</button>
    <button data-act="lv-snd" class="${L.snd ? 'on' : ''}">소리 ${L.snd ? '켬' : '끔'}</button>`;
}
function liveBar(){ const el = document.getElementById('lvBar'); if(el) el.innerHTML = liveBarHTML(liveSet()); }
function liveAct(act){
  const L = liveSet(), M = U.match;
  if(act === 'lv-spd'){ L.spd = L.spd === 1 ? 2 : 1; if(M && M.timer) liveClock(M); }
  else if(act === 'lv-hand') L.hand = !L.hand;
  else if(act === 'lv-snd'){ L.snd = !L.snd; if(L.snd){ if(M && !M.over) LSnd.start(); } else LSnd.stop(); }
  else return false;
  save(); liveBar(); return true;
}
function liveTap(e){
  const cv = e.target; if(!cv || cv.id !== 'lvCv' || !LV.mo) return;
  const r = cv.getBoundingClientRect(), b = goalBox(r.width, r.height);
  const x = (e.clientX - r.left - b.x) / b.hw, y = (b.y - (e.clientY - r.top)) / b.gh;
  e.preventDefault();
  if(LV.mo.kind === 'atk') liveShoot(clamp(x, -1.2, 1.2), clamp(y, .04, 1.2)); else liveDive(x, y);
}
document.addEventListener('pointerdown', liveTap);
document.addEventListener('visibilitychange', () => {
  const a = LSnd.ac; if(!a) return;
  if(document.hidden){ if(a.suspend) a.suspend(); } else if(LSnd.on() && a.resume) a.resume();
});
function liveHandLine(M){
  const H = M && M.hand; if(!H || M.mode === 'duo' || (!H.s && !H.f)) return '';
  return `<div class="lvsum"><div><span>직접 넣은 골</span><b>${H.g}<small> / ${H.s}</small></b></div><div><span>직접 막은 슛</span><b>${H.sv}<small> / ${H.f}</small></b></div></div>`;
}
