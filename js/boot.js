/* ==========================================================================
   DRAFT XI · 부팅 — 대회 모듈까지 모두 로드된 뒤 상태 검증 + 첫 화면
   ========================================================================== */
(function(){
  const raw = localStorage.getItem(KEY);
  try{ S = sanitize(S) || freshState(); if(raw) localStorage.setItem(KEY + '.prev', raw); }
  catch(e){
    /* 진행 중인 대회만 내려놓고 나머지 기록은 살린다. 원본은 따로 남긴다 */
    try{ if(raw) localStorage.setItem(KEY + '.bak', raw); }catch(x){}
    try{ S = sanitize(Object.assign(JSON.parse(raw), {cup:null, cupSel:null, natTour:null, natSel:null, ntlTour:null, ntlSel:null, league:null, leagueSel:null})) || freshState(); }catch(x){ S = freshState(); }
  }
  U.friendly.diff = FDIFF.some(d => d.v === +S.fdiff) ? +S.fdiff : 0;
  try{ save(); }catch(e){}
  if(typeof fitApp === 'function') fitApp();
  paintHud();
  if(S.tab0) delete S.tab0;
  render();
  if(/[?&]go=daily/.test(location.search)) dailyStart();
  if(S.lgMigrated){
    delete S.lgMigrated; save();
    setTimeout(() => toast('26/27 리그가 20팀 38라운드 · 18팀 34라운드로 개편되어 이번 시즌을 새 일정으로 다시 시작합니다'), 500);
  }
})();
