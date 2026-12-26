function doJumpOrBlock() {
  const me = getMyPlayer(); if (!me) return;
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
  if (me.mesh.position.y > 0.35) {
    document.getElementById('phaseBanner').textContent = '✨ FAKE SPIKE！';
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
  me.diveTimer = 0.45;
  me.mesh.position.z += (me.team === 'blue' ? -1 : 1) * 1.1;
  playBeep(150, 90, 0.18, 'triangle', 0.15);
  tryHitBall(me, 'receive', true);
}

function activateRage() {
  if (energy < 100) return;
  energy = 0; addEnergy(0);
  rageTimer = 6.0; shakeTime = 0.22; shakeAmp = 0.15;
  document.getElementById('phaseBanner').textContent = `🔥 ${curStyle.name} RAGE MODE！`;
  playEpicSpikeSfx();
}

function doAction(kind) {
  const me = getMyPlayer(); if (!me) return;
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

window.addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  keys[e.code] = true;
  if (e.repeat || gameMode === 'lobby') return;

  if (e.code === 'Space') { doJumpOrBlock(); return; }
  if (e.code === 'KeyF') { doAction('auto'); return; }
  if (isMyServe()) return;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { doDive(); return; }
  if (e.code === 'KeyE') { doSetOrFake(); return; }
  if (e.code === 'KeyQ') { activateRage(); return; }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

renderer.domElement.addEventListener('mousedown', e => {
  if (gameMode === 'lobby' || e.button !== 0 || isMobile) return;
  doAction('auto');
});

const joyArea = document.getElementById('joyArea');
const joyKnob = document.getElementById('joyKnob');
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
joyArea.addEventListener('touchend', resetJoy);
joyArea.addEventListener('touchcancel', resetJoy);

document.getElementById('mobJump').addEventListener('touchstart', e => { e.preventDefault(); doJumpOrBlock(); });
document.getElementById('mobSet').addEventListener('touchstart', e => { e.preventDefault(); if (!isMyServe()) doSetOrFake(); });
document.getElementById('mobDive').addEventListener('touchstart', e => { e.preventDefault(); if (!isMyServe()) { if (energy >= 100) activateRage(); else doDive(); } });
document.getElementById('mobHit').addEventListener('touchstart', e => { e.preventDefault(); doAction('auto'); });