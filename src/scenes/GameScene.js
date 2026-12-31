import Phaser from 'phaser';
import {
  gameState,
  getHighestUnlockedLevelIndex,
  getStarsForLevel,
  isLevelCompleted,
  isSoundMuted,
  markLevelCompleted,
  setSelectedLevelIndex,
  setSoundMuted,
  syncStoredProgress,
  completeDaily,
} from '../state/gameState.js';
import { LEVELS } from '../data/levels.js';
import { utcDateString } from '../game/daily.js';
import { computeStars, countWastedPigs } from '../game/scoring.js';
import {
  setMutePersistence,
  unlockAudio,
  playSfx,
  isMuted,
  toggleMuted,
  suspendAudio,
} from '../game/audio.js';
import { getColorTheme, drawColorEmblem } from '../game/colorThemes.js';
import { track } from '../analytics.js';

setMutePersistence(isSoundMuted, setSoundMuted);

const CLEARED_PIXEL_FILL = 0x0d1830;
const CLEARED_PIXEL_STROKE = 0x2d4d73;
const CLEARED_PIXEL_GLOW = 0x13253f;

const BOARD_AREA = {
  centerX: 540,
  centerY: 660,
  width: 620,
  height: 660,
};

const BENCH_COLUMNS = 5;
const BENCH_VISIBLE_DEPTH = 5;
const MAX_CELL_SIZE = 120;
const QUEUE_VISIBLE_SLOTS = 5;
const MIN_SPAWN_SPACING = 0.085;
const TARGET_CONVEYOR_PX_PER_SEC = 290;
const CONVEYOR_CHEVRON_COUNT = 24;
const COMBO_RESET_MS = 1100;

function formatElapsedTime(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getEmblemContrastColor(color) {
  if (color === 'white' || color === 'tan' || color === 'yellow' || color === 'pink' || color === 'teal') {
    return 0x122238;
  }
  return 0xffffff;
}

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
    this.state = null;
    this.stateGeneration = 0;
    this.boardLookup = [];
    this.boardSpriteMap = new Map();
    this.levelConfig = null;
    this.currentLevelIndex = 0;
    this.undoStack = [];
    this.selectedPig = { source: 'bench', index: 0 };
    this.hoveredPigColor = null;
    this.activeProjectiles = [];
    this.boardSprites = [];
    this.benchColumns = [];
    this.queueSprites = [];
    this.conveyorSprites = [];
    this.conveyorChevrons = [];
    this.conveyorScrollOffset = 0;
    this.lastStatus = '';
    this.levelContainers = [];
    this.isSceneTransitioning = false;
    this.currentMode = 'campaign';
    this.pendingMode = null;
    this.pendingDailyDate = null;
    this.levelStartMs = 0;
    this.lastTimerSecond = -1;
    this.undosUsed = 0;
    this.lastWinStats = null;
    this.levelHasPowerCells = false;
    this.usedPowerBlast = false;
    this.powerBlastClearedCount = 0;
    this.popCombo = 0;
    this.lastPopMs = 0;
    this.deadlockCheckTimer = 0;
    this.isDeadlocked = false;
    this.highlightGraphics = null;
    this.boundKeyHandlers = [];
    this.activeTimers = [];
    this.confettiEmitters = [];
    this.pathSegmentLengths = [];
    this.pathPerimeter = 1;
    this.shotCooldownMs = 150;
    this.blockedCooldownMs = 100;
    this.travelMs = 5200;
    this.nextPigUid = 0;
  }

  create(data = {}) {
    this.isSceneTransitioning = false;
    this.input.enabled = true;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    gameState.currentScene = 'GameScene';
    gameState.progress = 'Milestone 3 level progression';

    this.ensureFxTextures();
    this.cameras.main.setBackgroundColor('#0d1830');
    this.drawBackdrop();
    this.createTopBar();
    this.createFrame();
    this.createControls();
    this.createQueue();
    this.createBench();
    this.createDeadlockBanner();
    this.createOverlay();
    this.createLevelIntro();
    this.registerInput();
    this.registerAudioUnlock();

    const isDaily = data.mode === 'daily';
    const maxIndex = isDaily
      ? LEVELS.length - 1
      : getHighestUnlockedLevelIndex(LEVELS.length);
    const requestedLevel = Phaser.Math.Clamp(
      data.levelIndex ?? gameState.selectedLevelIndex ?? 0,
      0,
      maxIndex,
    );

    if (!isDaily) {
      setSelectedLevelIndex(requestedLevel, LEVELS.length);
    }

    this.pendingMode = isDaily ? 'daily' : 'campaign';
    this.pendingDailyDate = isDaily ? (data.dailyDate || utcDateString(Date.now())) : null;

    const intro = isDaily
      ? `DAILY ${this.pendingDailyDate ?? ''} — Tap a pig to launch.`
      : `Level ${requestedLevel + 1} ready. Tap a pig to launch.`;
    this.loadLevel(requestedLevel, intro);
  }

  ensureFxTextures() {
    if (!this.textures.exists('fx-confetti-sq')) {
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(0, 0, 14, 14, 3);
      g.generateTexture('fx-confetti-sq', 14, 14);
      g.destroy();
    }
    if (!this.textures.exists('fx-confetti-dia')) {
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      g.fillStyle(0xffffff, 1);
      g.fillPoints([
        { x: 8, y: 0 },
        { x: 16, y: 8 },
        { x: 8, y: 16 },
        { x: 0, y: 8 },
      ], true);
      g.generateTexture('fx-confetti-dia', 16, 16);
      g.destroy();
    }
  }

  drawBackdrop() {
    const { width, height } = this.scale;

    this.add.rectangle(width * 0.5, height * 0.5, width, height, 0x0d1830);
    this.add.circle(136, 142, 188, 0x214684, 0.55);
    this.add.circle(955, 260, 244, 0x2d66b3, 0.25);
    this.add.circle(874, 1540, 264, 0x0d4e72, 0.2);
    this.add.rectangle(width * 0.5, height * 0.77, width, height * 0.5, 0x081221, 0.95);
    this.add.rectangle(width * 0.5, 1680, width, 360, 0x0a1323, 1);

    for (let i = 0; i < 18; i += 1) {
      const x = 80 + i * 55;
      const y = 88 + (i % 4) * 18;
      this.add.circle(x, y, 2 + (i % 3), 0xffffff, 0.16);
    }
  }

  createHudPillButton(x, y, width, height, fill, label, onPress, fontSize = '24px') {
    const container = this.add.container(x, y).setDepth(500);
    const shadow = this.add.rectangle(0, 5, width, height, 0x040d1a, 0.42)
      .setStrokeStyle(0, 0, 0);
    const bg = this.add.rectangle(0, 0, width, height, fill, 1)
      .setStrokeStyle(3, 0xffffff, 0.34);
    const shine = this.add.rectangle(0, -height * 0.24, width - 16, Math.max(10, height * 0.24), 0xffffff, 0.14);
    const text = this.add.text(0, 0, label, {
      fontFamily: 'Trebuchet MS',
      fontSize,
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    const hit = this.add.zone(0, 0, width, height).setInteractive({ useHandCursor: true });

    let enabled = true;
    hit.on('pointerdown', () => {
      if (!enabled) return;
      this.tweens.add({
        targets: container,
        scale: 0.94,
        duration: 60,
        yoyo: true,
        ease: 'Quad.Out',
      });
      onPress();
    });
    hit.on('pointerover', () => {
      if (!enabled) return;
      bg.setStrokeStyle(3, 0xffffff, 0.65);
    });
    hit.on('pointerout', () => {
      bg.setStrokeStyle(3, 0xffffff, 0.34);
    });

    container.add([shadow, bg, shine, text, hit]);
    return {
      container,
      bg,
      text,
      hit,
      setEnabled(next) {
        enabled = Boolean(next);
        container.setAlpha(enabled ? 1 : 0.45);
        hit.input.enabled = enabled;
      },
      setLabel(nextLabel) {
        text.setText(nextLabel);
      },
      setFill(nextFill) {
        bg.setFillStyle(nextFill, 1);
      },
    };
  }

  createTopBar() {
    const barY = 48;
    const btnW = 220;
    const btnH = 64;
    const centers = [180, 420, 660, 900];

    this.menuBtn = this.createHudPillButton(
      centers[0],
      barY,
      btnW,
      btnH,
      0x274c82,
      '← MENU',
      () => {
        if (this.state?.phase === 'playing') {
          track('level_abandon', {
            levelIndex: this.currentLevelIndex,
            mode: this.currentMode,
            destroyedCount: this.state.destroyedCount,
            totalCubes: this.state.totalCubes,
            durationMs: Math.round(performance.now() - this.levelStartMs),
          });
        }
        this.transitionToMenu();
      },
      '23px',
    );

    this.undoBtn = this.createHudPillButton(
      centers[1],
      barY,
      btnW,
      btnH,
      0x3462a3,
      '↶ UNDO',
      () => this.undoMove(),
      '23px',
    );

    this.restartBtn = this.createHudPillButton(
      centers[2],
      barY,
      btnW,
      btnH,
      0xc45e2e,
      '↻ RESET',
      () => {
        track('level_restart', {
          levelIndex: this.currentLevelIndex,
          mode: this.currentMode,
          destroyedCount: this.state?.destroyedCount ?? 0,
        });
        this.transitionToRestart();
      },
      '23px',
    );

    this.sfxBtn = this.createHudPillButton(
      centers[3],
      barY,
      btnW,
      btnH,
      isMuted() ? 0x4b5769 : 0x1e8f75,
      isMuted() ? '♪ OFF' : '♪ ON',
      () => {
        const nextMuted = toggleMuted();
        this.syncSfxButton();
        track('sound_toggle', { muted: nextMuted });
      },
      '23px',
    );
  }

  syncSfxButton() {
    if (!this.sfxBtn) return;
    const muted = isMuted();
    this.sfxBtn.setLabel(muted ? '♪ OFF' : '♪ ON');
    this.sfxBtn.setFill(muted ? 0x4b5769 : 0x1e8f75);
  }

  createFrame() {
    this.levelText = this.add.text(540, 118, '', {
      fontFamily: 'Trebuchet MS',
      fontSize: '30px',
      color: '#fff0c1',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.metricsPillBg = this.add.rectangle(540, 160, 960, 38, 0x10284c, 0.85)
      .setStrokeStyle(2, 0x7eceff, 0.28);

    this.metricsText = this.add.text(540, 160, '', {
      fontFamily: 'Trebuchet MS',
      fontSize: '20px',
      color: '#e8f4ff',
      fontStyle: 'bold',
      align: 'center',
    }).setOrigin(0.5);

    this.statusText = this.add.text(540, 202, '', {
      fontFamily: 'Trebuchet MS',
      fontSize: '21px',
      color: '#c8e4ff',
      align: 'center',
      wordWrap: { width: 960 },
    }).setOrigin(0.5);
  }

  createControls() {
    this.hintText = this.add.text(540, 1080, 'Tap a pig to launch • Hover to highlight matching edges', {
      fontFamily: 'Trebuchet MS',
      fontSize: '20px',
      color: '#a9ccf5',
      align: 'center',
      wordWrap: { width: 940 },
    }).setOrigin(0.5);
  }

  createQueue() {
    const queueY = 1216;
    const panelHeight = 124;

    this.queueLabel = this.add.text(88, 1134, 'RETURN QUEUE', {
      fontFamily: 'Trebuchet MS',
      fontSize: '22px',
      color: '#d6eaff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    this.queueOverflowText = this.add.text(992, 1134, '', {
      fontFamily: 'Trebuchet MS',
      fontSize: '20px',
      color: '#ffcf7b',
      fontStyle: 'bold',
    }).setOrigin(1, 0.5).setVisible(false);

    this.add.rectangle(540, queueY, 926, panelHeight - 16, 0xcfe7ff, 0.16).setStrokeStyle(2, 0xffffff, 0.08);
    this.createPanel(540, queueY, 960, panelHeight, { tint: 0xf7fbff });

    for (let i = 0; i < QUEUE_VISIBLE_SLOTS; i += 1) {
      const x = 220 + i * 160;
      const chrome = this.add.image(x, queueY, 'ui-queue-tray-trimmed').setDisplaySize(134, 90).setAlpha(0.96);
      const tray = this.add.rectangle(x, queueY, 134, 90, 0x143157, 0.12).setStrokeStyle(3, 0x2b6295, 0.24);
      const pig = this.add.image(x - 22, queueY - 2, 'pig-red').setDisplaySize(72, 72).setVisible(false);
      const badge = this.add.graphics().setDepth(20);
      const ammo = this.add.text(x + 28, queueY + 2, '', {
        fontFamily: 'Trebuchet MS',
        fontSize: '23px',
        color: '#31548b',
        fontStyle: 'bold',
      }).setOrigin(0.5).setVisible(false);

      const hit = this.add.zone(x, queueY, 134, 90).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => this.handleQueueSlotSelection(i));
      hit.on('pointerover', () => this.setHoveredPig('queue', i));
      hit.on('pointerout', () => this.clearHoveredPig('queue', i));

      this.queueSprites.push({ chrome, tray, pig, badge, ammo, hit, x, y: queueY });
    }

    this.queueOverflowBadge = this.add.container(960, queueY - 38).setDepth(45).setVisible(false);
    const badgePill = this.add.rectangle(0, 0, 62, 34, 0xff8747, 1).setStrokeStyle(3, 0xffffff, 0.9);
    const badgeText = this.add.text(0, 0, '+0', {
      fontFamily: 'Trebuchet MS',
      fontSize: '20px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    this.queueOverflowBadge.add([badgePill, badgeText]);
    this.queueOverflowBadgeText = badgeText;
  }

  createBench() {
    const benchY = 1546;
    const benchPanelHeight = 416;
    const columnHeight = 356;
    const slotSpacing = 68;
    const firstSlotOffset = -136;

    this.benchLabel = this.add.text(88, 1314, 'BENCH', {
      fontFamily: 'Trebuchet MS',
      fontSize: '22px',
      color: '#d6eaff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    this.benchHintText = this.add.text(992, 1314, 'Front pig launches first', {
      fontFamily: 'Trebuchet MS',
      fontSize: '18px',
      color: '#9ec4f0',
    }).setOrigin(1, 0.5);

    this.add.rectangle(540, benchY, 944, benchPanelHeight - 28, 0xcfe7ff, 0.16).setStrokeStyle(2, 0xffffff, 0.08);
    this.createPanel(540, benchY, 976, benchPanelHeight, { tint: 0xf1fbff });

    for (let i = 0; i < BENCH_COLUMNS; i += 1) {
      const x = 220 + i * 160;
      const columnContainer = this.add.container(x, benchY).setDepth(10);
      const chrome = this.add.image(0, 0, 'ui-bench-column-trimmed')
        .setDisplaySize(134, columnHeight)
        .setAlpha(0.98);
      const column = this.add.rectangle(0, 0, 134, columnHeight, 0x173258, 0.14).setStrokeStyle(4, 0x285890, 0.32);
      const slots = [];
      const overflow = this.add.text(0, columnHeight * 0.5 - 14, '', {
        fontFamily: 'Trebuchet MS',
        fontSize: '17px',
        color: '#31548b',
        fontStyle: 'bold',
      }).setOrigin(0.5).setVisible(false);

      columnContainer.add([chrome, column]);

      for (let depth = 0; depth < BENCH_VISIBLE_DEPTH; depth += 1) {
        const slotY = firstSlotOffset + depth * slotSpacing;
        const pad = this.add.rectangle(0, slotY, 116, 52, 0xffffff, depth === 0 ? 0.07 : 0.04);
        const pig = this.add.image(-18, slotY - 1, 'pig-red').setDisplaySize(depth === 0 ? 64 : 58, depth === 0 ? 64 : 58).setVisible(false);
        const badge = this.add.graphics();
        const ammo = this.add.text(28, slotY + 2, '', {
          fontFamily: 'Trebuchet MS',
          fontSize: '20px',
          color: '#0c2344',
          fontStyle: 'bold',
          stroke: '#f0f8ff',
          strokeThickness: 3,
        }).setOrigin(0.5).setVisible(false);
        columnContainer.add([pad, pig, badge, ammo]);
        slots.push({ pad, pig, badge, ammo, slotY });
      }

      const frostOverlay = this.add.rectangle(0, 0, 136, columnHeight, 0x76d6ff, 0.42)
        .setStrokeStyle(4, 0xcff6ff, 0.92)
        .setVisible(false);
      const frostLines = this.add.graphics().setVisible(false);
      frostLines.lineStyle(2, 0xffffff, 0.55);
      frostLines.beginPath();
      frostLines.moveTo(-48, -110);
      frostLines.lineTo(-10, -68);
      frostLines.moveTo(42, -90);
      frostLines.lineTo(12, -30);
      frostLines.moveTo(-36, 40);
      frostLines.lineTo(30, 110);
      frostLines.strokePath();
      const lockIcon = this.add.text(0, -24, '🔒', {
        fontFamily: 'Trebuchet MS',
        fontSize: '42px',
        color: '#ffffff',
      }).setOrigin(0.5).setVisible(false);
      const lockBadgeBg = this.add.rectangle(0, 32, 108, 36, 0x0c3d61, 0.92)
        .setStrokeStyle(2, 0xb8f0ff, 0.95)
        .setVisible(false);
      const lockText = this.add.text(0, 32, '', {
        fontFamily: 'Trebuchet MS',
        fontSize: '18px',
        color: '#e6fbff',
        fontStyle: 'bold',
      }).setOrigin(0.5).setVisible(false);

      const hit = this.add.zone(0, 0, 136, columnHeight).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => this.handleBenchSlotSelection(i));
      hit.on('pointerover', () => this.setHoveredPig('bench', i));
      hit.on('pointerout', () => this.clearHoveredPig('bench', i));

      columnContainer.add([overflow, frostOverlay, frostLines, lockIcon, lockBadgeBg, lockText, hit]);

      this.benchColumns.push({
        container: columnContainer,
        baseX: x,
        chrome,
        column,
        slots,
        overflow,
        frostOverlay,
        frostLines,
        lockIcon,
        lockBadgeBg,
        lockText,
      });
    }
  }

  createDeadlockBanner() {
    this.deadlockBanner = this.add.container(540, 1814).setDepth(1500).setVisible(false);
    const bg = this.add.rectangle(0, 0, 820, 56, 0x5c3408, 0.94)
      .setStrokeStyle(3, 0xffbe55, 0.92);
    const text = this.add.text(0, 0, '⚠ No exposed matches — try Undo or Restart', {
      fontFamily: 'Trebuchet MS',
      fontSize: '23px',
      color: '#ffe5b0',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    this.deadlockBanner.add([bg, text]);
  }

  createButton(x, y, width, height, fill, label, fontSize = '26px') {
    const shadow = this.add.rectangle(x, y + 8, width, height, 0x05111f, 0.28).setStrokeStyle(0, 0, 0);
    const rect = this.add.rectangle(x, y, width, height, fill, 1).setStrokeStyle(4, 0xffffff, 0.36);
    const shine = this.add.rectangle(x, y - height * 0.22, width - 20, Math.max(12, height * 0.22), 0xffffff, 0.14);
    const text = this.add.text(x, y, label, {
      fontFamily: 'Trebuchet MS',
      fontSize,
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    const zone = this.add.zone(x, y, width, height).setInteractive({ useHandCursor: true });
    return { shadow, rect, shine, text, zone };
  }

  createOverlay() {
    this.overlay = this.add.container(0, 0).setVisible(false).setDepth(2000);
    const dim = this.add.rectangle(540, 960, 1080, 1920, 0x071221, 0.74);
    const panelShadow = this.createPanel(550, 972, 790, 500, { tint: 0x061120, alpha: 0.38 });
    const panel = this.createPanel(540, 960, 790, 500, { tint: 0xf8fdff });

    const badgeBg = this.add.rectangle(540, 744, 224, 42, 0xff9f1c, 1)
      .setStrokeStyle(3, 0xffffff, 0.9)
      .setVisible(false);
    const badgeText = this.add.text(540, 744, 'NEW BEST!', {
      fontFamily: 'Trebuchet MS',
      fontSize: '21px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5).setVisible(false);

    const starStyle = { fontFamily: 'Trebuchet MS', fontSize: '68px', color: '#f2b705', fontStyle: 'bold' };
    const star1 = this.add.text(448, 822, '☆', starStyle).setOrigin(0.5);
    const star2 = this.add.text(540, 814, '☆', starStyle).setOrigin(0.5);
    const star3 = this.add.text(632, 822, '☆', starStyle).setOrigin(0.5);

    const title = this.add.text(540, 896, '', {
      fontFamily: 'Trebuchet MS',
      fontSize: '58px',
      color: '#16325c',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    const statsLine = this.add.text(540, 954, '', {
      fontFamily: 'Trebuchet MS',
      fontSize: '23px',
      color: '#4d6b94',
      fontStyle: 'bold',
      align: 'center',
    }).setOrigin(0.5);

    const streakBadgeBg = this.add.rectangle(540, 996, 540, 40, 0x164273, 0.14)
      .setStrokeStyle(2, 0x2899e8, 0.4)
      .setVisible(false);
    const streakBadgeText = this.add.text(540, 996, '', {
      fontFamily: 'Trebuchet MS',
      fontSize: '21px',
      color: '#155084',
      fontStyle: 'bold',
    }).setOrigin(0.5).setVisible(false);

    const body = this.add.text(540, 1044, '', {
      fontFamily: 'Trebuchet MS',
      fontSize: '25px',
      color: '#31548b',
      align: 'center',
      wordWrap: { width: 650 },
    }).setOrigin(0.5);

    const primary = this.createButton(365, 1132, 232, 82, 0xff8747, 'PLAY AGAIN', '25px');
    const undoBtn = this.createButton(540, 1132, 210, 82, 0x3462a3, 'UNDO LAST', '23px');
    const menu = this.createButton(715, 1132, 232, 82, 0x4d92ff, 'MENU', '25px');

    primary.zone.on('pointerdown', () => this.handlePrimaryOverlayAction());
    undoBtn.zone.on('pointerdown', () => this.undoFromLose());
    menu.zone.on('pointerdown', () => this.transitionToMenu());

    this.overlayStars = [star1, star2, star3];
    this.overlayStatsLine = statsLine;
    this.overlayNewBestBg = badgeBg;
    this.overlayNewBestText = badgeText;
    this.overlayStreakBg = streakBadgeBg;
    this.overlayStreakText = streakBadgeText;
    this.overlayTitle = title;
    this.overlayBody = body;
    this.overlayPrimaryButton = primary;
    this.overlayUndoButton = undoBtn;
    this.overlayMenuButton = menu;

    this.overlay.add([
      dim, panelShadow, panel,
      badgeBg, badgeText,
      star1, star2, star3,
      title, statsLine,
      streakBadgeBg, streakBadgeText,
      body,
      primary.shadow, primary.rect, primary.shine, primary.text, primary.zone,
      undoBtn.shadow, undoBtn.rect, undoBtn.shine, undoBtn.text, undoBtn.zone,
      menu.shadow, menu.rect, menu.shine, menu.text, menu.zone,
    ]);
  }

  layoutOverlayButtons(showUndo) {
    const moveBtn = (btn, x, width) => {
      btn.shadow.setPosition(x, 1140).setSize(width, 82);
      btn.rect.setPosition(x, 1132).setSize(width, 82);
      btn.shine.setPosition(x, 1114).setSize(width - 20, 18);
      btn.text.setPosition(x, 1132);
      btn.zone.setPosition(x, 1132).setSize(width, 82);
    };

    const setBtnVisible = (btn, visible) => {
      btn.shadow.setVisible(visible);
      btn.rect.setVisible(visible);
      btn.shine.setVisible(visible);
      btn.text.setVisible(visible);
      btn.zone.setVisible(visible);
      btn.zone.input.enabled = visible;
    };

    if (showUndo) {
      moveBtn(this.overlayPrimaryButton, 308, 210);
      moveBtn(this.overlayUndoButton, 540, 210);
      moveBtn(this.overlayMenuButton, 772, 210);
      setBtnVisible(this.overlayUndoButton, true);
    } else {
      moveBtn(this.overlayPrimaryButton, 408, 236);
      moveBtn(this.overlayMenuButton, 672, 236);
      setBtnVisible(this.overlayUndoButton, false);
    }
  }

  createLevelIntro() {
    this.levelIntro = this.add.container(0, 0).setDepth(1800).setVisible(false).setAlpha(0);
    const dim = this.add.rectangle(540, 294, 720, 152, 0x071221, 0.32);
    const panel = this.createPanel(540, 286, 690, 138, { tint: 0xf8fdff, alpha: 0.98 });
    const eyebrow = this.add.text(540, 244, 'NEXT BOARD', {
      fontFamily: 'Trebuchet MS',
      fontSize: '20px',
      color: '#4b78b0',
      fontStyle: 'bold',
      letterSpacing: 2,
    }).setOrigin(0.5);
    const title = this.add.text(540, 282, '', {
      fontFamily: 'Trebuchet MS',
      fontSize: '40px',
      color: '#16325c',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: 580 },
    }).setOrigin(0.5);
    const body = this.add.text(540, 326, '', {
      fontFamily: 'Trebuchet MS',
      fontSize: '21px',
      color: '#31548b',
      align: 'center',
      wordWrap: { width: 580 },
    }).setOrigin(0.5);

    this.levelIntro.add([dim, panel, eyebrow, title, body]);
    this.levelIntroEyebrow = eyebrow;
    this.levelIntroTitle = title;
    this.levelIntroBody = body;
  }

  bindKey(eventName, handler) {
    this.input.keyboard.on(eventName, handler);
    this.boundKeyHandlers.push({ eventName, handler });
  }

  registerInput() {
    this.bindKey('keydown-SPACE', () => {
      if (this.state?.phase === 'playing') {
        this.launchFrontPig();
      }
    });
    this.bindKey('keydown-ENTER', () => {
      if (this.state && this.state.phase !== 'playing') {
        this.handlePrimaryOverlayAction();
      }
    });
    this.bindKey('keydown-U', () => this.undoMove());
    this.bindKey('keydown-Z', (event) => {
      if (event.ctrlKey || event.metaKey) {
        this.undoMove();
      }
    });
    this.bindKey('keydown-R', () => {
      track('level_restart', {
        levelIndex: this.currentLevelIndex,
        mode: this.currentMode,
        destroyedCount: this.state?.destroyedCount ?? 0,
      });
      this.resetLevel('Level restarted.');
    });
    if (import.meta.env?.DEV) {
      this.bindKey('keydown-N', () => this.advanceLevel());
    }
    this.bindKey('keydown-M', () => {
      if (this.state?.phase === 'playing') {
        track('level_abandon', {
          levelIndex: this.currentLevelIndex,
          mode: this.currentMode,
          destroyedCount: this.state.destroyedCount,
          totalCubes: this.state.totalCubes,
          durationMs: Math.round(performance.now() - this.levelStartMs),
        });
      }
      this.transitionToMenu();
    });
    this.bindKey('keydown-F', () => {
      if (this.scale.isFullscreen) {
        this.scale.stopFullscreen();
      } else {
        this.scale.startFullscreen();
      }
    });
  }

  registerAudioUnlock() {
    this.boundUnlockAudio = () => unlockAudio();
    this.input.once('pointerdown', this.boundUnlockAudio);
    this.input.keyboard.once('keydown', this.boundUnlockAudio);
  }

  scheduleTimer(delay, callback) {
    const timer = this.time.delayedCall(delay, () => {
      this.activeTimers = this.activeTimers.filter((t) => t !== timer);
      callback();
    });
    this.activeTimers.push(timer);
    return timer;
  }

  clearScheduledTimers() {
    this.activeTimers.forEach((timer) => {
      try {
        timer.remove(false);
      } catch {
        // Ignore already-removed timer.
      }
    });
    this.activeTimers = [];
  }

  clearConfetti() {
    this.confettiEmitters.forEach((emitter) => {
      try {
        emitter.destroy();
      } catch {
        // Ignore already-destroyed emitter.
      }
    });
    this.confettiEmitters = [];
  }

  clearActiveProjectiles() {
    this.activeProjectiles.forEach((entry) => {
      if (entry.tween) {
        entry.tween.stop();
        this.tweens?.remove(entry.tween);
      }
      entry.projectile?.destroy();
      entry.trail?.destroy();
    });
    this.activeProjectiles = [];
  }

  loadLevel(index, message) {
    this.clearActiveProjectiles();
    this.clearScheduledTimers();
    this.clearConfetti();
    this.stateGeneration += 1;

    this.currentLevelIndex = Phaser.Math.Clamp(index, 0, LEVELS.length - 1);
    this.currentMode = this.pendingMode ?? this.currentMode ?? 'campaign';
    this.pendingMode = null;

    if (this.currentMode !== 'daily') {
      setSelectedLevelIndex(this.currentLevelIndex, LEVELS.length);
    }

    this.levelConfig = LEVELS[this.currentLevelIndex];
    this.levelHasPowerCells = Boolean(this.levelConfig.powerCells?.length);
    this.usedPowerBlast = false;
    this.powerBlastClearedCount = 0;
    this.popCombo = 0;
    this.lastPopMs = 0;
    this.deadlockCheckTimer = 0;
    this.isDeadlocked = false;
    this.hoveredPigColor = null;
    this.conveyorScrollOffset = 0;

    this.configureLevelGeometry();
    this.rebuildLevelPresentation();
    this.state = this.createInitialState();
    this.rebuildBoardLookup();
    this.revealExposedMysteryCells(false);

    this.undoStack = [];
    this.selectedPig = { source: 'bench', index: this.findNextBenchColumn(0, this.state.bench) };
    this.levelStartMs = performance.now();
    this.lastTimerSecond = 0;
    this.undosUsed = 0;
    this.lastWinStats = null;

    track('level_start', { levelIndex: this.currentLevelIndex, mode: this.currentMode });
    if (this.currentMode === 'daily' && this.pendingDailyDate) {
      track('daily_start', { levelIndex: this.currentLevelIndex, date: this.pendingDailyDate });
    }

    this.overlay.setVisible(false).setAlpha(1).setScale(1);
    this.deadlockBanner?.setVisible(false);
    this.syncSfxButton();
    this.setStatus(message);
    this.syncPresentation();
    this.playLevelIntro();
  }

  resetLevel(message) {
    this.loadLevel(this.currentLevelIndex, message);
  }

  advanceLevel() {
    if (this.currentMode === 'daily') {
      this.resetLevel(`DAILY ${this.pendingDailyDate ?? ''} — Tap a pig to launch.`);
      return;
    }

    if (this.currentLevelIndex >= LEVELS.length - 1) {
      this.resetLevel('Final level restarted.');
      return;
    }

    this.loadLevel(this.currentLevelIndex + 1, `Level ${this.currentLevelIndex + 2} ready. Tap a pig to launch.`);
  }

  playLevelIntro() {
    if (!this.levelIntro) return;

    if (this.currentMode === 'daily' && this.pendingDailyDate) {
      this.levelIntroEyebrow.setText(`DAILY ${this.pendingDailyDate}`).setColor('#d97706');
    } else {
      this.levelIntroEyebrow.setText(`LEVEL ${this.currentLevelIndex + 1} OF ${LEVELS.length}`).setColor('#4b78b0');
    }

    this.levelIntroTitle.setText(this.levelConfig.name.toUpperCase());
    this.levelIntroBody.setText(this.levelConfig.description);
    this.levelIntro.setVisible(true).setAlpha(0).setY(-18);
    this.tweens.killTweensOf(this.levelIntro);
    this.tweens.add({
      targets: this.levelIntro,
      alpha: 1,
      y: 0,
      duration: 180,
      ease: 'Cubic.Out',
      hold: 900,
      yoyo: true,
      onComplete: () => {
        if (this.levelIntro) {
          this.levelIntro.setVisible(false).setAlpha(0).setY(0);
        }
      },
    });
  }

  configureLevelGeometry() {
    this.gridCols = this.levelConfig.layout[0].length;
    this.gridRows = this.levelConfig.layout.length;
    this.cellSize = Math.min(
      MAX_CELL_SIZE,
      Math.floor(BOARD_AREA.width / this.gridCols),
      Math.floor(BOARD_AREA.height / this.gridRows),
    );
    this.cubeSize = this.cellSize;
    this.cubeDisplaySize = this.cubeSize * 0.94;
    this.boardOrigin = {
      x: BOARD_AREA.centerX - ((this.gridCols - 1) * this.cellSize) / 2,
      y: BOARD_AREA.centerY - ((this.gridRows - 1) * this.cellSize) / 2,
    };
    this.boardCenter = { x: BOARD_AREA.centerX, y: BOARD_AREA.centerY };
    this.boardBounds = {
      left: this.boardOrigin.x - this.cubeSize / 2,
      top: this.boardOrigin.y - this.cubeSize / 2,
      right: this.boardOrigin.x + (this.gridCols - 1) * this.cellSize + this.cubeSize / 2,
      bottom: this.boardOrigin.y + (this.gridRows - 1) * this.cellSize + this.cubeSize / 2,
    };

    const pathPadding = Phaser.Math.Clamp(Math.round(this.cellSize * 0.36), 28, 42);
    const pathInset = Phaser.Math.Clamp(Math.round(this.cellSize * 0.3), 24, 36);
    this.conveyorRadius = Phaser.Math.Clamp(Math.round(this.cellSize * 0.37), 28, 42);
    this.ammoOffsetY = Phaser.Math.Clamp(Math.round(this.cellSize * 0.42), 30, 44);
    this.pathBounds = {
      left: this.boardBounds.left - pathPadding,
      top: this.boardBounds.top - pathPadding,
      right: this.boardBounds.right + pathPadding,
      bottom: this.boardBounds.bottom + pathPadding,
    };
    this.pathStart = { x: this.pathBounds.left + pathInset, y: this.pathBounds.bottom };
    this.pathSegments = [
      { from: { x: this.pathBounds.left + pathInset, y: this.pathBounds.bottom }, to: { x: this.pathBounds.right - pathInset, y: this.pathBounds.bottom } },
      { from: { x: this.pathBounds.right, y: this.pathBounds.bottom - pathInset }, to: { x: this.pathBounds.right, y: this.pathBounds.top + pathInset } },
      { from: { x: this.pathBounds.right - pathInset, y: this.pathBounds.top }, to: { x: this.pathBounds.left + pathInset, y: this.pathBounds.top } },
      { from: { x: this.pathBounds.left, y: this.pathBounds.top + pathInset }, to: { x: this.pathBounds.left, y: this.pathBounds.bottom - pathInset } },
    ];
    this.pathSegmentLengths = this.pathSegments.map((segment) =>
      Phaser.Math.Distance.Between(segment.from.x, segment.from.y, segment.to.x, segment.to.y),
    );
    this.pathPerimeter = Math.max(
      1,
      this.pathSegmentLengths.reduce((sum, len) => sum + len, 0),
    );
    this.pathTotalLength = this.pathPerimeter;

    this.travelMs = Math.max(4200, Math.round((this.pathPerimeter / TARGET_CONVEYOR_PX_PER_SEC) * 1000));
    const totalPerimeterCells = Math.max(4, this.gridCols * 2 + this.gridRows * 2);
    const cellTimeMs = this.travelMs / totalPerimeterCells;
    this.shotCooldownMs = Math.min(200, Math.max(95, Math.round(cellTimeMs * 0.72)));
    this.blockedCooldownMs = Math.min(150, Math.max(70, Math.round(cellTimeMs * 0.52)));
  }

  rebuildLevelPresentation() {
    this.levelContainers.forEach((container) => container.destroy(true));
    this.levelContainers = [];
    this.boardSprites = [];
    this.boardSpriteMap = new Map();
    this.conveyorSprites = [];
    this.conveyorChevrons = [];
    this.highlightGraphics = null;

    this.createBoard();
    this.createConveyor();
  }

  createBoard() {
    const container = this.add.container(0, 0).setDepth(20);
    const boardWidth = this.boardBounds.right - this.boardBounds.left;
    const boardHeight = this.boardBounds.bottom - this.boardBounds.top;
    const panelWidth = boardWidth + Math.round(this.cellSize * 1.15);
    const panelHeight = boardHeight + Math.round(this.cellSize * 1.25);

    const frameShadow = this.createPanel(this.boardCenter.x + 18, this.boardCenter.y + 18, panelWidth, panelHeight, { tint: 0x173463, alpha: 0.42 });
    const panel = this.createPanel(this.boardCenter.x, this.boardCenter.y + 2, panelWidth, panelHeight, { tint: 0xecf8ff });
    const outer = this.add
      .rectangle(this.boardCenter.x, this.boardCenter.y + 2, boardWidth + Math.round(this.cellSize * 0.48), boardHeight + Math.round(this.cellSize * 0.52), 0x0f274d, 0.22)
      .setStrokeStyle(Math.max(4, Math.round(this.cellSize * 0.06)), 0xd5f3ff, 0.34);
    const inner = this.add
      .rectangle(this.boardCenter.x, this.boardCenter.y + 2, boardWidth + Math.round(this.cellSize * 0.18), boardHeight + Math.round(this.cellSize * 0.22), 0x16325c, 0.28)
      .setStrokeStyle(Math.max(2, Math.round(this.cellSize * 0.025)), 0xffffff, 0.08);

    container.add([frameShadow, panel, outer, inner]);

    let cubeIdx = 0;
    this.levelConfig.layout.forEach((row, rowIndex) => {
      row.forEach((cellColor, colIndex) => {
        if (cellColor === null) return;
        const cubeId = `cube-${cubeIdx}`;
        cubeIdx += 1;

        const x = this.boardOrigin.x + colIndex * this.cellSize;
        const y = this.boardOrigin.y + rowIndex * this.cellSize;
        const plate = this.add.rectangle(x, y, this.cubeSize + 2, this.cubeSize + 2, 0x0b1d34, 0.58)
          .setStrokeStyle(Math.max(1, Math.round(this.cellSize * 0.015)), 0x97cbff, 0.1);
        const reveal = this.add.rectangle(x, y, this.cubeSize, this.cubeSize, CLEARED_PIXEL_FILL, 1)
          .setStrokeStyle(Math.max(2, Math.round(this.cellSize * 0.025)), CLEARED_PIXEL_STROKE, 0.42);
        const underlay = this.add.rectangle(x, y + Math.round(this.cellSize * 0.03), this.cubeSize + 2, this.cubeSize + 2, 0x05101f, 0.18);
        const glow = this.add.rectangle(x, y, Math.max(8, this.cubeSize - 10), Math.max(8, this.cubeSize - 10), 0xffffff, 0.07);
        const cube = this.add.image(x, y, 'cube-blue-top').setDisplaySize(this.cubeDisplaySize, this.cubeDisplaySize);
        const emblem = this.add.graphics();

        const mysteryBg = this.add.rectangle(x, y, this.cubeDisplaySize, this.cubeDisplaySize, 0x1e1d4a, 1)
          .setStrokeStyle(Math.max(2, Math.round(this.cellSize * 0.05)), 0x7b78ff, 0.9)
          .setVisible(false);
        const mysteryText = this.add.text(x, y, '?', {
          fontFamily: 'Trebuchet MS',
          fontSize: `${Math.max(20, Math.round(this.cubeDisplaySize * 0.56))}px`,
          color: '#e0e0ff',
          fontStyle: 'bold',
        }).setOrigin(0.5).setVisible(false);

        const armorBorder = this.add.rectangle(x, y, this.cubeDisplaySize, this.cubeDisplaySize, 0x000000, 0)
          .setStrokeStyle(Math.max(3, Math.round(this.cellSize * 0.085)), 0xcbd5e1, 0.95)
          .setVisible(false);
        const crackGraphics = this.add.graphics().setVisible(false);
        const hpPillSize = Math.max(18, Math.round(this.cubeDisplaySize * 0.34));
        const armorPillBg = this.add.rectangle(
          x + this.cubeDisplaySize * 0.28,
          y - this.cubeDisplaySize * 0.28,
          hpPillSize,
          hpPillSize,
          0x1e293b,
          0.95,
        ).setStrokeStyle(2, 0xe2e8f0, 0.95).setVisible(false);
        const armorPillText = this.add.text(
          x + this.cubeDisplaySize * 0.28,
          y - this.cubeDisplaySize * 0.28,
          '2',
          {
            fontFamily: 'Trebuchet MS',
            fontSize: `${Math.max(12, Math.round(hpPillSize * 0.72))}px`,
            color: '#f8fafc',
            fontStyle: 'bold',
          },
        ).setOrigin(0.5).setVisible(false);

        const powerBadgeBg = this.add.circle(x, y, Math.max(10, Math.round(this.cubeDisplaySize * 0.3)), 0x101c30, 0.86)
          .setStrokeStyle(2.5, 0xffd74d, 0.98)
          .setVisible(false);
        const powerBadgeText = this.add.text(x, y, '', {
          fontFamily: 'Trebuchet MS',
          fontSize: `${Math.max(15, Math.round(this.cubeDisplaySize * 0.38))}px`,
          color: '#ffe57f',
          fontStyle: 'bold',
        }).setOrigin(0.5).setVisible(false);

        const mosaicTile = this.add.rectangle(x, y, this.cubeSize * 0.92, this.cubeSize * 0.92, 0xffffff, 0)
          .setVisible(false);

        const spriteBundle = {
          id: cubeId,
          x,
          y,
          plate,
          reveal,
          underlay,
          glow,
          cube,
          emblem,
          mysteryBg,
          mysteryText,
          armorBorder,
          crackGraphics,
          armorPillBg,
          armorPillText,
          powerBadgeBg,
          powerBadgeText,
          mosaicTile,
        };

        container.add([
          plate, underlay, reveal, glow, mosaicTile, cube, emblem,
          armorBorder, crackGraphics, armorPillBg, armorPillText,
          powerBadgeBg, powerBadgeText,
          mysteryBg, mysteryText,
        ]);
        this.boardSprites.push(spriteBundle);
        this.boardSpriteMap.set(cubeId, spriteBundle);
      });
    });

    this.highlightGraphics = this.add.graphics().setDepth(45);
    container.add(this.highlightGraphics);
    this.levelContainers.push(container);
  }

  createConveyor() {
    const container = this.add.container(0, 0).setDepth(30);

    const labelY = Math.max(242, this.pathBounds.top - 34);
    const label = this.add.text(540, labelY, 'PERIMETER CONVEYOR', {
      fontFamily: 'Trebuchet MS',
      fontSize: '21px',
      color: '#bfe3ff',
      fontStyle: 'bold',
      letterSpacing: 1.5,
    }).setOrigin(0.5);
    container.add(label);

    const rail = this.add.graphics();
    rail.lineStyle(Math.max(26, Math.round(this.cellSize * 0.34)), 0x12284a, 1);
    rail.strokeRoundedRect(
      this.pathBounds.left,
      this.pathBounds.top,
      this.pathBounds.right - this.pathBounds.left,
      this.pathBounds.bottom - this.pathBounds.top,
      32,
    );
    rail.lineStyle(Math.max(16, Math.round(this.cellSize * 0.21)), 0x274c82, 1);
    rail.strokeRoundedRect(
      this.pathBounds.left,
      this.pathBounds.top,
      this.pathBounds.right - this.pathBounds.left,
      this.pathBounds.bottom - this.pathBounds.top,
      28,
    );
    rail.lineStyle(Math.max(5, Math.round(this.cellSize * 0.065)), 0x7eceff, 0.45);
    rail.strokeRoundedRect(
      this.pathBounds.left,
      this.pathBounds.top,
      this.pathBounds.right - this.pathBounds.left,
      this.pathBounds.bottom - this.pathBounds.top,
      24,
    );
    container.add(rail);

    for (let i = 0; i < CONVEYOR_CHEVRON_COUNT; i += 1) {
      const chevron = this.add.text(0, 0, '›', {
        fontFamily: 'Trebuchet MS',
        fontSize: `${Math.max(18, Math.round(this.cellSize * 0.28))}px`,
        color: '#b7ebff',
        fontStyle: 'bold',
      }).setOrigin(0.5).setAlpha(0.55);
      container.add(chevron);
      this.conveyorChevrons.push(chevron);
    }
    this.updateConveyorChevrons();

    const dockWidth = 132;
    const dockHeight = 92;
    const dockX = Math.max(76, this.pathBounds.left - 108);
    const dockY = this.pathBounds.bottom;
    const dockContainer = this.add.container(dockX, dockY).setDepth(35);
    const dockShadow = this.createPanel(4, 6, dockWidth, dockHeight, { tint: 0x061120, alpha: 0.34 });
    const dockChrome = this.add.image(0, 0, 'ui-dock-card').setDisplaySize(dockWidth, dockHeight).setAlpha(0.98);
    const launchDock = this.createPanel(0, 0, dockWidth, dockHeight, { tint: 0x153764, alpha: 0.56 });
    const dockLabel = this.add.text(0, -28, 'LAUNCH', {
      fontFamily: 'Trebuchet MS',
      fontSize: '16px',
      color: '#eaf5ff',
      fontStyle: 'bold',
      stroke: '#09182e',
      strokeThickness: 3,
    }).setOrigin(0.5);
    const dockEmblem = this.add.graphics();
    const dockArrow = this.add.text(22, 10, '»', {
      fontFamily: 'Trebuchet MS',
      fontSize: '34px',
      color: '#ffcf7b',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    dockContainer.add([dockShadow, dockChrome, launchDock, dockLabel, dockEmblem, dockArrow]);
    this.dockContainer = dockContainer;
    this.launchDock = launchDock;
    this.dockEmblem = dockEmblem;
    this.dockArrow = dockArrow;
    container.add(dockContainer);

    const pigContainer = this.add.container(0, 0).setDepth(42);
    for (let i = 0; i < 3; i += 1) {
      const glow = this.add.circle(0, 0, Math.round(this.conveyorRadius * 0.8), 0x6ac7ff, 0.2).setVisible(false);
      const pig = this.add.image(0, 0, 'pig-red').setDisplaySize(76, 76).setVisible(false);
      const ammoBg = this.add.rectangle(0, 0, 44, 24, 0x0b1d34, 0.86)
        .setStrokeStyle(1.5, 0xffffff, 0.55)
        .setVisible(false);
      const ammo = this.add.text(0, 0, '', {
        fontFamily: 'Trebuchet MS',
        fontSize: '18px',
        color: '#ffffff',
        fontStyle: 'bold',
      }).setOrigin(0.5).setVisible(false);
      pigContainer.add([glow, pig, ammoBg, ammo]);
      this.conveyorSprites.push({ glow, pig, ammoBg, ammo });
    }

    this.levelContainers.push(container);
    this.levelContainers.push(pigContainer);
  }

  updateConveyorChevrons() {
    if (!this.conveyorChevrons.length) return;
    for (let i = 0; i < this.conveyorChevrons.length; i += 1) {
      const p = Phaser.Math.Wrap(i / this.conveyorChevrons.length + this.conveyorScrollOffset, 0, 1);
      const point = this.getPointOnPath(p);
      const side = this.getConveyorSide(p);
      let angle = 0;
      if (side === 'right') angle = -90;
      else if (side === 'top') angle = 180;
      else if (side === 'left') angle = 90;
      this.conveyorChevrons[i].setPosition(point.x, point.y).setAngle(angle);
    }
  }

  createPanel(x, y, width, height, options = {}) {
    const { tint = 0xffffff, alpha = 1 } = options;
    return this.add.image(x, y, 'panel').setDisplaySize(width, height).setTint(tint).setAlpha(alpha);
  }

  createInitialState() {
    const armorMap = new Map();
    (this.levelConfig.armoredCells ?? []).forEach((cell) => {
      armorMap.set(`${cell.row},${cell.col}`, Math.max(2, cell.hp ?? 2));
    });

    const mysterySet = new Set();
    (this.levelConfig.mysteryCells ?? []).forEach((cell) => {
      mysterySet.add(`${cell.row},${cell.col}`);
    });

    const powerMap = new Map();
    (this.levelConfig.powerCells ?? []).forEach((cell) => {
      powerMap.set(`${cell.row},${cell.col}`, cell.kind ?? 'burst');
    });

    let cubeId = 0;
    const board = [];

    this.levelConfig.layout.forEach((row, rowIndex) => {
      row.forEach((color, colIndex) => {
        if (color === null) return;
        const key = `${rowIndex},${colIndex}`;
        const maxHp = armorMap.get(key) ?? 1;
        board.push({
          id: `cube-${cubeId}`,
          row: rowIndex,
          col: colIndex,
          color,
          alive: true,
          reservedBy: null,
          hp: maxHp,
          maxHp,
          revealed: !mysterySet.has(key),
          powerKind: powerMap.get(key) ?? null,
        });
        cubeId += 1;
      });
    });

    const frozenColumns = (this.levelConfig.frozenColumns ?? []).map((fc) => ({
      col: fc.col,
      unlockAtCleared: fc.unlockAtCleared ?? 0,
      thawed: (fc.unlockAtCleared ?? 0) <= 0,
    }));

    return {
      generation: this.stateGeneration,
      phase: 'playing',
      board,
      bench: this.createBenchColumns(
        this.levelConfig.bench.map((pig) => {
          this.nextPigUid += 1;
          return {
            id: `pig-${this.nextPigUid}`,
            color: pig.color,
            ammo: pig.ammo,
            initialAmmo: pig.ammo,
          };
        }),
      ),
      queue: [],
      conveyor: [],
      conveyorCapacity: 3,
      frozenColumns,
      launchedHistory: [],
      destroyedCount: 0,
      totalCubes: board.length,
      usedPowerBlast: false,
      powerBlastClearedCount: 0,
      lastAction: 'Level initialized',
    };
  }

  cloneState(snapshot) {
    const cloned = JSON.parse(JSON.stringify(snapshot));
    cloned.board.forEach((cube) => {
      cube.reservedBy = null;
    });
    return cloned;
  }

  rebuildBoardLookup() {
    this.boardLookup = Array.from({ length: this.gridRows }, () => Array(this.gridCols).fill(null));
    this.state.board.forEach((cube) => {
      this.boardLookup[cube.row][cube.col] = cube;
    });
  }

  createBenchColumns(pigs) {
    const columns = Array.from({ length: BENCH_COLUMNS }, () => []);
    pigs.forEach((pig, index) => {
      columns[index % BENCH_COLUMNS].push(pig);
    });
    return columns;
  }

  getBenchCount(state = this.state) {
    return state.bench.reduce((sum, column) => sum + column.length, 0);
  }

  getFrozenColumnState(colIndex) {
    if (!this.state?.frozenColumns) return null;
    const entry = this.state.frozenColumns.find((fc) => fc.col === colIndex);
    if (!entry || entry.thawed || this.state.destroyedCount >= entry.unlockAtCleared) {
      return null;
    }
    return entry;
  }

  hasPendingBoardResolution() {
    return this.activeProjectiles.length > 0 || this.state.board.some((cube) => cube.alive && cube.reservedBy);
  }

  setStatus(message) {
    this.lastStatus = message;
    this.statusText?.setText(message);
    if (this.state) {
      this.state.lastAction = message;
    }
    this.syncGameState();
  }

  setHoveredPig(source, index) {
    if (!this.state || this.state.phase !== 'playing') return;
    if (source === 'bench' && this.getFrozenColumnState(index)) return;
    const pig = source === 'queue'
      ? this.state.queue[index]
      : this.state.bench[index]?.[0];
    if (!pig) return;
    this.hoveredPigColor = pig.color;
    this.drawExposedHighlights();
  }

  clearHoveredPig(source, index) {
    const pig = source === 'queue'
      ? this.state?.queue[index]
      : this.state?.bench[index]?.[0];
    if (pig && this.hoveredPigColor === pig.color) {
      this.hoveredPigColor = null;
      this.drawExposedHighlights();
    } else if (!pig && this.hoveredPigColor) {
      this.hoveredPigColor = null;
      this.drawExposedHighlights();
    }
  }

  getExposedCubes() {
    const exposed = new Set();
    if (!this.state) return exposed;

    for (let col = 0; col < this.gridCols; col += 1) {
      for (let row = 0; row < this.gridRows; row += 1) {
        const c = this.getCubeAt(row, col);
        if (c?.alive) {
          exposed.add(c);
          break;
        }
      }
      for (let row = this.gridRows - 1; row >= 0; row -= 1) {
        const c = this.getCubeAt(row, col);
        if (c?.alive) {
          exposed.add(c);
          break;
        }
      }
    }

    for (let row = 0; row < this.gridRows; row += 1) {
      for (let col = 0; col < this.gridCols; col += 1) {
        const c = this.getCubeAt(row, col);
        if (c?.alive) {
          exposed.add(c);
          break;
        }
      }
      for (let col = this.gridCols - 1; col >= 0; col -= 1) {
        const c = this.getCubeAt(row, col);
        if (c?.alive) {
          exposed.add(c);
          break;
        }
      }
    }

    return exposed;
  }

  drawExposedHighlights() {
    if (!this.highlightGraphics) return;
    this.highlightGraphics.clear();
    if (!this.hoveredPigColor || !this.state || this.state.phase !== 'playing') {
      return;
    }

    const theme = getColorTheme(this.hoveredPigColor);
    const exposed = this.getExposedCubes();
    const size = this.cubeDisplaySize + 6;
    const half = size * 0.5;

    exposed.forEach((cube) => {
      if (!cube.revealed || cube.color !== this.hoveredPigColor) return;
      const x = this.boardOrigin.x + cube.col * this.cellSize;
      const y = this.boardOrigin.y + cube.row * this.cellSize;
      this.highlightGraphics.lineStyle(5, 0xffffff, 0.95);
      this.highlightGraphics.strokeRoundedRect(x - half, y - half, size, size, 8);
      this.highlightGraphics.lineStyle(3, theme.accent, 0.95);
      this.highlightGraphics.strokeRoundedRect(x - half - 3, y - half - 3, size + 6, size + 6, 10);
    });
  }

  revealExposedMysteryCells(animate = true) {
    if (!this.state) return;
    const exposed = this.getExposedCubes();
    let revealedAny = false;

    exposed.forEach((cube) => {
      if (!cube.revealed) {
        cube.revealed = true;
        revealedAny = true;
        if (animate) {
          const sprite = this.boardSpriteMap.get(cube.id);
          if (sprite) {
            const theme = getColorTheme(cube.color);
            sprite.cube.setTexture(theme.cubeTexture);
            sprite.cube.setDisplaySize(this.cubeDisplaySize, this.cubeDisplaySize);
            const targetScaleX = sprite.cube.scaleX;
            this.tweens.killTweensOf(sprite.cube);
            this.tweens.add({
              targets: sprite.cube,
              scaleX: { from: targetScaleX * 0.12, to: targetScaleX },
              duration: 210,
              ease: 'Back.Out',
            });
            const sparkle = this.add.circle(sprite.x, sprite.y, this.cubeDisplaySize * 0.45, 0xb8b5ff, 0.7).setDepth(58);
            this.tweens.add({
              targets: sparkle,
              scale: 1.8,
              alpha: 0,
              duration: 280,
              onComplete: () => sparkle.destroy(),
            });
          }
        }
      }
    });

    if (revealedAny && animate) {
      playSfx('select');
      this.setStatus('Mystery tile revealed!');
    }
  }

  checkFrozenColumns() {
    if (!this.state?.frozenColumns?.length) return;
    let thawedAny = false;

    this.state.frozenColumns.forEach((fc) => {
      if (!fc.thawed && this.state.destroyedCount >= fc.unlockAtCleared) {
        fc.thawed = true;
        thawedAny = true;
        const colView = this.benchColumns[fc.col];
        if (colView) {
          this.spawnIceShatter(colView.baseX, colView.container.y);
          colView.column.setStrokeStyle(5, 0x7ef2ff, 1);
          this.tweens.add({
            targets: colView.container,
            scale: 1.06,
            duration: 130,
            yoyo: true,
            ease: 'Back.Out',
          });
        }
      }
    });

    if (thawedAny) {
      playSfx('thaw');
      this.setStatus('COLUMN THAWED!');
    }
  }

  spawnIceShatter(x, y) {
    for (let i = 0; i < 12; i += 1) {
      const shard = this.add.rectangle(
        x + Phaser.Math.Between(-50, 50),
        y + Phaser.Math.Between(-120, 120),
        Phaser.Math.Between(10, 20),
        Phaser.Math.Between(10, 20),
        i % 2 === 0 ? 0xbff5ff : 0xffffff,
        0.92,
      ).setDepth(90);
      this.tweens.add({
        targets: shard,
        x: shard.x + Phaser.Math.Between(-110, 110),
        y: shard.y + Phaser.Math.Between(-90, 120),
        angle: Phaser.Math.Between(-180, 180),
        alpha: 0,
        scale: 0.2,
        duration: 420,
        ease: 'Cubic.Out',
        onComplete: () => shard.destroy(),
      });
    }
  }

  wiggleFrozenColumn(colIndex) {
    const colView = this.benchColumns[colIndex];
    if (!colView) return;
    this.tweens.killTweensOf(colView.container);
    colView.container.x = colView.baseX;
    this.tweens.add({
      targets: colView.container,
      x: colView.baseX + 8,
      duration: 50,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        colView.container.x = colView.baseX;
      },
    });
  }

  pulseLaunchDock(tintColor = 0xffbe55) {
    if (!this.dockContainer) return;
    this.tweens.killTweensOf(this.dockContainer);
    this.dockContainer.setScale(1);
    this.launchDock.setTint(tintColor);
    this.tweens.add({
      targets: this.dockContainer,
      scale: 1.09,
      duration: 90,
      yoyo: true,
      ease: 'Back.Out',
    });
  }

  launchFrontPig() {
    if (!this.state || this.state.phase !== 'playing') {
      return;
    }

    if (this.state.conveyor.length >= this.state.conveyorCapacity) {
      playSfx('blocked');
      this.pulseLaunchDock(0x8a3b2a);
      this.setStatus('Conveyor is full. Wait for a pig to clear or return.');
      this.syncPresentation();
      return;
    }

    const tooClose = this.state.conveyor.some((p) => p.progress < MIN_SPAWN_SPACING);
    if (tooClose) {
      playSfx('blocked');
      this.pulseLaunchDock(0xb87420);
      this.setStatus('Spacing pigs...');
      return;
    }

    const source = this.selectedPig.source;
    const launchIndex = this.selectedPig.index;

    if (source === 'bench') {
      const frozen = this.getFrozenColumnState(launchIndex);
      if (frozen) {
        const left = frozen.unlockAtCleared - this.state.destroyedCount;
        playSfx('blocked');
        this.wiggleFrozenColumn(launchIndex);
        this.setStatus(`Clear ${left} more cube${left === 1 ? '' : 's'} to thaw!`);
        return;
      }
    }

    const frontPig = source === 'queue'
      ? this.state.queue[Phaser.Math.Clamp(launchIndex, 0, Math.max(0, this.state.queue.length - 1))]
      : this.state.bench[Phaser.Math.Clamp(launchIndex, 0, BENCH_COLUMNS - 1)]?.[0];

    if (!frontPig) {
      this.setStatus(`No pigs ready in the ${source}.`);
      return;
    }

    this.undoStack.push(this.cloneState(this.state));

    if (source === 'queue') {
      this.state.queue.splice(launchIndex, 1);
    } else {
      this.state.bench[launchIndex].shift();
    }

    if (source === 'queue' && this.state.queue.length > 0) {
      this.selectedPig = { source: 'queue', index: Math.min(launchIndex, this.state.queue.length - 1) };
    } else if (this.getBenchCount() > 0) {
      this.selectedPig = { source: 'bench', index: this.findNextBenchColumn(launchIndex) };
    } else if (this.state.queue.length > 0) {
      this.selectedPig = { source: 'queue', index: Math.min(launchIndex, this.state.queue.length - 1) };
    } else {
      this.selectedPig = { source: 'bench', index: 0 };
    }

    const launchId = `launch-${this.state.launchedHistory.length}`;
    this.state.launchedHistory.push({
      launchId,
      pigId: frontPig.id,
      color: frontPig.color,
      initialAmmo: frontPig.initialAmmo,
      finalAmmo: 0,
    });

    this.state.conveyor.push({
      ...frontPig,
      launchId,
      progress: 0,
      fireCooldown: Math.round(this.shotCooldownMs * 0.65),
      blockedCooldown: 0,
      travelMs: this.travelMs,
      recoil: 0,
      launchPop: 1,
    });

    this.hoveredPigColor = null;
    this.pulseLaunchDock(getColorTheme(frontPig.color).accent);
    playSfx('launch');
    this.setStatus(`${getColorTheme(frontPig.color).label} pig launched.`);
    this.checkDeadlock();
    this.syncPresentation();
  }

  performUndo(allowFromLose = false) {
    if (!this.state) return;
    if (this.state.phase !== 'playing' && !(allowFromLose && this.state.phase === 'lose')) {
      return;
    }
    if (!this.undoStack.length) {
      this.setStatus('Undo is empty.');
      return;
    }

    this.clearActiveProjectiles();
    this.stateGeneration += 1;

    const undoIndex = this.undosUsed;
    this.state = this.cloneState(this.undoStack.pop());
    this.state.generation = this.stateGeneration;
    this.state.phase = 'playing';
    this.usedPowerBlast = Boolean(this.state.usedPowerBlast);
    this.powerBlastClearedCount = Number(this.state.powerBlastClearedCount) || 0;
    this.rebuildBoardLookup();
    this.hoveredPigColor = null;

    if (this.getBenchCount() > 0) {
      this.selectedPig = { source: 'bench', index: this.findNextBenchColumn(this.selectedPig.index) };
    } else if (this.state.queue.length > 0) {
      this.selectedPig = { source: 'queue', index: Math.min(this.selectedPig.index, this.state.queue.length - 1) };
    } else {
      this.selectedPig = { source: 'bench', index: 0 };
    }

    this.overlay.setVisible(false);
    this.undosUsed += 1;
    track('level_undo', {
      levelIndex: this.currentLevelIndex,
      mode: this.currentMode,
      undoIndex,
    });
    this.checkDeadlock();
    this.setStatus('Last launch undone.');
    this.syncPresentation();
  }

  undoMove() {
    this.performUndo(false);
  }

  undoFromLose() {
    this.performUndo(true);
  }

  handleBenchSlotSelection(index) {
    if (!this.state || this.state.phase !== 'playing') {
      return;
    }

    const frozen = this.getFrozenColumnState(index);
    if (frozen) {
      const left = frozen.unlockAtCleared - this.state.destroyedCount;
      playSfx('blocked');
      this.wiggleFrozenColumn(index);
      this.setStatus(`Clear ${left} more cube${left === 1 ? '' : 's'} to thaw!`);
      return;
    }

    if (!this.state.bench[index]?.length) {
      this.setStatus('That bench column is empty.');
      return;
    }

    this.selectedPig = { source: 'bench', index };
    this.launchFrontPig();
  }

  findNextBenchColumn(preferredIndex = 0, bench = this.state?.bench ?? []) {
    if (!bench.some((column) => column.length)) {
      return 0;
    }

    for (let offset = 0; offset < BENCH_COLUMNS; offset += 1) {
      const index = (preferredIndex + offset) % BENCH_COLUMNS;
      if (bench[index]?.length && !this.getFrozenColumnState(index)) {
        return index;
      }
    }

    for (let offset = 0; offset < BENCH_COLUMNS; offset += 1) {
      const index = (preferredIndex + offset) % BENCH_COLUMNS;
      if (bench[index]?.length) {
        return index;
      }
    }

    return 0;
  }

  handleQueueSlotSelection(index) {
    if (!this.state || this.state.phase !== 'playing') {
      return;
    }

    if (!this.state.queue[index]) {
      this.setStatus('That queue slot is empty.');
      return;
    }

    this.selectedPig = { source: 'queue', index };
    this.launchFrontPig();
  }

  handlePrimaryOverlayAction() {
    if (
      this.state?.phase === 'win'
      && this.currentMode !== 'daily'
      && this.currentLevelIndex < LEVELS.length - 1
    ) {
      this.transitionToNextLevel();
      return;
    }

    this.transitionToRestart();
  }

  showOverlay(title, body) {
    const isWin = this.state?.phase === 'win' && this.lastWinStats;
    const isLose = this.state?.phase === 'lose';
    const hasNextLevel = isWin
      && this.currentMode !== 'daily'
      && this.currentLevelIndex < LEVELS.length - 1;

    this.overlayTitle.setText(title);
    this.overlayBody.setText(body);
    this.overlayPrimaryButton.text.setText(
      hasNextLevel ? 'NEXT LEVEL' : (isLose ? 'TRY AGAIN' : 'PLAY AGAIN'),
    );

    const showUndo = isLose && this.undoStack.length > 0;
    this.layoutOverlayButtons(showUndo);

    this.overlayNewBestBg.setVisible(false);
    this.overlayNewBestText.setVisible(false);
    this.overlayStreakBg.setVisible(false);
    this.overlayStreakText.setVisible(false);

    if (isWin) {
      const { stars, wastedPigs, elapsedMs, isNewBest, dailyResult } = this.lastWinStats;

      this.overlayStars.forEach((s, i) => {
        s.setText(i < stars ? '★' : '☆');
        s.setColor(i < stars ? '#f5b700' : '#cbd5e1');
        s.setVisible(true).setScale(0.2).setAlpha(0);
      });

      this.scheduleTimer(120, () => {
        this.overlayStars.forEach((s, i) => {
          this.scheduleTimer(i * 180, () => {
            if (!s.active) return;
            const earned = i < stars;
            this.tweens.add({
              targets: s,
              scale: earned ? 1.15 : 0.92,
              alpha: 1,
              duration: 190,
              ease: 'Back.Out',
              onComplete: () => {
                if (earned && s.active) {
                  this.tweens.add({
                    targets: s,
                    scale: 1,
                    duration: 120,
                    ease: 'Quad.Out',
                  });
                }
              },
            });
            if (earned) {
              playSfx('star', { index: i });
            }
          });
        });
      });

      if (isNewBest) {
        this.overlayNewBestBg.setVisible(true).setScale(0.6);
        this.overlayNewBestText.setVisible(true).setScale(0.6);
        this.tweens.add({
          targets: [this.overlayNewBestBg, this.overlayNewBestText],
          scale: 1,
          duration: 240,
          delay: 320,
          ease: 'Back.Out',
        });
      }

      const wastedLabel = wastedPigs === 0
        ? '0 wasted — flawless!'
        : `${wastedPigs} pig${wastedPigs === 1 ? '' : 's'} wasted`;
      this.overlayStatsLine
        .setText(`⏱ ${formatElapsedTime(elapsedMs)}   •   ${wastedLabel}`)
        .setVisible(true);

      if (dailyResult) {
        const parts = [`🔥 Streak ${dailyResult.streak}`, `Best ${dailyResult.bestStreak}`];
        if (dailyResult.usedFreeze) parts.push('🧊 Freeze used!');
        if (dailyResult.earnedFreeze) parts.push('🧊 +1 Freeze!');
        if (dailyResult.broken) parts.push('Streak reset');
        this.overlayStreakText.setText(parts.join('   •   '));
        this.overlayStreakBg.setVisible(true);
        this.overlayStreakText.setVisible(true);
      }
    } else {
      this.overlayStars.forEach((s) => s.setVisible(false));
      const elapsedMs = Math.max(0, performance.now() - this.levelStartMs);
      this.overlayStatsLine
        .setText(`Cleared ${this.state?.destroyedCount ?? 0}/${this.state?.totalCubes ?? 0}   •   ⏱ ${formatElapsedTime(elapsedMs)}`)
        .setVisible(true);
    }

    this.overlay.setVisible(true).setAlpha(0).setScale(0.95);
    this.tweens.killTweensOf(this.overlay);
    this.tweens.add({
      targets: this.overlay,
      alpha: 1,
      scale: 1,
      duration: 190,
      ease: 'Cubic.Out',
    });
  }

  transitionToRestart() {
    if (this.isSceneTransitioning) return;
    this.isSceneTransitioning = true;
    this.cameras.main.fadeOut(180, 7, 18, 33);
    this.scheduleTimer(190, () => {
      this.resetLevel('Level restarted.');
      this.cameras.main.fadeIn(220, 7, 18, 33);
      this.isSceneTransitioning = false;
    });
  }

  transitionToNextLevel() {
    if (this.isSceneTransitioning) return;
    this.isSceneTransitioning = true;
    this.cameras.main.fadeOut(180, 7, 18, 33);
    this.scheduleTimer(190, () => {
      this.advanceLevel();
      this.cameras.main.fadeIn(220, 7, 18, 33);
      this.isSceneTransitioning = false;
    });
  }

  transitionToMenu() {
    if (this.isSceneTransitioning) return;
    this.isSceneTransitioning = true;
    this.input.enabled = false;
    this.overlay?.setVisible(false);
    this.levelIntro?.setVisible(false);
    syncStoredProgress();
    this.cameras.main.fadeOut(180, 7, 18, 33);
    this.scheduleTimer(190, () => {
      this.scene.start('MenuScene');
      this.scene.stop();
    });
  }

  update(_, delta) {
    if (!this.state || this.state.phase !== 'playing') {
      return;
    }

    const dt = Math.min(delta, 50);

    this.conveyorScrollOffset = Phaser.Math.Wrap(
      this.conveyorScrollOffset + dt / this.travelMs,
      0,
      1,
    );
    this.updateConveyorChevrons();

    const elapsedSec = Math.floor((performance.now() - this.levelStartMs) / 1000);
    if (elapsedSec !== this.lastTimerSecond) {
      this.lastTimerSecond = elapsedSec;
      this.syncMetricsText();
    }

    let stateChanged = false;
    let returnedAny = false;

    this.state.conveyor.forEach((pig) => {
      pig.progress = Math.min(1, pig.progress + dt / pig.travelMs);
      pig.fireCooldown -= dt;
      pig.blockedCooldown = Math.max(0, (pig.blockedCooldown ?? 0) - dt);
      pig.recoil = Math.max(0, (pig.recoil ?? 0) - dt / 120);
      pig.launchPop = Math.max(0, (pig.launchPop ?? 0) - dt / 220);

      while (pig.fireCooldown <= 0 && pig.ammo > 0) {
        const visibleCube = this.getVisibleCubeForPig(pig);
        if (!visibleCube) {
          pig.fireCooldown += Math.round(this.shotCooldownMs * 0.65);
          break;
        }

        if (!visibleCube.revealed) {
          this.revealExposedMysteryCells(true);
          pig.fireCooldown += this.blockedCooldownMs;
          break;
        }

        if (visibleCube.color !== pig.color) {
          pig.fireCooldown += this.blockedCooldownMs;
          if ((pig.blockedCooldown ?? 0) <= 0) {
            pig.blockedCooldown = 340;
            playSfx('blocked');
          }
          break;
        }

        pig.fireCooldown += this.shotCooldownMs;
        pig.ammo -= 1;
        pig.recoil = 1;
        this.spawnProjectile(pig, visibleCube);
        stateChanged = true;
      }
    });

    const returned = [];
    this.state.conveyor = this.state.conveyor.filter((pig) => {
      if (pig.progress < 1 && pig.ammo > 0) {
        return true;
      }

      this.updateLaunchHistory(pig.launchId, pig.ammo);

      if (pig.ammo > 0) {
        returned.push({
          id: pig.id,
          color: pig.color,
          ammo: pig.ammo,
          initialAmmo: pig.initialAmmo,
        });
      }
      stateChanged = true;
      return false;
    });

    if (returned.length) {
      this.state.queue.push(...returned);
      returnedAny = true;
      playSfx('queue');
      this.setStatus('A returning pig moved into the queue.');
    }

    if (this.state.destroyedCount >= this.state.totalCubes) {
      this.handleBoardWin();
      return;
    }

    if (
      !this.getBenchCount()
      && !this.state.queue.length
      && !this.state.conveyor.length
      && !this.hasPendingBoardResolution()
    ) {
      this.handleBoardLose();
      return;
    }

    this.deadlockCheckTimer += dt;
    if (returnedAny || this.deadlockCheckTimer >= 450) {
      this.deadlockCheckTimer = 0;
      this.checkDeadlock();
    }

    if (stateChanged) {
      this.syncPresentation();
    } else {
      this.syncConveyor();
    }
  }

  checkDeadlock() {
    if (!this.state || this.state.phase !== 'playing') {
      this.deadlockBanner?.setVisible(false);
      return;
    }

    const totalRemainingCubes = this.state.totalCubes - this.state.destroyedCount;
    if (totalRemainingCubes <= 0) {
      this.deadlockBanner?.setVisible(false);
      return;
    }

    const availableColors = new Set();
    let hasUnlockedBenchPig = false;

    this.state.bench.forEach((col, colIndex) => {
      if (!col.length) return;
      if (!this.getFrozenColumnState(colIndex)) {
        hasUnlockedBenchPig = true;
        availableColors.add(col[0].color);
      }
    });
    this.state.queue.forEach((p) => availableColors.add(p.color));
    this.state.conveyor.forEach((p) => availableColors.add(p.color));

    const exposedColors = new Set();
    this.getExposedCubes().forEach((c) => {
      if (c.alive && c.revealed) {
        exposedColors.add(c.color);
      }
    });

    const hasMatch = [...availableColors].some((color) => exposedColors.has(color));
    const hasConveyor = this.state.conveyor.length > 0;
    const hasAnyPlayable = hasUnlockedBenchPig || this.state.queue.length > 0 || hasConveyor;
    const nextDeadlock = hasAnyPlayable && !hasMatch && this.activeProjectiles.length === 0;

    if (nextDeadlock !== this.isDeadlocked) {
      this.isDeadlocked = nextDeadlock;
      this.deadlockBanner?.setVisible(nextDeadlock);
      if (nextDeadlock && this.deadlockBanner) {
        this.tweens.killTweensOf(this.deadlockBanner);
        this.deadlockBanner.setAlpha(1);
        this.tweens.add({
          targets: this.deadlockBanner,
          alpha: 0.72,
          duration: 620,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.InOut',
        });
      }
    }
  }

  getVisibleCubeForPig(pig) {
    const point = this.getPointOnPath(pig.progress);
    const side = this.getConveyorSide(pig.progress);

    if (side === 'bottom' || side === 'top') {
      const col = Phaser.Math.Clamp(
        Math.round((point.x - this.boardOrigin.x) / this.cellSize),
        0,
        this.gridCols - 1,
      );
      const start = side === 'bottom' ? this.gridRows - 1 : 0;
      const step = side === 'bottom' ? -1 : 1;
      for (let row = start; row >= 0 && row < this.gridRows; row += step) {
        const cube = this.getCubeAt(row, col);
        if (cube?.alive && !cube.reservedBy) {
          return cube;
        }
      }
      return null;
    }

    const row = Phaser.Math.Clamp(
      Math.round((point.y - this.boardOrigin.y) / this.cellSize),
      0,
      this.gridRows - 1,
    );
    const start = side === 'left' ? 0 : this.gridCols - 1;
    const step = side === 'left' ? 1 : -1;
    for (let col = start; col >= 0 && col < this.gridCols; col += step) {
      const cube = this.getCubeAt(row, col);
      if (cube?.alive && !cube.reservedBy) {
        return cube;
      }
    }
    return null;
  }

  getCubeAt(row, col) {
    return this.boardLookup[row]?.[col] ?? null;
  }

  getConveyorSide(progress) {
    const wrapped = Phaser.Math.Wrap(progress, 0, 1);
    let remaining = wrapped * this.pathPerimeter;

    for (let i = 0; i < this.pathSegmentLengths.length; i += 1) {
      if (remaining <= this.pathSegmentLengths[i]) {
        return ['bottom', 'right', 'top', 'left'][i];
      }
      remaining -= this.pathSegmentLengths[i];
    }

    return 'bottom';
  }

  getPigRenderForSide(color, side) {
    const theme = getColorTheme(color);
    switch (side) {
      case 'bottom':
        return { texture: theme.pigTextureBack, flipX: false };
      case 'right':
        return { texture: theme.pigTextureLeft, flipX: false };
      case 'left':
        if (this.textures.exists(theme.pigTextureRight)) {
          return { texture: theme.pigTextureRight, flipX: false };
        }
        return { texture: theme.pigTextureLeft, flipX: true };
      case 'top':
      default:
        return { texture: theme.pigTexture, flipX: false };
    }
  }

  getConveyorPigDisplaySize(side) {
    switch (side) {
      case 'bottom':
        return { width: 68, height: 68 };
      case 'left':
      case 'right':
        return { width: 72, height: 72 };
      case 'top':
      default:
        return { width: 80, height: 80 };
    }
  }

  spawnProjectile(pig, target) {
    target.reservedBy = pig.id;
    const startGeneration = this.stateGeneration;
    const start = this.getPointOnPath(pig.progress);
    const end = {
      x: this.boardOrigin.x + target.col * this.cellSize,
      y: this.boardOrigin.y + target.row * this.cellSize,
    };
    const theme = getColorTheme(pig.color);
    playSfx('shot');

    const projectile = this.add.circle(start.x, start.y, Math.max(6, Math.round(this.cellSize * 0.085)), theme.accent, 1).setDepth(60);
    projectile.setStrokeStyle(3, 0xffffff, 0.9);
    const trail = this.add.rectangle(start.x, start.y, Math.max(14, Math.round(this.cellSize * 0.22)), Math.max(4, Math.round(this.cellSize * 0.055)), theme.accent, 0.45)
      .setDepth(59)
      .setAngle(Phaser.Math.RadToDeg(Phaser.Math.Angle.Between(start.x, start.y, end.x, end.y)));

    const entry = { projectile, trail, tween: null };
    const tween = this.tweens.add({
      targets: [projectile, trail],
      x: end.x,
      y: end.y,
      scale: 0.7,
      duration: 210,
      ease: 'Cubic.In',
      onComplete: () => {
        this.activeProjectiles = this.activeProjectiles.filter((item) => item !== entry);
        projectile.destroy();
        trail.destroy();

        if (!this.state || this.state.generation !== startGeneration) {
          return;
        }

        target.reservedBy = null;
        if (!target.alive) {
          return;
        }

        this.applyCubeHit(target, false);
        if (this.state.phase === 'playing') {
          if (this.state.destroyedCount >= this.state.totalCubes) {
            this.handleBoardWin();
          } else {
            this.checkDeadlock();
            this.syncPresentation();
          }
        }
      },
    });
    entry.tween = tween;
    this.activeProjectiles.push(entry);
  }

  applyCubeHit(cube, fromBlast = false) {
    if (!cube.alive) return false;

    if (cube.hp > 1) {
      cube.hp -= 1;
      playSfx('crack');
      this.spawnCrackSparks(cube);
      this.cameras.main.shake(65, 0.003);
      this.pulseBoardTile(cube);
      return false;
    }

    cube.alive = false;
    cube.hp = 0;
    this.state.destroyedCount += 1;
    if (fromBlast) {
      this.powerBlastClearedCount += 1;
      this.state.powerBlastClearedCount = this.powerBlastClearedCount;
    }

    const now = performance.now();
    if (now - this.lastPopMs <= COMBO_RESET_MS) {
      this.popCombo = Math.min(12, this.popCombo + 1);
    } else {
      this.popCombo = 0;
    }
    this.lastPopMs = now;

    this.spawnPop(cube, fromBlast);
    this.pulseBoardTile(cube);
    this.revealExposedMysteryCells(true);
    this.checkFrozenColumns();

    if (cube.powerKind && !fromBlast) {
      this.triggerPowerChain(cube);
    }
    return true;
  }

  triggerPowerChain(originCube) {
    this.usedPowerBlast = true;
    this.state.usedPowerBlast = true;
    playSfx('power');
    this.cameras.main.shake(125, 0.006);

    const processed = new Set([originCube.id]);
    const queue = [originCube];

    while (queue.length > 0) {
      const current = queue.shift();
      this.spawnPowerEffect(current);

      const targets = this.getPowerTargets(current);
      targets.forEach((other) => {
        if (!other.alive || processed.has(other.id)) return;
        const cleared = this.applyCubeHit(other, true);
        if (cleared && other.powerKind) {
          processed.add(other.id);
          queue.push(other);
        }
      });
    }

    this.setStatus('POWER BLAST!');
  }

  getPowerTargets(cube) {
    const targets = [];
    const kind = cube.powerKind;
    if (kind === 'row') {
      for (let c = 0; c < this.gridCols; c += 1) {
        const other = this.getCubeAt(cube.row, c);
        if (other?.alive && other.id !== cube.id) targets.push(other);
      }
    } else if (kind === 'col') {
      for (let r = 0; r < this.gridRows; r += 1) {
        const other = this.getCubeAt(r, cube.col);
        if (other?.alive && other.id !== cube.id) targets.push(other);
      }
    } else {
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          const other = this.getCubeAt(cube.row + dr, cube.col + dc);
          if (other?.alive) targets.push(other);
        }
      }
    }
    return targets;
  }

  spawnPowerEffect(cube) {
    const cx = this.boardOrigin.x + cube.col * this.cellSize;
    const cy = this.boardOrigin.y + cube.row * this.cellSize;
    if (cube.powerKind === 'row') {
      const width = this.boardBounds.right - this.boardBounds.left;
      const beam = this.add.rectangle(this.boardCenter.x, cy, width, this.cubeSize * 0.72, 0xffe57f, 0.85).setDepth(65);
      this.tweens.add({
        targets: beam,
        scaleY: 0.1,
        alpha: 0,
        duration: 280,
        ease: 'Quad.Out',
        onComplete: () => beam.destroy(),
      });
    } else if (cube.powerKind === 'col') {
      const height = this.boardBounds.bottom - this.boardBounds.top;
      const beam = this.add.rectangle(cx, this.boardCenter.y, this.cubeSize * 0.72, height, 0xffe57f, 0.85).setDepth(65);
      this.tweens.add({
        targets: beam,
        scaleX: 0.1,
        alpha: 0,
        duration: 280,
        ease: 'Quad.Out',
        onComplete: () => beam.destroy(),
      });
    } else {
      const ring = this.add.circle(cx, cy, this.cellSize * 0.5, 0xffe57f, 0.55)
        .setStrokeStyle(6, 0xffffff, 0.95)
        .setDepth(65);
      this.tweens.add({
        targets: ring,
        scale: 3.4,
        alpha: 0,
        duration: 320,
        ease: 'Cubic.Out',
        onComplete: () => ring.destroy(),
      });
    }
  }

  spawnCrackSparks(cube) {
    const x = this.boardOrigin.x + cube.col * this.cellSize;
    const y = this.boardOrigin.y + cube.row * this.cellSize;
    for (let i = 0; i < 6; i += 1) {
      const spark = this.add.rectangle(
        x,
        y,
        Math.max(6, Math.round(this.cellSize * 0.12)),
        Math.max(4, Math.round(this.cellSize * 0.08)),
        i % 2 === 0 ? 0xe2e8f0 : 0x94a3b8,
        0.95,
      ).setDepth(58);
      this.tweens.add({
        targets: spark,
        x: x + Phaser.Math.Between(-45, 45),
        y: y + Phaser.Math.Between(-45, 45),
        angle: Phaser.Math.Between(-120, 120),
        alpha: 0,
        scale: 0.3,
        duration: 240,
        onComplete: () => spark.destroy(),
      });
    }
  }

  spawnPop(cube, silent = false) {
    const x = this.boardOrigin.x + cube.col * this.cellSize;
    const y = this.boardOrigin.y + cube.row * this.cellSize;
    const accent = getColorTheme(cube.color).accent;
    if (!silent) {
      playSfx('pop', { combo: this.popCombo });
    }
    const ring = this.add.circle(x, y, Math.max(14, Math.round(this.cellSize * 0.22)), accent, 0.72).setDepth(55);
    const sparkA = this.add.rectangle(x - 14, y + 7, Math.max(8, Math.round(this.cellSize * 0.14)), Math.max(4, Math.round(this.cellSize * 0.06)), accent, 0.9).setDepth(55);
    const sparkB = this.add.rectangle(x + 14, y - 7, Math.max(8, Math.round(this.cellSize * 0.14)), Math.max(4, Math.round(this.cellSize * 0.06)), 0xffffff, 0.95).setDepth(55);
    const flash = this.add.circle(x, y, Math.max(10, Math.round(this.cellSize * 0.16)), 0xffffff, 0.9).setDepth(56);

    this.tweens.add({
      targets: [ring, sparkA, sparkB, flash],
      alpha: 0,
      scale: 2.1,
      angle: '+=45',
      duration: 230,
      onComplete: () => {
        ring.destroy();
        sparkA.destroy();
        sparkB.destroy();
        flash.destroy();
      },
    });
  }

  pulseBoardTile(cube) {
    const sprite = this.boardSpriteMap.get(cube.id);
    if (!sprite) return;

    sprite.plate.setAlpha(1);
    sprite.glow.setAlpha(0.32);
    this.tweens.add({
      targets: [sprite.plate, sprite.glow],
      alpha: { from: sprite.plate.alpha, to: 0.24 },
      duration: 180,
      yoyo: true,
    });
  }

  showMosaicReveal() {
    this.state.board.forEach((cube, idx) => {
      const sprite = this.boardSpriteMap.get(cube.id);
      if (!sprite) return;
      const theme = getColorTheme(cube.color);
      sprite.mosaicTile
        .setVisible(true)
        .setFillStyle(theme.accent, 0.85)
        .setAlpha(0)
        .setScale(0.7);
      this.tweens.add({
        targets: sprite.mosaicTile,
        alpha: 0.82,
        scale: 1,
        duration: 280,
        delay: Math.min(360, idx * 4),
        ease: 'Back.Out',
      });
    });
  }

  celebrateBoardClear() {
    const palette = [...new Set(this.state.board.map((c) => getColorTheme(c.color).accent))];
    const tint = palette.length ? palette : [0xffd34d, 0xff6b6b, 0x63d98f, 0x2899e8];

    const emitterSq = this.add.particles(0, 0, 'fx-confetti-sq', {
      x: { min: this.boardBounds.left - 30, max: this.boardBounds.right + 30 },
      y: { min: this.boardBounds.top - 20, max: this.boardBounds.bottom },
      speedY: { min: -280, max: -110 },
      speedX: { min: -140, max: 140 },
      gravityY: 320,
      rotate: { min: -180, max: 180 },
      scale: { start: 1.0, end: 0.15 },
      alpha: { start: 0.95, end: 0 },
      lifespan: 1100,
      quantity: 2,
      frequency: 26,
      tint,
    }).setDepth(1900);

    const emitterDia = this.add.particles(0, 0, 'fx-confetti-dia', {
      x: { min: this.boardBounds.left, max: this.boardBounds.right },
      y: { min: this.boardBounds.top, max: this.boardBounds.bottom },
      speedY: { min: -300, max: -140 },
      speedX: { min: -120, max: 120 },
      gravityY: 280,
      rotate: { min: 0, max: 360 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      lifespan: 1200,
      quantity: 1,
      frequency: 36,
      tint: [0xffffff, 0xffd74d, ...tint.slice(0, 4)],
    }).setDepth(1901);

    this.confettiEmitters.push(emitterSq, emitterDia);

    this.scheduleTimer(620, () => {
      emitterSq.stop();
      emitterDia.stop();
      this.scheduleTimer(1300, () => {
        emitterSq.destroy();
        emitterDia.destroy();
        this.confettiEmitters = this.confettiEmitters.filter((e) => e !== emitterSq && e !== emitterDia);
      });
    });
  }

  handleBoardWin() {
    if (!this.state || this.state.phase !== 'playing') return;
    this.state.phase = 'win';
    this.hoveredPigColor = null;
    this.deadlockBanner?.setVisible(false);

    const stats = this.finalizeWin();
    playSfx('win');
    this.showMosaicReveal();
    this.celebrateBoardClear();

    let winTitle = 'BOARD CLEAR';
    let winMessage;
    if (this.currentMode === 'daily') {
      winTitle = 'DAILY COMPLETE';
      winMessage = stats.dailyResult
        ? `Daily ${this.pendingDailyDate ?? ''} conquered! Come back tomorrow to keep your streak alive.`
        : `Daily ${this.pendingDailyDate ?? ''} cleared!`;
    } else if (this.currentLevelIndex < LEVELS.length - 1) {
      winMessage = `Level ${this.currentLevelIndex + 2} is now unlocked.`;
    } else {
      winMessage = 'You cleared the entire campaign! Replay any board to chase 3★.';
    }

    this.showOverlay(winTitle, winMessage);
    this.setStatus(
      this.currentMode === 'daily'
        ? `Daily ${this.pendingDailyDate ?? ''} complete!`
        : `Level ${this.currentLevelIndex + 1} cleared.`,
    );
    this.syncPresentation();
  }

  handleBoardLose() {
    if (!this.state || this.state.phase !== 'playing') return;
    this.state.phase = 'lose';
    this.hoveredPigColor = null;
    this.deadlockBanner?.setVisible(false);

    const durationMs = Math.round(performance.now() - this.levelStartMs);
    track('level_fail', {
      levelIndex: this.currentLevelIndex,
      mode: this.currentMode,
      reason: 'out_of_pigs',
      durationMs,
    });
    if (this.currentMode === 'daily' && this.pendingDailyDate) {
      track('daily_fail', {
        levelIndex: this.currentLevelIndex,
        date: this.pendingDailyDate,
        reason: 'out_of_pigs',
        durationMs,
      });
    }

    playSfx('lose');
    this.showOverlay(
      'OUT OF PIGS',
      this.undoStack.length > 0
        ? 'No pigs left before the board cleared. Undo your last move or try again!'
        : 'No pigs remain before the board was cleared.',
    );
    this.setStatus('Out of pigs.');
    this.syncPresentation();
  }

  syncPresentation() {
    if (!this.state) return;
    this.syncBoard();
    this.syncQueue();
    this.syncBench();
    this.syncConveyor();
    this.syncMetricsText();
    this.syncUndoButton();
    this.drawExposedHighlights();
    this.syncGameState();
  }

  syncUndoButton() {
    if (!this.undoBtn) return;
    const count = this.undoStack.length;
    const enabled = count > 0 && this.state?.phase === 'playing';
    this.undoBtn.setEnabled(enabled);
    this.undoBtn.setLabel(count > 0 ? `↶ UNDO (${count})` : '↶ UNDO');
  }

  syncMetricsText() {
    if (!this.state || !this.metricsText) return;
    const elapsed = formatElapsedTime(performance.now() - this.levelStartMs);
    this.metricsText.setText(
      `Cleared ${this.state.destroyedCount}/${this.state.totalCubes}  •  3★ = 0 wasted  •  ⏱ ${elapsed}  •  Bench ${this.getBenchCount()}  •  Conv ${this.state.conveyor.length}/${this.state.conveyorCapacity}`,
    );
  }

  syncBoard() {
    this.state.board.forEach((cube) => {
      const sprite = this.boardSpriteMap.get(cube.id);
      if (!sprite) return;
      const theme = getColorTheme(cube.color);
      const isMysteryHidden = cube.alive && !cube.revealed;

      if (sprite.cube.texture.key !== theme.cubeTexture) {
        sprite.cube.setTexture(theme.cubeTexture);
        sprite.cube.setDisplaySize(this.cubeDisplaySize, this.cubeDisplaySize);
      }
      sprite.cube.setVisible(cube.alive && !isMysteryHidden);
      sprite.emblem.clear();
      sprite.mysteryBg.setVisible(isMysteryHidden);
      sprite.mysteryText.setVisible(isMysteryHidden);

      const isArmored = cube.alive && !isMysteryHidden && cube.maxHp > 1;
      const isCracked = isArmored && cube.hp < cube.maxHp;
      sprite.armorBorder.setVisible(isArmored);
      sprite.crackGraphics.setVisible(isCracked);
      sprite.armorPillBg.setVisible(isArmored && cube.hp > 1);
      sprite.armorPillText.setVisible(isArmored && cube.hp > 1);
      if (isArmored && cube.hp > 1) {
        sprite.armorPillText.setText(String(cube.hp));
      }
      if (isCracked) {
        sprite.crackGraphics.clear();
        const half = this.cubeDisplaySize * 0.44;
        sprite.crackGraphics.lineStyle(Math.max(2, Math.round(this.cellSize * 0.04)), 0x1e293b, 0.9);
        sprite.crackGraphics.beginPath();
        sprite.crackGraphics.moveTo(sprite.x - half * 0.7, sprite.y - half * 0.6);
        sprite.crackGraphics.lineTo(sprite.x - half * 0.1, sprite.y + half * 0.05);
        sprite.crackGraphics.lineTo(sprite.x + half * 0.55, sprite.y + half * 0.55);
        sprite.crackGraphics.moveTo(sprite.x - half * 0.1, sprite.y + half * 0.05);
        sprite.crackGraphics.lineTo(sprite.x + half * 0.45, sprite.y - half * 0.35);
        sprite.crackGraphics.strokePath();
      }

      const showPower = cube.alive && !isMysteryHidden && Boolean(cube.powerKind);
      sprite.powerBadgeBg.setVisible(showPower);
      sprite.powerBadgeText.setVisible(showPower);
      if (showPower) {
        const glyph = cube.powerKind === 'row' ? '↔' : (cube.powerKind === 'col' ? '↕' : '✦');
        sprite.powerBadgeText.setText(glyph);
      }

      if (cube.alive && !isMysteryHidden && !showPower) {
        const emblemSize = Math.max(5, Math.round(this.cubeDisplaySize * 0.16));
        const offset = this.cubeDisplaySize * 0.25;
        drawColorEmblem(
          sprite.emblem,
          theme.shape,
          sprite.x - offset,
          sprite.y + offset,
          emblemSize,
          getEmblemContrastColor(cube.color),
          0.78,
        );
      }

      sprite.plate.setAlpha(cube.alive ? 0.84 : 0.18);
      sprite.plate.setStrokeStyle(
        Math.max(2, Math.round(this.cellSize * 0.025)),
        cube.alive ? (isMysteryHidden ? 0x7b78ff : theme.accent) : CLEARED_PIXEL_STROKE,
        cube.alive ? 0.16 : 0.14,
      );
      sprite.reveal.setAlpha(cube.alive ? 0.08 : 0.84);
      sprite.underlay.setAlpha(cube.alive ? 0.26 : 0.12);
      sprite.glow.setAlpha(cube.alive ? 0.1 : 0.03);
      sprite.glow.setFillStyle(cube.alive ? theme.accent : CLEARED_PIXEL_GLOW, cube.alive ? 0.1 : 0.03);
    });

    const titlePrefix = this.currentMode === 'daily' && this.pendingDailyDate
      ? `DAILY ${this.pendingDailyDate}`
      : `LEVEL ${this.currentLevelIndex + 1}`;
    this.levelText.setText(`${titlePrefix}  •  ${this.levelConfig.name.toUpperCase()}  (${this.gridRows}×${this.gridCols})`);
  }

  syncQueue() {
    const queueLen = this.state.queue.length;
    this.queueLabel.setText(queueLen > 0 ? `QUEUE (${queueLen})` : 'RETURN QUEUE');

    const overflow = Math.max(0, queueLen - QUEUE_VISIBLE_SLOTS);
    this.queueOverflowBadge.setVisible(overflow > 0);
    this.queueOverflowBadgeText.setText(`+${overflow}`);
    this.queueOverflowText.setVisible(overflow > 0);
    if (overflow > 0) {
      this.queueOverflowText.setText(`+${overflow} waiting`);
    }

    this.queueSprites.forEach((slot, index) => {
      const pig = this.state.queue[index];
      const isSelected = this.selectedPig.source === 'queue' && index === this.selectedPig.index && this.state.phase === 'playing';
      slot.chrome.setAlpha(pig ? (isSelected ? 1 : 0.94) : 0.3);
      slot.tray.setFillStyle(pig ? (isSelected ? 0xffefd7 : 0xeaf7ff) : 0x143157, pig ? (isSelected ? 0.24 : 0.1) : 0.12);
      slot.tray.setStrokeStyle(isSelected && pig ? 3 : 0, 0xffb347, isSelected && pig ? 0.9 : 0);
      slot.pig.setVisible(Boolean(pig));
      slot.ammo.setVisible(Boolean(pig));
      slot.badge.clear();

      if (pig) {
        const theme = getColorTheme(pig.color);
        const displaySize = isSelected ? 76 : 70;
        slot.pig.setTexture(theme.pigTexture).setDisplaySize(displaySize, displaySize);
        slot.ammo.setText(`×${pig.ammo}`).setColor(isSelected ? '#173258' : '#31548b');

        const bx = slot.x - 46;
        const by = slot.y - 26;
        slot.badge.fillStyle(theme.accent, 0.96);
        slot.badge.fillCircle(bx, by, 12);
        slot.badge.lineStyle(2, 0xffffff, 0.92);
        slot.badge.strokeCircle(bx, by, 12);
        drawColorEmblem(slot.badge, theme.shape, bx, by, 6, getEmblemContrastColor(pig.color), 0.96);
      }
    });
  }

  syncBench() {
    const selectedPig = this.selectedPig.source === 'queue'
      ? (this.state.queue[this.selectedPig.index] ?? this.state.bench[this.findNextBenchColumn()]?.[0] ?? this.state.queue[0])
      : (this.state.bench[this.selectedPig.index]?.[0] ?? this.state.bench[this.findNextBenchColumn()]?.[0] ?? this.state.queue[0]);

    this.dockEmblem.clear();
    this.dockArrow.setVisible(Boolean(selectedPig));
    if (selectedPig) {
      const theme = getColorTheme(selectedPig.color);
      this.launchDock.setTint(theme.shadow);
      this.dockArrow.setColor('#ffcf7b');
      this.dockEmblem.fillStyle(theme.accent, 0.96);
      this.dockEmblem.fillCircle(-20, 12, 16);
      this.dockEmblem.lineStyle(2.5, 0xffffff, 0.92);
      this.dockEmblem.strokeCircle(-20, 12, 16);
      drawColorEmblem(this.dockEmblem, theme.shape, -20, 12, 8.5, getEmblemContrastColor(selectedPig.color), 0.96);
    } else {
      this.launchDock.setTint(0x153764);
      this.dockArrow.setColor('#8ea8c7');
    }

    this.benchColumns.forEach((columnView, index) => {
      const column = this.state.bench[index] ?? [];
      const frozen = this.getFrozenColumnState(index);
      const isSelected = !frozen
        && this.selectedPig.source === 'bench'
        && index === this.selectedPig.index
        && this.state.phase === 'playing';

      columnView.chrome.setAlpha(column.length ? (isSelected ? 1 : 0.96) : 0.4);
      columnView.column.setFillStyle(isSelected ? 0xffefd7 : 0x173258, isSelected ? 0.24 : 0.14);
      columnView.column.setStrokeStyle(isSelected && column.length ? 4 : 0, 0xffb347, isSelected && column.length ? 0.9 : 0);

      columnView.slots.forEach((slotView, depth) => {
        const pig = column[depth];
        slotView.pad.setFillStyle(0xffffff, pig ? (isSelected && depth === 0 ? 0.16 : depth === 0 ? 0.1 : 0.06) : 0.03);
        slotView.pig.setVisible(Boolean(pig));
        slotView.ammo.setVisible(Boolean(pig));
        slotView.badge.clear();

        if (pig) {
          const theme = getColorTheme(pig.color);
          const displaySize = depth === 0 ? (isSelected ? 68 : 62) : 56;
          slotView.pig.setTexture(theme.pigTexture).setDisplaySize(displaySize, displaySize);
          slotView.ammo.setText(`×${pig.ammo}`).setColor(depth === 0 && isSelected ? '#173258' : '#31548b');

          if (depth === 0) {
            const bx = -44;
            const by = slotView.slotY - 16;
            slotView.badge.fillStyle(theme.accent, 0.96);
            slotView.badge.fillCircle(bx, by, 10);
            slotView.badge.lineStyle(1.5, 0xffffff, 0.92);
            slotView.badge.strokeCircle(bx, by, 10);
            drawColorEmblem(slotView.badge, theme.shape, bx, by, 5, getEmblemContrastColor(pig.color), 0.96);
          }
        }
      });

      const isFrozenVisible = Boolean(frozen);
      columnView.frostOverlay.setVisible(isFrozenVisible);
      columnView.frostLines.setVisible(isFrozenVisible);
      columnView.lockIcon.setVisible(isFrozenVisible);
      columnView.lockBadgeBg.setVisible(isFrozenVisible);
      columnView.lockText.setVisible(isFrozenVisible);
      if (isFrozenVisible) {
        const left = frozen.unlockAtCleared - this.state.destroyedCount;
        columnView.lockText.setText(`${left} left`);
      }

      const overflowCount = Math.max(0, column.length - BENCH_VISIBLE_DEPTH);
      columnView.overflow.setVisible(overflowCount > 0 && !isFrozenVisible);
      if (overflowCount > 0) {
        columnView.overflow.setText(`+${overflowCount} more`).setColor(isSelected ? '#b4491f' : '#31548b');
      }
    });
  }

  syncConveyor() {
    this.conveyorSprites.forEach((slot, index) => {
      const pig = this.state.conveyor[index];
      if (!pig) {
        slot.glow.setVisible(false);
        slot.pig.setVisible(false);
        slot.ammoBg.setVisible(false);
        slot.ammo.setVisible(false);
        return;
      }

      const point = this.getPointOnPath(pig.progress);
      const side = this.getConveyorSide(pig.progress);
      const displaySize = this.getConveyorPigDisplaySize(side);
      const render = this.getPigRenderForSide(pig.color, side);
      const theme = getColorTheme(pig.color);

      const recoilScale = 1 - (pig.recoil ?? 0) * 0.14;
      const launchScale = 1 + (pig.launchPop ?? 0) * 0.2;
      const finalScale = recoilScale * launchScale;

      slot.glow.setVisible(true).setPosition(point.x, point.y + 12).setFillStyle(theme.accent, 0.25);
      slot.pig
        .setVisible(true)
        .setTexture(render.texture)
        .setPosition(point.x, point.y)
        .setDisplaySize(displaySize.width * finalScale, displaySize.height * finalScale)
        .setFlipX(render.flipX)
        .setAngle(0);
      slot.ammoBg.setVisible(true).setPosition(point.x, point.y + this.ammoOffsetY);
      slot.ammo.setVisible(true).setPosition(point.x, point.y + this.ammoOffsetY).setText(`×${pig.ammo}`);
    });
  }

  getPointOnPath(progress) {
    let remaining = Phaser.Math.Wrap(progress, 0, 1) * this.pathPerimeter;

    for (let i = 0; i < this.pathSegments.length; i += 1) {
      const segment = this.pathSegments[i];
      const length = this.pathSegmentLengths[i];
      if (remaining <= length) {
        const t = length === 0 ? 0 : remaining / length;
        return {
          x: Phaser.Math.Linear(segment.from.x, segment.to.x, t),
          y: Phaser.Math.Linear(segment.from.y, segment.to.y, t),
        };
      }
      remaining -= length;
    }

    return { ...this.pathStart };
  }

  syncGameState() {
    if (!this.state) return;

    gameState.phase = this.state.phase;
    gameState.notes = [
      this.lastStatus,
      this.currentMode === 'daily' && this.pendingDailyDate
        ? `Daily ${this.pendingDailyDate}: ${this.levelConfig.name}.`
        : `Level ${this.currentLevelIndex + 1}/${LEVELS.length}: ${this.levelConfig.name}.`,
      `Unlocked ${gameState.unlockedLevelCount}/${LEVELS.length} levels. Completed ${gameState.completedLevels.length}.`,
      this.levelConfig.description,
      `Grid ${this.gridRows}×${this.gridCols}.`,
      'Conveyor path: bottom → right → top → left.',
    ];
    gameState.gameplay = {
      coordinateSystem: {
        origin: 'top-left',
        x: 'increases to the right',
        y: 'increases downward',
      },
      mode: this.currentMode,
      level: {
        index: this.currentLevelIndex,
        number: this.currentLevelIndex + 1,
        total: LEVELS.length,
        completed: isLevelCompleted(this.currentLevelIndex),
        unlockedLevelCount: gameState.unlockedLevelCount,
        id: this.levelConfig.id,
        name: this.levelConfig.name,
        rows: this.gridRows,
        cols: this.gridCols,
      },
      board: this.state.board
        .filter((cube) => cube.alive)
        .map((cube) => ({
          row: cube.row,
          col: cube.col,
          color: cube.color,
          hp: cube.hp,
          revealed: cube.revealed,
          powerKind: cube.powerKind,
        })),
      bench: this.state.bench.map((column, index) => ({
        column: index,
        frozen: Boolean(this.getFrozenColumnState(index)),
        selected: this.selectedPig.source === 'bench' && index === this.selectedPig.index,
        pigs: column.map((pig, depth) => ({
          depth,
          id: pig.id,
          color: pig.color,
          ammo: pig.ammo,
        })),
      })),
      queue: this.state.queue.map((pig, index) => ({
        slot: index,
        id: pig.id,
        color: pig.color,
        ammo: pig.ammo,
        selected: this.selectedPig.source === 'queue' && index === this.selectedPig.index,
      })),
      conveyor: this.state.conveyor.map((pig) => ({
        id: pig.id,
        color: pig.color,
        ammo: pig.ammo,
        progress: Number(pig.progress.toFixed(2)),
      })),
      destroyedCount: this.state.destroyedCount,
      totalCubes: this.state.totalCubes,
      conveyorCapacity: this.state.conveyorCapacity,
      lastAction: this.state.lastAction,
      canUndo: this.undoStack.length > 0,
      isDeadlocked: this.isDeadlocked,
    };
  }

  computeRunStats() {
    const activePigs = [];
    this.state.bench.forEach((col) => col.forEach((pig) => activePigs.push(pig)));
    this.state.queue.forEach((pig) => activePigs.push(pig));
    this.state.conveyor.forEach((pig) => activePigs.push(pig));

    const launchedHistory = this.state.launchedHistory ?? [];
    const boardCleared = this.state.destroyedCount >= this.state.totalCubes;

    if (this.levelHasPowerCells && this.usedPowerBlast && boardCleared) {
      let budget = this.powerBlastClearedCount;
      const adjustedHistory = launchedHistory.map((entry) => ({ ...entry, finalAmmo: 0 }));
      const conveyorIds = new Set(this.state.conveyor.map((pig) => pig.id));
      const sortedUnlaunched = activePigs
        .filter((pig) => !conveyorIds.has(pig.id))
        .sort((a, b) => a.ammo - b.ammo);
      const unforgivenIds = [];
      sortedUnlaunched.forEach((pig) => {
        if (pig.ammo <= budget) {
          budget -= pig.ammo;
        } else {
          unforgivenIds.push(pig.id);
        }
      });
      return {
        stars: computeStars({
          launchedHistory: adjustedHistory,
          remaining: unforgivenIds.length,
          activePigIds: unforgivenIds,
        }),
        wastedPigs: countWastedPigs({
          launchedHistory: adjustedHistory,
          remaining: unforgivenIds.length,
          activePigIds: unforgivenIds,
        }),
        remaining: unforgivenIds.length,
      };
    }

    const activePigIds = activePigs.map((pig) => pig.id);
    const remaining = activePigs.length;
    return {
      stars: computeStars({ launchedHistory, remaining, activePigIds }),
      wastedPigs: countWastedPigs({ launchedHistory, remaining, activePigIds }),
      remaining,
    };
  }

  updateLaunchHistory(launchId, finalAmmo) {
    const entry = this.state?.launchedHistory?.find((item) => item.launchId === launchId);
    if (entry) {
      entry.finalAmmo = finalAmmo;
    }
  }

  finalizeWin() {
    const elapsedMs = Math.round(performance.now() - this.levelStartMs);
    const stats = this.computeRunStats();
    let isNewBest = false;
    let dailyResult = null;

    if (this.currentMode === 'daily') {
      const date = this.pendingDailyDate || utcDateString(Date.now());
      this.pendingDailyDate = date;
      dailyResult = completeDaily(stats.stars, date);
      track('daily_win', {
        levelIndex: this.currentLevelIndex,
        date,
        stars: stats.stars,
        newStreak: dailyResult.streak,
        bestStreak: dailyResult.bestStreak,
        extended: dailyResult.extended,
        usedFreeze: dailyResult.usedFreeze,
        earnedFreeze: dailyResult.earnedFreeze,
      });
      if (dailyResult.broken) {
        track('streak_broken', { previousStreak: dailyResult.previousStreak, newStreak: 1 });
      } else if (dailyResult.extended && dailyResult.streak > dailyResult.previousStreak) {
        track('streak_extended', {
          newStreak: dailyResult.streak,
          bestStreak: dailyResult.bestStreak,
          usedGrace: dailyResult.usedGrace,
          usedFreeze: dailyResult.usedFreeze,
        });
      }
    } else {
      const previousStars = getStarsForLevel(this.currentLevelIndex) ?? 0;
      isNewBest = previousStars > 0 && stats.stars > previousStars;
      markLevelCompleted(this.currentLevelIndex, LEVELS.length, stats.stars, elapsedMs);
    }

    track('level_win', {
      levelIndex: this.currentLevelIndex,
      mode: this.currentMode,
      stars: stats.stars,
      wastedPigs: stats.wastedPigs,
      undosUsed: this.undosUsed,
      durationMs: elapsedMs,
    });

    this.lastWinStats = {
      ...stats,
      elapsedMs,
      isNewBest,
      dailyResult,
    };
    return this.lastWinStats;
  }

  handleShutdown() {
    this.isSceneTransitioning = false;
    this.clearScheduledTimers();
    this.clearConfetti();
    this.clearActiveProjectiles();
    this.tweens?.killAll();

    if (this.input?.keyboard) {
      this.boundKeyHandlers.forEach(({ eventName, handler }) => {
        this.input.keyboard.off(eventName, handler);
      });
      if (this.boundUnlockAudio) {
        this.input.keyboard.off('keydown', this.boundUnlockAudio);
      }
    }
    this.boundKeyHandlers = [];

    if (this.input) {
      if (this.boundUnlockAudio) {
        this.input.off('pointerdown', this.boundUnlockAudio);
      }
      this.input.enabled = true;
    }
    this.boundUnlockAudio = null;

    this.undoStack = [];
    this.boardSprites = [];
    this.boardSpriteMap.clear();
    this.benchColumns = [];
    this.queueSprites = [];
    this.conveyorSprites = [];
    this.conveyorChevrons = [];
    this.levelContainers = [];
    this.highlightGraphics = null;
    this.state = null;
    this.boardLookup = [];

    suspendAudio();
  }
}
