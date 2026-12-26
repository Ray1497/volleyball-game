// ========= Game Hub 總站雲端帳號整合 + 經驗值扣款抽流派 =========
const FIREBASE_URL = 'https://gun-game-ff6a6-default-rtdb.firebaseio.com';
const ROLL_COST = 50;
const hubParams = new URLSearchParams(window.location.search);
const cleanUser = s => (s || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
const cloudUser = cleanUser(hubParams.get('user') || localStorage.getItem('hub_user') || '');
if (cloudUser) localStorage.setItem('hub_user', cloudUser);

const hubBadge = document.getElementById('hubBadge');
const nickInput = document.getElementById('nickInput');
const xpBalanceEl = document.getElementById('xpBalance');
const lobbyStatus = document.getElementById('lobbyStatus');
if (cloudUser) nickInput.value = cloudUser;

let userXp = 200; // 訪客預設 200 XP 可試抽

async function refreshHubBadge() {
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
    noteEl.textContent = `☁ 戰績已同步至總站！（+${isWin ? 40 : 15} XP）`;
    refreshHubBadge();
  } catch { noteEl.textContent = '⚠ 雲端同步失敗'; }
}
refreshHubBadge();

// ========= 流派系統（稀有度與公開機率加權） =========
const STYLES = [
  { id: 'ace', rarity: 'R', weight: 30, name: '[R] 🔥 王牌主攻 (Ace)', desc: '大角度切球 · Rage 跳躍強化', color: 0xfacc15, spikeMult: 1.15, jumpMult: 1.12, curve: 0 },
  { id: 'iron', rarity: 'R', weight: 30, name: '[R] 🛡️ 鐵壁攔網 (Iron Wall)', desc: '反手強力攔網 · 彈回 +35%', color: 0x38bdf8, spikeMult: 1.0, jumpMult: 1.18, curve: 0 },
  { id: 'curve', rarity: 'SR', weight: 15, name: '[SR] 🌀 弧線魔術師 (Curve)', desc: '旋轉弧線球 · 難以預測落點', color: 0xc084fc, spikeMult: 1.08, jumpMult: 1.06, curve: 5.5 },
  { id: 'magpull', rarity: 'SR', weight: 15, name: '[SR] 🧲 滯空磁吸 (Magpull)', desc: '滯空微調 · 延遲重扣', color: 0xec4899, spikeMult: 1.14, jumpMult: 1.18, curve: 1.8 },
  { id: 'timeskip', rarity: 'SSR', weight: 10, name: '[SSR] ⚡ 瞬發發球 (Time-Skip)', desc: 'SSR 傳說 · 超強發球與扣球直衝底線', color: 0x4ade80, spikeMult: 1.25, jumpMult: 1.12, curve: -2.2 }
];
const TOTAL_WEIGHT = STYLES.reduce((s, x) => s + x.weight, 0);
function rollWeightedStyle() {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const s of STYLES) {
    if (r < s.weight) return s;
    r -= s.weight;
  }
  return STYLES[0];
}

let curStyle = STYLES[0];
function updateStyleUI() {
  const nameEl = document.getElementById('curStyleName');
  nameEl.textContent = curStyle.name;
  nameEl.style.color = curStyle.rarity === 'SSR' ? '#4ade80' : (curStyle.rarity === 'SR' ? '#c084fc' : '#facc15');
  document.getElementById('curStyleDesc').textContent = curStyle.desc;
  document.getElementById('hudStyleTag').textContent = `${curStyle.rarity} ${curStyle.id.toUpperCase()}`;
}
document.getElementById('btnRollStyle').addEventListener('click', async () => {
  if (!(await spendXpForRoll(ROLL_COST))) return;
  curStyle = rollWeightedStyle();
  updateStyleUI();
  lobbyStatus.textContent = `🎉 抽到 ${curStyle.name}（機率 ${curStyle.weight}%｜-${ROLL_COST} XP）`;
  playBeep(curStyle.rarity === 'SSR' ? 780 : 520, 960, 0.18, 'triangle', 0.18);
});
updateStyleUI();

// ========= 常數 =========
const COURT_W = 9, COURT_L = 18, HALF_L = 9, NET_H = 2.43, BALL_R = 0.21;
const GRAVITY = -11.2;
const WIN_SCORE = 25, ROOM_PREFIX = 'vb6v6_';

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
let gameMode = 'lobby', practiceType = null, is1v1 = false;
let myTeam = 'blue', myNick = '玩家';
let scoreBlue = 0, scoreRed = 0, serveTeam = 'blue';
let ballState = 'serve_ready', lastTouchTeam = null, serverPlayer = null;
let energy = 0, rageTimer = 0;
let isUltActive = false, ultTimer = 0, slowMo = 1.0, ultTrailTimer = 0;
let hitstopTimer = 0, shakeTime = 0, shakeAmp = 0;
let ballCurve = 0, trailColor = 0xfef08a;
let timingActive = false, timingPos = 0, timingDir = 1;
let servePos = 0, serveDir = 1;
let inputLockTimer = 0; // 防按鍵連發

let peer = null, isHost = false, hostConn = null, myPeerId = '';
const clientConns = new Map();
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
let mobMoveX = 0, mobMoveY = 0;

// DOM
const lobbyEl = document.getElementById('lobby'), hudEl = document.getElementById('hud');
const scoreBlueEl = document.getElementById('scoreBlue'), scoreRedEl = document.getElementById('scoreRed');
const phaseBanner = document.getElementById('phaseBanner'), statePill = document.getElementById('statePill');
const serveMeterWrap = document.getElementById('serveMeterWrap'), serveCursor = document.getElementById('serveCursor');
const timingBarWrap = document.getElementById('timingBarWrap'), timingCursor = document.getElementById('timingCursor');
const energyFill = document.getElementById('energyFill'), energyVal = document.getElementById('energyVal');
const serveSkills = document.getElementById('serveSkills'), groundSkills = document.getElementById('groundSkills'), airSkills = document.getElementById('airSkills');
const ultSlotG = document.getElementById('ultSlotG'), ultSlotA = document.getElementById('ultSlotA');
const ultBanner = document.getElementById('ultBanner'), winModal = document.getElementById('winModal');
const roomBadge = document.getElementById('roomBadge'), mobileControls = document.getElementById('mobileControls');
const mobSetBtn = document.getElementById('mobSet'), mobDiveBtn = document.getElementById('mobDive');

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
  playBeep(170, 28, 0.8, 'sawtooth', 0.28);
  [220, 329.6, 440, 659.2].forEach((freq, i) => {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.96, now + i * 0.03);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.16 + i * 0.03);
    g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.1, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
    osc.connect(g); g.connect(ctx.destination); osc.start(now); osc.stop(now + 1.25);
  });
}

// ========= Three.js 場景 =========
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdbeafe);
scene.fog = new THREE.Fog(0xdbeafe, 26, 70);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 120);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0xfde68a, 0.85));
const sun = new THREE.DirectionalLight(0xffffff, 0.95); sun.position.set(12, 24, 14); sun.castShadow = true; scene.add(sun);

const arenaFloor = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.6 }));
arenaFloor.rotation.x = -Math.PI / 2; arenaFloor.receiveShadow = true; scene.add(arenaFloor);

const court = new THREE.Mesh(new THREE.PlaneGeometry(COURT_W, COURT_L), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42 }));
court.rotation.x = -Math.PI / 2; court.position.y = 0.01; court.receiveShadow = true; scene.add(court);

const backWall = new THREE.Mesh(new THREE.BoxGeometry(46, 12, 0.5), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 }));
backWall.position.set(0, 6, -16); scene.add(backWall);
const bannerColors = [0xef4444, 0xfacc15, 0x3b82f6, 0xec4899, 0x22c55e];
for (let i = -5; i <= 5; i++) {
  const flag = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.08), new THREE.MeshStandardMaterial({ color: bannerColors[Math.abs(i) % bannerColors.length] }));
  flag.position.set(i * 3.4, 8.2, -15.6); scene.add(flag);
}

function addLine(w, l, x, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.016, z); scene.add(m);
}
addLine(COURT_W + 0.14, 0.09, 0, HALF_L); addLine(COURT_W + 0.14, 0.09, 0, -HALF_L);
addLine(0.09, COURT_L, COURT_W / 2, 0); addLine(0.09, COURT_L, -COURT_W / 2, 0);
addLine(COURT_W, 0.09, 0, 0); addLine(COURT_W, 0.07, 0, 3); addLine(COURT_W, 0.07, 0, -3);

const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
[-COURT_W / 2 - 0.5, COURT_W / 2 + 0.5].forEach(px => {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, NET_H + 0.35, 16), poleMat);
  pole.position.set(px, (NET_H + 0.35) / 2, 0); scene.add(pole);
});
const netCanvas = document.createElement('canvas'); netCanvas.width = 64; netCanvas.height = 64;
const nctx = netCanvas.getContext('2d'); nctx.strokeStyle = 'rgba(255,255,255,0.85)'; nctx.lineWidth = 4; nctx.strokeRect(0, 0, 64, 64);
const netTex = new THREE.CanvasTexture(netCanvas); netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping; netTex.repeat.set(36, 4);
const netMesh = new THREE.Mesh(new THREE.PlaneGeometry(COURT_W + 0.8, 1.0), new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide }));
netMesh.position.set(0, NET_H - 0.5, 0); scene.add(netMesh);
const netTape = new THREE.Mesh(new THREE.BoxGeometry(COURT_W + 0.9, 0.09, 0.06), new THREE.MeshStandardMaterial({ color: 0xffffff }));
netTape.position.set(0, NET_H, 0); scene.add(netTape);

// 地板落點提示圈
const landingRing = new THREE.Mesh(
  new THREE.RingGeometry(0.32, 0.5, 28),
  new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
);
landingRing.rotation.x = -Math.PI / 2; landingRing.position.y = 0.03; landingRing.visible = false;
scene.add(landingRing);

function updateLandingIndicator() {
  if (ballState !== 'live' || ballPos.y <= BALL_R + 0.05) { landingRing.visible = false; return; }
  const a = 0.5 * GRAVITY, b = ballVel.y, c = ballPos.y - BALL_R;
  const disc = b * b - 4 * a * c;
  if (disc < 0) { landingRing.visible = false; return; }
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t <= 0 || t > 5) { landingRing.visible = false; return; }
  landingRing.position.set(ballPos.x + ballVel.x * t + 0.5 * ballCurve * t * t, 0.03, ballPos.z + ballVel.z * t);
  landingRing.visible = true;
}

function makeBallTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15'; ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0284c7'; ctx.fillRect(0, 0, 85, 64); ctx.fillRect(170, 64, 86, 64);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.strokeRect(0, 0, 256, 128);
  return new THREE.CanvasTexture(c);
}
const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 24), new THREE.MeshStandardMaterial({ map: makeBallTexture(), roughness: 0.3 }));
ball.castShadow = true; scene.add(ball);
const ballPos = new THREE.Vector3(2.8, 1.5, 9.8), ballVel = new THREE.Vector3();

const trails = [];
function spawnBallTrail(pos, color = 0xfef08a, scale = 1.0) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R * 0.9 * scale, 10, 10),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 })
  );
  m.position.copy(pos); scene.add(m);
  trails.push({ mesh: m, life: 0.38, maxLife: 0.38 });
}

function makeJerseyTexture(bgHex, num) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 68);
  return new THREE.CanvasTexture(c);
}

function createPlayerModel(team, num = 1, isLibero = false) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);

  const bgHex = isLibero ? '#eab308' : (team === 'blue' ? '#0284c7' : '#e11d48');
  const jerseyColor = isLibero ? 0xfacc15 : (team === 'blue' ? 0x0284c7 : 0xe11d48);
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 });
  const sideMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.45 });
  const numMat = new THREE.MeshStandardMaterial({ map: makeJerseyTexture(bgHex, num), roughness: 0.45 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.28), [sideMat, sideMat, sideMat, sideMat, numMat, numMat]);
  torso.position.y = 1.15; torso.castShadow = true; body.add(torso);
  const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.28), shortsMat); shorts.position.y = 0.76; shorts.castShadow = true; body.add(shorts);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat); head.position.y = 1.68; head.castShadow = true; body.add(head);
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.16, 0.41), padMat); hair.position.y = 1.84; body.add(hair);

  const leftArm = new THREE.Group(); leftArm.position.set(-0.34, 1.38, 0);
  const lArmM = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.14), skinMat); lArmM.position.y = -0.25; leftArm.add(lArmM); body.add(leftArm);
  const rightArm = new THREE.Group(); rightArm.position.set(0.34, 1.38, 0);
  const rArmM = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.14), skinMat); rArmM.position.y = -0.25; rightArm.add(rArmM); body.add(rightArm);

  const leftLeg = new THREE.Group(); leftLeg.position.set(-0.14, 0.64, 0);
  const lLegM = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.62, 0.17), skinMat); lLegM.position.y = -0.3; leftLeg.add(lLegM); body.add(leftLeg);
  const rightLeg = new THREE.Group(); rightLeg.position.set(0.14, 0.64, 0);
  const rLegM = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.62, 0.17), skinMat); rLegM.position.y = -0.3; rightLeg.add(rLegM); body.add(rightLeg);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.6, 24), new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.visible = false; g.add(ring);

  g.userData = { body, leftArm, rightArm, leftLeg, rightLeg, ring };
  return g;
}

const players = [];
function buildTeams() {
  players.forEach(p => scene.remove(p.mesh));
  players.length = 0;
  ['blue', 'red'].forEach(team => {
    const slots = team === 'blue' ? BLUE_SLOTS : RED_SLOTS;
    const useSlots = is1v1 ? [slots[3]] : slots;
    useSlots.forEach((slot, idx) => {
      const isMe = (team === myTeam && (is1v1 || idx === 3));
      const mesh = createPlayerModel(team, slot.num, slot.role === 'L');
      mesh.position.set(slot.x, 0, slot.z);
      mesh.rotation.y = team === 'blue' ? Math.PI : 0;
      if (isMe) mesh.userData.ring.visible = true;
      scene.add(mesh);
      players.push({
        id: `${team}_${idx}`, team, slotIdx: idx, role: slot.role,
        homeX: slot.x, homeZ: slot.z, isHuman: isMe, isAI: !isMe,
        peerId: isMe ? myPeerId : null, mesh, vy: 0, diveTimer: 0,
        actionCd: 0, swingTimer: 0, animPhase: Math.random() * 6, prevX: slot.x, prevZ: slot.z
      });
    });
  });
}
function getMyPlayer() { return players.find(p => p.isHuman && p.peerId === myPeerId) || players.find(p => p.isHuman); }
function isMyServe() { return ballState === 'serve_ready' && serverPlayer && serverPlayer.isHuman; }

// ========= 按鍵控制（嚴格防止重複觸發 & 狀態分離） =========
const keys = {};
window.addEventListener('keydown', e => {
  if (e.repeat) return; // ✅ 徹底阻擋按住鍵盤連續觸發
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (gameMode === 'lobby' || inputLockTimer > 0) return;

  if (e.code === 'Space') { doJumpOrBlock(); return; }
  if (e.code === 'KeyF') { doAction('auto'); return; }
  if (isMyServe()) return; // 發球時鎖定其他按鍵
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { doDive(); return; }
  if (e.code === 'KeyE') { doSetOrFake(); return; }
  if (e.code === 'KeyQ') { activateRage(); return; }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
renderer.domElement.addEventListener('mousedown', e => {
  if (gameMode === 'lobby' || e.button !== 0 || isMobile || inputLockTimer > 0) return;
  doAction('auto');
});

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

document.getElementById('mobJump').addEventListener('touchstart', e => { e.preventDefault(); if (inputLockTimer <= 0) doJumpOrBlock(); });
document.getElementById('mobSet').addEventListener('touchstart', e => { e.preventDefault(); if (!isMyServe() && inputLockTimer <= 0) doSetOrFake(); });
document.getElementById('mobDive').addEventListener('touchstart', e => { e.preventDefault(); if (!isMyServe() && inputLockTimer <= 0) { if (energy >= 100) activateRage(); else doDive(); } });
document.getElementById('mobHit').addEventListener('touchstart', e => { e.preventDefault(); if (inputLockTimer <= 0) doAction('auto'); });

function doJumpOrBlock() {
  const me = getMyPlayer(); if (!me) return;
  inputLockTimer = 0.14;
  if (!isMyServe() && me.mesh.position.y > 0.25 && me.mesh.position.distanceTo(ballPos) < 2.2) {
    tryHitBall(me, 'block');
    return;
  }
  if (me.mesh.position.y > 0.05) return;
  const boost = rageTimer > 0 ? 1.16 : 1.0;
  me.vy = 6.3 * curStyle.jumpMult * boost;
  playBeep(190, 340, 0.12, 'sine', 0.1);
}

function doSetOrFake() {
  const me = getMyPlayer(); if (!me) return;
  inputLockTimer = 0.16;
  if (me.mesh.position.y > 0.35) {
    phaseBanner.textContent = '✨ FAKE SPIKE！';
    playBeep(680, 420, 0.1, 'sine', 0.12);
    if (me.mesh.position.distanceTo(ballPos) < 2.4) {
      ballVel.set((Math.random() - 0.5) * 2.0, 2.2, (me.team === 'blue' ? -1 : 1) * 4.2);
      ballCurve = 0; lastTouchTeam = me.team; addEnergy(18);
    }
    return;
  }
  doAction('set');
}

function doDive() {
  const me = getMyPlayer(); if (!me || me.diveTimer > 0) return;
  inputLockTimer = 0.2;
  me.diveTimer = 0.45;
  me.mesh.position.z += (me.team === 'blue' ? -1 : 1) * 1.1;
  playBeep(150, 90, 0.18, 'triangle', 0.15); tryHitBall(me, 'receive', true);
}

function activateRage() {
  if (energy < 100) return;
  inputLockTimer = 0.2;
  energy = 0; addEnergy(0);
  rageTimer = 6.0; shakeTime = 0.22; shakeAmp = 0.15;
  phaseBanner.textContent = `🔥 ${curStyle.name} RAGE MODE！`;
  playEpicSpikeSfx();
}

function doAction(kind) {
  const me = getMyPlayer(); if (!me) return;
  inputLockTimer = 0.16;
  if (isMyServe()) {
    const inGreen = servePos >= 0.58 && servePos <= 0.82;
    serveBall(me, inGreen);
    return;
  }
  if (me.mesh.position.distanceTo(ballPos) < 2.3) {
    if (me.mesh.position.y > 0.35) tryHitBall(me, 'spike');
    else if (kind === 'set') tryHitBall(me, 'set');
    else tryHitBall(me, 'receive');
  }
}

function addEnergy(amount) {
  energy = Math.min(100, energy + amount);
  energyFill.style.width = `${energy}%`; energyVal.textContent = `${Math.round(energy)}%`;
  const ready = energy >= 100;
  ultSlotG.classList.toggle('ready', ready); ultSlotA.classList.toggle('ready', ready);
}

// ✅ 修正後的發球物理：保證飛越球網 (NET_H = 2.43) 並落在對手場內
function serveBall(p, isPerfectGreen = false) {
  ballState = 'live'; lastTouchTeam = p.team;
  p.swingTimer = 0.32;
  const dir = p.team === 'blue' ? -1 : 1;
  const startX = p.mesh.position.x;
  const startY = Math.max(2.15, p.mesh.position.y + 2.1);
  const startZ = p.mesh.position.z;
  ballPos.set(startX, startY, startZ);

  // 目標落點在對手場內 (z 介於 4.2 ~ 6.8)
  const targetX = (Math.random() - 0.5) * 4.5;
  const targetZ = dir * (isPerfectGreen ? 6.5 : 5.0);
  // 飛行總時間（綠色發球更快更低平，普通發球高拋更穩）
  const flightT = isPerfectGreen ? 1.15 : 1.5;

  // 利用拋物線公式反推保證進場的 (vx, vy, vz)
  const vz = (targetZ - startZ) / flightT;
  const vy = (BALL_R - startY - 0.5 * GRAVITY * flightT * flightT) / flightT;
  const vx = (targetX - startX) / flightT;

  ballVel.set(vx, vy, vz);
  ballCurve = (p.isHuman && isPerfectGreen) ? curStyle.curve * 0.4 : 0;

  if (isPerfectGreen) {
    trailColor = 0x4ade80; ultTrailTimer = 0.9;
    hitstopTimer = 0.05; shakeTime = 0.2; shakeAmp = 0.16;
    playBeep(780, 220, 0.22, 'sawtooth', 0.24);
    phaseBanner.textContent = '💚 PERFECT GREEN 發球！';
    if (p.isHuman) addEnergy(28);
  } else {
    playBeep(400, 180, 0.14, 'triangle', 0.18);
    phaseBanner.textContent = '發球開戰';
  }
  serveMeterWrap.style.display = 'none';
}

function tryHitBall(p, action, isDive = false) {
  if (p.actionCd > 0) return;
  p.actionCd = 0.3;
  p.swingTimer = 0.28;
  const dir = p.team === 'blue' ? -1 : 1;
  lastTouchTeam = p.team;

  if (action === 'set') {
    ballVel.set(p.mesh.position.x * -0.15, 6.8, dir * 2.0);
    ballCurve = 0; playBeep(520, 680, 0.1, 'sine', 0.14); if (p.isHuman) addEnergy(20);
  } else if (action === 'receive') {
    ballVel.set(-p.mesh.position.x * 0.25, isDive ? 7.2 : 6.6, dir * (isDive ? 2.6 : 2.2));
    ballCurve = 0; playBeep(300, 180, 0.12, 'triangle', 0.16); if (p.isHuman) addEnergy(isDive ? 30 : 18);
  } else if (action === 'block') {
    const mult = (p.isHuman && curStyle.id === 'iron') ? 1.3 : 1.0;
    ballVel.set((Math.random() - 0.5) * 2.2, -1.2, dir * 5.2 * mult);
    ballCurve = 0; hitstopTimer = 0.045; shakeTime = 0.16; shakeAmp = 0.14;
    playBeep(240, 110, 0.16, 'square', 0.22); if (p.isHuman) addEnergy(28);
  } else if (action === 'spike') {
    const isPerfect = timingActive && timingPos >= 0.64 && timingPos <= 0.86;
    timingActive = false; timingBarWrap.style.display = 'none';
    const aimX = (keys['KeyA'] || mobMoveX < -0.2) ? -3.6 : ((keys['KeyD'] || mobMoveX > 0.2) ? 3.6 : (Math.random() - 0.5) * 2.0);
    ballCurve = p.isHuman ? curStyle.curve : 0;

    if (p.isHuman && isPerfect && (energy >= 100 || rageTimer > 0)) {
      if (energy >= 100) { energy = 0; addEnergy(0); }
      isUltActive = true; ultTimer = 1.6; slowMo = 0.22; ultTrailTimer = 1.4;
      hitstopTimer = 0.075; shakeTime = 0.35; shakeAmp = 0.26;
      trailColor = curStyle.color;
      ultBanner.textContent = `⚡ ${curStyle.name} ⚡`;
      ultBanner.classList.add('show'); playEpicSpikeSfx();
      ballVel.set(aimX, -5.2, dir * 18.0 * curStyle.spikeMult);
      if (peer) sendNet({ type: 'ult', team: p.team });
    } else if (isPerfect) {
      hitstopTimer = 0.05; shakeTime = 0.2; shakeAmp = 0.16; ultTrailTimer = 0.7;
      trailColor = 0xfef08a;
      ballVel.set(aimX, -3.5, dir * 13.0 * (p.isHuman ? curStyle.spikeMult : 1));
      playBeep(760, 200, 0.2, 'sawtooth', 0.24); if (p.isHuman) addEnergy(32);
    } else {
      ballVel.set(aimX * 0.5, -1.6, dir * 9.5);
      playBeep(480, 200, 0.14, 'triangle', 0.18); if (p.isHuman) addEnergy(14);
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
    syncVolleyballStats(myTeam === 'blue' ? scoreBlue : scoreRed, (myTeam === 'blue') === blueWon);
    return;
  }
  serveTeam = team;
  resetServe();
}

function resetServe() {
  ballState = 'serve_ready'; ballCurve = 0; servePos = 0; serveDir = 1;
  serverPlayer = players.find(p => p.team === serveTeam && p.isHuman)
    || players.find(p => p.team === serveTeam);
  if (serverPlayer) {
    const serveZ = serveTeam === 'blue' ? HALF_L + 0.85 : -(HALF_L + 0.85);
    serverPlayer.mesh.position.set(serverPlayer.homeX, 0, serveZ);
    ballPos.set(serverPlayer.mesh.position.x, 1.35, serveZ);
  }
  ballVel.set(0, 0, 0);
  phaseBanner.textContent = `${serveTeam === 'blue' ? '藍隊' : '紅隊'} 站底線發球`;
  if (serverPlayer && !serverPlayer.isHuman && (isHost || !peer)) {
    setTimeout(() => { if (ballState === 'serve_ready' && serverPlayer && !serverPlayer.isHuman) serveBall(serverPlayer, Math.random() < 0.35); }, 1300);
  }
}

function startHUD() {
  lobbyEl.style.display = 'none'; hudEl.style.display = 'block';
  if (isMobile) mobileControls.style.display = 'block';
}

function setupPractice(type) {
  gameMode = 'practice'; practiceType = type; is1v1 = false; startHUD(); buildTeams();
  const me = getMyPlayer(); ballState = 'live';
  if (type === 'serve') { serveTeam = myTeam; resetServe(); phaseBanner.textContent = '練習：底線發球（綠色區間最強）'; }
  else if (type === 'receive') { me.mesh.position.set(0, 0, 5.2); ballPos.set(0, 3.2, -7.5); ballVel.set((Math.random() - 0.5) * 2.5, 4.2, 8.8); phaseBanner.textContent = '練習：接球'; }
  else if (type === 'set') { me.mesh.position.set(0.5, 0, 2.5); ballPos.set(0, 2.2, 6.8); ballVel.set(0.2, 6.2, -3.2); phaseBanner.textContent = '練習：舉球'; }
  else if (type === 'spike') { me.mesh.position.set(-2.5, 0, 2.8); ballPos.set(-2.3, 1.8, 2.2); ballVel.set(0, 5.8, 0); energy = 100; addEnergy(0); phaseBanner.textContent = '練習：扣球（已滿能量！）'; }
  else if (type === 'block') { me.mesh.position.set(0, 0, 1.0); ballPos.set(0, 3.4, -1.6); ballVel.set(0, -2.5, 5.2); phaseBanner.textContent = '練習：攔網'; }
}

function sendNet(msg) {
  const payload = { ...msg, from: myPeerId };
  if (isHost) clientConns.forEach(c => { if (c.open) c.send(payload); });
  else if (hostConn && hostConn.open) hostConn.send(payload);
}
function handleNet(data) {
  if (isHost) clientConns.forEach((c, cid) => { if (cid !== data.from && c.open) c.send(data); });
  if (data.type === 'ult') {
    isUltActive = true; ultTimer = 1.6; slowMo = 0.22; ultTrailTimer = 1.4;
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
  is1v1 = false; gameMode = 'match'; scoreBlue = 0; scoreRed = 0; scoreBlueEl.textContent = 0; scoreRedEl.textContent = 0;
  roomBadge.textContent = '6v6 AI 對戰'; startHUD(); buildTeams(); resetServe();
});
document.getElementById('btnVs1v1').addEventListener('click', () => {
  myNick = nickInput.value.trim() || '玩家'; myTeam = document.getElementById('teamSelect').value;
  is1v1 = true; gameMode = 'match'; scoreBlue = 0; scoreRed = 0; scoreBlueEl.textContent = 0; scoreRedEl.textContent = 0;
  roomBadge.textContent = '1v1 單挑'; startHUD(); buildTeams(); resetServe();
});
document.getElementById('btnHost').addEventListener('click', () => {
  myNick = nickInput.value.trim() || '房主'; myTeam = document.getElementById('teamSelect').value;
  is1v1 = false; const code = Math.floor(1000 + Math.random() * 9000).toString();
  isHost = true; peer = new Peer(ROOM_PREFIX + code);
  peer.on('open', id => { myPeerId = id; gameMode = 'match'; roomBadge.textContent = `房號 ${code}`; startHUD(); buildTeams(); resetServe(); });
  peer.on('connection', conn => { conn.on('open', () => clientConns.set(conn.peer, conn)); conn.on('data', d => handleNet(d)); });
});
document.getElementById('btnJoin').addEventListener('click', () => {
  const code = document.getElementById('roomCodeInput').value.trim(); if (!code) return;
  myNick = nickInput.value.trim() || '挑戰者'; myTeam = document.getElementById('teamSelect').value;
  is1v1 = false; isHost = false; peer = new Peer();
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

function updatePlayerAnimation(p, dt) {
  const u = p.mesh.userData;
  const moveDist = Math.hypot(p.mesh.position.x - p.prevX, p.mesh.position.z - p.prevZ);
  p.prevX = p.mesh.position.x; p.prevZ = p.mesh.position.z;
  const isMoving = moveDist > 0.008;
  const inAir = p.mesh.position.y > 0.12;

  if (p.diveTimer > 0) {
    u.body.rotation.x = THREE.MathUtils.lerp(u.body.rotation.x, 1.35, 0.3);
    u.leftArm.rotation.x = -2.8; u.rightArm.rotation.x = -2.8;
    u.leftLeg.rotation.x = 0.4; u.rightLeg.rotation.x = 0.4;
    return;
  }
  if (p.swingTimer > 0) {
    p.swingTimer -= dt;
    u.body.rotation.x = THREE.MathUtils.lerp(u.body.rotation.x, 0.32, 0.35);
    u.rightArm.rotation.x = THREE.MathUtils.lerp(u.rightArm.rotation.x, -0.5, 0.45);
    u.leftArm.rotation.x = THREE.MathUtils.lerp(u.leftArm.rotation.x, 0.6, 0.3);
    return;
  }
  if (inAir) {
    u.body.rotation.x = THREE.MathUtils.lerp(u.body.rotation.x, -0.22, 0.18);
    u.leftArm.rotation.x = THREE.MathUtils.lerp(u.leftArm.rotation.x, -2.7, 0.22);
    u.rightArm.rotation.x = THREE.MathUtils.lerp(u.rightArm.rotation.x, -3.0, 0.22);
    u.leftLeg.rotation.x = THREE.MathUtils.lerp(u.leftLeg.rotation.x, 0.35, 0.2);
    u.rightLeg.rotation.x = THREE.MathUtils.lerp(u.rightLeg.rotation.x, -0.25, 0.2);
  } else if (isMoving) {
    p.animPhase += dt * 13;
    const s = Math.sin(p.animPhase);
    u.body.rotation.x = THREE.MathUtils.lerp(u.body.rotation.x, 0.12, 0.2);
    u.leftArm.rotation.x = s * 0.85; u.rightArm.rotation.x = -s * 0.85;
    u.leftLeg.rotation.x = -s * 0.85; u.rightLeg.rotation.x = s * 0.85;
  } else {
    p.animPhase += dt * 2.5;
    u.body.position.y = Math.sin(p.animPhase) * 0.025;
    u.body.rotation.x = THREE.MathUtils.lerp(u.body.rotation.x, 0, 0.15);
    u.leftArm.rotation.x = THREE.MathUtils.lerp(u.leftArm.rotation.x, 0.15, 0.15);
    u.rightArm.rotation.x = THREE.MathUtils.lerp(u.rightArm.rotation.x, 0.15, 0.15);
    u.leftLeg.rotation.x = THREE.MathUtils.lerp(u.leftLeg.rotation.x, 0, 0.15);
    u.rightLeg.rotation.x = THREE.MathUtils.lerp(u.rightLeg.rotation.x, 0, 0.15);
  }
}

let lastTime = performance.now(), lastSync = 0;
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min((now - lastTime) / 1000, 0.05); lastTime = now;

  if (inputLockTimer > 0) inputLockTimer -= rawDt;
  if (hitstopTimer > 0) { hitstopTimer -= rawDt; renderer.render(scene, camera); return; }
  const dt = rawDt * slowMo;
  if (rageTimer > 0) rageTimer -= rawDt;

  for (let i = trails.length - 1; i >= 0; i--) {
    const t = trails[i]; t.life -= rawDt;
    if (t.life <= 0) { scene.remove(t.mesh); trails.splice(i, 1); continue; }
    t.mesh.material.opacity = (t.life / t.maxLife) * 0.65;
    t.mesh.scale.setScalar(t.life / t.maxLife);
  }

  if (gameMode !== 'lobby') {
    const me = getMyPlayer();
    const servingNow = isMyServe();

    if (me) {
      if (!servingNow) {
        const speed = rageTimer > 0 ? 6.4 : 5.2;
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
      } else {
        ballPos.set(me.mesh.position.x, me.mesh.position.y + 1.35, me.mesh.position.z);
        servePos += serveDir * rawDt * 1.15;
        if (servePos >= 1) { servePos = 1; serveDir = -1; }
        if (servePos <= 0) { servePos = 0; serveDir = 1; }
        serveCursor.style.top = `${(1 - servePos) * 92}%`;
      }

      const inAir = me.mesh.position.y > 0.2;
      serveMeterWrap.style.display = servingNow ? 'block' : 'none';
      serveSkills.style.display = servingNow ? 'flex' : 'none';
      groundSkills.style.display = (!servingNow && !inAir) ? 'flex' : 'none';
      airSkills.style.display = (!servingNow && inAir) ? 'flex' : 'none';
      mobSetBtn.disabled = servingNow;
      mobDiveBtn.disabled = servingNow;

      statePill.textContent = servingNow ? 'SERVE 底線發球' : (inAir ? 'AIR 空中狀態' : 'GROUND 地面狀態');
      statePill.className = servingNow ? 'serve' : (inAir ? 'air' : '');

      if (!servingNow && inAir && ballPos.y > 1.7 && me.mesh.position.distanceTo(ballPos) < 3.8) {
        timingActive = true; timingBarWrap.style.display = 'block';
        timingPos += timingDir * rawDt * 1.4;
        if (timingPos >= 1) { timingPos = 1; timingDir = -1; }
        if (timingPos <= 0) { timingPos = 0; timingDir = 1; }
        timingCursor.style.top = `${(1 - timingPos) * 92}%`;
      } else { timingActive = false; timingBarWrap.style.display = 'none'; }
    }

    players.forEach(p => {
      if (p.actionCd > 0) p.actionCd -= rawDt;
      if (p.diveTimer > 0) p.diveTimer -= rawDt;
      if (p.mesh.position.y > 0 || p.vy > 0) { p.vy += GRAVITY * dt; p.mesh.position.y += p.vy * dt; if (p.mesh.position.y <= 0) { p.mesh.position.y = 0; p.vy = 0; } }
      updatePlayerAnimation(p, rawDt);

      if (p.isAI && ballState === 'live' && (isHost || !peer)) {
        const sameSide = (p.team === 'blue' && ballPos.z > 0) || (p.team === 'red' && ballPos.z < 0);
        const tx = sameSide ? ballPos.x : p.homeX, tz = sameSide ? ballPos.z : p.homeZ;
        const dHome = Math.hypot(tx - p.mesh.position.x, tz - p.mesh.position.z);
        if (dHome > 0.35 && dHome < 5.5) {
          p.mesh.position.x += ((tx - p.mesh.position.x) / dHome) * 3.4 * dt;
          p.mesh.position.z += ((tz - p.mesh.position.z) / dHome) * 3.4 * dt;
        }
        if (p.mesh.position.distanceTo(ballPos) < 1.8 && sameSide && lastTouchTeam !== p.team) tryHitBall(p, Math.abs(ballPos.z) < 2.2 ? 'spike' : 'receive');
      }
    });

    if (ballState === 'live') {
      ballVel.x += ballCurve * dt;
      ballVel.y += GRAVITY * dt;
      ballPos.addScaledVector(ballVel, dt);
      ball.rotation.x += ballVel.z * dt * 0.45;
      if (ultTrailTimer > 0) { ultTrailTimer -= rawDt; spawnBallTrail(ballPos, trailColor, 1.2); }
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
    updateLandingIndicator();

    if (peer && now - lastSync > 50) {
      lastSync = now;
      if (me) sendNet({ type: 'pstate', pid: me.id, x: me.mesh.position.x, y: me.mesh.position.y, z: me.mesh.position.z });
      if (isHost) sendNet({ type: 'ball', p: ballPos.toArray(), v: ballVel.toArray(), sb: scoreBlue, sr: scoreRed });
    }

    if (isUltActive) {
      ultTimer -= rawDt; const a = now * 0.0035;
      camera.position.set(ballPos.x + Math.cos(a) * 4.8, ballPos.y + 1.6, ballPos.z + Math.sin(a) * 4.8);
      camera.lookAt(ballPos);
      if (ultTimer <= 0) { isUltActive = false; slowMo = 1.0; ultBanner.classList.remove('show'); }
    } else if (me) {
      camera.position.lerp(new THREE.Vector3(me.mesh.position.x * 0.55, 6.2, me.team === 'blue' ? 14.8 : -14.8), 0.12);
      camera.lookAt(0, 1.4, me.team === 'blue' ? 0.5 : -0.5);
    }
    if (shakeTime > 0) {
      shakeTime -= rawDt;
      camera.position.x += (Math.random() - 0.5) * shakeAmp;
      camera.position.y += (Math.random() - 0.5) * shakeAmp;
    }
  }
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
animate(performance.now());