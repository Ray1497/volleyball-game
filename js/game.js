// ========= Game Hub 總站雲端帳號整合 =========
const FIREBASE_URL = 'https://YOUR-PROJECT-ID-default-rtdb.firebaseio.com'; // 請換成你總站的 Firebase 網址
const hubParams = new URLSearchParams(window.location.search);
const cleanUser = s => (s || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
const cloudUser = cleanUser(hubParams.get('user') || localStorage.getItem('hub_user') || '');
if (cloudUser) localStorage.setItem('hub_user', cloudUser);

const hubBadge = document.getElementById('hubBadge');
const nickInput = document.getElementById('nickInput');
if (cloudUser) nickInput.value = cloudUser;

async function refreshHubBadge() {
  if (!cloudUser) { hubBadge.innerHTML = '☁ 訪客模式（從總站登入可同步戰績）'; return; }
  try {
    const res = await fetch(`${FIREBASE_URL}/hub_users/${cloudUser}.json`);
    const data = (await res.json()) || {};
    const v = data.volleyball || { wins: 0, matches: 0, points: 0 };
    hubBadge.innerHTML = `☁ <b>${cloudUser}</b> · 排球勝場 ${v.wins || 0} ｜ 總得分 ${v.points || 0}`;
  } catch {
    hubBadge.innerHTML = `☁ <b>${cloudUser}</b>`;
  }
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
    noteEl.textContent = `☁ 戰績已同步至總站！（+${isWin ? 40 : 15} XP）`;
    refreshHubBadge();
  } catch {
    noteEl.textContent = '⚠ 雲端同步失敗';
  }
}
refreshHubBadge();

// ========= 常數 =========
const COURT_W = 9, COURT_L = 18, HALF_L = 9, NET_H = 2.43, BALL_R = 0.21;
const GRAVITY = -16.5, WIN_SCORE = 25, ROOM_PREFIX = 'vb6v6_';

const BLUE_SLOTS = [
  { x: 2.8, z: 7.2, role: 'S', num: 1 },
  { x: 2.8, z: 2.4, role: 'OP', num: 11 },
  { x: 0.0, z: 2.2, role: 'MB', num: 10 },
  { x: -2.8, z: 2.4, role: 'OH', num: 4 },
  { x: -2.8, z: 6.2, role: 'OH', num: 9 },
  { x: 0.0, z: 6.8, role: 'L', num: 5 },
];
const RED_SLOTS = BLUE_SLOTS.map(s => ({ x: -s.x, z: -s.z, role: s.role, num: s.num }));

// ========= 狀態 =========
let gameMode = 'lobby', practiceType = null;
let myTeam = 'blue', myNick = '玩家';
let scoreBlue = 0, scoreRed = 0, serveTeam = 'blue';
let ballState = 'serve_ready', lastTouchTeam = null, teamTouches = 0;
let energy = 0, isUltActive = false, ultTimer = 0, slowMo = 1.0, ultTrailTimer = 0;
let timingActive = false, timingPos = 0, timingDir = 1;

// 連線
let peer = null, isHost = false, hostConn = null, myPeerId = '';
const clientConns = new Map();

// 手機偵測
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
let mobMoveX = 0, mobMoveY = 0;

// DOM
const lobbyEl = document.getElementById('lobby'), hudEl = document.getElementById('hud');
const scoreBlueEl = document.getElementById('scoreBlue'), scoreRedEl = document.getElementById('scoreRed');
const phaseBanner = document.getElementById('phaseBanner'), touchCounterEl = document.getElementById('touchCounter');
const timingBarWrap = document.getElementById('timingBarWrap'), timingCursor = document.getElementById('timingCursor');
const energyFill = document.getElementById('energyFill'), energyVal = document.getElementById('energyVal');
const ultBanner = document.getElementById('ultBanner'), winModal = document.getElementById('winModal');
const roomBadge = document.getElementById('roomBadge');
const mobileControls = document.getElementById('mobileControls');
const controlsHint = document.getElementById('controlsHint');

// ========= 音效 =========
let audioCtx = null;
function getAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function playBeep(f1, f2, dur, type = 'triangle', vol = 0.14) {
  const ctx = getAudio();
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(f1, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), ctx.currentTime + dur);
  g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(g); g.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + dur);
}
function playEpicSpikeSfx() {
  const ctx = getAudio(), now = ctx.currentTime;
  playBeep(160, 32, 0.75, 'sawtooth', 0.28);
  [220, 329.6, 440, 659.2].forEach((freq, i) => {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.98, now + i * 0.03);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.15 + i * 0.03);
    g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.09, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    osc.connect(g); g.connect(ctx.destination); osc.start(now); osc.stop(now + 1.2);
  });
}

// ========= Three.js 場景 =========
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b162c);
scene.fog = new THREE.Fog(0x0b162c, 22, 65);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 120);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.65));
const sun = new THREE.DirectionalLight(0xffffff, 1.0); sun.position.set(10, 22, 12); sun.castShadow = true; scene.add(sun);

const arenaFloor = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }));
arenaFloor.rotation.x = -Math.PI / 2; arenaFloor.receiveShadow = true; scene.add(arenaFloor);

const court = new THREE.Mesh(new THREE.PlaneGeometry(COURT_W, COURT_L), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45 }));
court.rotation.x = -Math.PI / 2; court.position.y = 0.01; court.receiveShadow = true; scene.add(court);

function addLine(w, l, x, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.016, z); scene.add(m);
}
addLine(COURT_W + 0.12, 0.08, 0, HALF_L); addLine(COURT_W + 0.12, 0.08, 0, -HALF_L);
addLine(0.08, COURT_L, COURT_W / 2, 0); addLine(0.08, COURT_L, -COURT_W / 2, 0);
addLine(COURT_W, 0.08, 0, 0); addLine(COURT_W, 0.06, 0, 3); addLine(COURT_W, 0.06, 0, -3);

const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
[-COURT_W / 2 - 0.5, COURT_W / 2 + 0.5].forEach(px => {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, NET_H + 0.35, 16), poleMat);
  pole.position.set(px, (NET_H + 0.35) / 2, 0); scene.add(pole);
});
const netCanvas = document.createElement('canvas'); netCanvas.width = 64; netCanvas.height = 64;
const nctx = netCanvas.getContext('2d'); nctx.strokeStyle = 'rgba(255,255,255,0.75)'; nctx.lineWidth = 4; nctx.strokeRect(0, 0, 64, 64);
const netTex = new THREE.CanvasTexture(netCanvas); netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping; netTex.repeat.set(36, 4);
const netMesh = new THREE.Mesh(new THREE.PlaneGeometry(COURT_W + 0.8, 1.0), new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide }));
netMesh.position.set(0, NET_H - 0.5, 0); scene.add(netMesh);
const netTape = new THREE.Mesh(new THREE.BoxGeometry(COURT_W + 0.9, 0.08, 0.06), new THREE.MeshStandardMaterial({ color: 0xffffff }));
netTape.position.set(0, NET_H, 0); scene.add(netTape);

// 排球 + 扣球殘影系統
function makeBallTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15'; ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0284c7'; ctx.fillRect(0, 0, 85, 64); ctx.fillRect(170, 64, 86, 64);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.strokeRect(0, 0, 256, 128);
  return new THREE.CanvasTexture(c);
}
const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 24), new THREE.MeshStandardMaterial({ map: makeBallTexture(), roughness: 0.35 }));
ball.castShadow = true; scene.add(ball);
const ballPos = new THREE.Vector3(2.8, 1.5, 7.2), ballVel = new THREE.Vector3();

const trails = [];
function spawnBallTrail(pos, color = 0xfef08a, scale = 1.0) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R * 0.9 * scale, 12, 12),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 })
  );
  m.position.copy(pos); scene.add(m);
  trails.push({ mesh: m, life: 0.35, maxLife: 0.35 });
}

// 球衣背號貼圖產生器
function makeJerseyTexture(bgHex, num) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 68);
  return new THREE.CanvasTexture(c);
}

// 精細 3D 球員建模（含球衣背號）
function createPlayerModel(team, num = 1, isLibero = false) {
  const g = new THREE.Group();
  const bgHex = isLibero ? '#eab308' : (team === 'blue' ? '#0284c7' : '#e11d48');
  const jerseyColor = isLibero ? 0xfacc15 : (team === 'blue' ? 0x0284c7 : 0xe11d48);
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
  const sideMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.45 });
  const numMat = new THREE.MeshStandardMaterial({ map: makeJerseyTexture(bgHex, num), roughness: 0.45 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: team === 'blue' ? 0x0f172a : 0x1e293b, roughness: 0.6 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), [sideMat, sideMat, sideMat, sideMat, numMat, numMat]);
  torso.position.y = 1.18; torso.castShadow = true; g.add(torso);
  const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.26), shortsMat);
  shorts.position.y = 0.78; shorts.castShadow = true; g.add(shorts);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), skinMat); head.position.y = 1.66; head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), padMat); hair.position.y = 1.69; g.add(hair);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.018, 8, 20), sideMat); band.rotation.x = Math.PI / 2; band.position.y = 1.72; g.add(band);

  const leftArm = new THREE.Group(); leftArm.position.set(-0.31, 1.38, 0);
  const lArmM = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.58, 10), skinMat); lArmM.position.y = -0.25; leftArm.add(lArmM); g.add(leftArm);
  const rightArm = new THREE.Group(); rightArm.position.set(0.31, 1.38, 0);
  const rArmM = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.58, 10), skinMat); rArmM.position.y = -0.25; rightArm.add(rArmM); g.add(rightArm);

  const leftLeg = new THREE.Group(); leftLeg.position.set(-0.13, 0.65, 0);
  const lLegM = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.62, 10), skinMat); lLegM.position.y = -0.3; leftLeg.add(lLegM);
  const lPad = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.12, 10), padMat); lPad.position.y = -0.32; leftLeg.add(lPad);
  const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.24), shoeMat); lShoe.position.set(0, -0.6, 0.04); leftLeg.add(lShoe); g.add(leftLeg);

  const rightLeg = new THREE.Group(); rightLeg.position.set(0.13, 0.65, 0);
  const rLegM = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.62, 10), skinMat); rLegM.position.y = -0.3; rightLeg.add(rLegM);
  const rPad = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.12, 10), padMat); rPad.position.y = -0.32; rightLeg.add(rPad);
  const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.24), shoeMat); rShoe.position.set(0, -0.6, 0.04); rightLeg.add(rShoe); g.add(rightLeg);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.56, 24), new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.visible = false; g.add(ring);

  g.userData = { leftArm, rightArm, leftLeg, rightLeg, ring };
  return g;
}

const players = [];
function buildTeams() {
  players.forEach(p => scene.remove(p.mesh));
  players.length = 0;
  ['blue', 'red'].forEach(team => {
    const slots = team === 'blue' ? BLUE_SLOTS : RED_SLOTS;
    slots.forEach((slot, idx) => {
      const isMe = (team === myTeam && idx === 3);
      const mesh = createPlayerModel(team, slot.num, slot.role === 'L');
      mesh.position.set(slot.x, 0, slot.z);
      mesh.rotation.y = team === 'blue' ? Math.PI : 0;
      if (isMe) mesh.userData.ring.visible = true;
      scene.add(mesh);
      players.push({
        id: `${team}_${idx}`, team, slotIdx: idx, role: slot.role,
        homeX: slot.x, homeZ: slot.z,
        isHuman: isMe, isAI: !isMe, peerId: isMe ? myPeerId : null,
        mesh, vy: 0, diveTimer: 0, actionCd: 0
      });
    });
  });
}
function getMyPlayer() { return players.find(p => p.isHuman && p.peerId === myPeerId) || players.find(p => p.isHuman); }

// ========= 輸入控制（含手機觸控） =========
const keys = {};
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (gameMode === 'lobby') return;
  if (e.code === 'Space') doJump();
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') doDive();
  if (e.code === 'KeyF') doAction('auto');
  if (e.code === 'KeyE') doAction('set');
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
renderer.domElement.addEventListener('mousedown', e => {
  if (gameMode === 'lobby' || e.button !== 0 || isMobile) return;
  doAction('auto');
});

// 手機搖桿與按鈕綁定
const joyArea = document.getElementById('joyArea'), joyKnob = document.getElementById('joyKnob');
let joyId = null;
joyArea.addEventListener('touchstart', e => { e.preventDefault(); joyId = e.changedTouches[0].identifier; }, { passive: false });
joyArea.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === joyId) {
      const r = joyArea.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, maxR = r.width / 2 - 20;
      let dx = t.clientX - cx, dy = t.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      mobMoveX = dx / maxR; mobMoveY = dy / maxR;
    }
  }
}, { passive: false });
const resetJoy = () => { joyId = null; mobMoveX = 0; mobMoveY = 0; joyKnob.style.transform = 'translate(-50%, -50%)'; };
joyArea.addEventListener('touchend', resetJoy); joyArea.addEventListener('touchcancel', resetJoy);

document.getElementById('mobJump').addEventListener('touchstart', e => { e.preventDefault(); doJump(); });
document.getElementById('mobSet').addEventListener('touchstart', e => { e.preventDefault(); doAction('set'); });
document.getElementById('mobDive').addEventListener('touchstart', e => { e.preventDefault(); doDive(); });
document.getElementById('mobHit').addEventListener('touchstart', e => { e.preventDefault(); doAction('auto'); });

function doJump() { const me = getMyPlayer(); if (!me || me.mesh.position.y > 0.05) return; me.vy = 7.4; playBeep(180, 320, 0.12, 'sine', 0.1); }
function doDive() {
  const me = getMyPlayer(); if (!me || me.diveTimer > 0) return;
  me.diveTimer = 0.35; me.mesh.rotation.x = me.team === 'blue' ? -0.9 : 0.9;
  me.mesh.position.z += (me.team === 'blue' ? -1 : 1) * 1.1;
  playBeep(150, 90, 0.18, 'triangle', 0.15); tryHitBall(me, 'receive', true);
}
function doAction(kind) {
  const me = getMyPlayer(); if (!me) return;
  if (ballState === 'serve_ready' && serveTeam === me.team) { serveBall(me); return; }
  if (me.mesh.position.distanceTo(ballPos) < 2.2) {
    if (me.mesh.position.y > 0.4 && Math.abs(ballPos.z) > 0.6) tryHitBall(me, 'spike');
    else if (kind === 'set') tryHitBall(me, 'set');
    else tryHitBall(me, 'receive');
  }
}

function addEnergy(amount) {
  energy = Math.min(100, energy + amount);
  energyFill.style.width = `${energy}%`; energyVal.textContent = `${Math.round(energy)}%`;
}

function registerTouch(team) {
  if (lastTouchTeam === team) teamTouches++;
  else { lastTouchTeam = team; teamTouches = 1; }
  touchCounterEl.textContent = `觸球：${teamTouches} / 3`;
  if (teamTouches > 3 && gameMode === 'match') {
    phaseBanner.textContent = `${team === 'blue' ? '藍隊' : '紅隊'} 觸球超過 3 次犯規！`;
    awardPoint(team === 'blue' ? 'red' : 'blue');
    return false;
  }
  return true;
}

function serveBall(p) {
  ballState = 'live'; lastTouchTeam = p.team; teamTouches = 0; touchCounterEl.textContent = '觸球：0 / 3';
  const dir = p.team === 'blue' ? -1 : 1;
  ballPos.set(p.mesh.position.x, 2.2, p.mesh.position.z);
  ballVel.set((Math.random() - 0.5) * 2.2, 6.2, dir * 11.2);
  playBeep(420, 180, 0.14, 'triangle', 0.2); phaseBanner.textContent = '比賽進行中';
}

function tryHitBall(p, action, isDive = false) {
  if (p.actionCd > 0) return;
  p.actionCd = 0.25;
  if (!registerTouch(p.team)) return;
  const dir = p.team === 'blue' ? -1 : 1;

  if (action === 'set') {
    ballVel.set(p.mesh.position.x * -0.15, 7.6, dir * 2.6);
    playBeep(520, 680, 0.1, 'sine', 0.14); if (p.isHuman) addEnergy(18);
  } else if (action === 'receive') {
    ballVel.set(-p.mesh.position.x * 0.25, isDive ? 8.2 : 7.8, dir * (isDive ? 3.2 : 2.8));
    playBeep(300, 180, 0.12, 'triangle', 0.16); if (p.isHuman) addEnergy(isDive ? 28 : 16);
  } else if (action === 'spike') {
    const isPerfect = timingActive && timingPos >= 0.42 && timingPos <= 0.58;
    timingActive = false; timingBarWrap.style.display = 'none';
    if (p.isHuman && isPerfect && energy >= 100) {
      energy = 0; addEnergy(0);
      isUltActive = true; ultTimer = 1.65; slowMo = 0.22; ultTrailTimer = 1.2;
      ultBanner.classList.add('show'); playEpicSpikeSfx();
      ballVel.set((Math.random() - 0.5) * 3.0, -7.2, dir * 23.5);
      if (peer) sendNet({ type: 'ult', team: p.team });
    } else if (isPerfect) {
      ballVel.set((Math.random() - 0.5) * 3.5, -5.2, dir * 16.5);
      playBeep(760, 220, 0.2, 'sawtooth', 0.22); if (p.isHuman) addEnergy(30);
    } else {
      ballVel.set((Math.random() - 0.5) * 4.0, -2.5, dir * 11.5);
      playBeep(480, 200, 0.14, 'triangle', 0.18); if (p.isHuman) addEnergy(12);
    }
  }
}

function awardPoint(team) {
  if (gameMode === 'practice') { setupPractice(practiceType); return; }
  if (team === 'blue') scoreBlue++; else scoreRed++;
  scoreBlueEl.textContent = scoreBlue; scoreRedEl.textContent = scoreRed;
  playBeep(440, 880, 0.25, 'triangle', 0.2);

  if (scoreBlue >= WIN_SCORE || scoreRed >= WIN_SCORE) {
    const blueWon = scoreBlue >= WIN_SCORE;
    document.getElementById('winTitle').textContent = blueWon ? '🏆 藍隊獲勝！' : '🏆 紅隊獲勝！';
    document.getElementById('winScore').textContent = `${scoreBlue} : ${scoreRed}`;
    winModal.style.display = 'flex'; ballState = 'dead';
    const iWon = (myTeam === 'blue' && blueWon) || (myTeam === 'red' && !blueWon);
    syncVolleyballStats(myTeam === 'blue' ? scoreBlue : scoreRed, iWon);
    return;
  }
  serveTeam = team; resetServe();
}

function resetServe() {
  ballState = 'serve_ready'; teamTouches = 0; touchCounterEl.textContent = '觸球：0 / 3';
  const server = players.find(p => p.team === serveTeam && p.slotIdx === 0);
  if (server) ballPos.set(server.mesh.position.x, 1.4, server.mesh.position.z);
  ballVel.set(0, 0, 0);
  phaseBanner.textContent = `${serveTeam === 'blue' ? '藍隊' : '紅隊'} 發球`;
  if (serveTeam !== myTeam && (isHost || !peer)) {
    setTimeout(() => { if (ballState === 'serve_ready' && serveTeam !== myTeam) serveBall(server); }, 1100);
  }
}

function startHUD() {
  lobbyEl.style.display = 'none'; hudEl.style.display = 'block';
  if (isMobile) { mobileControls.style.display = 'block'; controlsHint.style.display = 'none'; }
}

function setupPractice(type) {
  gameMode = 'practice'; practiceType = type; startHUD(); buildTeams();
  const me = getMyPlayer(); ballState = 'live';
  if (type === 'serve') { me.mesh.position.set(2.8, 0, 7.8); serveTeam = myTeam; resetServe(); phaseBanner.textContent = '練習：發球'; }
  else if (type === 'receive') { me.mesh.position.set(0, 0, 5.2); ballPos.set(0, 3.0, -7.5); ballVel.set((Math.random() - 0.5) * 3, 4.5, 11.5); phaseBanner.textContent = '練習：接球'; }
  else if (type === 'set') { me.mesh.position.set(0.5, 0, 2.5); ballPos.set(0, 2.2, 6.8); ballVel.set(0.2, 6.8, -4.0); phaseBanner.textContent = '練習：舉球'; }
  else if (type === 'spike') { me.mesh.position.set(-2.5, 0, 2.8); ballPos.set(-2.3, 1.6, 2.2); ballVel.set(0, 6.8, 0); energy = 100; addEnergy(0); phaseBanner.textContent = '練習：扣球（滿能量！）'; }
  else if (type === 'block') { me.mesh.position.set(0, 0, 1.0); ballPos.set(0, 3.4, -1.6); ballVel.set(0, -3.5, 6.5); phaseBanner.textContent = '練習：攔網'; }
}

// ========= 多人連線（完整位置與球同步） =========
function sendNet(msg) {
  const payload = { ...msg, from: myPeerId };
  if (isHost) clientConns.forEach(c => { if (c.open) c.send(payload); });
  else if (hostConn && hostConn.open) hostConn.send(payload);
}
function handleNet(data) {
  if (isHost) clientConns.forEach((c, cid) => { if (cid !== data.from && c.open) c.send(data); });
  if (data.type === 'ult') {
    isUltActive = true; ultTimer = 1.65; slowMo = 0.22; ultTrailTimer = 1.2;
    ultBanner.classList.add('show'); playEpicSpikeSfx();
  } else if (data.type === 'ball' && !isHost) {
    ballPos.fromArray(data.p); ballVel.fromArray(data.v);
    scoreBlue = data.sb; scoreRed = data.sr;
    scoreBlueEl.textContent = scoreBlue; scoreRedEl.textContent = scoreRed;
  } else if (data.type === 'pstate') {
    const p = players.find(pl => pl.id === data.pid);
    if (p && !p.isHuman) p.mesh.position.set(data.x, data.y, data.z);
  }
}

document.getElementById('btnVsAI').addEventListener('click', () => {
  myNick = nickInput.value.trim() || '玩家'; myTeam = document.getElementById('teamSelect').value;
  gameMode = 'match'; scoreBlue = 0; scoreRed = 0; scoreBlueEl.textContent = 0; scoreRedEl.textContent = 0;
  roomBadge.textContent = '6v6 AI 對戰'; startHUD(); buildTeams(); resetServe();
});
document.getElementById('btnHost').addEventListener('click', () => {
  myNick = nickInput.value.trim() || '房主'; myTeam = document.getElementById('teamSelect').value;
  const code = Math.floor(1000 + Math.random() * 9000).toString();
  isHost = true; peer = new Peer(ROOM_PREFIX + code);
  peer.on('open', id => { myPeerId = id; gameMode = 'match'; roomBadge.textContent = `房號 ${code}`; startHUD(); buildTeams(); resetServe(); });
  peer.on('connection', conn => { conn.on('open', () => clientConns.set(conn.peer, conn)); conn.on('data', d => handleNet(d)); });
});
document.getElementById('btnJoin').addEventListener('click', () => {
  const code = document.getElementById('roomCodeInput').value.trim(); if (!code) return;
  myNick = nickInput.value.trim() || '挑戰者'; myTeam = document.getElementById('teamSelect').value;
  isHost = false; peer = new Peer();
  peer.on('open', id => {
    myPeerId = id; hostConn = peer.connect(ROOM_PREFIX + code);
    hostConn.on('open', () => { gameMode = 'match'; roomBadge.textContent = `房號 ${code}`; startHUD(); buildTeams(); });
    hostConn.on('data', d => handleNet(d));
  });
});
document.querySelectorAll('[data-practice]').forEach(btn => {
  btn.addEventListener('click', () => { myTeam = document.getElementById('teamSelect').value; setupPractice(btn.dataset.practice); });
});
function backToLobby() {
  gameMode = 'lobby'; hudEl.style.display = 'none'; winModal.style.display = 'none'; mobileControls.style.display = 'none';
  lobbyEl.style.display = 'flex'; if (peer) { peer.destroy(); peer = null; } refreshHubBadge();
}
document.getElementById('btnExit').addEventListener('click', backToLobby);
document.getElementById('btnBackLobby').addEventListener('click', backToLobby);

// ========= 主迴圈 =========
let lastTime = performance.now(), lastSync = 0;
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min((now - lastTime) / 1000, 0.05); lastTime = now;
  const dt = rawDt * slowMo;

  // 殘影更新
  for (let i = trails.length - 1; i >= 0; i--) {
    const t = trails[i]; t.life -= rawDt;
    if (t.life <= 0) { scene.remove(t.mesh); trails.splice(i, 1); continue; }
    t.mesh.material.opacity = (t.life / t.maxLife) * 0.65;
    t.mesh.scale.setScalar(t.life / t.maxLife);
  }

  if (gameMode !== 'lobby') {
    const me = getMyPlayer();
    if (me) {
      const speed = 6.2;
      if (keys['KeyW']) me.mesh.position.z -= speed * rawDt;
      if (keys['KeyS']) me.mesh.position.z += speed * rawDt;
      if (keys['KeyA']) me.mesh.position.x -= speed * rawDt;
      if (keys['KeyD']) me.mesh.position.x += speed * rawDt;
      if (Math.abs(mobMoveX) > 0.1 || Math.abs(mobMoveY) > 0.1) {
        me.mesh.position.x += mobMoveX * speed * rawDt;
        me.mesh.position.z += mobMoveY * speed * rawDt;
      }
      me.mesh.position.x = Math.max(-COURT_W / 2 - 1.5, Math.min(COURT_W / 2 + 1.5, me.mesh.position.x));
      if (me.team === 'blue') me.mesh.position.z = Math.max(0.45, Math.min(HALF_L + 1.8, me.mesh.position.z));
      else me.mesh.position.z = Math.min(-0.45, Math.max(-HALF_L - 1.8, me.mesh.position.z));

      if (me.mesh.position.y > 0.35 && ballPos.y > 1.8 && me.mesh.position.distanceTo(ballPos) < 3.5) {
        timingActive = true; timingBarWrap.style.display = 'block';
        timingPos += timingDir * rawDt * 1.9;
        if (timingPos >= 1) { timingPos = 1; timingDir = -1; }
        if (timingPos <= 0) { timingPos = 0; timingDir = 1; }
        timingCursor.style.left = `${timingPos * 100}%`;
      } else { timingActive = false; timingBarWrap.style.display = 'none'; }
    }

    players.forEach(p => {
      if (p.actionCd > 0) p.actionCd -= rawDt;
      if (p.diveTimer > 0) { p.diveTimer -= rawDt; if (p.diveTimer <= 0) p.mesh.rotation.x = 0; }
      if (p.mesh.position.y > 0 || p.vy > 0) { p.vy += GRAVITY * dt; p.mesh.position.y += p.vy * dt; if (p.mesh.position.y <= 0) { p.mesh.position.y = 0; p.vy = 0; } }
      const armUp = p.mesh.position.y > 0.25 ? -2.6 : 0;
      p.mesh.userData.leftArm.rotation.x = THREE.MathUtils.lerp(p.mesh.userData.leftArm.rotation.x, armUp, 0.2);
      p.mesh.userData.rightArm.rotation.x = THREE.MathUtils.lerp(p.mesh.userData.rightArm.rotation.x, armUp, 0.2);

      if (p.isAI && ballState === 'live' && (isHost || !peer)) {
        const sameSide = (p.team === 'blue' && ballPos.z > 0) || (p.team === 'red' && ballPos.z < 0);
        const tx = sameSide ? ballPos.x : p.homeX, tz = sameSide ? ballPos.z : p.homeZ;
        const dHome = Math.hypot(tx - p.mesh.position.x, tz - p.mesh.position.z);
        if (dHome > 0.35 && dHome < 5.5) { p.mesh.position.x += ((tx - p.mesh.position.x) / dHome) * 4.2 * dt; p.mesh.position.z += ((tz - p.mesh.position.z) / dHome) * 4.2 * dt; }
        if (p.mesh.position.distanceTo(ballPos) < 1.8 && sameSide && lastTouchTeam !== p.team) tryHitBall(p, Math.abs(ballPos.z) < 2.2 ? 'spike' : 'receive');
      }
    });

    if (ballState === 'live') {
      ballVel.y += GRAVITY * dt; ballPos.addScaledVector(ballVel, dt); ball.rotation.x += ballVel.z * dt * 0.5;
      if (ultTrailTimer > 0) { ultTrailTimer -= rawDt; spawnBallTrail(ballPos, 0xfef08a, 1.25); }
      if (Math.abs(ballPos.z) < BALL_R + 0.08 && ballPos.y < NET_H && Math.abs(ballPos.x) < COURT_W / 2 + 0.3) {
        ballVel.z *= -0.55; ballPos.z = ballPos.z >= 0 ? BALL_R + 0.09 : -(BALL_R + 0.09);
      }
      if (ballPos.y <= BALL_R) {
        ballPos.y = BALL_R;
        const inBounds = Math.abs(ballPos.x) <= COURT_W / 2 && Math.abs(ballPos.z) <= HALF_L;
        if (isHost || !peer) awardPoint(inBounds ? (ballPos.z > 0 ? 'red' : 'blue') : (lastTouchTeam === 'blue' ? 'red' : 'blue'));
      }
    }
    ball.position.copy(ballPos);

    // 連線同步（每 50ms）
    if (peer && now - lastSync > 50) {
      lastSync = now;
      if (me) sendNet({ type: 'pstate', pid: me.id, x: me.mesh.position.x, y: me.mesh.position.y, z: me.mesh.position.z });
      if (isHost) sendNet({ type: 'ball', p: ballPos.toArray(), v: ballVel.toArray(), sb: scoreBlue, sr: scoreRed });
    }

    // 3D 運鏡
    if (isUltActive) {
      ultTimer -= rawDt; const a = now * 0.004;
      camera.position.set(ballPos.x + Math.cos(a) * 4.8, ballPos.y + 1.6, ballPos.z + Math.sin(a) * 4.8);
      camera.lookAt(ballPos);
      if (ultTimer <= 0) { isUltActive = false; slowMo = 1.0; ultBanner.classList.remove('show'); }
    } else if (me) {
      camera.position.lerp(new THREE.Vector3(me.mesh.position.x * 0.55, 6.2, me.team === 'blue' ? 14.5 : -14.5), 0.12);
      camera.lookAt(0, 1.4, me.team === 'blue' ? 0.5 : -0.5);
    }
  }
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
animate(performance.now());