function predictLandingPoint() {
  if (ballState !== 'live' || ballPos.y <= BALL_R + 0.05) return null;
  const a = 0.5 * GRAVITY, b = ballVel.y, c = ballPos.y - BALL_R;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t <= 0 || t > 5) return null;
  return {
    x: ballPos.x + ballVel.x * t + 0.5 * ballCurve * t * t,
    z: ballPos.z + ballVel.z * t,
    t
  };
}

function updateLandingIndicator() {
  const pred = predictLandingPoint();
  if (!pred) {
    landingRing.visible = false;
    landingBeam.visible = false;
    return;
  }
  landingRing.position.set(pred.x, 0.03, pred.z);
  landingRing.visible = true;

  const showBeam = ballVel.y > 0.5 && ballPos.y > 1.8 && Math.abs(pred.z) < 4.5;
  landingBeam.visible = showBeam;
  if (showBeam) {
    landingBeam.position.set(pred.x, 2.4, pred.z);
    landingBeam.material.color.setHex(comboCount >= 2 ? 0xfacc15 : 0x38bdf8);
  }
}

function addEnergy(amount) {
  energy = Math.min(100, energy + amount);
  document.getElementById('energyFill').style.width = `${energy}%`;
  document.getElementById('energyVal').textContent = `${Math.round(energy)}%`;
  const ready = energy >= 100;
  document.getElementById('ultSlotG').classList.toggle('ready', ready);
  document.getElementById('ultSlotA').classList.toggle('ready', ready);
}

function serveBall(p, isPerfectGreen = false) {
  ballState = 'live';
  lastTouchTeam = p.team;
  comboTeam = p.team;
  comboCount = 0;
  p.swingTimer = 0.32;

  const isJumpServe = p.mesh.position.y > 0.25;
  const dir = p.team === 'blue' ? -1 : 1;
  const startX = p.mesh.position.x;
  const startY = Math.max(2.2, p.mesh.position.y + 2.05);
  const startZ = p.mesh.position.z;
  ballPos.set(startX, startY, startZ);

  const targetX = (Math.random() - 0.5) * 4.8;
  const targetZ = dir * (isPerfectGreen ? 6.6 : 5.0);
  const flightT = isJumpServe ? (isPerfectGreen ? 0.95 : 1.18) : (isPerfectGreen ? 1.25 : 1.5);

  const vz = (targetZ - startZ) / flightT;
  const vy = (BALL_R - startY - 0.5 * GRAVITY * flightT * flightT) / flightT;
  const vx = (targetX - startX) / flightT;

  ballVel.set(vx, vy, vz);
  floatServeTimer = (!isJumpServe) ? 1.3 : 0;
  ballCurve = (p.isHuman && isPerfectGreen) ? curStyle.curve * 0.45 : 0;

  const banner = document.getElementById('phaseBanner');
  if (isJumpServe && isPerfectGreen) {
    trailColor = 0x4ade80; ultTrailTimer = 1.0;
    hitstopTimer = 0.055; shakeTime = 0.24; shakeAmp = 0.18;
    playBeep(820, 200, 0.24, 'sawtooth', 0.25);
    banner.textContent = '💥 PERFECT JUMP SERVE 暴扣跳發！';
    if (p.isHuman) addEnergy(32);
  } else if (isJumpServe) {
    playBeep(560, 200, 0.16, 'triangle', 0.2);
    banner.textContent = 'JUMP SERVE 跳發！';
  } else if (isPerfectGreen) {
    trailColor = 0x38bdf8; ultTrailTimer = 0.85;
    playBeep(680, 280, 0.18, 'sine', 0.2);
    banner.textContent = '🌀 FLOAT SERVE 完美飄球！';
    if (p.isHuman) addEnergy(24);
  } else {
    playBeep(400, 180, 0.14, 'triangle', 0.18);
    banner.textContent = '發球開戰';
  }
  document.getElementById('serveMeterWrap').style.display = 'none';
}

function tryHitBall(p, action, isDive = false) {
  if (p.actionCd > 0) return;
  p.actionCd = 0.28;
  p.swingTimer = 0.28;
  const dir = p.team === 'blue' ? -1 : 1;
  const banner = document.getElementById('phaseBanner');

  if (comboTeam !== p.team) {
    comboTeam = p.team;
    comboCount = 1;
  } else {
    comboCount = Math.min(3, comboCount + 1);
  }
  lastTouchTeam = p.team;

  if (action === 'set') {
    const attacker = players.find(pl => pl.team === p.team && (pl.role === 'OH' || pl.role === 'OP') && pl !== p) || p;
    const tx = attacker.isHuman ? attacker.mesh.position.x : (Math.random() < 0.5 ? -2.6 : 2.6);
    const tz = p.team === 'blue' ? 1.8 : -1.8;
    const flightT = 1.05;
    const vx = (tx - ballPos.x) / flightT;
    const vz = (tz - ballPos.z) / flightT;
    const vy = (3.3 - ballPos.y - 0.5 * GRAVITY * flightT * flightT) / flightT;
    ballVel.set(vx, vy, vz);
    ballCurve = 0; floatServeTimer = 0;
    playBeep(520, 720, 0.1, 'sine', 0.14);
    if (p.isHuman) addEnergy(20);
    banner.textContent = `⬆️ SET 舉球！COMBO x${comboCount}`;
  } else if (action === 'receive') {
    const setterX = p.team === 'blue' ? 1.2 : -1.2;
    const setterZ = p.team === 'blue' ? 2.4 : -2.4;
    const flightT = isDive ? 1.15 : 1.05;
    const vx = (setterX - ballPos.x) / flightT;
    const vz = (setterZ - ballPos.z) / flightT;
    const vy = (2.8 - ballPos.y - 0.5 * GRAVITY * flightT * flightT) / flightT;
    ballVel.set(vx, vy, vz);
    ballCurve = 0; floatServeTimer = 0;
    playBeep(300, 180, 0.12, 'triangle', 0.16);
    if (p.isHuman) addEnergy(isDive ? 32 : 18);
    banner.textContent = isDive ? `🦅 飛撲救球！COMBO x${comboCount}` : `BUMP 接球！COMBO x${comboCount}`;
  } else if (action === 'block') {
    const mult = (p.isHuman && curStyle.id === 'iron') ? 1.35 : 1.08;
    ballVel.set((Math.random() - 0.5) * 2.4, -1.6, dir * 6.2 * mult);
    ballCurve = 0; floatServeTimer = 0;
    hitstopTimer = 0.045; shakeTime = 0.18; shakeAmp = 0.15;
    playBeep(240, 110, 0.16, 'square', 0.22);
    if (p.isHuman) addEnergy(30);
    banner.textContent = '🛡️ SHUTDOWN BLOCK 完美攔網！';
  } else if (action === 'spike') {
    const isPerfect = p.isHuman ? (timingActive && timingPos >= 0.64 && timingPos <= 0.86) : (Math.random() < 0.45);
    if (p.isHuman) {
      timingActive = false;
      document.getElementById('timingBarWrap').style.display = 'none';
    }

    const comboMult = comboCount >= 3 ? 1.35 : 1.0;
    const camDir = p.team === 'blue' ? 1 : -1;
    const aimX = p.isHuman
      ? ((keys['KeyA'] || mobMoveX < -0.2) ? -3.6 * camDir : ((keys['KeyD'] || mobMoveX > 0.2) ? 3.6 * camDir : (Math.random() - 0.5) * 2.2))
      : ((Math.random() < 0.5 ? -1 : 1) * (1.8 + Math.random() * 1.9));
    ballCurve = p.isHuman ? curStyle.curve : 0;
    floatServeTimer = 0;

    if (p.isHuman && isPerfect && (energy >= 100 || rageTimer > 0)) {
      if (energy >= 100) { energy = 0; addEnergy(0); }
      isUltActive = true; ultTimer = 1.6; slowMo = 0.22; ultTrailTimer = 1.4;
      hitstopTimer = 0.075; shakeTime = 0.35; shakeAmp = 0.26;
      trailColor = curStyle.color;
      const b = document.getElementById('ultBanner');
      b.textContent = `⚡ ${curStyle.name} ${comboCount >= 3 ? 'COMBO x3' : ''} ⚡`;
      b.classList.add('show');
      playEpicSpikeSfx();
      ballVel.set(aimX, -5.2, dir * 17.5 * curStyle.spikeMult * comboMult);
      if (peer && typeof sendNet === 'function') sendNet({ type: 'ult', team: p.team });
    } else if (isPerfect) {
      hitstopTimer = 0.05; shakeTime = 0.2; shakeAmp = 0.16; ultTrailTimer = 0.75;
      trailColor = comboCount >= 3 ? 0xf97316 : 0xfef08a;
      ballVel.set(aimX, -3.4, dir * 13.0 * (p.isHuman ? curStyle.spikeMult : 1.05) * comboMult);
      playBeep(760, 200, 0.2, 'sawtooth', 0.24);
      if (p.isHuman) addEnergy(comboCount >= 3 ? 42 : 30);
      banner.textContent = comboCount >= 3 ? '🔥 COMBO x3 完美扣殺！' : '⚡ PERFECT SPIKE！';
    } else {
      ballVel.set(aimX * 0.6, -1.8, dir * 9.8 * comboMult);
      playBeep(480, 200, 0.14, 'triangle', 0.18);
      if (p.isHuman) addEnergy(15);
    }
    comboCount = 0;
  }
}

function targetClampX(x, limit = COURT_W / 2 + 0.6) {
  return THREE.MathUtils.clamp(x, -limit, limit);
}
function targetClampZ(z, team) {
  return team === 'blue'
    ? THREE.MathUtils.clamp(z, 0.5, HALF_L + 0.8)
    : THREE.MathUtils.clamp(z, -HALF_L - 0.8, -0.5);
}

// 高速移動 + 嚴格角色分工 AI
function updateSmartAI(dt) {
  const pred = predictLandingPoint();

  ['blue', 'red'].forEach(team => {
    const teamAIs = players.filter(p => p.team === team && p.isAI);
    if (teamAIs.length === 0) return;

    const ballOnSide = (team === 'blue' && ballPos.z >= -0.1) || (team === 'red' && ballPos.z <= 0.1);
    const sameTeamLastTouch = lastTouchTeam === team;

    let chaser = null;
    if (ballOnSide && ballState === 'live') {
      const targetX = pred ? pred.x : ballPos.x;
      const targetZ = pred ? pred.z : ballPos.z;

      if (sameTeamLastTouch && comboCount === 1) {
        chaser = teamAIs.find(p => p.role === 'S') || teamAIs[0];
      } else if (sameTeamLastTouch && comboCount >= 2) {
        const attackers = teamAIs.filter(p => p.role === 'OH' || p.role === 'OP' || p.role === 'MB');
        if (attackers.length > 0) {
          chaser = attackers.reduce((a, b) =>
            Math.hypot(a.mesh.position.x - targetX, a.mesh.position.z - targetZ) <
            Math.hypot(b.mesh.position.x - targetX, b.mesh.position.z - targetZ) ? a : b
          );
        }
      } else {
        const libero = teamAIs.find(p => p.role === 'L');
        if (libero && Math.hypot(libero.mesh.position.x - targetX, libero.mesh.position.z - targetZ) < 6.5) {
          chaser = libero;
        } else {
          chaser = teamAIs.reduce((a, b) =>
            Math.hypot(a.mesh.position.x - targetX, a.mesh.position.z - targetZ) <
            Math.hypot(b.mesh.position.x - targetX, b.mesh.position.z - targetZ) ? a : b
          );
        }
      }
    }

    const enemyAttacking = !ballOnSide && Math.abs(ballPos.z) < 3.8 && ballPos.y > 2.0;
    const blocker = enemyAttacking ? teamAIs.find(p => p.role === 'MB') : null;

    teamAIs.forEach(p => {
      let tx = p.homeX;
      let tz = p.homeZ;
      let moveSpeed = 6.2;

      if (p === chaser && pred) {
        tx = targetClampX(pred.x);
        tz = targetClampZ(pred.z, team);
        moveSpeed = p.role === 'L' ? 9.5 : 8.2;
      } else if (p === blocker) {
        tx = targetClampX(ballPos.x, 3.3);
        tz = team === 'blue' ? 0.72 : -0.72;
        moveSpeed = 8.4;
      } else if (ballOnSide && sameTeamLastTouch && comboCount >= 1 && (p.role === 'OH' || p.role === 'OP')) {
        tx = p.homeX;
        tz = team === 'blue' ? 2.1 : -2.1;
        moveSpeed = 7.0;
      }

      const dx = tx - p.mesh.position.x;
      const dz = tz - p.mesh.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.15) {
        const step = Math.min(dist, moveSpeed * dt);
        p.mesh.position.x += (dx / dist) * step;
        p.mesh.position.z += (dz / dist) * step;
      }

      p.mesh.position.x = THREE.MathUtils.clamp(p.mesh.position.x, -COURT_W / 2 - 1.2, COURT_W / 2 + 1.2);
      if (team === 'blue') p.mesh.position.z = THREE.MathUtils.clamp(p.mesh.position.z, 0.45, HALF_L + 1.2);
      else p.mesh.position.z = THREE.MathUtils.clamp(p.mesh.position.z, -HALF_L - 1.2, -0.45);

      if (p === blocker && Math.abs(ballPos.x - p.mesh.position.x) < 1.5 && Math.abs(ballPos.z) < 2.3 && p.mesh.position.y <= 0.05) {
        p.vy = 6.6;
      }

      const dBall = p.mesh.position.distanceTo(ballPos);
      if (ballState === 'live' && dBall < 2.1) {
        if (p === blocker && p.mesh.position.y > 0.35 && Math.abs(ballPos.z) < 1.3) {
          tryHitBall(p, 'block');
        } else if (p === chaser) {
          if (sameTeamLastTouch && comboCount === 1) {
            tryHitBall(p, 'set');
          } else if (sameTeamLastTouch && comboCount >= 2) {
            if (ballPos.y > 1.9 && p.mesh.position.y <= 0.05 && dBall < 2.8) p.vy = 6.6;
            if (p.mesh.position.y > 0.3 || ballPos.y < 2.3) tryHitBall(p, 'spike');
          } else {
            tryHitBall(p, 'receive', dBall > 1.4 && ballPos.y < 1.2);
          }
        }
      }
    });
  });
}

function resetServe() {
  ballState = 'serve_ready'; ballCurve = 0; floatServeTimer = 0; servePos = 0; serveDir = 1;
  comboCount = 0; comboTeam = null;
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
        serveBall(serverPlayer, Math.random() < 0.45);
      }
    }, 1100);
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