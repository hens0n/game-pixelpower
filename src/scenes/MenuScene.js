import Phaser from 'phaser';
import {
  gameState,
  getHighestUnlockedLevelIndex,
  isLevelUnlocked,
  isLevelCompleted,
  setSelectedLevelIndex,
  getStarsForLevel,
  getEffectiveDailyState,
  getTotalStars,
  getBestTimeForLevel,
  isSoundMuted,
  setSoundMuted,
} from '../state/gameState.js';
import { LEVELS } from '../data/levels.js';
import {
  dailyLevelIndex,
  dailyPool,
  msUntilNextUtcMidnight,
  utcDateString,
} from '../game/daily.js';
import {
  COLOR_THEMES,
  getColorTheme,
  drawColorEmblem,
} from '../game/colorThemes.js';
import {
  unlockAudio,
  playSfx,
  isMuted,
  toggleMuted,
  setMutePersistence,
} from '../game/audio.js';
import { track } from '../analytics.js';

const CARDS_PER_PAGE = 6;
const CARD_COLUMNS = 2;
const CARD_WIDTH = 392;
const CARD_HEIGHT = 174;
const CARD_GAP_X = 416;
const CARD_GAP_Y = 196;

const GALLERY_START_INDEX = 50;
const GALLERY_COUNT = 50;
const GALLERY_COLS = 5;
const GALLERY_ROWS = 2;
const GALLERY_PER_PAGE = GALLERY_COLS * GALLERY_ROWS;
const GALLERY_CARD_W = 168;
const GALLERY_CARD_H = 330;
const GALLERY_GAP_X = 184;
const GALLERY_GAP_Y = 366;

const FONT_FAMILY = 'Trebuchet MS, Arial, sans-serif';

const MECHANIC_BADGES = [
  {
    key: 'armoredCells',
    label: 'ARMOR',
    fill: 0x2d4e73,
    stroke: 0x8cc4ff,
    text: '#d6ecff',
  },
  {
    key: 'mysteryCells',
    label: 'MYSTERY',
    fill: 0x4f2c7f,
    stroke: 0xc28cff,
    text: '#ebd6ff',
  },
  {
    key: 'powerCells',
    label: 'POWER',
    fill: 0x7a4814,
    stroke: 0xffc857,
    text: '#ffe69e',
  },
  {
    key: 'frozenColumns',
    label: 'FROZEN',
    fill: 0x15566c,
    stroke: 0x5be7ff,
    text: '#a8f6ff',
  },
];

let mutePersistenceWired = false;

function ensureMutePersistence() {
  if (mutePersistenceWired) {
    return;
  }
  mutePersistenceWired = true;
  setMutePersistence(isSoundMuted, setSoundMuted);
}

function truncateText(value, maxChars) {
  const str = String(value ?? '');
  if (str.length <= maxChars) {
    return str;
  }
  return `${str.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

function formatBestTime(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) {
    return null;
  }
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function formatCountdown(ms) {
  const safe = Math.max(0, ms);
  const totalMinutes = Math.ceil(safe / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }
  return `${minutes}m`;
}

function formatStarGlyphs(stars) {
  const count = Number.isInteger(stars) ? Phaser.Math.Clamp(stars, 0, 3) : 0;
  return `${'★'.repeat(count)}${'☆'.repeat(3 - count)}`;
}

function getMechanicBadges(level) {
  if (!level) return [];
  return MECHANIC_BADGES.filter((def) => Array.isArray(level[def.key]) && level[def.key].length > 0);
}

function getSafeDailyPool() {
  try {
    const pool = dailyPool(LEVELS);
    return Array.isArray(pool) ? pool : [];
  } catch {
    return [];
  }
}

function getEmblemContrastColor(theme) {
  const textColor = String(theme?.text ?? '#ffffff').toLowerCase();
  if (
    textColor.startsWith('#0') ||
    textColor.startsWith('#1') ||
    textColor.startsWith('#2') ||
    textColor.startsWith('#3')
  ) {
    return 0x0f2036;
  }
  return 0xffffff;
}

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
    this.cardPool = [];
    this.dailyUI = null;
    this.dailyRefreshEvent = null;
    this.todayDailyDate = null;
    this.todayDailyIndex = null;
    this.muteButton = null;
    this.fullScreenHint = null;

    this.progressUnlockedFill = null;
    this.progressClearedFill = null;
    this.progressText = null;
    this.progressStarsText = null;
    this.progressSubtext = null;

    this.browserRangeLabel = null;
    this.pageLabel = null;
    this.pageScrubTrack = null;
    this.pageScrubThumb = null;
    this.pageScrubBounds = null;
    this.navButtons = {};
    this.frontierButton = null;
    this.galleryButton = null;

    this.previewTitle = null;
    this.previewMeta = null;
    this.levelDescription = null;
    this.previewMechContainer = null;
    this.previewStarRow = [];
    this.previewBestTimePill = null;
    this.previewStatusPill = null;
    this.previewBoard = null;
    this.launchButton = null;
    this.launchPulseTween = null;
    this.helperText = null;

    this.galleryOpen = false;
    this.galleryPage = 0;
    this.galleryContainer = null;
    this.galleryCards = [];
    this.gallerySubtitle = null;
    this.galleryPageLabel = null;
    this.galleryHintText = null;
    this.galleryNavButtons = {};
    this.gallerySwipeBounds = null;

    this.browserSwipeStart = null;
    this.browserSwipeBounds = null;
    this.currentPage = 0;

    this.registeredKeyHandlers = [];
    this.registeredInputHandlers = [];
    this.registeredScaleHandlers = [];
  }

  create() {
    ensureMutePersistence();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    this.cardPool = [];
    this.galleryCards = [];
    this.galleryOpen = false;
    this.galleryContainer = null;
    this.registeredKeyHandlers = [];
    this.registeredInputHandlers = [];
    this.registeredScaleHandlers = [];
    this.browserSwipeStart = null;

    this.input.enabled = true;
    this.input.topOnly = true;

    gameState.currentScene = 'MenuScene';
    gameState.phase = 'menu';
    gameState.gameplay = null;

    const { width, height } = this.scale;
    const highestUnlocked = getHighestUnlockedLevelIndex(LEVELS.length);
    const selectedLevelIndex = Phaser.Math.Clamp(
      gameState.selectedLevelIndex ?? 0,
      0,
      highestUnlocked,
    );
    setSelectedLevelIndex(selectedLevelIndex, LEVELS.length);
    this.currentPage = this.getPageForLevel(selectedLevelIndex);

    this.cameras.main.resetFX();
    this.cameras.main.setAlpha(1);
    this.cameras.main.setBackgroundColor('#0b1b3a');

    this.drawBackdrop(width, height);
    this.createTopUtilityBar(width);
    this.createHeader(width);
    this.createDailyCard(width);
    this.createProgressPanel(width);
    this.createLevelBrowser(width);
    this.createPreviewPanel(width);
    this.createFooter(width);
    this.createGalleryModal(width, height);
    this.bindInput();

    this.refreshDailyCard();
    this.refreshLevelPicker();
    this.startDailyRefreshTimer();

    this.cameras.main.fadeIn(220, 7, 18, 33);
  }

  drawBackdrop(width, height) {
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x09162e, 0x09162e, 0x10284e, 0x0d2140, 1);
    bg.fillRect(0, 0, width, height);

    bg.fillStyle(0x2899e8, 0.14);
    bg.fillEllipse(width * 0.18, 170, 480, 280);
    bg.fillStyle(0x27e2c9, 0.08);
    bg.fillEllipse(width * 0.85, 190, 380, 240);
    bg.fillStyle(0xffaa22, 0.06);
    bg.fillEllipse(width * 0.5, 330, 620, 190);
    bg.fillStyle(0x1f4e8c, 0.18);
    bg.fillEllipse(width * 0.82, 1690, 560, 340);

    // Subtle arcade dot grid accent
    bg.fillStyle(0x7cc8ff, 0.045);
    for (let y = 84; y < height - 60; y += 64) {
      for (let x = 52; x < width - 40; x += 64) {
        bg.fillCircle(x, y, 2);
      }
    }

    // Outer viewport frame
    this.add.rectangle(width * 0.5, 980, 1020, 1840, 0x071225, 0.52)
      .setStrokeStyle(2, 0x5cb8ff, 0.14);
  }

  createArcadePanel(x, y, width, height, options = {}) {
    const {
      fill = 0x102442,
      stroke = 0x4da8f5,
      strokeAlpha = 0.42,
      strokeWidth = 3,
      radius = 24,
      fillAlpha = 0.96,
      highlightAlpha = 0.08,
    } = options;

    const g = this.add.graphics();
    // Subtle drop shadow
    g.fillStyle(0x040b18, 0.45);
    g.fillRoundedRect(x - width * 0.5, y - height * 0.5 + 8, width, height, radius);
    // Main panel body
    g.fillStyle(fill, fillAlpha);
    g.fillRoundedRect(x - width * 0.5, y - height * 0.5, width, height, radius);
    // Top gloss strip
    if (highlightAlpha > 0) {
      g.fillStyle(0xffffff, highlightAlpha);
      g.fillRoundedRect(
        x - width * 0.5 + 14,
        y - height * 0.5 + 6,
        width - 28,
        Math.min(34, height * 0.28),
        Math.max(8, radius * 0.55),
      );
    }
    // Crisp border
    g.lineStyle(strokeWidth, stroke, strokeAlpha);
    g.strokeRoundedRect(x - width * 0.5, y - height * 0.5, width, height, radius);
    return g;
  }

  createPillButton(x, y, width, height, label, options = {}) {
    const {
      fill = 0x1a3963,
      hoverFill = 0x264d82,
      stroke = 0x62beff,
      strokeAlpha = 0.8,
      textColor = '#eef6ff',
      fontSize = '19px',
      radius = Math.min(20, height * 0.45),
      onClick = null,
    } = options;

    const container = this.add.container(x, y);
    const glow = this.add.rectangle(0, 0, width + 10, height + 10, stroke, 0);
    const bg = this.add.graphics();
    const state = { fill, hoverFill, stroke, strokeAlpha, hovered: false, enabled: true };

    const redraw = (color = state.fill, border = state.stroke, alpha = state.strokeAlpha) => {
      bg.clear();
      bg.fillStyle(0x050d1c, 0.38);
      bg.fillRoundedRect(-width * 0.5, -height * 0.5 + 4, width, height, radius);
      bg.fillStyle(color, 1);
      bg.fillRoundedRect(-width * 0.5, -height * 0.5, width, height, radius);
      bg.fillStyle(0xffffff, 0.12);
      bg.fillRoundedRect(
        -width * 0.5 + 8,
        -height * 0.5 + 4,
        width - 16,
        Math.max(8, height * 0.34),
        Math.max(6, radius * 0.5),
      );
      bg.lineStyle(2.5, border, alpha);
      bg.strokeRoundedRect(-width * 0.5, -height * 0.5, width, height, radius);
    };
    redraw();

    const text = this.add.text(0, 0, label, {
      fontFamily: FONT_FAMILY,
      fontSize,
      color: textColor,
      fontStyle: 'bold',
    }).setOrigin(0.5);

    const hit = this.add.zone(0, 0, width + 8, height + 8).setInteractive({ useHandCursor: true });

    hit.on('pointerover', () => {
      if (!state.enabled) return;
      state.hovered = true;
      redraw(state.hoverFill, state.stroke, 1);
      glow.setFillStyle(state.stroke, 0.16);
      container.setScale(1.03);
    });
    hit.on('pointerout', () => {
      state.hovered = false;
      redraw(state.fill, state.stroke, state.strokeAlpha);
      glow.setFillStyle(state.stroke, 0);
      container.setScale(1);
    });
    hit.on('pointerdown', () => {
      if (!state.enabled) return;
      unlockAudio();
      if (onClick) onClick();
    });

    container.add([glow, bg, text, hit]);

    return {
      container,
      text,
      hit,
      setStyle(next = {}) {
        if (next.fill !== undefined) state.fill = next.fill;
        if (next.hoverFill !== undefined) state.hoverFill = next.hoverFill;
        if (next.stroke !== undefined) state.stroke = next.stroke;
        if (next.strokeAlpha !== undefined) state.strokeAlpha = next.strokeAlpha;
        if (next.textColor !== undefined) text.setColor(next.textColor);
        if (next.label !== undefined) text.setText(next.label);
        if (next.enabled !== undefined) {
          state.enabled = Boolean(next.enabled);
          hit.input.enabled = state.enabled;
          container.setAlpha(state.enabled ? 1 : 0.6);
        }
        redraw(state.hovered ? state.hoverFill : state.fill, state.stroke, state.hovered ? 1 : state.strokeAlpha);
      },
    };
  }

  createTopUtilityBar(width) {
    this.fullScreenHint = this.add.text(56, 39, 'Press F for fullscreen', {
      fontFamily: FONT_FAMILY,
      fontSize: '20px',
      color: '#8fb7e3',
    }).setOrigin(0, 0.5);

    this.muteButton = this.createPillButton(width - 134, 39, 168, 44, '', {
      fontSize: '18px',
      onClick: () => {
        const muted = toggleMuted();
        track('sound_toggle', { muted });
        this.refreshMuteButton();
      },
    });
    this.refreshMuteButton();
  }

  refreshMuteButton() {
    if (!this.muteButton) return;
    const muted = isMuted();
    this.muteButton.setStyle({
      label: muted ? 'SFX OFF' : 'SFX ON',
      fill: muted ? 0x26354d : 0x154a5c,
      hoverFill: muted ? 0x324663 : 0x1d6278,
      stroke: muted ? 0x6f87a6 : 0x27e2c9,
      strokeAlpha: muted ? 0.6 : 0.92,
      textColor: muted ? '#a8bcd6' : '#a8fff2',
    });
  }

  createHeader(width) {
    this.createArcadePanel(width * 0.5, 161, width - 96, 166, {
      fill: 0x122b52,
      stroke: 0x56beff,
      strokeAlpha: 0.62,
      strokeWidth: 3.5,
      radius: 28,
      highlightAlpha: 0.1,
    });

    // Subtle colored pixel accent blocks behind the pigs
    const accent = this.add.graphics();
    accent.fillStyle(0xed1f23, 0.16);
    accent.fillCircle(142, 163, 62);
    accent.fillStyle(0x7bc792, 0.16);
    accent.fillCircle(width - 142, 163, 62);

    if (this.textures.exists('pig-red')) {
      this.add.image(142, 163, 'pig-red').setDisplaySize(108, 108);
    }
    if (this.textures.exists('pig-green')) {
      this.add.image(width - 142, 163, 'pig-green').setDisplaySize(108, 108).setFlipX(true);
    }

    // Mini decorative color squares matching BootScene
    const swatchColors = [0xed1f23, 0xffaa22, 0x7bc792, 0x2899e8];
    const swatches = this.add.graphics();
    swatchColors.forEach((hex, idx) => {
      swatches.fillStyle(hex, 0.9);
      swatches.fillRoundedRect(width * 0.5 - 52 + idx * 28, 100, 18, 10, 4);
    });

    this.add.text(width * 0.5, 148, 'PIXEL POWER', {
      fontFamily: FONT_FAMILY,
      fontSize: '58px',
      color: '#f5fbff',
      fontStyle: 'bold',
      stroke: '#0a1c38',
      strokeThickness: 6,
    }).setOrigin(0.5);

    this.add.text(width * 0.5, 204, '100-Level Conveyor Puzzle Campaign', {
      fontFamily: FONT_FAMILY,
      fontSize: '23px',
      color: '#9ad0ff',
      align: 'center',
    }).setOrigin(0.5);
  }

  createDailyCard(width) {
    const cardY = 327;
    const cardW = width - 96;
    const cardX = width * 0.5;

    const panelBg = this.add.graphics();
    const titleText = this.add.text(84, cardY - 32, 'DAILY CHALLENGE', {
      fontFamily: FONT_FAMILY,
      fontSize: '22px',
      color: '#ffd452',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const dateText = this.add.text(84, cardY, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '18px',
      color: '#d4e2f4',
    }).setOrigin(0, 0.5);

    const statusBadgeBg = this.add.graphics();
    const statusBadgeText = this.add.text(84, cardY + 34, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '14px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    // Flame icon + streak number
    const flameIcon = this.add.graphics();
    this.drawFlameIcon(flameIcon, 464, cardY - 12, 16);

    const streakText = this.add.text(490, cardY - 12, '0', {
      fontFamily: FONT_FAMILY,
      fontSize: '38px',
      color: '#ff964f',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const bestStreakText = this.add.text(448, cardY + 32, 'BEST 0', {
      fontFamily: FONT_FAMILY,
      fontSize: '15px',
      color: '#aec4e0',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    // Streak freeze pill (drawn snowflake + count)
    const freezeBg = this.add.graphics();
    freezeBg.fillStyle(0x133859, 0.95);
    freezeBg.fillRoundedRect(566, cardY - 32, 84, 38, 12);
    freezeBg.lineStyle(2, 0x6ce5ff, 0.8);
    freezeBg.strokeRoundedRect(566, cardY - 32, 84, 38, 12);
    const snowflakeIcon = this.add.graphics();
    this.drawSnowflakeIcon(snowflakeIcon, 590, cardY - 13, 10);

    const freezeCountText = this.add.text(622, cardY - 13, '0', {
      fontFamily: FONT_FAMILY,
      fontSize: '22px',
      color: '#aaf2ff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.add.text(608, cardY + 32, 'FREEZE', {
      fontFamily: FONT_FAMILY,
      fontSize: '13px',
      color: '#7cdbf2',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    // Right daily stars + button
    const starRow = this.buildStarRow(842, cardY - 32, 11);
    const button = this.createPillButton(842, cardY + 16, 260, 54, 'PLAY DAILY', {
      fill: 0xe86428,
      hoverFill: 0xff7b3d,
      stroke: 0xffb866,
      strokeAlpha: 0.95,
      fontSize: '21px',
      radius: 16,
      onClick: () => this.startDailyChallenge(),
    });

    this.dailyUI = {
      cardX,
      cardY,
      cardW,
      cardH: 130,
      panelBg,
      titleText,
      dateText,
      statusBadgeBg,
      statusBadgeText,
      flameIcon,
      streakText,
      bestStreakText,
      freezeCountText,
      starRow,
      button,
    };
  }

  drawFlameIcon(g, cx, cy, size) {
    g.clear();
    // Outer flame
    g.fillStyle(0xff6b2b, 1);
    g.fillCircle(cx, cy + size * 0.25, size * 0.62);
    g.fillTriangle(
      cx - size * 0.56,
      cy + size * 0.1,
      cx,
      cy - size * 1.02,
      cx + size * 0.56,
      cy + size * 0.1,
    );
    // Inner warm core
    g.fillStyle(0xffd452, 1);
    g.fillCircle(cx, cy + size * 0.34, size * 0.34);
    g.fillTriangle(
      cx - size * 0.28,
      cy + size * 0.22,
      cx,
      cy - size * 0.38,
      cx + size * 0.28,
      cy + size * 0.22,
    );
  }

  drawSnowflakeIcon(g, cx, cy, r) {
    g.clear();
    g.lineStyle(2.2, 0x8ef0ff, 1);
    for (let i = 0; i < 3; i += 1) {
      const angle = (i * Math.PI) / 3;
      const dx = Math.cos(angle) * r;
      const dy = Math.sin(angle) * r;
      g.beginPath();
      g.moveTo(cx - dx, cy - dy);
      g.lineTo(cx + dx, cy + dy);
      g.strokePath();
    }
    g.fillStyle(0xffffff, 1);
    g.fillCircle(cx, cy, 2.2);
  }

  refreshDailyCard() {
    if (!this.dailyUI) return;

    const nowMs = Date.now();
    const today = utcDateString(nowMs);
    const pool = getSafeDailyPool();
    const dailyIdx = pool.length > 0 ? dailyLevelIndex(today, pool) : null;
    this.todayDailyDate = today;
    this.todayDailyIndex = dailyIdx;

    const daily = getEffectiveDailyState(today);
    const ui = this.dailyUI;

    // Redraw daily panel background (warm amber border if streak at risk!)
    ui.panelBg.clear();
    ui.panelBg.fillStyle(0x040b18, 0.45);
    ui.panelBg.fillRoundedRect(
      ui.cardX - ui.cardW * 0.5,
      ui.cardY - ui.cardH * 0.5 + 8,
      ui.cardW,
      ui.cardH,
      24,
    );
    ui.panelBg.fillStyle(daily.atRisk ? 0x262033 : 0x1a2138, 0.96);
    ui.panelBg.fillRoundedRect(
      ui.cardX - ui.cardW * 0.5,
      ui.cardY - ui.cardH * 0.5,
      ui.cardW,
      ui.cardH,
      24,
    );
    ui.panelBg.fillStyle(0xffc95c, 0.08);
    ui.panelBg.fillRoundedRect(
      ui.cardX - ui.cardW * 0.5 + 14,
      ui.cardY - ui.cardH * 0.5 + 6,
      ui.cardW - 28,
      30,
      14,
    );
    ui.panelBg.lineStyle(
      daily.atRisk ? 3.5 : 3,
      daily.atRisk ? 0xffb02e : daily.playedToday ? 0x56d18a : 0xffaa33,
      daily.atRisk ? 0.95 : 0.72,
    );
    ui.panelBg.strokeRoundedRect(
      ui.cardX - ui.cardW * 0.5,
      ui.cardY - ui.cardH * 0.5,
      ui.cardW,
      ui.cardH,
      24,
    );

    const countdown = formatCountdown(msUntilNextUtcMidnight(nowMs));
    ui.dateText.setText(daily.playedToday ? `${today}  •  Next in ${countdown}` : `${today}  •  Ends in ${countdown}`);

    // Status pill
    let badgeText = 'NEW BOARD READY';
    let badgeFill = 0x184b7a;
    let badgeStroke = 0x5bc2ff;
    let badgeTextColor = '#bfe6ff';
    if (dailyIdx === null) {
      badgeText = 'UNAVAILABLE';
      badgeFill = 0x334155;
      badgeStroke = 0x64748b;
      badgeTextColor = '#cbd5e1';
    } else if (daily.atRisk) {
      badgeText = 'STREAK AT RISK';
      badgeFill = 0xffa726;
      badgeStroke = 0xffe082;
      badgeTextColor = '#1a1a2e';
    } else if (daily.playedToday) {
      badgeText = 'CLEARED TODAY';
      badgeFill = 0x1a543a;
      badgeStroke = 0x6ee7a0;
      badgeTextColor = '#a8ffd0';
    }
    ui.statusBadgeText.setText(badgeText).setColor(badgeTextColor);
    const badgeW = Math.max(120, ui.statusBadgeText.width + 24);
    ui.statusBadgeBg.clear();
    ui.statusBadgeBg.fillStyle(badgeFill, 0.96);
    ui.statusBadgeBg.fillRoundedRect(82, ui.cardY + 21, badgeW, 26, 10);
    ui.statusBadgeBg.lineStyle(1.8, badgeStroke, 0.88);
    ui.statusBadgeBg.strokeRoundedRect(82, ui.cardY + 21, badgeW, 26, 10);
    ui.statusBadgeText.setPosition(82 + badgeW * 0.5, ui.cardY + 34).setOrigin(0.5);

    ui.streakText.setText(String(daily.streak));
    ui.streakText.setColor(daily.atRisk ? '#ffd04d' : daily.streak > 0 ? '#ff964f' : '#8aa2c2');
    ui.bestStreakText.setText(`BEST ${daily.bestStreak}`);
    ui.freezeCountText.setText(String(daily.freezes));

    this.paintStarRow(ui.starRow, daily.playedToday ? (daily.lastStars ?? 0) : null);

    if (dailyIdx === null) {
      ui.button.setStyle({
        label: 'UNAVAILABLE',
        fill: 0x3b4e68,
        hoverFill: 0x3b4e68,
        stroke: 0x647894,
        textColor: '#a6b7ce',
        enabled: false,
      });
    } else if (daily.playedToday) {
      const starsGlyph = formatStarGlyphs(daily.lastStars ?? 0);
      ui.button.setStyle({
        label: `REPLAY ${starsGlyph}`,
        fill: 0x205491,
        hoverFill: 0x2b6cb5,
        stroke: 0xffd452,
        strokeAlpha: 0.92,
        textColor: '#fff8db',
        enabled: true,
      });
    } else {
      ui.button.setStyle({
        label: 'PLAY DAILY',
        fill: 0xe86428,
        hoverFill: 0xff7b3d,
        stroke: 0xffc166,
        strokeAlpha: 0.96,
        textColor: '#ffffff',
        enabled: true,
      });
    }
  }

  startDailyRefreshTimer() {
    if (this.dailyRefreshEvent) {
      this.dailyRefreshEvent.remove();
      this.dailyRefreshEvent = null;
    }
    this.dailyRefreshEvent = this.time.addEvent({
      delay: 60000,
      loop: true,
      callback: () => {
        if (!this.scene.isActive('MenuScene')) return;
        this.refreshDailyCard();
      },
    });
  }

  startDailyChallenge() {
    const today = utcDateString(Date.now());
    const pool = getSafeDailyPool();
    if (pool.length === 0) {
      this.refreshDailyCard();
      return;
    }
    const index = dailyLevelIndex(today, pool);
    this.todayDailyDate = today;
    this.todayDailyIndex = index;
    playSfx('select');
    this.scene.start('GameScene', {
      levelIndex: index,
      mode: 'daily',
      dailyDate: today,
    });
  }

  createProgressPanel(width) {
    this.createArcadePanel(width * 0.5, 476, width - 96, 128, {
      fill: 0x102545,
      stroke: 0x4ca8f5,
      strokeAlpha: 0.45,
      radius: 22,
    });

    this.progressText = this.add.text(84, 446, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '24px',
      color: '#f0f7ff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    this.progressStarsText = this.add.text(width - 84, 446, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '26px',
      color: '#ffd452',
      fontStyle: 'bold',
    }).setOrigin(1, 0.5);

    // Progress bar track (84..996 => width 912)
    this.add.rectangle(width * 0.5, 486, 912, 22, 0x071429, 0.95)
      .setStrokeStyle(2, 0x3e6d9e, 0.72);
    this.progressUnlockedFill = this.add.rectangle(84, 486, 0, 14, 0x2899e8, 0.55).setOrigin(0, 0.5);
    this.progressClearedFill = this.add.rectangle(84, 486, 0, 14, 0xff944d, 0.98).setOrigin(0, 0.5);

    // Strictly single-line subtext inside panel bottom (518 vs panel bottom 540)
    this.progressSubtext = this.add.text(width * 0.5, 518, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '18px',
      color: '#9ec4eb',
      align: 'center',
    }).setOrigin(0.5);
  }

  createLevelBrowser(width) {
    this.createArcadePanel(width * 0.5, 948, width - 96, 776, {
      fill: 0x0d203d,
      stroke: 0x4ca8f5,
      strokeAlpha: 0.4,
      radius: 26,
      highlightAlpha: 0.05,
    });

    this.browserSwipeBounds = new Phaser.Geom.Rectangle(54, 650, width - 108, 606);

    // Browser top bar (y = 606)
    this.browserRangeLabel = this.add.text(84, 606, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '23px',
      color: '#dfeaff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    // Page pill in center
    this.add.graphics()
      .fillStyle(0x163259, 0.95)
      .fillRoundedRect(width * 0.5 - 102, 584, 204, 44, 14)
      .lineStyle(2, 0x56b6ff, 0.65)
      .strokeRoundedRect(width * 0.5 - 102, 584, 204, 44, 14);
    this.pageLabel = this.add.text(width * 0.5, 606, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '21px',
      color: '#92d6ff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    // Frontier jump button & Gallery modal button
    this.frontierButton = this.createPillButton(764, 606, 166, 44, 'FRONTIER', {
      fill: 0x243b61,
      hoverFill: 0x305082,
      stroke: 0xffc94d,
      strokeAlpha: 0.88,
      textColor: '#ffdc75',
      fontSize: '18px',
      radius: 14,
      onClick: () => this.jumpToFrontier(),
    });

    this.galleryButton = this.createPillButton(928, 606, 138, 44, 'GALLERY', {
      fill: 0x133d5c,
      hoverFill: 0x1a537d,
      stroke: 0x27e2c9,
      strokeAlpha: 0.9,
      textColor: '#7af7e6',
      fontSize: '18px',
      radius: 14,
      onClick: () => this.openGallery(),
    });

    // Side circular arrow buttons (clear of cards)
    this.navButtons.sidePrev = this.createNavButton(86, 950, '<', () => this.shiftPage(-1));
    this.navButtons.sideNext = this.createNavButton(width - 86, 950, '>', () => this.shiftPage(1));

    // Pooled 6 card slots (rebound on every page change!)
    const startX = 332;
    const startY = 754;
    for (let slotIndex = 0; slotIndex < CARDS_PER_PAGE; slotIndex += 1) {
      const row = Math.floor(slotIndex / CARD_COLUMNS);
      const col = slotIndex % CARD_COLUMNS;
      const x = startX + col * CARD_GAP_X;
      const y = startY + row * CARD_GAP_Y;
      this.cardPool.push(this.createPooledCard(x, y));
    }

    // Bottom navigation bar replacing cramped 17-dot bar (y = 1286)
    this.navButtons.prev = this.createPillButton(212, 1286, 160, 44, '◀ PREV', {
      fill: 0x16345c,
      hoverFill: 0x204a80,
      stroke: 0x62beff,
      strokeAlpha: 0.72,
      fontSize: '18px',
      radius: 14,
      onClick: () => this.shiftPage(-1),
    });

    // Interactive segmented scrub bar (324..756 => width 432)
    const scrubX = width * 0.5;
    const scrubY = 1286;
    const scrubW = 412;
    this.pageScrubBounds = new Phaser.Geom.Rectangle(scrubX - scrubW * 0.5, scrubY - 22, scrubW, 44);
    this.pageScrubTrack = this.add.graphics();
    this.pageScrubTrack.fillStyle(0x07152b, 0.92);
    this.pageScrubTrack.fillRoundedRect(scrubX - scrubW * 0.5, scrubY - 8, scrubW, 16, 8);
    this.pageScrubTrack.lineStyle(2, 0x3b6fa3, 0.65);
    this.pageScrubTrack.strokeRoundedRect(scrubX - scrubW * 0.5, scrubY - 8, scrubW, 16, 8);
    this.pageScrubThumb = this.add.graphics();

    const scrubHit = this.add.zone(scrubX, scrubY, scrubW + 12, 46).setInteractive({ useHandCursor: true });
    scrubHit.on('pointerdown', (pointer) => {
      if (this.galleryOpen) return;
      const pageCount = this.getPageCount();
      const rel = Phaser.Math.Clamp((pointer.x - (scrubX - scrubW * 0.5)) / scrubW, 0, 0.9999);
      const targetPage = Math.floor(rel * pageCount);
      if (targetPage !== this.currentPage) {
        this.goToPage(targetPage);
      }
    });

    this.navButtons.next = this.createPillButton(width - 212, 1286, 160, 44, 'NEXT ▶', {
      fill: 0x16345c,
      hoverFill: 0x204a80,
      stroke: 0x62beff,
      strokeAlpha: 0.72,
      fontSize: '18px',
      radius: 14,
      onClick: () => this.shiftPage(1),
    });
  }

  createPooledCard(x, y) {
    const container = this.add.container(x, y);
    const glow = this.add.rectangle(0, 0, CARD_WIDTH + 12, CARD_HEIGHT + 12, 0x60c0ff, 0);
    const shadow = this.add.rectangle(0, 8, CARD_WIDTH, CARD_HEIGHT, 0x040b18, 0.42);
    const card = this.add.rectangle(0, 0, CARD_WIDTH, CARD_HEIGHT, 0x163154, 0.96)
      .setStrokeStyle(3.5, 0x5fbaff, 0.36);

    const number = this.add.text(-170, -56, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '21px',
      color: '#f5fbff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const milestoneStar = this.add.text(-42, -56, '★', {
      fontFamily: FONT_FAMILY,
      fontSize: '20px',
      color: '#ffd452',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const starRow = this.buildStarRow(132, -56, 10);

    const name = this.add.text(-170, -20, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '23px',
      color: '#d7ebff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const description = this.add.text(-170, 18, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '16px',
      color: '#b8d4f2',
      wordWrap: { width: 248, useAdvancedWrap: true },
      maxLines: 2,
    }).setOrigin(0, 0.5);

    const mechContainer = this.add.container(-170, 62);

    const meta = this.add.text(170, -18, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '21px',
      color: '#ffd47f',
      fontStyle: 'bold',
    }).setOrigin(1, 0.5);

    const bench = this.add.text(170, 14, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '17px',
      color: '#cde3fa',
    }).setOrigin(1, 0.5);

    const statusBg = this.add.graphics();
    const statusText = this.add.text(124, 62, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '13px',
      color: '#dfeaff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    // Single hit zone per pooled card — listeners bound ONCE!
    const hit = this.add.zone(0, 0, CARD_WIDTH + 10, CARD_HEIGHT + 10)
      .setInteractive({ useHandCursor: true });

    const slot = {
      levelIndex: -1,
      container,
      glow,
      shadow,
      card,
      number,
      milestoneStar,
      starRow,
      name,
      description,
      mechContainer,
      meta,
      bench,
      statusBg,
      statusText,
      hit,
      hovered: false,
    };

    hit.on('pointerover', () => {
      if (!slot.container.visible || slot.levelIndex < 0 || this.galleryOpen) return;
      slot.hovered = true;
      const unlocked = isLevelUnlocked(slot.levelIndex);
      const active = slot.levelIndex === gameState.selectedLevelIndex;
      slot.glow.setFillStyle(active ? 0xffa64d : unlocked ? 0x62beff : 0x5c7696, active ? 0.24 : 0.14);
      slot.shadow.setAlpha(0.52);
      slot.container.setScale(active ? 1.028 : 1.018);
    });

    hit.on('pointerout', () => {
      slot.hovered = false;
      if (slot.levelIndex < 0) return;
      const unlocked = isLevelUnlocked(slot.levelIndex);
      const active = slot.levelIndex === gameState.selectedLevelIndex;
      slot.glow.setFillStyle(active ? 0xff9d47 : 0x62beff, active && unlocked ? 0.2 : 0);
      slot.shadow.setAlpha(active ? 0.5 : 0.42);
      slot.container.setScale(active && unlocked ? 1.02 : 1);
    });

    hit.on('pointerdown', () => {
      if (!slot.container.visible || slot.levelIndex < 0 || this.galleryOpen) return;
      unlockAudio();
      playSfx('select');
      const idx = slot.levelIndex;
      if (!isLevelUnlocked(idx)) {
        this.setLockedStatus(idx);
        return;
      }
      setSelectedLevelIndex(idx, LEVELS.length);
      this.currentPage = this.getPageForLevel(idx);
      this.refreshLevelPicker();
    });

    container.add([
      glow,
      shadow,
      card,
      number,
      milestoneStar,
      ...starRow,
      name,
      description,
      mechContainer,
      meta,
      bench,
      statusBg,
      statusText,
      hit,
    ]);

    return slot;
  }

  bindPooledCard(slot, levelIndex, selectedIndex) {
    if (levelIndex < 0 || levelIndex >= LEVELS.length) {
      slot.levelIndex = -1;
      slot.container.setVisible(false);
      slot.hit.input.enabled = false;
      return;
    }

    const level = LEVELS[levelIndex];
    const unlocked = isLevelUnlocked(levelIndex);
    const completed = isLevelCompleted(levelIndex);
    const stars = completed ? getStarsForLevel(levelIndex) : null;
    const active = levelIndex === selectedIndex;

    slot.levelIndex = levelIndex;
    slot.container.setVisible(true);
    slot.hit.input.enabled = true;

    slot.card.setFillStyle(
      !unlocked ? 0x0d1d34 : active ? 0x1f3e69 : completed ? 0x143354 : 0x173154,
      !unlocked ? 0.78 : 0.97,
    );
    slot.card.setStrokeStyle(
      active ? 4.5 : 3,
      !unlocked ? 0x3b5678 : active ? 0xff9a44 : completed ? 0x56d18a : 0x5bb8ff,
      !unlocked ? 0.42 : active ? 0.98 : completed ? 0.82 : 0.44,
    );
    slot.glow.setFillStyle(
      active ? 0xff9d47 : 0x62beff,
      active && unlocked ? 0.2 : slot.hovered ? 0.14 : 0,
    );
    slot.shadow.setAlpha(active ? 0.5 : 0.42);
    slot.container.setScale(active && unlocked ? 1.02 : slot.hovered ? 1.018 : 1);

    slot.number.setText(`LEVEL ${levelIndex + 1}`);
    slot.number.setColor(!unlocked ? '#708aa8' : active ? '#ffd46e' : '#f0f7ff');

    if (level.milestone) {
      slot.milestoneStar.setVisible(true);
      slot.milestoneStar.setX(slot.number.x + slot.number.width + 8);
    } else {
      slot.milestoneStar.setVisible(false);
    }

    slot.name.setFontSize('23px');
    slot.name.setText(truncateText(level.name.toUpperCase(), 17));
    if (slot.name.width > 252) {
      slot.name.setFontSize('19px');
    }
    if (slot.name.width > 252) {
      slot.name.setText(truncateText(level.name.toUpperCase(), 14));
    }
    slot.name.setColor(!unlocked ? '#87a1c0' : active ? '#ffffff' : '#cfe6ff');

    slot.description.setText(level.description);
    slot.description.setColor(!unlocked ? '#6d88a8' : active ? '#d6eaff' : '#9fc2e6');

    slot.meta.setText(`${level.layout.length}×${level.layout[0].length}`);
    slot.meta.setColor(!unlocked ? '#6c85a3' : active ? '#ffd452' : '#ffcf75');

    slot.bench.setText(`${level.bench.length} pigs`);
    slot.bench.setColor(!unlocked ? '#647d99' : '#c6e0fa');

    // Status pill
    let sLabel = 'READY';
    let sFill = 0x1a4875;
    let sStroke = 0x5cb8ff;
    let sColor = '#bfe6ff';
    if (!unlocked) {
      sLabel = 'LOCKED';
      sFill = 0x1f3047;
      sStroke = 0x4b6585;
      sColor = '#8ea6c2';
    } else if (completed) {
      sLabel = 'CLEARED';
      sFill = 0x174d36;
      sStroke = 0x5be095;
      sColor = '#9dffca';
    }
    slot.statusBg.clear();
    slot.statusBg.fillStyle(sFill, 0.95);
    slot.statusBg.fillRoundedRect(76, 50, 96, 24, 9);
    slot.statusBg.lineStyle(1.6, sStroke, 0.85);
    slot.statusBg.strokeRoundedRect(76, 50, 96, 24, 9);
    slot.statusText.setText(sLabel).setColor(sColor);

    // Stars (supports pre-migration null clear as 1 faded star!)
    this.paintStarRow(slot.starRow, stars, { completedNoStars: unlocked && completed && stars === null });

    // Special mechanic pills
    this.renderMechanicPills(slot.mechContainer, level, {
      height: 21,
      fontSize: '10px',
      maxWidth: 238,
      gap: 6,
      alpha: unlocked ? 1 : 0.55,
    });
  }

  renderMechanicPills(container, level, options = {}) {
    container.removeAll(true);
    const {
      height = 24,
      fontSize = '12px',
      maxWidth = 560,
      gap = 8,
      alpha = 1,
    } = options;

    const badges = getMechanicBadges(level);
    let cursorX = 0;

    badges.forEach((badge) => {
      const txt = this.add.text(0, 0, badge.label, {
        fontFamily: FONT_FAMILY,
        fontSize,
        color: badge.text,
        fontStyle: 'bold',
      }).setOrigin(0.5);

      const pillW = Math.ceil(txt.width + (height >= 24 ? 22 : 14));
      if (cursorX + pillW > maxWidth && cursorX > 0) {
        txt.destroy();
        return;
      }

      const bg = this.add.graphics();
      bg.fillStyle(badge.fill, 0.95 * alpha);
      bg.fillRoundedRect(cursorX, -height * 0.5, pillW, height, height * 0.42);
      bg.lineStyle(1.5, badge.stroke, 0.85 * alpha);
      bg.strokeRoundedRect(cursorX, -height * 0.5, pillW, height, height * 0.42);

      txt.setPosition(cursorX + pillW * 0.5, 0).setAlpha(alpha);
      container.add([bg, txt]);
      cursorX += pillW + gap;
    });
  }

  createPreviewPanel(width) {
    this.createArcadePanel(width * 0.5, 1526, width - 96, 340, {
      fill: 0x102545,
      stroke: 0x4ca8f5,
      strokeAlpha: 0.48,
      radius: 26,
    });

    this.add.text(84, 1388, 'SELECTED BOARD', {
      fontFamily: FONT_FAMILY,
      fontSize: '16px',
      color: '#7fd0ff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    // Constrained previewTitle (max ~410px) so it never collides with right-aligned previewMeta
    this.previewTitle = this.add.text(84, 1428, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '30px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    this.previewMeta = this.add.text(676, 1418, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '19px',
      color: '#ffd47f',
      fontStyle: 'bold',
      align: 'right',
    }).setOrigin(1, 0.5);

    this.levelDescription = this.add.text(84, 1506, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '21px',
      color: '#c9def7',
      wordWrap: { width: 586, useAdvancedWrap: true },
      maxLines: 3,
    }).setOrigin(0, 0.5);

    this.previewMechContainer = this.add.container(84, 1580);

    // Bottom metadata strip (y = 1638)
    this.previewStarRow = this.buildStarRow(148, 1638, 15);

    // Best time pill
    const btContainer = this.add.container(354, 1638);
    const btBg = this.add.graphics();
    btBg.fillStyle(0x13355c, 0.95);
    btBg.fillRoundedRect(-88, -19, 176, 38, 12);
    btBg.lineStyle(2, 0x56beff, 0.65);
    btBg.strokeRoundedRect(-88, -19, 176, 38, 12);
    const btText = this.add.text(0, 0, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '18px',
      color: '#bde4ff',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    btContainer.add([btBg, btText]);
    this.previewBestTimePill = { container: btContainer, text: btText };

    // Preview status pill
    const stContainer = this.add.container(558, 1638);
    const stBg = this.add.graphics();
    const stText = this.add.text(0, 0, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '17px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    stContainer.add([stBg, stText]);
    this.previewStatusPill = { container: stContainer, bg: stBg, text: stText };

    // Right preview board frame
    this.previewBoard = this.add.container(852, 1526);
  }

  createFooter(width) {
    this.launchButton = this.createPillButton(width * 0.5, 1784, 580, 86, 'PLAY LEVEL 1', {
      fill: 0xff7a45,
      hoverFill: 0xff9161,
      stroke: 0xffd0a1,
      strokeAlpha: 0.95,
      textColor: '#ffffff',
      fontSize: '33px',
      radius: 22,
      onClick: () => this.startSelectedLevel(),
    });

    this.launchPulseTween = this.tweens.add({
      targets: this.launchButton.container,
      alpha: 0.92,
      yoyo: true,
      duration: 1200,
      repeat: -1,
    });

    this.helperText = this.add.text(
      width * 0.5,
      1866,
      'Tap a board • Swipe to turn pages • Enter to play • Esc closes gallery',
      {
        fontFamily: FONT_FAMILY,
        fontSize: '20px',
        color: '#9abbe0',
        align: 'center',
      },
    ).setOrigin(0.5);
  }

  createGalleryModal(width, height) {
    const container = this.add.container(0, 0).setDepth(100).setVisible(false);

    // Dim interactive scrim blocking clicks through to menu behind modal
    const scrim = this.add.rectangle(width * 0.5, height * 0.5, width, height, 0x040b18, 0.88)
      .setInteractive();

    // Modal body (984 × 1140, y: 390..1530)
    const modalW = 984;
    const modalH = 1140;
    const modalY = 960;
    const modalPanel = this.add.graphics();
    modalPanel.fillStyle(0x020710, 0.65);
    modalPanel.fillRoundedRect(width * 0.5 - modalW * 0.5, modalY - modalH * 0.5 + 14, modalW, modalH, 30);
    modalPanel.fillStyle(0x0d2140, 0.98);
    modalPanel.fillRoundedRect(width * 0.5 - modalW * 0.5, modalY - modalH * 0.5, modalW, modalH, 30);
    modalPanel.fillStyle(0x4cb8ff, 0.07);
    modalPanel.fillRoundedRect(width * 0.5 - modalW * 0.5 + 18, modalY - modalH * 0.5 + 10, modalW - 36, 98, 22);
    modalPanel.lineStyle(3.5, 0x4ec4ff, 0.72);
    modalPanel.strokeRoundedRect(width * 0.5 - modalW * 0.5, modalY - modalH * 0.5, modalW, modalH, 30);

    const title = this.add.text(92, 444, 'PIXEL ART GALLERY', {
      fontFamily: FONT_FAMILY,
      fontSize: '36px',
      color: '#ffd452',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    this.gallerySubtitle = this.add.text(92, 486, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '20px',
      color: '#9ad0ff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const closeBtn = this.createPillButton(926, 464, 142, 48, 'CLOSE', {
      fill: 0x2a3f60,
      hoverFill: 0x3b5782,
      stroke: 0xff8f70,
      strokeAlpha: 0.9,
      textColor: '#ffe6de',
      fontSize: '18px',
      radius: 14,
      onClick: () => {
        playSfx('select');
        this.closeGallery();
      },
    });

    container.add([scrim, modalPanel, title, this.gallerySubtitle, closeBtn.container]);

    // 5×2 pooled gallery cards
    this.gallerySwipeBounds = new Phaser.Geom.Rectangle(72, 560, 936, 728);
    const startX = 172;
    const startY = 740;
    for (let slot = 0; slot < GALLERY_PER_PAGE; slot += 1) {
      const col = slot % GALLERY_COLS;
      const row = Math.floor(slot / GALLERY_COLS);
      const card = this.createGalleryCard(startX + col * GALLERY_GAP_X, startY + row * GALLERY_GAP_Y);
      this.galleryCards.push(card);
      container.add(card.container);
    }

    this.galleryHintText = this.add.text(width * 0.5, 1344, 'Tap any unlocked artwork to launch its board.', {
      fontFamily: FONT_FAMILY,
      fontSize: '19px',
      color: '#9ac0e8',
    }).setOrigin(0.5);

    this.galleryNavButtons.prev = this.createPillButton(240, 1436, 168, 52, '← PREV', {
      fill: 0x16345c,
      hoverFill: 0x224f88,
      stroke: 0x62beff,
      strokeAlpha: 0.85,
      fontSize: '19px',
      radius: 16,
      onClick: () => this.shiftGalleryPage(-1),
    });

    const pagePillBg = this.add.graphics();
    pagePillBg.fillStyle(0x163259, 0.96);
    pagePillBg.fillRoundedRect(width * 0.5 - 110, 1410, 220, 52, 16);
    pagePillBg.lineStyle(2, 0x27e2c9, 0.72);
    pagePillBg.strokeRoundedRect(width * 0.5 - 110, 1410, 220, 52, 16);
    this.galleryPageLabel = this.add.text(width * 0.5, 1436, 'PAGE 1 / 5', {
      fontFamily: FONT_FAMILY,
      fontSize: '21px',
      color: '#8ef7e8',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.galleryNavButtons.next = this.createPillButton(width - 240, 1436, 168, 52, 'NEXT →', {
      fill: 0x16345c,
      hoverFill: 0x224f88,
      stroke: 0x62beff,
      strokeAlpha: 0.85,
      fontSize: '19px',
      radius: 16,
      onClick: () => this.shiftGalleryPage(1),
    });

    container.add([
      this.galleryHintText,
      this.galleryNavButtons.prev.container,
      pagePillBg,
      this.galleryPageLabel,
      this.galleryNavButtons.next.container,
    ]);

    this.galleryContainer = container;
  }

  createGalleryCard(x, y) {
    const container = this.add.container(x, y);
    const glow = this.add.rectangle(0, 0, GALLERY_CARD_W + 8, GALLERY_CARD_H + 8, 0x27e2c9, 0);
    const bg = this.add.rectangle(0, 0, GALLERY_CARD_W, GALLERY_CARD_H, 0x132b4d, 0.96)
      .setStrokeStyle(2.5, 0x4ca8f5, 0.45);

    const numText = this.add.text(-GALLERY_CARD_W * 0.5 + 12, -GALLERY_CARD_H * 0.5 + 18, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '15px',
      color: '#7fd0ff',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const mosaicFrame = this.add.rectangle(0, -34, 140, 140, 0x081529, 0.94)
      .setStrokeStyle(2, 0x3b6594, 0.6);
    const mosaicGraphics = this.add.graphics();
    const unknownText = this.add.text(0, -34, '?', {
      fontFamily: FONT_FAMILY,
      fontSize: '42px',
      color: '#3f6899',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    const nameText = this.add.text(0, 62, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '17px',
      color: '#f0f7ff',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: GALLERY_CARD_W - 18, useAdvancedWrap: true },
      maxLines: 2,
    }).setOrigin(0.5);

    const starRow = this.buildStarRow(0, 108, 9);

    const chipBg = this.add.graphics();
    const chipText = this.add.text(0, 140, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '12px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    const hit = this.add.zone(0, 0, GALLERY_CARD_W + 6, GALLERY_CARD_H + 6)
      .setInteractive({ useHandCursor: true });

    const entry = {
      levelIndex: -1,
      container,
      glow,
      bg,
      numText,
      mosaicGraphics,
      unknownText,
      nameText,
      starRow,
      chipBg,
      chipText,
      hit,
    };

    hit.on('pointerover', () => {
      if (!this.galleryOpen || !container.visible || entry.levelIndex < 0) return;
      const unlocked = isLevelUnlocked(entry.levelIndex);
      glow.setFillStyle(unlocked ? 0x27e2c9 : 0x5c7696, unlocked ? 0.22 : 0.08);
      container.setScale(unlocked ? 1.03 : 1.01);
    });
    hit.on('pointerout', () => {
      glow.setFillStyle(0x27e2c9, 0);
      container.setScale(1);
    });
    hit.on('pointerdown', () => {
      if (!this.galleryOpen || !container.visible || entry.levelIndex < 0) return;
      unlockAudio();
      playSfx('select');
      if (!isLevelUnlocked(entry.levelIndex)) {
        this.galleryHintText.setText(
          `Level ${entry.levelIndex + 1} is locked. Clear Level ${getHighestUnlockedLevelIndex(LEVELS.length) + 1} to unlock more.`,
        );
        return;
      }
      const targetIndex = entry.levelIndex;
      setSelectedLevelIndex(targetIndex, LEVELS.length);
      this.galleryOpen = false;
      this.scene.start('GameScene', { levelIndex: targetIndex, mode: 'campaign' });
    });

    container.add([
      glow,
      bg,
      numText,
      mosaicFrame,
      mosaicGraphics,
      unknownText,
      nameText,
      ...starRow,
      chipBg,
      chipText,
      hit,
    ]);

    return entry;
  }

  getGalleryPageCount() {
    return Math.max(1, Math.ceil(GALLERY_COUNT / GALLERY_PER_PAGE));
  }

  getGalleryUnlockedCount() {
    let count = 0;
    const end = Math.min(LEVELS.length, GALLERY_START_INDEX + GALLERY_COUNT);
    for (let i = GALLERY_START_INDEX; i < end; i += 1) {
      if (isLevelCompleted(i)) count += 1;
    }
    return count;
  }

  getGalleryStarsEarned() {
    let total = 0;
    const end = Math.min(LEVELS.length, GALLERY_START_INDEX + GALLERY_COUNT);
    for (let i = GALLERY_START_INDEX; i < end; i += 1) {
      total += getStarsForLevel(i) ?? 0;
    }
    return total;
  }

  openGallery() {
    if (!this.galleryContainer || this.galleryOpen) return;
    playSfx('select');
    this.galleryOpen = true;
    const unlockedCount = this.getGalleryUnlockedCount();
    track('gallery_open', { unlockedCount });

    const sel = Phaser.Math.Clamp(gameState.selectedLevelIndex ?? 0, 0, LEVELS.length - 1);
    if (sel >= GALLERY_START_INDEX && sel < GALLERY_START_INDEX + GALLERY_COUNT) {
      this.galleryPage = Math.floor((sel - GALLERY_START_INDEX) / GALLERY_PER_PAGE);
    }

    this.galleryContainer.setVisible(true);
    this.galleryHintText.setText('Tap any unlocked artwork to launch its board.');
    this.refreshGallery();
  }

  closeGallery() {
    if (!this.galleryContainer || !this.galleryOpen) return;
    this.galleryOpen = false;
    this.galleryContainer.setVisible(false);
  }

  shiftGalleryPage(direction) {
    if (!this.galleryOpen) return;
    const pages = this.getGalleryPageCount();
    if (pages <= 1) return;
    playSfx('select');
    this.galleryPage = Phaser.Math.Wrap(this.galleryPage + direction, 0, pages);
    this.refreshGallery();
  }

  refreshGallery() {
    const pages = this.getGalleryPageCount();
    const revealed = this.getGalleryUnlockedCount();
    const starsEarned = this.getGalleryStarsEarned();
    this.gallerySubtitle.setText(`${revealed} / ${GALLERY_COUNT} Revealed  •  ★ ${starsEarned} / ${GALLERY_COUNT * 3}`);
    this.galleryPageLabel.setText(`PAGE ${this.galleryPage + 1} / ${pages}`);

    const startOffset = this.galleryPage * GALLERY_PER_PAGE;
    this.galleryCards.forEach((entry, slot) => {
      const levelIndex = GALLERY_START_INDEX + startOffset + slot;
      if (levelIndex >= LEVELS.length || levelIndex >= GALLERY_START_INDEX + GALLERY_COUNT) {
        entry.levelIndex = -1;
        entry.container.setVisible(false);
        entry.hit.input.enabled = false;
        return;
      }

      const level = LEVELS[levelIndex];
      const unlocked = isLevelUnlocked(levelIndex);
      const completed = isLevelCompleted(levelIndex);
      const stars = completed ? getStarsForLevel(levelIndex) : null;

      entry.levelIndex = levelIndex;
      entry.container.setVisible(true);
      entry.hit.input.enabled = true;
      entry.container.setScale(1);
      entry.glow.setFillStyle(0x27e2c9, 0);

      entry.bg.setFillStyle(
        completed ? 0x16385e : unlocked ? 0x163252 : 0x0d1e36,
        completed ? 0.98 : unlocked ? 0.94 : 0.85,
      );
      entry.bg.setStrokeStyle(
        2.5,
        completed ? 0x5be095 : unlocked ? 0xffc857 : 0x385578,
        completed ? 0.86 : unlocked ? 0.8 : 0.48,
      );

      entry.numText.setText(`#${levelIndex + 1}`);
      entry.numText.setColor(completed ? '#9dffca' : unlocked ? '#ffdc75' : '#6f89ab');

      // Draw pixel art mosaic (colorful if cleared, dark silhouette otherwise)
      this.drawGalleryMosaic(entry.mosaicGraphics, level, 0, -34, 126, completed);
      entry.unknownText.setVisible(!completed);

      entry.nameText.setText(completed ? truncateText(level.name, 16) : '???');
      entry.nameText.setColor(completed ? '#f4f9ff' : unlocked ? '#b8cee8' : '#607b9e');

      this.paintStarRow(entry.starRow, stars, { completedNoStars: completed && stars === null });

      let cLabel = 'LOCKED';
      let cFill = 0x1e2e44;
      let cStroke = 0x4b6585;
      let cColor = '#8ea6c2';
      if (completed) {
        cLabel = 'REPLAY';
        cFill = 0x164e36;
        cStroke = 0x5be095;
        cColor = '#9dffca';
      } else if (unlocked) {
        cLabel = 'READY';
        cFill = 0x244675;
        cStroke = 0xffc857;
        cColor = '#ffe394';
      }
      entry.chipBg.clear();
      entry.chipBg.fillStyle(cFill, 0.96);
      entry.chipBg.fillRoundedRect(-44, 129, 88, 22, 9);
      entry.chipBg.lineStyle(1.4, cStroke, 0.85);
      entry.chipBg.strokeRoundedRect(-44, 129, 88, 22, 9);
      entry.chipText.setText(cLabel).setColor(cColor);
    });
  }

  drawGalleryMosaic(graphics, level, cx, cy, maxSize, revealed) {
    graphics.clear();
    const layout = level?.layout;
    if (!Array.isArray(layout) || layout.length === 0 || !Array.isArray(layout[0])) {
      return;
    }
    const rows = layout.length;
    const cols = layout[0].length;
    const cellSize = Math.max(4, Math.floor(Math.min(maxSize / cols, maxSize / rows)));
    const boardW = cols * cellSize;
    const boardH = rows * cellSize;
    const startX = cx - boardW * 0.5;
    const startY = cy - boardH * 0.5;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const color = layout[r][c];
        if (color === null) continue;
        const px = startX + c * cellSize;
        const py = startY + r * cellSize;
        if (revealed) {
          const theme = getColorTheme(color);
          graphics.fillStyle(theme.fill, 1);
          graphics.fillRoundedRect(px + 0.5, py + 0.5, Math.max(2, cellSize - 1), Math.max(2, cellSize - 1), 2);
          graphics.fillStyle(0xffffff, 0.18);
          graphics.fillRect(px + 1, py + 1, Math.max(1, cellSize - 2), Math.max(1, Math.floor(cellSize * 0.25)));
        } else {
          graphics.fillStyle(0x162f52, 0.95);
          graphics.fillRect(px + 0.5, py + 0.5, Math.max(2, cellSize - 1), Math.max(2, cellSize - 1));
          graphics.lineStyle(1, 0x2d5385, 0.45);
          graphics.strokeRect(px + 0.5, py + 0.5, Math.max(2, cellSize - 1), Math.max(2, cellSize - 1));
        }
      }
    }
  }

  registerKey(eventName, handler) {
    if (!this.input?.keyboard) return;
    this.input.keyboard.on(eventName, handler);
    this.registeredKeyHandlers.push({ eventName, handler });
  }

  registerInput(eventName, handler) {
    if (!this.input) return;
    this.input.on(eventName, handler);
    this.registeredInputHandlers.push({ eventName, handler });
  }

  registerScale(eventName, handler) {
    if (!this.scale) return;
    this.scale.on(eventName, handler);
    this.registeredScaleHandlers.push({ eventName, handler });
  }

  bindInput() {
    this.registerScale('enterfullscreen', () => {
      this.fullScreenHint?.setText('Press Esc to exit fullscreen');
    });
    this.registerScale('leavefullscreen', () => {
      this.fullScreenHint?.setText('Press F for fullscreen');
    });

    this.registerKey('keydown-LEFT', () => {
      unlockAudio();
      if (this.galleryOpen) {
        this.shiftGalleryPage(-1);
        return;
      }
      this.changeSelectedLevel(-1);
    });
    this.registerKey('keydown-RIGHT', () => {
      unlockAudio();
      if (this.galleryOpen) {
        this.shiftGalleryPage(1);
        return;
      }
      this.changeSelectedLevel(1);
    });
    this.registerKey('keydown-UP', () => {
      if (this.galleryOpen) return;
      unlockAudio();
      this.changeSelectedLevel(-CARD_COLUMNS);
    });
    this.registerKey('keydown-DOWN', () => {
      if (this.galleryOpen) return;
      unlockAudio();
      this.changeSelectedLevel(CARD_COLUMNS);
    });
    this.registerKey('keydown-PAGEDOWN', () => {
      if (this.galleryOpen) return;
      unlockAudio();
      this.shiftPage(1);
    });
    this.registerKey('keydown-PAGEUP', () => {
      if (this.galleryOpen) return;
      unlockAudio();
      this.shiftPage(-1);
    });
    this.registerKey('keydown-SPACE', () => {
      if (this.galleryOpen) return;
      unlockAudio();
      this.startSelectedLevel();
    });
    this.registerKey('keydown-ENTER', () => {
      if (this.galleryOpen) return;
      unlockAudio();
      this.startSelectedLevel();
    });
    this.registerKey('keydown-F', () => {
      if (this.scale.isFullscreen) {
        this.scale.stopFullscreen();
      } else {
        this.scale.startFullscreen();
      }
    });
    this.registerKey('keydown-ESC', () => {
      if (this.galleryOpen) {
        playSfx('select');
        this.closeGallery();
      }
    });

    this.registerInput('pointerdown', (pointer) => {
      unlockAudio();
      const bounds = this.galleryOpen ? this.gallerySwipeBounds : this.browserSwipeBounds;
      if (bounds && bounds.contains(pointer.x, pointer.y)) {
        this.browserSwipeStart = { x: pointer.x, y: pointer.y, inGallery: this.galleryOpen };
      } else {
        this.browserSwipeStart = null;
      }
    });

    this.registerInput('pointerup', (pointer) => {
      if (!this.browserSwipeStart) return;
      const { x: startX, y: startY, inGallery } = this.browserSwipeStart;
      this.browserSwipeStart = null;

      if (inGallery !== this.galleryOpen) return;
      const bounds = inGallery ? this.gallerySwipeBounds : this.browserSwipeBounds;
      if (!bounds || !bounds.contains(pointer.x, pointer.y)) return;

      const deltaX = pointer.x - startX;
      const deltaY = pointer.y - startY;
      if (Math.abs(deltaX) < 70 || Math.abs(deltaX) < Math.abs(deltaY)) return;

      const direction = deltaX < 0 ? 1 : -1;
      if (inGallery) {
        this.shiftGalleryPage(direction);
      } else {
        this.shiftPage(direction);
      }
    });
  }

  buildStarRow(x, y, size = 14) {
    const style = {
      fontFamily: FONT_FAMILY,
      fontSize: `${Math.round(size * 1.6)}px`,
      fontStyle: 'bold',
    };
    const spacing = size * 1.55;
    const star1 = this.add.text(x - spacing, y, '☆', { ...style, color: '#4d6b91' }).setOrigin(0.5);
    const star2 = this.add.text(x, y, '☆', { ...style, color: '#4d6b91' }).setOrigin(0.5);
    const star3 = this.add.text(x + spacing, y, '☆', { ...style, color: '#4d6b91' }).setOrigin(0.5);
    return [star1, star2, star3];
  }

  paintStarRow(stars, earned, options = {}) {
    const { completedNoStars = false, visible = true } = options;
    stars.forEach((s, i) => {
      s.setVisible(visible);
      if (!visible) return;

      if (completedNoStars) {
        // Pre-migration completion (stars: null): render one clearly faded star
        if (i === 0) {
          s.setText('★').setColor('#9e8c52').setAlpha(0.65);
        } else {
          s.setText('☆').setColor('#547299').setAlpha(0.65);
        }
        return;
      }

      if (earned === null || earned === undefined) {
        s.setText('☆').setColor('#4d6b91').setAlpha(0.68);
      } else {
        const filled = i < earned;
        s.setText(filled ? '★' : '☆').setColor(filled ? '#ffd452' : '#56759c').setAlpha(filled ? 1 : 0.8);
      }
    });
  }

  createNavButton(x, y, label, onClick) {
    const container = this.add.container(x, y);
    const shadow = this.add.circle(0, 6, 30, 0x040b18, 0.42);
    const circle = this.add.circle(0, 0, 30, 0x183966, 0.98).setStrokeStyle(3, 0x62beff, 0.72);
    const text = this.add.text(0, -2, label, {
      fontFamily: FONT_FAMILY,
      fontSize: '32px',
      color: '#e8f4ff',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    const zone = this.add.zone(0, 0, 74, 110).setInteractive({ useHandCursor: true });

    zone.on('pointerover', () => {
      if (this.galleryOpen) return;
      circle.setFillStyle(0x265491, 1);
      circle.setStrokeStyle(3, 0xffd452, 0.95);
      container.setScale(1.06);
    });
    zone.on('pointerout', () => {
      circle.setFillStyle(0x183966, 0.98);
      circle.setStrokeStyle(3, 0x62beff, 0.72);
      container.setScale(1);
    });
    zone.on('pointerdown', () => {
      if (this.galleryOpen) return;
      unlockAudio();
      if (onClick) onClick();
    });

    container.add([shadow, circle, text, zone]);
    return { container, shadow, circle, text, zone };
  }

  getPageCount() {
    return Math.max(1, Math.ceil(LEVELS.length / CARDS_PER_PAGE));
  }

  getPageForLevel(levelIndex) {
    return Math.floor(levelIndex / CARDS_PER_PAGE);
  }

  goToPage(pageIndex) {
    const pageCount = this.getPageCount();
    this.currentPage = Phaser.Math.Wrap(pageIndex, 0, pageCount);
    playSfx('select');
    const firstIndex = this.currentPage * CARDS_PER_PAGE;
    const highestUnlocked = getHighestUnlockedLevelIndex(LEVELS.length);
    const targetIndex = Phaser.Math.Clamp(firstIndex, 0, highestUnlocked);
    setSelectedLevelIndex(targetIndex, LEVELS.length);
    this.refreshLevelPicker();
  }

  shiftPage(direction) {
    const pageCount = this.getPageCount();
    if (pageCount <= 1) return;
    this.goToPage(this.currentPage + direction);
  }

  jumpToFrontier() {
    const highestUnlocked = getHighestUnlockedLevelIndex(LEVELS.length);
    playSfx('select');
    setSelectedLevelIndex(highestUnlocked, LEVELS.length);
    this.currentPage = this.getPageForLevel(highestUnlocked);
    this.refreshLevelPicker();
  }

  changeSelectedLevel(direction) {
    const highestUnlocked = getHighestUnlockedLevelIndex(LEVELS.length);
    const prev = gameState.selectedLevelIndex ?? 0;
    const next = Phaser.Math.Clamp(prev + direction, 0, highestUnlocked);
    if (next !== prev) {
      playSfx('select');
    }
    setSelectedLevelIndex(next, LEVELS.length);
    this.currentPage = this.getPageForLevel(next);
    this.refreshLevelPicker();
  }

  updatePageScrubThumb(pageCount) {
    if (!this.pageScrubThumb || !this.pageScrubBounds) return;
    this.pageScrubThumb.clear();
    const { x: trackX, width: trackW } = this.pageScrubBounds;
    const thumbW = Math.max(26, trackW / Math.max(1, pageCount));
    const maxOffset = Math.max(0, trackW - thumbW);
    const ratio = pageCount > 1 ? this.currentPage / (pageCount - 1) : 0;
    const thumbX = trackX + maxOffset * ratio;

    // Subtle step tick marks
    this.pageScrubThumb.fillStyle(0x7cc8ff, 0.22);
    for (let i = 1; i < pageCount; i += 1) {
      const tx = trackX + (trackW * i) / pageCount;
      this.pageScrubThumb.fillRect(tx - 0.5, 1282, 1, 8);
    }

    // Active thumb
    this.pageScrubThumb.fillStyle(0xff8f45, 1);
    this.pageScrubThumb.fillRoundedRect(thumbX, 1276, thumbW, 20, 10);
    this.pageScrubThumb.lineStyle(2, 0xffdba6, 0.9);
    this.pageScrubThumb.strokeRoundedRect(thumbX, 1276, thumbW, 20, 10);
  }

  refreshLevelPicker() {
    const selectedIndex = Phaser.Math.Clamp(gameState.selectedLevelIndex ?? 0, 0, LEVELS.length - 1);
    const selectedLevel = LEVELS[selectedIndex];
    const pageCount = this.getPageCount();
    const pageStart = this.currentPage * CARDS_PER_PAGE;
    const pageEnd = Math.min(LEVELS.length, pageStart + CARDS_PER_PAGE);

    // Rebind the 6 pooled cards for the current page
    this.cardPool.forEach((slot, slotIndex) => {
      const levelIndex = pageStart + slotIndex;
      this.bindPooledCard(slot, levelIndex, selectedIndex);
    });

    this.browserRangeLabel.setText(`LEVELS ${pageStart + 1} – ${pageEnd}`);
    this.pageLabel.setText(`PAGE ${this.currentPage + 1} / ${pageCount}`);
    this.updatePageScrubThumb(pageCount);

    const hasPages = pageCount > 1;
    this.navButtons.sidePrev.container.setAlpha(hasPages ? 1 : 0.3);
    this.navButtons.sideNext.container.setAlpha(hasPages ? 1 : 0.3);
    this.navButtons.prev.setStyle({ enabled: hasPages });
    this.navButtons.next.setStyle({ enabled: hasPages });

    // Progress panel & Total Stars
    const unlockedCount = Math.min(gameState.unlockedLevelCount, LEVELS.length);
    const clearedCount = gameState.completedLevels.length;
    const totalStars = getTotalStars();
    const maxStars = LEVELS.length * 3;
    const unlockedRatio = Phaser.Math.Clamp(unlockedCount / LEVELS.length, 0, 1);
    const clearedRatio = Phaser.Math.Clamp(clearedCount / LEVELS.length, 0, 1);
    this.progressUnlockedFill.width = 912 * unlockedRatio;
    this.progressClearedFill.width = 912 * clearedRatio;

    this.progressText.setText(`Unlocked ${unlockedCount} / ${LEVELS.length}  •  Cleared ${clearedCount}`);
    this.progressStarsText.setText(`★ ${totalStars} / ${maxStars}`);

    const frontierIndex = getHighestUnlockedLevelIndex(LEVELS.length);
    const frontierName = truncateText(LEVELS[frontierIndex]?.name ?? '', 22);
    const rawSubtext = frontierIndex < GALLERY_START_INDEX
      ? `Frontier: Level ${frontierIndex + 1} (${frontierName})  •  Pixel Art Gallery unlocks at Level 51`
      : `Frontier: Level ${frontierIndex + 1} (${frontierName})  •  Gallery: ${this.getGalleryUnlockedCount()} / ${GALLERY_COUNT} revealed`;
    this.progressSubtext.setText(truncateText(rawSubtext, 78));

    // Preview panel
    const completed = isLevelCompleted(selectedIndex);
    const stars = completed ? getStarsForLevel(selectedIndex) : null;
    const bestTimeMs = getBestTimeForLevel(selectedIndex);
    const bestTimeStr = formatBestTime(bestTimeMs);

    this.previewTitle.setFontSize('30px');
    this.previewTitle.setText(truncateText(`LVL ${selectedIndex + 1} • ${selectedLevel.name.toUpperCase()}`, 26));
    if (this.previewTitle.width > 420) {
      this.previewTitle.setFontSize('25px');
    }
    if (this.previewTitle.width > 420) {
      this.previewTitle.setText(truncateText(`LVL ${selectedIndex + 1} • ${selectedLevel.name.toUpperCase()}`, 21));
    }
    this.previewMeta.setText(
      bestTimeStr
        ? `${selectedLevel.layout.length}×${selectedLevel.layout[0].length} • ${selectedLevel.bench.length} pigs\nBEST ${bestTimeStr}`
        : `${selectedLevel.layout.length}×${selectedLevel.layout[0].length}\n${selectedLevel.bench.length} pigs loaded`,
    );
    this.levelDescription.setText(selectedLevel.description);
    this.renderMechanicPills(this.previewMechContainer, selectedLevel, {
      height: 28,
      fontSize: '13px',
      maxWidth: 580,
      gap: 8,
    });
    this.drawBoardPreview(selectedLevel);
    this.paintStarRow(this.previewStarRow, stars, {
      completedNoStars: completed && stars === null,
      visible: true,
    });

    if (bestTimeStr) {
      this.previewBestTimePill.container.setVisible(true);
      this.previewBestTimePill.text.setText(`BEST  ${bestTimeStr}`);
    } else {
      this.previewBestTimePill.container.setVisible(false);
    }

    this.updatePreviewStatusPill(
      completed ? 'CLEARED' : 'READY',
      completed ? 0x174d36 : 0x1a4875,
      completed ? 0x5be095 : 0x5cb8ff,
      completed ? '#9dffca' : '#bfe6ff',
    );

    this.launchButton.setStyle({
      label: `PLAY LEVEL ${selectedIndex + 1}`,
      fill: 0xff7a45,
      hoverFill: 0xff9161,
      stroke: 0xffd0a1,
      textColor: '#ffffff',
      enabled: true,
    });
    if (this.launchPulseTween && this.launchPulseTween.isPaused()) {
      this.launchPulseTween.resume();
    }
    this.helperText.setText('Tap a board • Swipe to turn pages • Enter to play • Esc closes gallery');

    gameState.notes = [
      `Selected Level ${selectedIndex + 1}: ${selectedLevel.name}.`,
      `Unlocked ${unlockedCount}/${LEVELS.length} levels. Completed ${clearedCount}. Total stars ${totalStars}/${maxStars}.`,
      `Viewing page ${this.currentPage + 1} of ${pageCount} in the pooled level browser.`,
    ];
  }

  updatePreviewStatusPill(label, fill, stroke, textColor) {
    if (!this.previewStatusPill) return;
    const { bg, text } = this.previewStatusPill;
    bg.clear();
    bg.fillStyle(fill, 0.96);
    bg.fillRoundedRect(-72, -19, 144, 38, 12);
    bg.lineStyle(2, stroke, 0.85);
    bg.strokeRoundedRect(-72, -19, 144, 38, 12);
    text.setText(label).setColor(textColor);
  }

  setLockedStatus(index) {
    const highestUnlocked = getHighestUnlockedLevelIndex(LEVELS.length);
    this.previewTitle.setFontSize('30px');
    this.previewTitle.setText(truncateText(`LVL ${index + 1} • LOCKED`, 26));
    this.previewMeta.setText('Clear frontier\nto unlock');
    this.levelDescription.setText(
      `Level ${index + 1} is still locked. Clear Level ${highestUnlocked + 1} to unlock the next board.`,
    );
    this.previewMechContainer.removeAll(true);
    // Explicitly hide stars & best time so previous level data never bleeds onto locked preview!
    this.paintStarRow(this.previewStarRow, null, { visible: false });
    this.previewBestTimePill.container.setVisible(false);
    this.updatePreviewStatusPill('LOCKED', 0x26354d, 0x5c7596, '#a0b6d1');
    this.drawLockedPreview();

    if (this.launchPulseTween && !this.launchPulseTween.isPaused()) {
      this.launchPulseTween.pause();
    }
    this.launchButton.setStyle({
      label: 'LEVEL LOCKED',
      fill: 0x435670,
      hoverFill: 0x435670,
      stroke: 0x6f85a3,
      textColor: '#b8c8dc',
      enabled: false,
    });
    this.helperText.setText('Beat the highest unlocked level to open the next board.');
    gameState.notes = [
      `Level ${index + 1} is locked.`,
      `Unlocked ${gameState.unlockedLevelCount}/${LEVELS.length} levels. Completed ${gameState.completedLevels.length}.`,
      'Beat the current frontier level to unlock more handcrafted boards.',
    ];
  }

  startSelectedLevel() {
    const selectedLevel = Phaser.Math.Clamp(gameState.selectedLevelIndex ?? 0, 0, LEVELS.length - 1);
    if (!isLevelUnlocked(selectedLevel)) {
      this.setLockedStatus(selectedLevel);
      return;
    }

    playSfx('select');
    gameState.notes = [
      `Starting Level ${selectedLevel + 1} from the menu browser.`,
      'Gameplay includes multi-level boards, queue launches, bench columns, and result states.',
    ];
    this.scene.start('GameScene', { levelIndex: selectedLevel, mode: 'campaign' });
  }

  drawBoardPreview(level) {
    this.previewBoard.removeAll(true);
    const rows = level.layout.length;
    const cols = level.layout[0].length;
    const maxPreview = 224;
    const cellSize = Math.max(10, Math.floor(Math.min(maxPreview / cols, maxPreview / rows)));
    const boardWidth = cols * cellSize;
    const boardHeight = rows * cellSize;
    const offsetX = -boardWidth * 0.5;
    const offsetY = -boardHeight * 0.5;

    const frame = this.add.rectangle(0, 0, boardWidth + 30, boardHeight + 30, 0x071429, 0.94)
      .setStrokeStyle(3, 0x5cb8ff, 0.42);
    this.previewBoard.add(frame);

    const emblemGraphics = this.add.graphics();
    const specialGraphics = this.add.graphics();

    const armoredSet = new Set(
      (level.armoredCells ?? []).map((cell) => `${cell.row},${cell.col}`),
    );
    const mysterySet = new Set(
      (level.mysteryCells ?? []).map((cell) => `${cell.row},${cell.col}`),
    );
    const powerSet = new Set(
      (level.powerCells ?? []).map((cell) => `${cell.row},${cell.col}`),
    );
    const frozenCols = new Set(
      (level.frozenColumns ?? [])
        .map((entry) => (typeof entry === 'number' ? entry : entry?.col))
        .filter((colIdx) => Number.isInteger(colIdx)),
    );
    const mysteryLabels = [];

    if (frozenCols.size > 0) {
      frozenCols.forEach((colIdx) => {
        if (colIdx >= 0 && colIdx < cols) {
          specialGraphics.fillStyle(0x5be7ff, 0.14);
          specialGraphics.fillRect(offsetX + colIdx * cellSize, offsetY - 4, cellSize, boardHeight + 8);
        }
      });
    }

    level.layout.forEach((row, rowIndex) => {
      row.forEach((color, colIndex) => {
        if (color === null) return;
        const x = offsetX + colIndex * cellSize + cellSize * 0.5;
        const y = offsetY + rowIndex * cellSize + cellSize * 0.5;
        const hasTheme = Object.prototype.hasOwnProperty.call(COLOR_THEMES, color);
        const theme = getColorTheme(color);
        const cellKey = `${rowIndex},${colIndex}`;

        if (hasTheme && this.textures.exists(theme.cubeTexture)) {
          const plate = this.add.rectangle(x, y + 1, cellSize - 1, cellSize - 1, 0x0d233f, 0.72)
            .setStrokeStyle(1, theme.fill, 0.14);
          const cube = this.add.image(x, y, theme.cubeTexture)
            .setDisplaySize(cellSize - 2, cellSize - 2);
          this.previewBoard.add([plate, cube]);
        } else {
          const fallback = this.add.rectangle(x, y, cellSize - 2, cellSize - 2, theme.fill, 1)
            .setStrokeStyle(1, theme.stroke, 0.8);
          this.previewBoard.add(fallback);
        }

        if (mysterySet.has(cellKey)) {
          specialGraphics.fillStyle(0x4f2c7f, 0.78);
          specialGraphics.fillRoundedRect(
            x - cellSize * 0.42,
            y - cellSize * 0.42,
            cellSize * 0.84,
            cellSize * 0.84,
            3,
          );
          if (cellSize >= 14) {
            const qMark = this.add.text(x, y, '?', {
              fontFamily: FONT_FAMILY,
              fontSize: `${Math.max(10, Math.floor(cellSize * 0.62))}px`,
              color: '#f2e0ff',
              fontStyle: 'bold',
            }).setOrigin(0.5);
            mysteryLabels.push(qMark);
          }
        } else if (cellSize >= 14) {
          const emblemSize = Math.max(3, Math.floor(cellSize * 0.22));
          drawColorEmblem(
            emblemGraphics,
            theme.shape,
            x,
            y,
            emblemSize,
            getEmblemContrastColor(theme),
            0.78,
          );
        }

        if (armoredSet.has(cellKey)) {
          specialGraphics.lineStyle(2, 0xe2f2ff, 0.9);
          specialGraphics.strokeRect(
            x - cellSize * 0.44,
            y - cellSize * 0.44,
            cellSize * 0.88,
            cellSize * 0.88,
          );
        }
        if (powerSet.has(cellKey)) {
          specialGraphics.fillStyle(0xffd452, 1);
          specialGraphics.fillCircle(x + cellSize * 0.28, y - cellSize * 0.28, Math.max(2.5, cellSize * 0.14));
        }
      });
    });

    this.previewBoard.add([emblemGraphics, specialGraphics, ...mysteryLabels]);
  }

  drawLockedPreview() {
    this.previewBoard.removeAll(true);
    const frame = this.add.rectangle(0, 0, 232, 232, 0x071429, 0.92)
      .setStrokeStyle(3, 0x456284, 0.46);
    const text = this.add.text(0, -10, 'LOCKED', {
      fontFamily: FONT_FAMILY,
      fontSize: '28px',
      color: '#8aa4c4',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    const hint = this.add.text(0, 26, 'Clear frontier board', {
      fontFamily: FONT_FAMILY,
      fontSize: '17px',
      color: '#637fa1',
    }).setOrigin(0.5);
    this.previewBoard.add([frame, text, hint]);
  }

  handleShutdown() {
    this.tweens?.killAll();
    this.launchPulseTween = null;
    if (this.dailyRefreshEvent) {
      this.dailyRefreshEvent.remove();
      this.dailyRefreshEvent = null;
    }

    if (this.input?.keyboard) {
      this.registeredKeyHandlers.forEach(({ eventName, handler }) => {
        this.input.keyboard.off(eventName, handler);
      });
    }
    this.registeredKeyHandlers = [];

    if (this.input) {
      this.registeredInputHandlers.forEach(({ eventName, handler }) => {
        this.input.off(eventName, handler);
      });
    }
    this.registeredInputHandlers = [];

    if (this.scale) {
      this.registeredScaleHandlers.forEach(({ eventName, handler }) => {
        this.scale.off(eventName, handler);
      });
    }
    this.registeredScaleHandlers = [];

    this.cardPool = [];
    this.galleryCards = [];
    this.galleryOpen = false;
  }
}
