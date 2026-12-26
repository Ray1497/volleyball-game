const FIREBASE_URL = 'https://gun-game-ff6a6-default-rtdb.firebaseio.com';
const ROLL_COST = 50;

const COURT_W = 9;
const COURT_L = 18;
const HALF_L = 9;
const NET_H = 2.43;
const BALL_R = 0.21;
const GRAVITY = -11.2;
const WIN_SCORE = 25;
const ROOM_PREFIX = 'vb6v6_';

const BLUE_SLOTS = [
  { x: 2.8, z: 7.2, role: 'S', num: 1 },
  { x: 2.8, z: 2.4, role: 'OP', num: 11 },
  { x: 0.0, z: 2.2, role: 'MB', num: 10 },
  { x: -2.8, z: 2.4, role: 'OH', num: 4 },
  { x: -2.8, z: 6.2, role: 'OH', num: 9 },
  { x: 0.0, z: 6.8, role: 'L', num: 5 },
];
const RED_SLOTS = BLUE_SLOTS.map(s => ({ x: -s.x, z: -s.z, role: s.role, num: s.num }));

// 公開機率：R 60% / SR 30% / SSR 10%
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