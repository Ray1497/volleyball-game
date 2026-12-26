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

function addEnergy(amount) {
  energy = Math.min(100, energy + amount);
  document.getElementById('energyFill').style.width = `${energy}%`;
  document.getElementById('energyVal').textContent = `${Math.round(energy)}%`;
  const ready = energy >= 100;
  document.getElementById('ultSlotG').classList.toggle('ready', ready);
  document.getElementById('ultSlotA').classList.toggle('ready', ready);
}

// 拋物線反推：保證飛越 2.43m 球網並落在對手半場內
function serveBall(p, isPerfectGreen = false) {
  ballState = 'live';
  lastTouchTeam = p.team;
  p.swingTimer = 0.32;
  const dir = p.team === 'blue' ? -1 : 1;
  const startX = p.mesh.position.x;
  const startY = Math.max(2.2, p.mesh.position.y + 2.1);
  const startZ = p.mesh.position.z;
  ballPos.set(startX, startY, startZ);

  const targetX = (Math.random() - 0.5) * 4.5;
  const targetZ = dir * (isPerfectGreen ? 6.4 : 4.8);
  const flightT = isPerfectGreen ? 1.15 : 1.5;

  const vz = (targetZ - startZ) / flightT;
  const vy = (BALL_R - startY - 0.5 * GRAVITY * flightT * flightT) / flightT;
  const vx = (targetX - startX) / flightT;

  ballVel.set(vx, vy, vz);
  ballCurve = (p.isHuman && isPerfectGreen) ? curStyle.curve * 0.4 : 0;

  if (isPerfectGreen) {
    trailColor = 0x4ade80; ultTrailTimer = 0.9;
    hitstopTimer = 0.05; shakeTime = 0.2; shakeAmp = 0.16;
    playBeep(780, 220, 0.22, 'sawtooth', 0.24);
    document.getElementById('phaseBanner').textContent = '💚 PERFECT GREEN 發球！';
    if (p.isHuman) addEnergy(28);
  } else {
    playBeep(400, 180, 0.14, 'triangle', 0.18);
    document.getElementById('phaseBanner').textContent = '發球開戰';
  }
  document.getElementById('serveMeterWrap').style.display = 'none';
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
    timingActive = false;
    document.getElementById('timingBarWrap').style.display = 'none';
    const aimX = (keys['KeyA'] || mobMoveX < -0.2) ? -3.6 : ((keys['KeyD'] || mobMoveX > 0.2) ? 3.6 : (Math.random() - 0.5) * 2.0);
    ballCurve = p.isHuman ? curStyle.curve : 0;

    if (p.isHuman && isPerfect && (energy >= 100 || rageTimer > 0)) {
      if (energy >= 100) { energy = 0; addEnergy(0); }
      isUltActive = true; ultTimer = 1.6; slowMo = 0.22; ultTrailTimer = 1.4;
      hitstopTimer = 0.075; shakeTime = 0.35; shakeAmp = 0.26;
      trailColor = curStyle.color;
      const b = document.getElementById('ultBanner');
      b.textContent = `⚡ ${curStyle.name} ⚡`;
      b.classList.add('show');
      playEpicSpikeSfx();
      ballVel.set(aimX, -5.2, dir * 18.0 * curStyle.spikeMult);
      if (peer && typeof sendNet === 'function') sendNet({ type: 'ult', team: p.team });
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
  document.getElementById('phaseBanner').textContent = `${serveTeam === 'blue' ? '藍隊' : '紅隊'} 站底線發球`;
  if (serverPlayer && !serverPlayer.isHuman && (isHost || !peer)) {
    setTimeout(() => {
      if (ballState === 'serve_ready' && serverPlayer && !serverPlayer.isHuman) {
        serveBall(serverPlayer, Math.random() < 0.35);
      }
    }, 1300);
  }
}

function awardPoint(team) {
  if (gameMode === 'practice') { setupPractice(practiceType); return; }
  if (team === 'blue') scoreBlue++; else scoreRed++;
  document.getElementById('scoreBlue').textContent = scoreBlue;
  document.getElementById('scoreRed').textContent = scoreRed;
  playBeep(440, 880, 0.25, 'triangle', 0.2);

  if (scoreBlue >= WIN_SCORE || scoreRed >= WIN_SCORE) {
    const blueWon = scoreBlue >= WIN_SCORE;
    document.getElementById('winTitle').textContent = blueWon ? '🏆 藍隊獲勝！' : '🏆 紅隊獲勝！';
    document.getElementById('winScore').textContent = `${scoreBlue} : ${scoreRed}`;
    document.getElementById('winModal').style.display = 'flex';
    ballState = 'dead';
    syncVolleyballStats(myTeam === 'blue' ? scoreBlue : scoreRed, (myTeam === 'blue') === blueWon);
    return;
  }
  serveTeam = team;
  resetServe();
}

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