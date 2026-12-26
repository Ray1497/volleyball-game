const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdbeafe);
scene.fog = new THREE.Fog(0xdbeafe, 26, 70);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 120);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0xfde68a, 0.85));
const sun = new THREE.DirectionalLight(0xffffff, 0.95);
sun.position.set(12, 24, 14); sun.castShadow = true; scene.add(sun);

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
  new THREE.RingGeometry(0.32, 0.52, 28),
  new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
);
landingRing.rotation.x = -Math.PI / 2; landingRing.position.y = 0.03; landingRing.visible = false;
scene.add(landingRing);

// 舉球 / 高球「垂直光柱」（方便對準起跳扣球）
const landingBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.08, 0.42, 4.8, 16, 1, true),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
);
landingBeam.position.y = 2.4; landingBeam.visible = false;
scene.add(landingBeam);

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

  // 腳底稀有度光圈（只有玩家顯示）
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.66, 28), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.visible = false; g.add(ring);

  g.userData = { body, leftArm, rightArm, leftLeg, rightLeg, ring, ringMat };
  return g;
}

function getRarityColorHex(rarity) {
  if (rarity === 'SSR') return 0x4ade80;
  if (rarity === 'SR') return 0xc084fc;
  return 0xfacc15;
}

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
      if (isMe) {
        mesh.userData.ring.visible = true;
        mesh.userData.ringMat.color.setHex(getRarityColorHex(curStyle.rarity));
      }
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