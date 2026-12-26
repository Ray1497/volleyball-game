const lobbyEl = document.getElementById('lobby');
const hudEl = document.getElementById('hud');
const nickInput = document.getElementById('nickInput');
const lobbyStatus = document.getElementById('lobbyStatus');
const roomBadge = document.getElementById('roomBadge');
const mobileControls = document.getElementById('mobileControls');

if (cloudUser) nickInput.value = cloudUser;

function updateStyleUI() {
  const nameEl = document.getElementById('curStyleName');
  nameEl.textContent = curStyle.name;
  nameEl.style.color = curStyle.rarity === 'SSR' ? '#4ade80' : (curStyle.rarity === 'SR' ? '#c084fc' : '#facc15');
  document.getElementById('curStyleDesc').textContent = curStyle.desc;
  document.getElementById('hudStyleTag').textContent = `${curStyle.rarity} ${curStyle.id.toUpperCase()}`;
  const me = getMyPlayer();
  if (me) me.mesh.userData.ringMat.color.setHex(getRarityColorHex(curStyle.rarity));
}

function startHUD() {
  lobbyEl.style.display = 'none';
  hudEl.style.display = 'block';
  if (isMobile) mobileControls.style.display = 'block';
}

function backToLobby() {
  gameMode = 'lobby';
  hudEl.style.display = 'none';
  document.getElementById('winModal').style.display = 'none';
  mobileControls.style.display = 'none';
  lobbyEl.style.display = 'flex';
  if (peer) { peer.destroy(); peer = null; }
  refreshHubBadge();
}

function setupPractice(type) {
  gameMode = 'practice'; practiceType = type; is1v1 = false; startHUD(); buildTeams();
  const me = getMyPlayer(); ballState = 'live'; comboCount = 0;
  const banner = document.getElementById('phaseBanner');
  if (type === 'serve') { serveTeam = myTeam; resetServe(); banner.textContent = '練習：發球（原地按F飄球 / 起跳按F跳發）'; }
  else if (type === 'receive') { me.mesh.position.set(0, 0, 5.2); ballPos.set(0, 3.2, -7.5); ballVel.set((Math.random() - 0.5) * 2.5, 4.2, 8.8); banner.textContent = '練習：接球'; }
  else if (type === 'set') { me.mesh.position.set(0.5, 0, 2.5); ballPos.set(0, 2.2, 6.8); ballVel.set(0.2, 6.2, -3.2); banner.textContent = '練習：舉球'; }
  else if (type === 'spike') { me.mesh.position.set(-2.5, 0, 2.8); ballPos.set(-2.3, 1.8, 2.2); ballVel.set(0, 5.8, 0); energy = 100; addEnergy(0); comboCount = 2; comboTeam = myTeam; banner.textContent = '練習：扣球（已滿能量 + Combo x3 準備！）'; }
  else if (type === 'block') { me.mesh.position.set(0, 0, 1.0); ballPos.set(0, 3.4, -1.6); ballVel.set(0, -2.5, 5.2); banner.textContent = '練習：攔網'; }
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
    document.getElementById('ultBanner').classList.add('show');
    playEpicSpikeSfx();
  } else if (data.type === 'ball' && !isHost) {
    ballPos.fromArray(data.p); ballVel.fromArray(data.v);
    scoreBlue = data.sb; scoreRed = data.sr;
    document.getElementById('scoreBlue').textContent = scoreBlue;
    document.getElementById('scoreRed').textContent = scoreRed;
  } else if (data.type === 'pstate') {
    const p = players.find(pl => pl.id === data.pid);
    if (p && !p.isHuman) p.mesh.position.set(data.x, data.y, data.z);
  }
}

// 抽流派（加入 0.8 秒轉輪滾動動畫）
document.getElementById('btnRollStyle').addEventListener('click', async () => {
  if (isRolling) return;
  if (!(await spendXpForRoll(ROLL_COST))) return;
  isRolling = true;
  const finalStyle = rollWeightedStyle();
  const nameEl = document.getElementById('curStyleName');
  let ticks = 0;
  const timer = setInterval(() => {
    const tmp = STYLES[ticks % STYLES.length];
    nameEl.textContent = tmp.name;
    nameEl.style.color = tmp.rarity === 'SSR' ? '#4ade80' : (tmp.rarity === 'SR' ? '#c084fc' : '#facc15');
    playBeep(360 + ticks * 30, 420 + ticks * 30, 0.05, 'triangle', 0.08);
    ticks++;
    if (ticks >= 10) {
      clearInterval(timer);
      curStyle = finalStyle;
      updateStyleUI();
      lobbyStatus.textContent = `🎉 抽到 ${curStyle.name}（機率 ${curStyle.weight}%｜-${ROLL_COST} XP）`;
      playBeep(curStyle.rarity === 'SSR' ? 880 : 540, 1080, 0.22, 'triangle', 0.2);
      isRolling = false;
    }
  }, 75);
});

document.getElementById('btnVsAI').addEventListener('click', () => {
  myNick = nickInput.value.trim() || '玩家';
  myTeam = document.getElementById('teamSelect').value;
  is1v1 = false; gameMode = 'match'; scoreBlue = 0; scoreRed = 0;
  document.getElementById('scoreBlue').textContent = 0;
  document.getElementById('scoreRed').textContent = 0;
  roomBadge.textContent = '6v6 AI 對戰';
  startHUD(); buildTeams(); resetServe();
});

document.getElementById('btnVs1v1').addEventListener('click', () => {
  myNick = nickInput.value.trim() || '玩家';
  myTeam = document.getElementById('teamSelect').value;
  is1v1 = true; gameMode = 'match'; scoreBlue = 0; scoreRed = 0;
  document.getElementById('scoreBlue').textContent = 0;
  document.getElementById('scoreRed').textContent = 0;
  roomBadge.textContent = '1v1 單挑';
  startHUD(); buildTeams(); resetServe();
});

document.getElementById('btnHost').addEventListener('click', () => {
  myNick = nickInput.value.trim() || '房主';
  myTeam = document.getElementById('teamSelect').value;
  is1v1 = false; const code = Math.floor(1000 + Math.random() * 9000).toString();
  isHost = true; peer = new Peer(ROOM_PREFIX + code);
  peer.on('open', id => { myPeerId = id; gameMode = 'match'; roomBadge.textContent = `房號 ${code}`; startHUD(); buildTeams(); resetServe(); });
  peer.on('connection', conn => { conn.on('open', () => clientConns.set(conn.peer, conn)); conn.on('data', d => handleNet(d)); });
});

document.getElementById('btnJoin').addEventListener('click', () => {
  const code = document.getElementById('roomCodeInput').value.trim(); if (!code) return;
  myNick = nickInput.value.trim() || '挑戰者';
  myTeam = document.getElementById('teamSelect').value;
  is1v1 = false; isHost = false; peer = new Peer();
  peer.on('open', id => {
    myPeerId = id; hostConn = peer.connect(ROOM_PREFIX + code);
    hostConn.on('open', () => { gameMode = 'match'; roomBadge.textContent = `房號 ${code}`; startHUD(); buildTeams(); });
    hostConn.on('data', d => handleNet(d));
  });
});

document.querySelectorAll('[data-practice]').forEach(btn => {
  btn.addEventListener('click', () => {
    myTeam = document.getElementById('teamSelect').value;
    setupPractice(btn.dataset.practice);
  });
});

document.getElementById('btnExit').addEventListener('click', backToLobby);
document.getElementById('btnBackLobby').addEventListener('click', backToLobby);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// 主迴圈
let lastTime = performance.now(), lastSync = 0;
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min((now - lastTime) / 1000, 0.05); lastTime = now;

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
        document.getElementById('serveCursor').style.top = `${(1 - servePos) * 92}%`;
      }

      const inAir = me.mesh.position.y > 0.2;
      document.getElementById('serveMeterWrap').style.display = servingNow ? 'block' : 'none';
      document.getElementById('serveSkills').style.display = servingNow ? 'flex' : 'none';
      document.getElementById('groundSkills').style.display = (!servingNow && !inAir) ? 'flex' : 'none';
      document.getElementById('airSkills').style.display = (!servingNow && inAir) ? 'flex' : 'none';
      document.getElementById('mobSet').disabled = servingNow;
      document.getElementById('mobDive').disabled = servingNow;

      const statePill = document.getElementById('statePill');
      statePill.textContent = servingNow ? 'SERVE 底線發球（跳起F跳發 / 原地F飄球）' : (inAir ? 'AIR 空中狀態' : 'GROUND 地面狀態');
      statePill.className = servingNow ? 'serve' : (inAir ? 'air' : '');

      if (!servingNow && inAir && ballPos.y > 1.7 && me.mesh.position.distanceTo(ballPos) < 3.8) {
        timingActive = true;
        document.getElementById('timingBarWrap').style.display = 'block';
        timingPos += timingDir * rawDt * 1.4;
        if (timingPos >= 1) { timingPos = 1; timingDir = -1; }
        if (timingPos <= 0) { timingPos = 0; timingDir = 1; }
        document.getElementById('timingCursor').style.top = `${(1 - timingPos) * 92}%`;
      } else {
        timingActive = false;
        document.getElementById('timingBarWrap').style.display = 'none';
      }
    }

    // 所有人物理與動畫更新
    players.forEach(p => {
      if (p.actionCd > 0) p.actionCd -= rawDt;
      if (p.diveTimer > 0) p.diveTimer -= rawDt;
      if (p.mesh.position.y > 0 || p.vy > 0) {
        p.vy += GRAVITY * dt;
        p.mesh.position.y += p.vy * dt;
        if (p.mesh.position.y <= 0) { p.mesh.position.y = 0; p.vy = 0; }
      }
      updatePlayerAnimation(p, rawDt);
    });

    // 超強 AI 分工跑位與決策
    if (isHost || !peer) updateSmartAI(dt);

    if (ballState === 'live') {
      if (floatServeTimer > 0) {
        floatServeTimer -= dt;
        ballVel.x += Math.sin(now * 0.015) * 3.8 * dt; // 飄球左右晃動
      }
      ballVel.x += ballCurve * dt;
      ballVel.y += GRAVITY * dt;
      ballPos.addScaledVector(ballVel, dt);
      ball.rotation.x += ballVel.z * dt * 0.45;
      if (ultTrailTimer > 0) {
        ultTrailTimer -= rawDt;
        spawnBallTrail(ballPos, trailColor, 1.2);
      } else if (curStyle.rarity === 'SSR' && lastTouchTeam === myTeam) {
        spawnBallTrail(ballPos, 0x4ade80, 0.75); // SSR 專屬綠色微拖尾
      }
      if (Math.abs(ballPos.z) < BALL_R + 0.08 && ballPos.y < NET_H && Math.abs(ballPos.x) < COURT_W / 2 + 0.3) {
        ballVel.z *= -0.55;
        ballPos.z = ballPos.z >= 0 ? BALL_R + 0.09 : -(BALL_R + 0.09);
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
      if (ultTimer <= 0) {
        isUltActive = false; slowMo = 1.0;
        document.getElementById('ultBanner').classList.remove('show');
      }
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

// 啟動
updateStyleUI();
refreshHubBadge();
animate(performance.now());