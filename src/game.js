import { SoundEngine } from './audio.js';
import {
  GameRenderer,
  LANE_COUNT,
  LANE_WIDTH,
  ROAD_HALF_WIDTH,
  PLAYER_Z
} from './renderer.js';

const STORAGE_KEY = 'astana_tr_046_stats_v1';

const CAR_CATALOG = {
  cobalt: {
    label: 'Chevrolet Cobalt',
    weight: 0.38,
    width: 1.88,
    length: 4.35,
    speedRange: [64, 96],
    colors: [
      { body: '#f1f5f9', trim: '#cbd5e1', taxi: false },
      { body: '#cbd5e1', trim: '#94a3b8', taxi: false },
      { body: '#475569', trim: '#334155', taxi: false },
      { body: '#f8fafc', trim: '#cbd5e1', taxi: true },
      { body: '#1e293b', trim: '#0f172a', taxi: false }
    ]
  },
  alphard: {
    label: 'Toyota Alphard',
    weight: 0.32,
    width: 2.04,
    length: 4.85,
    speedRange: [82, 124],
    colors: [
      { body: '#141820', trim: '#090b0f', taxi: false },
      { body: '#f4f6f8', trim: '#cbd5e1', taxi: false },
      { body: '#2c3340', trim: '#1a1f28', taxi: false }
    ]
  },
  lada14: {
    label: 'Lada 2114',
    weight: 0.30,
    width: 1.74,
    length: 4.05,
    speedRange: [58, 92],
    colors: [
      { body: '#d4dce6', trim: '#9aa4b2', taxi: false }, // Снежная королева
      { body: '#6e1d2a', trim: '#471019', taxi: false }, // Вишня / Баклажан
      { body: '#17191e', trim: '#0d0e12', taxi: false }, // Чёрный
      { body: '#e5e7eb', trim: '#9ca3af', taxi: false }  // Белый
    ]
  }
};

const LETTERS = 'ABCEHKMOPTXYZ';
function randomKZPlate1317(kind) {
  const region = Math.random() < 0.5 ? '13' : '17';
  const specialNumbers = {
    cobalt: ['714', '328', '502', '881', '419', '605'],
    alphard: ['017', '777', '001', '130', '404', '070'],
    lada14: ['214', '014', '913', '617', '114', '513']
  }[kind];
  const num = Math.random() < 0.45
    ? specialNumbers[Math.floor(Math.random() * specialNumbers.length)]
    : String(Math.floor(100 + Math.random() * 899));
  let letters = '';
  for (let i = 0; i < 3; i++) {
    letters += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  }
  return `${num} ${letters} ${region}`;
}

function laneCenter(laneIdx) {
  return (laneIdx - (LANE_COUNT - 1) / 2) * LANE_WIDTH;
}

class AstanaTrafficGame {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.renderer = new GameRenderer(this.canvas);
    this.sound = new SoundEngine();

    this.stats = this.loadStats();

    this.state = {
      phase: 'menu', // menu | playing | paused | gameover
      mode: 'oneway', // oneway | oncoming | time_attack
      theme: 'winter_dusk',
      score: 0,
      distanceM: 0,
      nearMisses: 0,
      combo: 0,
      comboTimer: 0,
      maxSpeedKmh: 0,
      timeLeft: 90,
      elapsed: 0,
      speedKmh: 65,
      camX: 0,
      shake: 0,
      flashTimer: 0,
      braking: false,
      player: {
        x: laneCenter(2),
        vx: 0,
        roll: 0,
        width: 2.08,
        length: 4.55
      },
      traffic: [],
      nextCarId: 1,
      spawnTimer: 0.4,
      crashReason: ''
    };

    this.input = {
      left: false,
      right: false,
      gas: false,
      brake: false,
      dragActive: false,
      dragLastX: 0,
      dragDeltaX: 0,
      gyroEnabled: false,
      gyroBaseline: null,
      gyroTilt: 0
    };

    this.lastTime = performance.now();
    this.toastTimer = 0;

    this.bindUI();
    this.bindInputs();
    this.handleResize();
    this.syncMenuStats();
    this.seedDemoTraffic();

    window.addEventListener('resize', () => this.handleResize());
    requestAnimationFrame((t) => this.loop(t));
  }

  loadStats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return { bestScore: 0, bestDistM: 0, totalRuns: 0, totalNearMisses: 0 };
  }

  saveStats() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.stats));
    } catch {}
  }

  syncMenuStats() {
    document.getElementById('menuBestScore').textContent = this.stats.bestScore.toLocaleString('ru-RU');
    document.getElementById('menuBestDist').textContent = `${(this.stats.bestDistM / 1000).toFixed(2)} км`;
  }

  handleResize() {
    const shell = document.getElementById('appShell');
    const rect = shell.getBoundingClientRect();
    this.renderer.resize(rect.width, rect.height);
  }

  seedDemoTraffic() {
    this.state.traffic = [];
    for (let i = 0; i < 6; i++) {
      this.spawnCar(25 + i * 24);
    }
  }

  bindUI() {
    const $ = (id) => document.getElementById(id);

    // Mode chips
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-mode]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.state.mode = btn.dataset.mode;
      });
    });

    // Theme chips
    document.querySelectorAll('[data-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-theme]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.state.theme = btn.dataset.theme;
      });
    });

    $('btnStart').addEventListener('click', () => {
      this.sound.init();
      this.startGame();
    });

    $('btnRetry').addEventListener('click', () => {
      this.sound.init();
      this.startGame();
    });

    $('btnToMenu').addEventListener('click', () => {
      this.showScreen('menu');
      this.state.phase = 'menu';
      this.seedDemoTraffic();
      this.syncMenuStats();
    });

    $('btnPause').addEventListener('click', () => {
      if (this.state.phase === 'playing') {
        this.state.phase = 'paused';
        this.showScreen('pause');
      }
    });

    $('btnResume').addEventListener('click', () => {
      if (this.state.phase === 'paused') {
        this.state.phase = 'playing';
        this.showScreen('hud');
      }
    });

    $('btnPauseRestart').addEventListener('click', () => {
      this.startGame();
    });

    $('btnPauseMenu').addEventListener('click', () => {
      this.showScreen('menu');
      this.state.phase = 'menu';
      this.seedDemoTraffic();
      this.syncMenuStats();
    });

    $('btnMute').addEventListener('click', () => {
      this.sound.init();
      const next = !this.sound.muted;
      this.sound.setMuted(next);
      $('btnMute').textContent = next ? '🔇' : '🔊';
    });

    $('btnGyro').addEventListener('click', () => this.toggleGyro());
    $('btnMenuGyro').addEventListener('click', () => this.toggleGyro());

    $('btnFlash').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.init();
      this.triggerFlash();
    });

    // Garage reference photo modal toggle
    $('btnShowPhoto').addEventListener('click', () => {
      $('photoModal').classList.remove('hidden');
    });
    $('btnClosePhoto').addEventListener('click', () => {
      $('photoModal').classList.add('hidden');
    });
    $('photoModal').addEventListener('click', (e) => {
      if (e.target === $('photoModal')) $('photoModal').classList.add('hidden');
    });
  }

  async toggleGyro() {
    if (this.input.gyroEnabled) {
      this.input.gyroEnabled = false;
      this.input.gyroBaseline = null;
      this.updateGyroLabels();
      this.showToast('Гироскоп выключен');
      return;
    }

    try {
      if (typeof DeviceOrientationEvent !== 'undefined' &&
          typeof DeviceOrientationEvent.requestPermission === 'function') {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') {
          this.showToast('Доступ к датчикам отклонён');
          return;
        }
      }
      if (typeof DeviceOrientationEvent === 'undefined') {
        this.showToast('Гироскоп не поддерживается');
        return;
      }
      this.input.gyroEnabled = true;
      this.input.gyroBaseline = null;
      this.updateGyroLabels();
      this.showToast('Гироскоп включён — наклоняйте iPhone');
    } catch {
      this.showToast('На iPhone гироскоп требует HTTPS');
    }
  }

  updateGyroLabels() {
    const label = this.input.gyroEnabled ? '📱 Гиро: ВКЛ' : '📱 Гиро: ВЫКЛ';
    document.getElementById('btnGyro').textContent = this.input.gyroEnabled ? '📱 ВКЛ' : '📱';
    document.getElementById('btnMenuGyro').textContent = label;
  }

  bindInputs() {
    // Touch/pointer steering zone over canvas (swipe/drag OR hold left/right)
    const steerZone = document.getElementById('steerZone');
    let activePointerId = null;

    steerZone.addEventListener('pointerdown', (e) => {
      if (this.state.phase !== 'playing') return;
      e.preventDefault();
      this.sound.init();
      activePointerId = e.pointerId;
      steerZone.setPointerCapture(e.pointerId);

      const rect = steerZone.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;

      this.input.dragActive = true;
      this.input.dragLastX = e.clientX;
      this.input.dragDeltaX = 0;

      // Also track side hold if user taps left/right edge without dragging
      this.input.left = relX < 0.45;
      this.input.right = relX > 0.55;
    });

    steerZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activePointerId || !this.input.dragActive) return;
      e.preventDefault();
      const dx = e.clientX - this.input.dragLastX;
      this.input.dragLastX = e.clientX;
      if (Math.abs(dx) > 1.2) {
        this.input.dragDeltaX += dx;
        // Once user starts dragging, let drag control steering directly
        this.input.left = false;
        this.input.right = false;
      }
    });

    const endSteer = (e) => {
      if (e.pointerId !== activePointerId) return;
      activePointerId = null;
      this.input.dragActive = false;
      this.input.left = false;
      this.input.right = false;
    };
    steerZone.addEventListener('pointerup', endSteer);
    steerZone.addEventListener('pointercancel', endSteer);

    // Gas & Brake pedals (multi-touch safe)
    const bindPedal = (el, key) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.sound.init();
        this.input[key] = true;
        el.classList.add('pressed');
      });
      const release = (e) => {
        e.preventDefault();
        this.input[key] = false;
        el.classList.remove('pressed');
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('pointerleave', release);
    };
    bindPedal(document.getElementById('pedalGas'), 'gas');
    bindPedal(document.getElementById('pedalBrake'), 'brake');

    // DeviceOrientation for iPhone tilt steering
    window.addEventListener('deviceorientation', (e) => {
      if (!this.input.gyroEnabled || e.gamma == null) return;
      if (this.input.gyroBaseline === null) {
        this.input.gyroBaseline = e.gamma;
      }
      const delta = e.gamma - this.input.gyroBaseline;
      this.input.gyroTilt = Math.max(-1, Math.min(1, delta / 24));
    });

    // Desktop keyboard controls for easy testing on Mac
    window.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.input.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.input.right = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.input.gas = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.input.brake = true;
      if (e.code === 'Space' && this.state.phase === 'playing') {
        e.preventDefault();
        this.sound.init();
        this.triggerFlash();
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && this.state.phase === 'playing') {
        this.state.phase = 'paused';
        this.showScreen('pause');
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.input.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.input.right = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.input.gas = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.input.brake = false;
    });
  }

  triggerFlash() {
    this.state.flashTimer = 0.24;
    this.sound.playHorn();
    // Ask car directly ahead in player's lane to signal & move over!
    const px = this.state.player.x;
    for (const car of this.state.traffic) {
      if (!car.oncoming && car.z > PLAYER_Z + 5 && car.z < PLAYER_Z + 48 && Math.abs(car.x - px) < 1.55) {
        if (car.targetLane === car.lane) {
          const candidates = [];
          if (car.lane > (this.state.mode === 'oncoming' ? 2 : 0)) candidates.push(car.lane - 1);
          if (car.lane < LANE_COUNT - 1) candidates.push(car.lane + 1);
          if (candidates.length > 0) {
            const nextLane = candidates[Math.floor(Math.random() * candidates.length)];
            if (this.isLaneClear(nextLane, car.z)) {
              car.targetLane = nextLane;
              car.blinker = nextLane < car.lane ? -1 : 1;
            }
          }
        }
      }
    }
  }

  showScreen(which) {
    document.getElementById('menuScreen').classList.toggle('hidden', which !== 'menu');
    document.getElementById('hudLayer').classList.toggle('hidden', which !== 'hud');
    document.getElementById('pauseScreen').classList.toggle('hidden', which !== 'pause');
    document.getElementById('gameOverScreen').classList.toggle('hidden', which !== 'gameover');
  }

  startGame() {
    const s = this.state;
    s.phase = 'playing';
    s.score = 0;
    s.distanceM = 0;
    s.nearMisses = 0;
    s.combo = 0;
    s.comboTimer = 0;
    s.maxSpeedKmh = 75;
    s.timeLeft = 90;
    s.speedKmh = 78;
    s.shake = 0;
    s.flashTimer = 0;
    s.braking = false;
    s.crashReason = '';

    s.player.x = laneCenter(2);
    s.player.vx = 0;
    s.player.roll = 0;
    s.camX = s.player.x * 0.72;

    s.traffic = [];
    s.spawnTimer = 0.25;
    // Populate initial traffic far enough ahead
    for (let z = 38; z <= 145; z += 26) {
      this.spawnCar(z);
    }

    this.input.gyroBaseline = null;
    this.showScreen('hud');
    document.getElementById('timerBadge').classList.toggle('hidden', s.mode !== 'time_attack');
    this.updateHUD();
  }

  pickCarKind() {
    const r = Math.random();
    let acc = 0;
    for (const [kind, spec] of Object.entries(CAR_CATALOG)) {
      acc += spec.weight;
      if (r <= acc) return kind;
    }
    return 'cobalt';
  }

  isLaneClear(lane, z, minGap = 15) {
    const tx = laneCenter(lane);
    for (const c of this.state.traffic) {
      if (Math.abs(c.x - tx) < 1.8 && Math.abs(c.z - z) < minGap) {
        return false;
      }
    }
    return true;
  }

  spawnCar(spawnZ = 162) {
    // Ensure at least 1 lane always stays passable near spawnZ
    const blockedLanes = new Set();
    for (const c of this.state.traffic) {
      if (Math.abs(c.z - spawnZ) < 18) {
        blockedLanes.add(c.targetLane);
      }
    }
    if (blockedLanes.size >= LANE_COUNT - 1) return false;

    const laneOrder = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    let chosenLane = -1;
    for (const l of laneOrder) {
      if (this.isLaneClear(l, spawnZ, 17)) {
        chosenLane = l;
        break;
      }
    }
    if (chosenLane === -1) return false;

    const kind = this.pickCarKind();
    const spec = CAR_CATALOG[kind];
    const palette = spec.colors[Math.floor(Math.random() * spec.colors.length)];
    const oncoming = this.state.mode === 'oncoming' && chosenLane < 2;
    const speedKmh = spec.speedRange[0] + Math.random() * (spec.speedRange[1] - spec.speedRange[0]);

    this.state.traffic.push({
      id: this.state.nextCarId++,
      kind,
      label: spec.label,
      width: spec.width,
      length: spec.length,
      color: palette.body,
      trimColor: palette.trim,
      isTaxi: palette.taxi,
      plate: randomKZPlate1317(kind),
      lane: chosenLane,
      targetLane: chosenLane,
      x: laneCenter(chosenLane),
      z: spawnZ,
      speedKmh,
      oncoming,
      blinker: 0,
      braking: false,
      nearMissed: false,
      laneChangeCd: 1.5 + Math.random() * 3.5
    });
    return true;
  }

  showToast(text) {
    const el = document.getElementById('floatingToast');
    el.textContent = text;
    el.classList.remove('hidden', 'pop');
    void el.offsetWidth;
    el.classList.add('pop');
    this.toastTimer = 1.45;
  }

  loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.update(dt);
    this.renderer.render(this.state, dt);

    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    const s = this.state;
    s.elapsed += dt;
    if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 2.8);
    if (s.flashTimer > 0) s.flashTimer = Math.max(0, s.flashTimer - dt);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        document.getElementById('floatingToast').classList.add('hidden');
      }
    }

    if (s.phase === 'menu') {
      // Gentle scenic cruise in background menu
      s.speedKmh = 72;
      s.distanceM += (s.speedKmh / 3.6) * dt;
      s.camX = Math.sin(s.elapsed * 0.35) * 0.8;
      s.player.x = laneCenter(2) + Math.sin(s.elapsed * 0.35) * 0.45;
      for (const c of s.traffic) {
        const relMs = ((s.speedKmh - c.speedKmh) / 3.6);
        c.z -= relMs * dt;
        if (c.z < 5) c.z += 145;
      }
      this.sound.updateEngine(0, false, false);
      return;
    }

    if (s.phase !== 'playing') {
      this.sound.updateEngine(0, false, false);
      return;
    }

    // Time Attack countdown
    if (s.mode === 'time_attack') {
      s.timeLeft = Math.max(0, s.timeLeft - dt);
      if (s.timeLeft <= 0) {
        this.finishTimeAttack();
        return;
      }
    }

    // Speed dynamics
    const isGas = this.input.gas;
    const isBrake = this.input.brake;
    s.braking = isBrake;

    if (isGas && !isBrake) {
      const accel = 46 - ((s.speedKmh - 40) / 160) * 20;
      s.speedKmh = Math.min(196, s.speedKmh + accel * dt);
    } else if (isBrake) {
      s.speedKmh = Math.max(40, s.speedKmh - 92 * dt);
    } else {
      // Gentle coast toward natural cruise ~88 km/h
      const target = 86;
      if (s.speedKmh > target) {
        s.speedKmh = Math.max(target, s.speedKmh - 14 * dt);
      } else {
        s.speedKmh = Math.min(target, s.speedKmh + 10 * dt);
      }
    }

    if (s.speedKmh > s.maxSpeedKmh) s.maxSpeedKmh = s.speedKmh;
    this.sound.updateEngine(s.speedKmh, isGas, true);

    const playerMs = s.speedKmh / 3.6;
    s.distanceM += playerMs * dt;

    // Score accumulation (faster = higher multiplier; oncoming = 2x!)
    const modeMult = s.mode === 'oncoming' ? 2.0 : 1.0;
    const speedMult = 1 + Math.max(0, (s.speedKmh - 70) / 55);
    s.score += playerMs * 1.45 * speedMult * modeMult * dt;

    if (s.comboTimer > 0) {
      s.comboTimer -= dt;
      if (s.comboTimer <= 0) s.combo = 0;
    }

    // Steering: drag delta + button hold + optional gyroscope
    let steerDir = 0;
    if (this.input.left) steerDir -= 1;
    if (this.input.right) steerDir += 1;
    if (this.input.gyroEnabled && Math.abs(this.input.gyroTilt) > 0.08) {
      steerDir += this.input.gyroTilt * 1.35;
    }

    if (Math.abs(this.input.dragDeltaX) > 0.1) {
      const roadPx = this.renderer.width * 0.9;
      const worldDx = (this.input.dragDeltaX / roadPx) * (ROAD_HALF_WIDTH * 2) * 1.25;
      s.player.x += worldDx;
      s.player.vx = worldDx / Math.max(dt, 0.016);
      this.input.dragDeltaX = 0;
    } else {
      const maxSteerSpeed = 7.6 + (s.speedKmh / 195) * 2.2;
      const targetVx = steerDir * maxSteerSpeed;
      s.player.vx += (targetVx - s.player.vx) * Math.min(1, dt * 13);
      s.player.x += s.player.vx * dt;
    }

    // Clamp to Mangilik El curbs
    const maxPlayerX = ROAD_HALF_WIDTH - s.player.width * 0.52;
    if (s.player.x < -maxPlayerX) {
      s.player.x = -maxPlayerX;
      s.player.vx = 0;
    } else if (s.player.x > maxPlayerX) {
      s.player.x = maxPlayerX;
      s.player.vx = 0;
    }

    const targetRoll = Math.max(-1, Math.min(1, s.player.vx / 8.5));
    s.player.roll += (targetRoll - s.player.roll) * Math.min(1, dt * 11);
    s.camX += (s.player.x * 0.70 - s.camX) * Math.min(1, dt * 7);

    // Spawn traffic dynamically
    const density = Math.min(1.65, 0.72 + (s.distanceM / 2500) * 0.55);
    s.spawnTimer -= dt * density * (0.7 + s.speedKmh / 140);
    if (s.spawnTimer <= 0) {
      this.spawnCar(160 + Math.random() * 14);
      s.spawnTimer = 0.52 + Math.random() * 0.65;
    }

    // Update traffic & check collisions / near misses
    const pHalfW = (s.player.width * 0.86) * 0.5;
    const pZBack = PLAYER_Z + 0.2;
    const pZFront = PLAYER_Z + s.player.length * 0.88;

    for (let i = s.traffic.length - 1; i >= 0; i--) {
      const car = s.traffic[i];
      const carMs = car.speedKmh / 3.6;
      const relMs = car.oncoming ? (playerMs + carMs) : (playerMs - carMs);
      car.z -= relMs * dt;

      // Occasional lane change for non-oncoming cars
      if (!car.oncoming && car.z > 24 && car.z < 115) {
        car.laneChangeCd -= dt;
        if (car.laneChangeCd <= 0) {
          car.laneChangeCd = 3.0 + Math.random() * 4.5;
          if (Math.random() < 0.35 && car.lane === car.targetLane) {
            const minLane = s.mode === 'oncoming' ? 2 : 0;
            const opts = [];
            if (car.lane > minLane) opts.push(car.lane - 1);
            if (car.lane < LANE_COUNT - 1) opts.push(car.lane + 1);
            if (opts.length > 0) {
              const cand = opts[Math.floor(Math.random() * opts.length)];
              if (this.isLaneClear(cand, car.z, 19)) {
                car.targetLane = cand;
                car.blinker = cand < car.lane ? -1 : 1;
              }
            }
          }
        }
      }

      // Smooth lateral lane transition
      const targetX = laneCenter(car.targetLane);
      const dx = targetX - car.x;
      if (Math.abs(dx) > 0.04) {
        const step = Math.sign(dx) * Math.min(Math.abs(dx), 2.4 * dt);
        car.x += step;
      } else {
        car.x = targetX;
        car.lane = car.targetLane;
        car.blinker = 0;
      }

      // Prevent rear-ending cars in same lane
      car.braking = false;
      if (!car.oncoming) {
        for (const other of s.traffic) {
          if (other === car || other.oncoming) continue;
          if (Math.abs(other.x - car.x) < 1.5 && other.z > car.z && other.z - car.z < 12) {
            car.speedKmh = Math.max(45, Math.min(car.speedKmh, other.speedKmh - 2));
            car.braking = true;
          }
        }
      }

      // Collision check
      const cHalfW = (car.width * 0.85) * 0.5;
      const cZBack = car.z + 0.15;
      const cZFront = car.z + car.length * 0.88;

      const xOverlap = Math.abs(car.x - s.player.x) < (pHalfW + cHalfW);
      const zOverlap = cZFront > pZBack && cZBack < pZFront;

      if (xOverlap && zOverlap) {
        this.triggerCrash(car);
        return;
      }

      // Near miss detection when car passes behind player
      if (!car.nearMissed && cZFront < pZBack && cZFront > pZBack - 4.5 && s.speedKmh >= 90) {
        const sideGap = Math.abs(car.x - s.player.x) - (pHalfW + cHalfW);
        if (sideGap >= 0 && sideGap < 1.05) {
          car.nearMissed = true;
          s.nearMisses += 1;
          s.combo += 1;
          s.comboTimer = 3.2;
          const bonus = 150 * s.combo * (car.oncoming ? 2 : 1);
          s.score += bonus;
          this.sound.playNearMiss(s.combo);
          this.showToast(`+${bonus} ОПАСНЫЙ ОБГОН${s.combo > 1 ? ` x${s.combo}` : ''}!`);
        }
      }

      if (car.z < -6 || car.z > 195) {
        s.traffic.splice(i, 1);
      }
    }

    this.updateHUD();
  }

  updateHUD() {
    const s = this.state;
    document.getElementById('hudSpeed').textContent = Math.round(s.speedKmh);
    document.getElementById('hudScore').textContent = Math.floor(s.score).toLocaleString('ru-RU');
    document.getElementById('hudDist').textContent = `${(s.distanceM / 1000).toFixed(2)} км`;
    if (s.mode === 'time_attack') {
      document.getElementById('hudTimer').textContent = `${Math.ceil(s.timeLeft)}с`;
    }
  }

  triggerCrash(car) {
    const s = this.state;
    s.phase = 'gameover';
    s.shake = 1.0;
    s.soundMutedTemp = false;
    this.sound.playCrash();

    if (navigator.vibrate) {
      navigator.vibrate([90, 40, 160]);
    }

    const region = car.plate.slice(-2);
    s.crashReason = `${car.label} (KZ ${car.plate}, ${region} регион) оказался на пути`;

    this.commitStats();
    this.populateGameOver(false);
    this.showScreen('gameover');
  }

  finishTimeAttack() {
    const s = this.state;
    s.phase = 'gameover';
    s.crashReason = 'Время спринта по пр. Мәңгілік Ел вышло!';
    this.commitStats();
    this.populateGameOver(true);
    this.showScreen('gameover');
  }

  commitStats() {
    const s = this.state;
    const finalScore = Math.floor(s.score);
    if (finalScore > this.stats.bestScore) this.stats.bestScore = finalScore;
    if (s.distanceM > this.stats.bestDistM) this.stats.bestDistM = Math.round(s.distanceM);
    this.stats.totalRuns += 1;
    this.stats.totalNearMisses += s.nearMisses;
    this.saveStats();
  }

  populateGameOver(isTimeUp) {
    const s = this.state;
    const headline = document.getElementById('goHeadline');
    const badge = document.getElementById('goBadge');

    if (isTimeUp) {
      badge.textContent = 'ФИНИШ • МӘҢГІЛІК ЕЛ';
      headline.textContent = 'ФИНИШ!';
    } else {
      badge.textContent = 'ДТП НА МӘҢГІЛІК ЕЛ';
      headline.textContent = 'ООО ЩЩС!';
    }

    document.getElementById('goReason').textContent = s.crashReason;
    document.getElementById('goScore').textContent = Math.floor(s.score).toLocaleString('ru-RU');
    document.getElementById('goDist').textContent = `${(s.distanceM / 1000).toFixed(2)} км`;
    document.getElementById('goNear').textContent = String(s.nearMisses);
    document.getElementById('goBest').textContent = this.stats.bestScore.toLocaleString('ru-RU');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new AstanaTrafficGame();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});
