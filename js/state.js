const hubParams = new URLSearchParams(window.location.search);
const cleanUser = s => (s || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
const cloudUser = cleanUser(hubParams.get('user') || localStorage.getItem('hub_user') || '');
if (cloudUser) localStorage.setItem('hub_user', cloudUser);

let userXp = 200;
let curStyle = STYLES[0];
let isRolling = false;

let gameMode = 'lobby', practiceType = null, is1v1 = false;
let myTeam = 'blue', myNick = '玩家';
let scoreBlue = 0, scoreRed = 0, serveTeam = 'blue';
let ballState = 'serve_ready', lastTouchTeam = null, serverPlayer = null;
let comboCount = 0;
let comboTeam = null;
let floatServeTimer = 0;
let energy = 0, rageTimer = 0;
let isUltActive = false, ultTimer = 0, slowMo = 1.0, ultTrailTimer = 0;
let hitstopTimer = 0, shakeTime = 0, shakeAmp = 0;
let ballCurve = 0, trailColor = 0xfef08a;
let timingActive = false, timingPos = 0, timingDir = 1;
let servePos = 0, serveDir = 1;

let peer = null, isHost = false, hostConn = null, myPeerId = '';
const clientConns = new Map();
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator.maxTouchPoints && navigator.maxTouchPoints > 1)
  || window.matchMedia('(pointer: coarse)').matches;
let mobMoveX = 0, mobMoveY = 0;
const keys = {};
const players = [];
const trails = [];
const ballPos = new THREE.Vector3(2.8, 1.5, 9.8);
const ballVel = new THREE.Vector3();

let audioCtx = null;
function getAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function playBeep(f1, f2, dur, type = 'triangle', vol = 0.14) {
  try {
    const ctx = getAudio();
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(f1, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(g); g.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + dur);
  } catch {}
}
function playEpicSpikeSfx() {
  playBeep(170, 28, 0.8, 'sawtooth', 0.28);
  playBeep(440, 660, 0.4, 'sawtooth', 0.15);
}

async function refreshHubBadge() {
  const hubBadge = document.getElementById('hubBadge');
  const xpBalanceEl = document.getElementById('xpBalance');
  if (!cloudUser) {
    hubBadge.innerHTML = '☁ 訪客模式（從總站登入可同步戰績）';
    xpBalanceEl.textContent = `可用經驗（本機）：${userXp} XP`;
    return;
  }
  try {
    const res = await fetch(`${FIREBASE_URL}/hub_users/${cloudUser}.json`);
    const data = (await res.json()) || {};
    const v = data.volleyball || { wins: 0, matches: 0, points: 0 };
    userXp = Number(data.xp || 0);
    hubBadge.innerHTML = `☁ <b>${cloudUser}</b> · 勝場 ${v.wins || 0} ｜ 總分 ${v.points || 0}`;
    xpBalanceEl.textContent = `可用經驗（雲端）：${userXp} XP`;
  } catch {
    hubBadge.innerHTML = `☁ <b>${cloudUser}</b>`;
    xpBalanceEl.textContent = `可用經驗：${userXp} XP`;
  }
}

async function spendXpForRoll(cost) {
  const lobbyStatus = document.getElementById('lobbyStatus');
  const xpBalanceEl = document.getElementById('xpBalance');
  if (userXp < cost) {
    lobbyStatus.textContent = `❌ 經驗不足！需要 ${cost} XP（目前 ${userXp} XP）`;
    return false;
  }
  userXp -= cost;
  if (cloudUser) {
    try {
      await fetch(`${FIREBASE_URL}/hub_users/${cloudUser}/xp.json`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(userXp)
      });
    } catch {}
  }
  xpBalanceEl.textContent = `可用經驗${cloudUser ? '（雲端）' : '（本機）'}：${userXp} XP`;
  return true;
}

async function syncVolleyballStats(myPoints, isWin) {
  const noteEl = document.getElementById('syncNote');
  if (!cloudUser) { noteEl.textContent = ''; return; }
  try {
    const url = `${FIREBASE_URL}/hub_users/${cloudUser}/volleyball.json`;
    const cur = (await (await fetch(url)).json()) || { wins: 0, matches: 0, points: 0 };
    const next = {
      wins: Number(cur.wins || 0) + (isWin ? 1 : 0),
      matches: Number(cur.matches || 0) + 1,
      points: Number(cur.points || 0) + Math.max(0, Number(myPoints) || 0),
      updatedAt: Date.now()
    };
    await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
    noteEl.textContent = `☁ 戰績已同步至總站！`;
    refreshHubBadge();
  } catch { noteEl.textContent = '⚠ 雲端同步失敗'; }
}

function getMyPlayer() {
  return players.find(p => p.isHuman && p.peerId === myPeerId) || players.find(p => p.isHuman);
}
function isMyServe() {
  return ballState === 'serve_ready' && serverPlayer && serverPlayer.isHuman;
}