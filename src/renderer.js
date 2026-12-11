// 3D-Perspective Astana Mangilik El Renderer

export const LANE_COUNT = 4;
export const LANE_WIDTH = 2.65;
export const ROAD_HALF_WIDTH = (LANE_COUNT * LANE_WIDTH) / 2; // 5.3m
export const PLAYER_Z = 6.8;

export const THEMES = {
  winter_dusk: {
    name: 'Зимний закат',
    skyTop: '#3e5c76',
    skyMid: '#7793ab',
    skyHorizon: '#d9b59c',
    asphalt: '#2b303a',
    asphaltAlt: '#262b34',
    shoulder: '#4b5563',
    snow: '#dce6f2',
    buildingBody: '#384354',
    buildingBrick: '#6b3e35',
    buildingLight: '#ffd89b',
    fogColor: 'rgba(182, 178, 186, 0.25)',
    lampGlow: 'rgba(255, 200, 70, 0.85)',
    headlightAlpha: 0.22,
    snowParticles: true
  },
  night: {
    name: 'Ночная Астана',
    skyTop: '#070b18',
    skyMid: '#0f1c38',
    skyHorizon: '#1c2f54',
    asphalt: '#181c24',
    asphaltAlt: '#141820',
    shoulder: '#262d3a',
    snow: '#5d6b82',
    buildingBody: '#131d33',
    buildingBrick: '#222d44',
    buildingLight: '#7ce2ff',
    fogColor: 'rgba(18, 30, 56, 0.35)',
    lampGlow: 'rgba(255, 210, 90, 0.95)',
    headlightAlpha: 0.42,
    snowParticles: false
  },
  day: {
    name: 'Солнечный день',
    skyTop: '#2b6cb0',
    skyMid: '#63b3ed',
    skyHorizon: '#bee3f8',
    asphalt: '#363b45',
    asphaltAlt: '#313640',
    shoulder: '#718096',
    snow: '#edf2f7',
    buildingBody: '#4a5d75',
    buildingBrick: '#8b4c3e',
    buildingLight: '#cce6ff',
    fogColor: 'rgba(190, 227, 248, 0.22)',
    lampGlow: 'rgba(255, 220, 120, 0.25)',
    headlightAlpha: 0.08,
    snowParticles: false
  }
};

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 390;
    this.height = 844;
    this.dpr = 1;
    this.snowflakes = Array.from({ length: 55 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1 + Math.random() * 2.1,
      vy: 0.08 + Math.random() * 0.14,
      vx: -0.03 + Math.random() * 0.06
    }));
    this.exhaustPuffs = [];
  }

  resize(cssWidth, cssHeight) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.width = Math.max(300, cssWidth);
    this.height = Math.max(480, cssHeight);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  getCamera(state) {
    const speedNorm = Math.min(1, Math.max(0, (state.speedKmh - 40) / 155));
    const focal = this.width * (0.635 - speedNorm * 0.035);
    const horizonY = this.height * 0.295;
    const camY = 9.4;
    const camX = state.camX;
    return { focal, horizonY, camY, camX, speedNorm };
  }

  project(x, y, z, cam) {
    const safeZ = Math.max(0.5, z);
    const scale = cam.focal / safeZ;
    const sx = this.width * 0.5 + (x - cam.camX) * scale;
    const sy = cam.horizonY + (cam.camY - y) * scale;
    return { x: sx, y: sy, scale };
  }

  render(state, dt) {
    const ctx = this.ctx;
    const theme = THEMES[state.theme] || THEMES.winter_dusk;
    const cam = this.getCamera(state);

    ctx.save();

    // Camera impact shake + subtle steering roll
    if (state.shake > 0.01) {
      const sx = (Math.random() - 0.5) * state.shake * 16;
      const sy = (Math.random() - 0.5) * state.shake * 14;
      ctx.translate(sx, sy);
    }
    if (Math.abs(state.player.roll) > 0.001) {
      ctx.translate(this.width * 0.5, this.height * 0.5);
      ctx.rotate(state.player.roll * 0.025);
      ctx.translate(-this.width * 0.5, -this.height * 0.5);
    }

    this.drawSkyAndSkyline(ctx, theme, cam, state);
    this.drawRoad(ctx, theme, cam, state);
    this.drawWorldProps(ctx, theme, cam, state);
    this.drawEntities(ctx, theme, cam, state, dt);
    this.drawWeatherAndFX(ctx, theme, cam, state, dt);

    ctx.restore();
  }

  drawSkyAndSkyline(ctx, theme, cam, state) {
    const w = this.width;
    const hy = cam.horizonY;

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, hy + 18);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(0.62, theme.skyMid);
    skyGrad.addColorStop(1, theme.skyHorizon);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-30, -30, w + 60, hy + 50);

    // Subtle sun / moon glow on Mangilik El horizon
    if (state.theme === 'winter_dusk') {
      const sunGrad = ctx.createRadialGradient(w * 0.52, hy - 14, 4, w * 0.52, hy - 14, w * 0.42);
      sunGrad.addColorStop(0, 'rgba(255, 224, 172, 0.55)');
      sunGrad.addColorStop(0.4, 'rgba(255, 185, 130, 0.20)');
      sunGrad.addColorStop(1, 'rgba(255, 185, 130, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, hy + 20);
    } else if (state.theme === 'night') {
      // Crisp stars
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (let i = 0; i < 24; i++) {
        const sx = ((i * 73 + 19) % 100) / 100 * w;
        const sy = ((i * 41 + 7) % 100) / 100 * (hy * 0.72);
        ctx.fillRect(sx, sy, (i % 3 === 0 ? 1.8 : 1.1), (i % 3 === 0 ? 1.8 : 1.1));
      }
    }

    // Parallax horizontal shift from camX
    const px = -cam.camX * 2.4;

    // Far Astana Skyline: Baiterek + Abu Dhabi Plaza + Glass Towers
    ctx.save();
    ctx.translate(px, 0);

    // Left glass towers & residential blocks (Astana BI-style from photo)
    const buildings = [
      { x: w * 0.02, bw: 44, bh: 72, brick: true },
      { x: w * 0.12, bw: 38, bh: 92, brick: false },
      { x: w * 0.21, bw: 48, bh: 64, brick: true },
      { x: w * 0.66, bw: 46, bh: 68, brick: true },
      { x: w * 0.76, bw: 40, bh: 88, brick: false },
      { x: w * 0.86, bw: 54, bh: 74, brick: true },
      { x: w * 0.96, bw: 42, bh: 58, brick: false }
    ];

    for (const b of buildings) {
      ctx.fillStyle = b.brick ? theme.buildingBrick : theme.buildingBody;
      ctx.fillRect(b.x, hy - b.bh, b.bw, b.bh + 4);
      // White architectural grid trim like Astana buildings in the photo
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(b.x + 2, hy - b.bh + 2, b.bw - 4, 3);
      // Warm/cool apartment windows
      ctx.fillStyle = theme.buildingLight;
      for (let wy = hy - b.bh + 10; wy < hy - 8; wy += 9) {
        for (let wx = b.x + 5; wx < b.x + b.bw - 7; wx += 8) {
          if (((wx + wy) % 13) > 3) {
            ctx.globalAlpha = state.theme === 'day' ? 0.38 : 0.72;
            ctx.fillRect(wx, wy, 4, 5);
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    // Abu Dhabi Plaza stepped spire (right of center)
    const adx = w * 0.57;
    ctx.fillStyle = state.theme === 'night' ? '#1c2b4a' : '#4a607a';
    ctx.fillRect(adx, hy - 122, 22, 124);
    ctx.fillRect(adx + 4, hy - 144, 14, 24);
    ctx.fillRect(adx + 9, hy - 160, 4, 18);
    if (state.theme === 'night') {
      ctx.fillStyle = '#ff4d4d';
      ctx.fillRect(adx + 10, hy - 163, 2, 3);
    }

    // Baiterek Monument (left-center skyline)
    const bx = w * 0.38;
    ctx.strokeStyle = state.theme === 'night' ? '#63b3ed' : '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - 10, hy);
    ctx.lineTo(bx - 4, hy - 88);
    ctx.moveTo(bx + 10, hy);
    ctx.lineTo(bx + 4, hy - 88);
    ctx.moveTo(bx, hy);
    ctx.lineTo(bx, hy - 88);
    ctx.stroke();

    // Golden Baiterek sphere
    const bSphere = ctx.createRadialGradient(bx - 2, hy - 96, 2, bx, hy - 94, 13);
    bSphere.addColorStop(0, '#fff3b0');
    bSphere.addColorStop(0.6, '#f6ad55');
    bSphere.addColorStop(1, '#c07a1c');
    ctx.fillStyle = bSphere;
    ctx.beginPath();
    ctx.arc(bx, hy - 94, 11.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawRoad(ctx, theme, cam, state) {
    const w = this.width;
    const h = this.height;
    const zNear = 1.6;
    const zFar = 175;
    const segLen = 5.0; // meters per asphalt stripe segment

    // Ground base below horizon
    ctx.fillStyle = theme.snow;
    ctx.fillRect(-30, cam.horizonY, w + 60, h - cam.horizonY + 40);

    // Build z slices from far to near for alternating asphalt & snow-brick sidewalk
    const offset = state.distanceM % (segLen * 2);
    const slices = [];
    for (let z = zFar; z > zNear; z -= 4.5) {
      slices.push(z);
    }
    slices.push(zNear);

    // Draw full road trapezoid first (fast & clean)
    const farL = this.project(-ROAD_HALF_WIDTH, 0, zFar, cam);
    const farR = this.project(ROAD_HALF_WIDTH, 0, zFar, cam);
    const nearL = this.project(-ROAD_HALF_WIDTH, 0, zNear, cam);
    const nearR = this.project(ROAD_HALF_WIDTH, 0, zNear, cam);

    // Sidewalks / brick paving strips outside road (echoing photo's paving tiles)
    const shW = 3.8;
    const farSL = this.project(-ROAD_HALF_WIDTH - shW, 0, zFar, cam);
    const farSR = this.project(ROAD_HALF_WIDTH + shW, 0, zFar, cam);
    const nearSL = this.project(-ROAD_HALF_WIDTH - shW, 0, zNear, cam);
    const nearSR = this.project(ROAD_HALF_WIDTH + shW, 0, zNear, cam);

    ctx.fillStyle = theme.shoulder;
    ctx.beginPath();
    ctx.moveTo(farSL.x, farSL.y);
    ctx.lineTo(farSR.x, farSR.y);
    ctx.lineTo(nearSR.x, nearSR.y);
    ctx.lineTo(nearSL.x, nearSL.y);
    ctx.closePath();
    ctx.fill();

    // Main asphalt
    ctx.fillStyle = theme.asphalt;
    ctx.beginPath();
    ctx.moveTo(farL.x, farL.y);
    ctx.lineTo(farR.x, farR.y);
    ctx.lineTo(nearR.x, nearR.y);
    ctx.lineTo(nearL.x, nearL.y);
    ctx.closePath();
    ctx.fill();

    // Alternating subtle road bands for strong speed sensation
    const bandStep = 6.0;
    const startWorldZ = Math.floor((state.distanceM) / bandStep) * bandStep;
    for (let wz = startWorldZ; wz < state.distanceM + zFar; wz += bandStep) {
      const z1 = wz - state.distanceM;
      const z2 = z1 + bandStep * 0.5;
      if (z2 < zNear || z1 > zFar) continue;
      const cz1 = Math.max(zNear, z1);
      const cz2 = Math.min(zFar, z2);
      if (cz2 <= cz1) continue;

      const p1L = this.project(-ROAD_HALF_WIDTH, 0, cz2, cam);
      const p1R = this.project(ROAD_HALF_WIDTH, 0, cz2, cam);
      const p2L = this.project(-ROAD_HALF_WIDTH, 0, cz1, cam);
      const p2R = this.project(ROAD_HALF_WIDTH, 0, cz1, cam);

      ctx.fillStyle = theme.asphaltAlt;
      ctx.beginPath();
      ctx.moveTo(p1L.x, p1L.y);
      ctx.lineTo(p1R.x, p1R.y);
      ctx.lineTo(p2R.x, p2R.y);
      ctx.lineTo(p2L.x, p2L.y);
      ctx.closePath();
      ctx.fill();
    }

    // Road outer solid white lines + snow-dusted curbs
    ctx.strokeStyle = 'rgba(240, 246, 255, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(farL.x, farL.y);
    ctx.lineTo(nearL.x, nearL.y);
    ctx.moveTo(farR.x, farR.y);
    ctx.lineTo(nearR.x, nearR.y);
    ctx.stroke();

    // Center divider: in oncoming mode draw double yellow line; in one-way dashed white
    if (state.mode === 'oncoming') {
      for (const dx of [-0.12, 0.12]) {
        const fc = this.project(dx, 0, zFar, cam);
        const nc = this.project(dx, 0, zNear, cam);
        ctx.strokeStyle = '#f6c343';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(fc.x, fc.y);
        ctx.lineTo(nc.x, nc.y);
        ctx.stroke();
      }
    }

    // Dashed lane dividers
    const dashPeriod = 11.0;
    const dashLen = 4.8;
    const firstDash = Math.floor(state.distanceM / dashPeriod) * dashPeriod;
    const laneLines = state.mode === 'oncoming'
      ? [-LANE_WIDTH, LANE_WIDTH]
      : [-LANE_WIDTH, 0, LANE_WIDTH];

    for (let wz = firstDash; wz < state.distanceM + zFar; wz += dashPeriod) {
      const z1 = Math.max(zNear, wz - state.distanceM);
      const z2 = Math.min(zFar, wz + dashLen - state.distanceM);
      if (z2 <= z1) continue;

      for (const lx of laneLines) {
        const p1 = this.project(lx, 0, z2, cam);
        const p2 = this.project(lx, 0, z1, cam);
        const lw = Math.max(0.8, 0.11 * p2.scale);
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.beginPath();
        ctx.moveTo(p1.x - lw * 0.45, p1.y);
        ctx.lineTo(p1.x + lw * 0.45, p1.y);
        ctx.lineTo(p2.x + lw, p2.y);
        ctx.lineTo(p2.x - lw, p2.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Horizon atmospheric mist blend
    const mistGrad = ctx.createLinearGradient(0, cam.horizonY - 4, 0, cam.horizonY + 42);
    mistGrad.addColorStop(0, theme.fogColor);
    mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(-20, cam.horizonY - 4, w + 40, 46);
  }

  drawWorldProps(ctx, theme, cam, state) {
    const zMax = 165;
    const zMin = 2.0;

    // 1. Astana Golden Streetlamps (from user photo!) every 24m
    const lampSpacing = 24;
    const firstLamp = Math.floor(state.distanceM / lampSpacing) * lampSpacing;
    const lampItems = [];

    for (let wz = firstLamp; wz < state.distanceM + zMax; wz += lampSpacing) {
      const z = wz - state.distanceM;
      if (z < zMin || z > zMax) continue;
      lampItems.push({ z, wz });
    }

    // 2. Triumphal Arch "Мәңгілік Ел" every 650m & Road Signs every 280m
    const archSpacing = 620;
    const firstArch = Math.floor((state.distanceM + 20) / archSpacing) * archSpacing;
    const arches = [];
    for (let wz = firstArch + 260; wz < state.distanceM + zMax; wz += archSpacing) {
      const z = wz - state.distanceM;
      if (z >= 3.0 && z <= zMax) arches.push({ z, wz });
    }

    const signSpacing = 260;
    const signTexts = [
      'МӘҢГІЛІК ЕЛ д-лы',
      'ТРИУМФАЛДЫҚ АРКА ↑',
      'БӘЙТЕРЕК • EXPO',
      'АЭРОПОРТ ✈ 12 км'
    ];
    const firstSign = Math.floor(state.distanceM / signSpacing) * signSpacing;
    const signs = [];
    for (let wz = firstSign + 120; wz < state.distanceM + zMax; wz += signSpacing) {
      const z = wz - state.distanceM;
      if (z >= 3.0 && z <= zMax) {
        const idx = Math.abs(Math.round(wz / signSpacing)) % signTexts.length;
        signs.push({ z, text: signTexts[idx] });
      }
    }

    // Draw far to near
    const allProps = [
      ...lampItems.map((l) => ({ type: 'lamp', z: l.z })),
      ...signs.map((s) => ({ type: 'sign', z: s.z, text: s.text })),
      ...arches.map((a) => ({ type: 'arch', z: a.z }))
    ].sort((a, b) => b.z - a.z);

    for (const item of allProps) {
      if (item.type === 'lamp') {
        this.drawStreetLamp(ctx, theme, cam, -ROAD_HALF_WIDTH - 1.15, item.z);
        this.drawStreetLamp(ctx, theme, cam, ROAD_HALF_WIDTH + 1.15, item.z);
      } else if (item.type === 'sign') {
        this.drawRoadSign(ctx, theme, cam, item.z, item.text);
      } else if (item.type === 'arch') {
        this.drawTriumphalArch(ctx, theme, cam, item.z);
      }
    }
  }

  drawStreetLamp(ctx, theme, cam, x, z) {
    const base = this.project(x, 0, z, cam);
    const top = this.project(x, 6.2, z, cam);
    const s = base.scale;
    if (s < 1.2) return;

    const poleW = Math.max(1.2, 0.16 * s);
    // Warm brown pole matching photo
    ctx.fillStyle = '#5c4b3b';
    ctx.fillRect(base.x - poleW * 0.5, top.y, poleW, base.y - top.y);

    // Flared base
    ctx.fillRect(base.x - poleW * 0.9, base.y - poleW * 2.5, poleW * 1.8, poleW * 2.5);

    // Conical Astana yellow bowl lantern (exact shape from photo!)
    const bowlW = Math.max(3, 0.85 * s);
    const bowlH = Math.max(2.5, 0.65 * s);

    // Glow halo
    if (s > 3) {
      const g = ctx.createRadialGradient(top.x, top.y, 1, top.x, top.y, bowlW * 2.1);
      g.addColorStop(0, theme.lampGlow);
      g.addColorStop(1, 'rgba(255, 200, 70, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(top.x, top.y, bowlW * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#ffcf4d';
    ctx.beginPath();
    ctx.moveTo(top.x - bowlW * 0.5, top.y - bowlH * 0.6);
    ctx.lineTo(top.x + bowlW * 0.5, top.y - bowlH * 0.6);
    ctx.lineTo(top.x + bowlW * 0.22, top.y + bowlH * 0.2);
    ctx.lineTo(top.x - bowlW * 0.22, top.y + bowlH * 0.2);
    ctx.closePath();
    ctx.fill();

    // Brown cap on lantern
    ctx.fillStyle = '#4a3c30';
    ctx.beginPath();
    ctx.ellipse(top.x, top.y - bowlH * 0.62, bowlW * 0.52, Math.max(1, bowlH * 0.16), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawRoadSign(ctx, theme, cam, z, text) {
    const leftPost = this.project(-ROAD_HALF_WIDTH - 0.6, 0, z, cam);
    const rightPost = this.project(ROAD_HALF_WIDTH + 0.6, 0, z, cam);
    const barL = this.project(-ROAD_HALF_WIDTH - 0.6, 5.4, z, cam);
    const barR = this.project(ROAD_HALF_WIDTH + 0.6, 5.4, z, cam);
    const s = leftPost.scale;
    if (s < 1.5) return;

    const postW = Math.max(1.5, 0.18 * s);
    ctx.fillStyle = '#8b95a5';
    ctx.fillRect(leftPost.x - postW * 0.5, barL.y, postW, leftPost.y - barL.y);
    ctx.fillRect(rightPost.x - postW * 0.5, barR.y, postW, rightPost.y - barR.y);
    ctx.fillRect(barL.x, barL.y, barR.x - barL.x, Math.max(2, 0.22 * s));

    // Blue KZ highway sign board
    const signW = (barR.x - barL.x) * 0.58;
    const signH = Math.max(6, 1.35 * s);
    const sx = (barL.x + barR.x) * 0.5 - signW * 0.5;
    const sy = barL.y - signH * 0.45;

    ctx.fillStyle = '#0f4c9c';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, 0.06 * s);
    ctx.fillRect(sx, sy, signW, signH);
    ctx.strokeRect(sx, sy, signW, signH);

    if (signH > 13) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(signH * 0.42)}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, sx + signW * 0.5, sy + signH * 0.52);
    }
  }

  drawTriumphalArch(ctx, theme, cam, z) {
    // Monumental Mangilik El Triumphal Arch spanning the avenue!
    const baseL = this.project(-ROAD_HALF_WIDTH - 2.6, 0, z, cam);
    const baseR = this.project(ROAD_HALF_WIDTH + 2.6, 0, z, cam);
    const topL = this.project(-ROAD_HALF_WIDTH - 2.6, 10.8, z, cam);
    const topR = this.project(ROAD_HALF_WIDTH + 2.6, 10.8, z, cam);
    const innerL = this.project(-ROAD_HALF_WIDTH + 0.2, 0, z, cam);
    const innerR = this.project(ROAD_HALF_WIDTH - 0.2, 0, z, cam);
    const archTop = this.project(0, 7.6, z, cam);

    const s = baseL.scale;
    if (s < 1.2) return;

    const stone = theme === THEMES.night ? '#5a5248' : '#c8b89f';
    const stoneDark = theme === THEMES.night ? '#3d3730' : '#a8967c';

    ctx.fillStyle = stone;
    // Left pillar
    ctx.fillRect(topL.x, topL.y, innerL.x - topL.x, baseL.y - topL.y);
    // Right pillar
    ctx.fillRect(innerR.x, topR.y, topR.x - innerR.x, baseR.y - topR.y);
    // Top entablature
    const entH = archTop.y - topL.y;
    ctx.fillRect(topL.x - 0.3 * s, topL.y, (topR.x - topL.x) + 0.6 * s, entH);

    // Archway vault corners
    ctx.beginPath();
    ctx.moveTo(innerL.x, archTop.y);
    ctx.lineTo(innerR.x, archTop.y);
    ctx.lineTo(innerR.x, archTop.y + 1.8 * s);
    ctx.quadraticCurveTo((innerL.x + innerR.x) * 0.5, archTop.y - 0.4 * s, innerL.x, archTop.y + 1.8 * s);
    ctx.closePath();
    ctx.fill();

    // Ornamental cornice & gold Kazakh emblem plaque
    ctx.fillStyle = stoneDark;
    ctx.fillRect(topL.x - 0.45 * s, topL.y, (topR.x - topL.x) + 0.9 * s, Math.max(2, 0.7 * s));

    const plaqueW = Math.max(8, 3.8 * s);
    const plaqueH = Math.max(4, 1.1 * s);
    const cx = (topL.x + topR.x) * 0.5;
    const cy = topL.y + entH * 0.48;
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(cx - plaqueW * 0.5, cy - plaqueH * 0.5, plaqueW, plaqueH);

    if (plaqueH > 10) {
      ctx.fillStyle = '#2d2417';
      ctx.font = `800 ${Math.round(plaqueH * 0.58)}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('МӘҢГІЛІК ЕЛ', cx, cy + 0.5);
    }
  }

  drawEntities(ctx, theme, cam, state, dt) {
    // Combine traffic and player, sort back-to-front by z
    const list = [];
    for (const c of state.traffic) {
      if (c.z > 1.8 && c.z < 165) {
        list.push({ isPlayer: false, car: c, z: c.z });
      }
    }
    list.push({ isPlayer: true, car: state.player, z: PLAYER_Z });
    list.sort((a, b) => b.z - a.z);

    for (const item of list) {
      if (item.isPlayer) {
        this.drawOutlanderPlayer(ctx, theme, cam, state, dt);
      } else {
        this.drawTrafficCar(ctx, theme, cam, item.car, state);
      }
    }
  }

  // Generic 3D extruded car shell helper
  draw3DBoxCar(ctx, cam, opts) {
    const {
      x, z, width, length, bodyH, cabinH,
      rearSlope = 0.25, frontSlope = 0.7,
      bodyColor, roofColor, trimColor,
      roll = 0, bounce = 0,
      hasRoofRails = false,
      headlightAlpha = 0,
      isOncoming = false
    } = opts;

    const hw = width * 0.5;
    const zBack = z;
    const zFront = z + length;

    // Ground contact shadow
    const sBL = this.project(x - hw * 1.12, 0.02, zBack - 0.15, cam);
    const sBR = this.project(x + hw * 1.12, 0.02, zBack - 0.15, cam);
    const sFL = this.project(x - hw * 1.12, 0.02, zFront + 0.15, cam);
    const sFR = this.project(x + hw * 1.12, 0.02, zFront + 0.15, cam);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.beginPath();
    ctx.moveTo(sBL.x, sBL.y);
    ctx.lineTo(sBR.x, sBR.y);
    ctx.lineTo(sFR.x, sFR.y);
    ctx.lineTo(sFL.x, sFL.y);
    ctx.closePath();
    ctx.fill();

    // Headlight cone on road
    if (headlightAlpha > 0.05) {
      if (!isOncoming) {
        const hlL = this.project(x - hw * 0.7, 0.05, zFront, cam);
        const hlR = this.project(x + hw * 0.7, 0.05, zFront, cam);
        const fL = this.project(x - hw * 2.1, 0.05, zFront + 18, cam);
        const fR = this.project(x + hw * 2.1, 0.05, zFront + 18, cam);
        const g = ctx.createLinearGradient(0, hlL.y, 0, fL.y);
        g.addColorStop(0, `rgba(225, 242, 255, ${headlightAlpha})`);
        g.addColorStop(1, 'rgba(225, 242, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(hlL.x, hlL.y);
        ctx.lineTo(hlR.x, hlR.y);
        ctx.lineTo(fR.x, fR.y);
        ctx.lineTo(fL.x, fL.y);
        ctx.closePath();
        ctx.fill();
      } else {
        // Oncoming headlights beam toward player
        const hlL = this.project(x - hw * 0.65, 0.05, zBack, cam);
        const hlR = this.project(x + hw * 0.65, 0.05, zBack, cam);
        const fL = this.project(x - hw * 1.9, 0.05, Math.max(1.2, zBack - 14), cam);
        const fR = this.project(x + hw * 1.9, 0.05, Math.max(1.2, zBack - 14), cam);
        const g = ctx.createLinearGradient(0, hlL.y, 0, fL.y);
        g.addColorStop(0, `rgba(255, 250, 225, ${headlightAlpha * 0.85})`);
        g.addColorStop(1, 'rgba(255, 250, 225, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(hlL.x, hlL.y);
        ctx.lineTo(hlR.x, hlR.y);
        ctx.lineTo(fR.x, fR.y);
        ctx.lineTo(fL.x, fL.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    const groundClear = 0.22 + bounce;
    const totalH = bodyH + cabinH;

    // 4 wheels (dark blocks peeking slightly out under chassis)
    ctx.fillStyle = '#14171c';
    for (const wz of [zBack + length * 0.18, zFront - length * 0.16]) {
      for (const side of [-1, 1]) {
        const wBot = this.project(x + side * (hw * 0.94), 0.03, wz, cam);
        const wTop = this.project(x + side * (hw * 0.94), 0.42, wz, cam);
        const tw = Math.max(2, 0.22 * wBot.scale);
        ctx.fillRect(wBot.x - tw * 0.5, wTop.y, tw, wBot.y - wTop.y);
      }
    }

    // Key 3D points
    const bBL = this.project(x - hw, groundClear, zBack, cam);
    const bBR = this.project(x + hw, groundClear, zBack, cam);
    const mBL = this.project(x - hw, groundClear + bodyH, zBack, cam);
    const mBR = this.project(x + hw, groundClear + bodyH, zBack, cam);

    const bFL = this.project(x - hw * 0.96, groundClear, zFront, cam);
    const bFR = this.project(x + hw * 0.96, groundClear, zFront, cam);
    const mFL = this.project(x - hw * 0.96, groundClear + bodyH, zFront, cam);
    const mFR = this.project(x + hw * 0.96, groundClear + bodyH, zFront, cam);

    const cabW = hw * 0.84;
    const zRoofBack = zBack + length * rearSlope;
    const zRoofFront = zFront - length * frontSlope;

    const rBL = this.project(x - cabW + roll * 0.08, groundClear + totalH, zRoofBack, cam);
    const rBR = this.project(x + cabW + roll * 0.08, groundClear + totalH, zRoofBack, cam);
    const rFL = this.project(x - cabW * 0.96 + roll * 0.08, groundClear + totalH, zRoofFront, cam);
    const rFR = this.project(x + cabW * 0.96 + roll * 0.08, groundClear + totalH, zRoofFront, cam);

    // Side panels (only visible side depending on camera X vs car X)
    if (x > cam.camX + 0.2) {
      // Left side visible
      ctx.fillStyle = trimColor;
      ctx.beginPath();
      ctx.moveTo(bBL.x, bBL.y);
      ctx.lineTo(bFL.x, bFL.y);
      ctx.lineTo(mFL.x, mFL.y);
      ctx.lineTo(mBL.x, mBL.y);
      ctx.closePath();
      ctx.fill();

      // Side windows
      ctx.fillStyle = '#1b2432';
      ctx.beginPath();
      ctx.moveTo(mBL.x, mBL.y);
      ctx.lineTo(mFL.x, mFL.y);
      ctx.lineTo(rFL.x, rFL.y);
      ctx.lineTo(rBL.x, rBL.y);
      ctx.closePath();
      ctx.fill();
    } else if (x < cam.camX - 0.2) {
      // Right side visible
      ctx.fillStyle = trimColor;
      ctx.beginPath();
      ctx.moveTo(bBR.x, bBR.y);
      ctx.lineTo(bFR.x, bFR.y);
      ctx.lineTo(mFR.x, mFR.y);
      ctx.lineTo(mBR.x, mBR.y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1b2432';
      ctx.beginPath();
      ctx.moveTo(mBR.x, mBR.y);
      ctx.lineTo(mFR.x, mFR.y);
      ctx.lineTo(rFR.x, rFR.y);
      ctx.lineTo(rBR.x, rBR.y);
      ctx.closePath();
      ctx.fill();
    }

    // Hood (front deck)
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.moveTo(rFL.x, rFL.y);
    ctx.lineTo(rFR.x, rFR.y);
    ctx.lineTo(mFR.x, mFR.y);
    ctx.lineTo(mFL.x, mFL.y);
    ctx.closePath();
    ctx.fill();

    // Roof
    ctx.fillStyle = roofColor;
    ctx.beginPath();
    ctx.moveTo(rBL.x, rBL.y);
    ctx.lineTo(rBR.x, rBR.y);
    ctx.lineTo(rFR.x, rFR.y);
    ctx.lineTo(rFL.x, rFL.y);
    ctx.closePath();
    ctx.fill();

    if (hasRoofRails) {
      ctx.strokeStyle = '#1c2026';
      ctx.lineWidth = Math.max(1.2, 0.08 * rBL.scale);
      ctx.beginPath();
      ctx.moveTo(rBL.x + 0.08 * rBL.scale, rBL.y);
      ctx.lineTo(rFL.x + 0.08 * rFL.scale, rFL.y);
      ctx.moveTo(rBR.x - 0.08 * rBR.scale, rBR.y);
      ctx.lineTo(rFR.x - 0.08 * rFR.scale, rFR.y);
      ctx.stroke();
    }

    // Rear glass / windshield
    ctx.fillStyle = '#18212e';
    ctx.beginPath();
    ctx.moveTo(mBL.x, mBL.y);
    ctx.lineTo(mBR.x, mBR.y);
    ctx.lineTo(rBR.x, rBR.y);
    ctx.lineTo(rBL.x, rBL.y);
    ctx.closePath();
    ctx.fill();

    // Glass reflection highlight
    ctx.fillStyle = 'rgba(200, 225, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(mBL.x + (mBR.x - mBL.x) * 0.12, mBL.y);
    ctx.lineTo(mBL.x + (mBR.x - mBL.x) * 0.36, mBL.y);
    ctx.lineTo(rBL.x + (rBR.x - rBL.x) * 0.44, rBL.y);
    ctx.lineTo(rBL.x + (rBR.x - rBL.x) * 0.2, rBL.y);
    ctx.closePath();
    ctx.fill();

    // Rear face (tailgate / trunk or front grille if oncoming)
    const rearGrad = ctx.createLinearGradient(0, mBL.y, 0, bBL.y);
    rearGrad.addColorStop(0, bodyColor);
    rearGrad.addColorStop(1, trimColor);
    ctx.fillStyle = rearGrad;
    ctx.beginPath();
    ctx.moveTo(mBL.x, mBL.y);
    ctx.lineTo(mBR.x, mBR.y);
    ctx.lineTo(bBR.x, bBR.y);
    ctx.lineTo(bBL.x, bBL.y);
    ctx.closePath();
    ctx.fill();

    return {
      bBL, bBR, mBL, mBR, rBL, rBR,
      rearW: bBR.x - bBL.x,
      rearH: bBL.y - mBL.y,
      cx: (bBL.x + bBR.x) * 0.5,
      scale: bBL.scale
    };
  }

  drawKZPlate(ctx, cx, cy, w, h, text) {
    if (w < 6) return;
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = Math.max(0.7, w * 0.03);
    ctx.fillRect(cx - w * 0.5, cy - h * 0.5, w, h);
    ctx.strokeRect(cx - w * 0.5, cy - h * 0.5, w, h);

    // Blue KZ left band
    const bandW = w * 0.15;
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(cx - w * 0.5, cy - h * 0.5, bandW, h);

    if (w > 9.5) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `900 ${Math.max(4.5, Math.round(h * 0.74))}px "SF Pro Display", -apple-system, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx + bandW * 0.45, cy + 0.5);
    }
    ctx.restore();
  }

  drawOutlanderPlayer(ctx, theme, cam, state, dt) {
    const p = state.player;
    const bounce = Math.sin(state.distanceM * 0.55) * 0.015;
    const flashBoost = state.flashTimer > 0 ? 0.38 : 0;

    const geom = this.draw3DBoxCar(ctx, cam, {
      x: p.x,
      z: PLAYER_Z,
      width: 2.08,
      length: 4.55,
      bodyH: 0.92,
      cabinH: 0.68,
      rearSlope: 0.14,
      frontSlope: 0.42,
      bodyColor: '#c7cfd8', // Metallic silver-grey from photo
      roofColor: '#d7dee6',
      trimColor: '#8d96a1',
      roll: p.roll,
      bounce,
      hasRoofRails: true,
      headlightAlpha: theme.headlightAlpha + flashBoost,
      isOncoming: false
    });

    const { bBL, bBR, mBL, mBR, rBL, rBR, rearW, rearH, cx } = geom;

    // Shark-fin antenna & rear spoiler lip with 3rd brake light
    const spoilerY = (rBL.y + rBR.y) * 0.5;
    ctx.fillStyle = '#adb6c0';
    ctx.fillRect(rBL.x + 2, spoilerY - 2, (rBR.x - rBL.x) - 4, 3.5);
    ctx.fillStyle = state.braking ? '#ff2a2a' : '#801010';
    ctx.fillRect(cx - rearW * 0.14, spoilerY - 1, rearW * 0.28, 2);

    // Lower black SUV cladding + silver skid-plate diffuser (matching photo)
    const diffY = bBL.y - rearH * 0.24;
    ctx.fillStyle = '#1f242c';
    ctx.fillRect(bBL.x + 1, diffY, rearW - 2, rearH * 0.24);
    ctx.fillStyle = '#b9c2cc';
    ctx.fillRect(cx - rearW * 0.30, bBL.y - rearH * 0.12, rearW * 0.60, rearH * 0.11);

    // Iconic 2016 Outlander horizontal chrome tailgate bar
    const barY = mBL.y + rearH * 0.28;
    ctx.fillStyle = '#eef2f6';
    ctx.fillRect(mBL.x + rearW * 0.16, barY, rearW * 0.68, Math.max(2, rearH * 0.065));

    // Mitsubishi 3-diamond emblem above chrome bar
    const logoY = mBL.y + rearH * 0.16;
    const ls = Math.max(2.5, rearW * 0.055);
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(cx, logoY - ls);
    ctx.lineTo(cx + ls * 0.55, logoY);
    ctx.lineTo(cx, logoY + ls * 0.35);
    ctx.lineTo(cx - ls * 0.55, logoY);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - ls * 0.9, logoY + ls * 0.8);
    ctx.lineTo(cx - ls * 0.2, logoY + ls * 0.35);
    ctx.lineTo(cx - ls * 0.5, logoY + ls * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + ls * 0.9, logoY + ls * 0.8);
    ctx.lineTo(cx + ls * 0.2, logoY + ls * 0.35);
    ctx.lineTo(cx + ls * 0.5, logoY + ls * 0.9);
    ctx.closePath();
    ctx.fill();

    // Sharp wraparound 2016 Outlander LED taillights
    const tlW = rearW * 0.24;
    const tlH = rearH * 0.22;
    const tlY = mBL.y + rearH * 0.14;
    const redGlow = state.braking ? '#ff1e1e' : '#d91b24';

    for (const side of [-1, 1]) {
      const tx = side < 0 ? mBL.x + 2 : mBR.x - tlW - 2;
      ctx.fillStyle = redGlow;
      ctx.fillRect(tx, tlY, tlW, tlH);
      // Clear inner reverse strip
      ctx.fillStyle = '#e2e8f0';
      const revX = side < 0 ? tx + tlW * 0.55 : tx + tlW * 0.08;
      ctx.fillRect(revX, tlY + tlH * 0.45, tlW * 0.37, tlH * 0.42);

      // Taillight glow bloom
      if (state.braking || state.theme === 'night') {
        const g = ctx.createRadialGradient(
          tx + tlW * 0.5, tlY + tlH * 0.5, 1,
          tx + tlW * 0.5, tlY + tlH * 0.5, tlW * (state.braking ? 1.8 : 1.1)
        );
        g.addColorStop(0, state.braking ? 'rgba(255, 30, 30, 0.75)' : 'rgba(255, 30, 30, 0.32)');
        g.addColorStop(1, 'rgba(255, 30, 30, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(tx + tlW * 0.5, tlY + tlH * 0.5, tlW * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crisp KZ License Plate: 046 CH 02
    const plateW = rearW * 0.46;
    const plateH = Math.max(8, rearH * 0.26);
    this.drawKZPlate(ctx, cx, mBL.y + rearH * 0.56, plateW, plateH, '046 CH 02');

    // Cold Astana winter exhaust puffs
    if (state.theme === 'winter_dusk' && Math.random() < 0.35) {
      this.exhaustPuffs.push({
        x: bBR.x - rearW * 0.16,
        y: bBR.y - 2,
        r: 2.5,
        alpha: 0.42,
        vx: (Math.random() - 0.5) * 14,
        vy: -8 - Math.random() * 14
      });
    }
    for (let i = this.exhaustPuffs.length - 1; i >= 0; i--) {
      const puff = this.exhaustPuffs[i];
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      puff.r += 16 * dt;
      puff.alpha -= 0.9 * dt;
      if (puff.alpha <= 0) {
        this.exhaustPuffs.splice(i, 1);
      } else {
        ctx.fillStyle = `rgba(225, 235, 245, ${puff.alpha})`;
        ctx.beginPath();
        ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawTrafficCar(ctx, theme, cam, car, state) {
    const specs = {
      cobalt: {
        width: 1.88,
        length: 4.35,
        bodyH: 0.82,
        cabinH: 0.58,
        rearSlope: 0.28,
        frontSlope: 0.45,
        hasRoofRails: false
      },
      alphard: {
        width: 2.04,
        length: 4.85,
        bodyH: 1.08,
        cabinH: 0.78,
        rearSlope: 0.08,
        frontSlope: 0.32,
        hasRoofRails: false
      },
      lada14: {
        width: 1.74,
        length: 4.05,
        bodyH: 0.76,
        cabinH: 0.54,
        rearSlope: 0.18,
        frontSlope: 0.46,
        hasRoofRails: false
      }
    }[car.kind];

    const geom = this.draw3DBoxCar(ctx, cam, {
      x: car.x,
      z: car.z,
      width: specs.width,
      length: specs.length,
      bodyH: specs.bodyH,
      cabinH: specs.cabinH,
      rearSlope: specs.rearSlope,
      frontSlope: specs.frontSlope,
      bodyColor: car.color,
      roofColor: car.color,
      trimColor: car.trimColor,
      roll: 0,
      bounce: Math.sin(car.z * 0.4 + car.id) * 0.012,
      hasRoofRails: specs.hasRoofRails,
      headlightAlpha: car.oncoming ? Math.max(0.32, theme.headlightAlpha) : 0,
      isOncoming: car.oncoming
    });

    const { bBL, bBR, mBL, mBR, rBL, rBR, rearW, rearH, cx } = geom;

    if (car.oncoming) {
      // Draw front grille & bright headlights facing camera!
      const hlW = rearW * 0.2;
      const hlH = rearH * 0.22;
      const hlY = mBL.y + rearH * 0.24;
      ctx.fillStyle = '#111827';
      ctx.fillRect(cx - rearW * 0.24, hlY, rearW * 0.48, hlH * 1.15);
      for (const side of [-1, 1]) {
        const hx = side < 0 ? mBL.x + rearW * 0.04 : mBR.x - hlW - rearW * 0.04;
        ctx.fillStyle = '#fffce6';
        ctx.fillRect(hx, hlY, hlW, hlH);
        const g = ctx.createRadialGradient(hx + hlW * 0.5, hlY + hlH * 0.5, 1, hx + hlW * 0.5, hlY + hlH * 0.5, hlW * 1.7);
        g.addColorStop(0, 'rgba(255, 250, 210, 0.78)');
        g.addColorStop(1, 'rgba(255, 250, 210, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(hx + hlW * 0.5, hlY + hlH * 0.5, hlW * 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      this.drawKZPlate(ctx, cx, mBL.y + rearH * 0.64, rearW * 0.42, Math.max(5, rearH * 0.24), car.plate);
      return;
    }

    // Rear styling per car model
    if (car.kind === 'alphard') {
      // Thick chrome Alphard tailgate garnish + wing taillights
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(mBL.x + rearW * 0.18, mBL.y + rearH * 0.24, rearW * 0.64, Math.max(1.5, rearH * 0.07));
      const tlW = rearW * 0.23;
      const tlH = rearH * 0.24;
      for (const side of [-1, 1]) {
        const tx = side < 0 ? mBL.x + 2 : mBR.x - tlW - 2;
        ctx.fillStyle = car.braking ? '#ff1e1e' : '#cc1822';
        ctx.fillRect(tx, mBL.y + rearH * 0.14, tlW, tlH);
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(tx + tlW * 0.2, mBL.y + rearH * 0.21, tlW * 0.6, tlH * 0.25);
      }
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(bBL.x + 1, bBL.y - rearH * 0.16, rearW - 2, rearH * 0.16);
      this.drawKZPlate(ctx, cx, mBL.y + rearH * 0.52, rearW * 0.42, Math.max(5, rearH * 0.22), car.plate);
    } else if (car.kind === 'cobalt') {
      // Cobalt high trunk + tall wraparound taillights + optional taxi sign
      if (car.isTaxi) {
        const rMid = (rBL.x + rBR.x) * 0.5;
        ctx.fillStyle = '#facc15';
        ctx.fillRect(rMid - rearW * 0.12, rBL.y - Math.max(2, rearH * 0.14), rearW * 0.24, Math.max(2, rearH * 0.14));
      }
      const tlW = rearW * 0.19;
      const tlH = rearH * 0.30;
      for (const side of [-1, 1]) {
        const tx = side < 0 ? mBL.x + 2 : mBR.x - tlW - 2;
        ctx.fillStyle = car.braking ? '#ff2020' : '#d61c24';
        ctx.fillRect(tx, mBL.y + rearH * 0.12, tlW, tlH);
      }
      // Gold bowtie hint
      ctx.fillStyle = '#eab308';
      ctx.fillRect(cx - rearW * 0.05, mBL.y + rearH * 0.20, rearW * 0.10, Math.max(1.5, rearH * 0.06));
      ctx.fillStyle = '#1f242c';
      ctx.fillRect(bBL.x + 1, bBL.y - rearH * 0.18, rearW - 2, rearH * 0.18);
      this.drawKZPlate(ctx, cx, mBL.y + rearH * 0.50, rearW * 0.43, Math.max(5, rearH * 0.24), car.plate);
    } else {
      // Lada 2114: black plastic bumper, rectangular amber/red taillights, spoiler lip
      ctx.fillStyle = '#18181b';
      ctx.fillRect(rBL.x + 1, rBL.y - 1.5, (rBR.x - rBL.x) - 2, 2.5);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(bBL.x + 1, bBL.y - rearH * 0.28, rearW - 2, rearH * 0.28);

      const tlW = rearW * 0.24;
      const tlH = rearH * 0.20;
      for (const side of [-1, 1]) {
        const tx = side < 0 ? mBL.x + 2 : mBR.x - tlW - 2;
        ctx.fillStyle = car.braking ? '#ff2424' : '#dc2626';
        ctx.fillRect(tx, mBL.y + rearH * 0.22, tlW, tlH);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(tx, mBL.y + rearH * 0.22, tlW, tlH * 0.35);
      }
      this.drawKZPlate(ctx, cx, mBL.y + rearH * 0.50, rearW * 0.44, Math.max(5, rearH * 0.24), car.plate);
    }

    // Turn signal blinkers when changing lanes
    if (car.blinker !== 0 && Math.floor(state.elapsed * 7) % 2 === 0) {
      const bx = car.blinker < 0 ? mBL.x + 2 : mBR.x - rearW * 0.12 - 2;
      const by = mBL.y + rearH * 0.30;
      ctx.fillStyle = '#ff9900';
      ctx.fillRect(bx, by, rearW * 0.12, rearH * 0.14);
    }
  }

  drawWeatherAndFX(ctx, theme, cam, state, dt) {
    const w = this.width;
    const h = this.height;

    // Gentle Astana winter snow particles
    if (theme.snowParticles) {
      ctx.fillStyle = 'rgba(240, 248, 255, 0.7)';
      for (const f of this.snowflakes) {
        f.y += (f.vy + (state.speedKmh / 220) * 0.15) * dt;
        f.x += (f.vx - state.player.vx * 0.008) * dt;
        if (f.y > 1) { f.y = -0.02; f.x = Math.random(); }
        if (f.x < 0) f.x += 1;
        if (f.x > 1) f.x -= 1;
        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // High-speed wind/speed lines (>130 km/h)
    if (state.speedKmh > 130 && state.phase === 'playing') {
      const intensity = Math.min(1, (state.speedKmh - 130) / 65);
      ctx.strokeStyle = `rgba(255, 255, 255, ${intensity * 0.22})`;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 8; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const t = ((state.elapsed * 4.2 + i * 0.37) % 1);
        const sx = w * 0.5 + side * (w * 0.28 + t * w * 0.35);
        const sy = cam.horizonY + 20 + t * h * 0.65;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + side * 12, sy + 28 + intensity * 26);
        ctx.stroke();
      }
    }

    // Headlight flash screen pulse
    if (state.flashTimer > 0) {
      ctx.fillStyle = `rgba(220, 240, 255, ${state.flashTimer * 0.35})`;
      ctx.fillRect(0, 0, w, h);
    }
  }
}
