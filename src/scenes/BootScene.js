import Phaser from 'phaser';
import { gameState } from '../state/gameState.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
    this.loadingUI = null;
    this.handleLoadProgress = null;
    this.handleLoadComplete = null;
  }

  preload() {
    gameState.currentScene = 'BootScene';
    gameState.phase = 'booting';

    this.createLoadingScreen();

    this.load.image('pig-red', '/assets/premium/pig-red.png');
    this.load.image('pig-yellow', '/assets/premium/pig-yellow.png');
    this.load.image('pig-green', '/assets/premium/pig-green.png');
    this.load.image('pig-red-back', '/assets/premium/pig-red-back-premium.png');
    this.load.image('pig-red-left', '/assets/premium/pig-red-left-premium.png');
    this.load.image('pig-red-right', '/assets/premium/pig-red-right-premium.png');
    this.load.image('pig-yellow-back', '/assets/premium/pig-yellow-back-premium.png');
    this.load.image('pig-yellow-left', '/assets/premium/pig-yellow-left-premium.png');
    // Note: `pig-yellow-right` is intentionally omitted; GameScene falls back to `pig-yellow-left` flipped horizontally.
    this.load.image('pig-green-back', '/assets/premium/pig-green-back-premium.png');
    this.load.image('pig-green-left', '/assets/premium/pig-green-left-premium.png');
    this.load.image('pig-green-right', '/assets/premium/pig-green-right-premium.png');
    this.load.image('pig-blue', '/assets/premium/pig-blue.png');
    this.load.image('pig-blue-back', '/assets/premium/pig-blue-back-premium.png');
    this.load.image('pig-blue-left', '/assets/premium/pig-blue-left-premium.png');
    this.load.image('pig-blue-right', '/assets/premium/pig-blue-right-premium.png');
    this.load.image('pig-brown', '/assets/premium/pig-brown.png');
    this.load.image('pig-brown-back', '/assets/premium/pig-brown-back-premium.png');
    this.load.image('pig-brown-left', '/assets/premium/pig-brown-left-premium.png');
    this.load.image('pig-brown-right', '/assets/premium/pig-brown-right-premium.png');
    this.load.image('pig-pink', '/assets/premium/pig-pink.png');
    this.load.image('pig-pink-back', '/assets/premium/pig-pink-back-premium.png');
    this.load.image('pig-pink-left', '/assets/premium/pig-pink-left-premium.png');
    this.load.image('pig-pink-right', '/assets/premium/pig-pink-right-premium.png');
    this.load.image('pig-white', '/assets/premium/pig-white.png');
    this.load.image('pig-white-back', '/assets/premium/pig-white-back-premium.png');
    this.load.image('pig-white-left', '/assets/premium/pig-white-left-premium.png');
    this.load.image('pig-white-right', '/assets/premium/pig-white-right-premium.png');
    this.load.image('pig-black', '/assets/premium/pig-black.png');
    this.load.image('pig-black-back', '/assets/premium/pig-black-back-premium.png');
    this.load.image('pig-black-left', '/assets/premium/pig-black-left-premium.png');
    this.load.image('pig-black-right', '/assets/premium/pig-black-right-premium.png');
    this.load.image('pig-gray', '/assets/premium/pig-gray.png');
    this.load.image('pig-gray-back', '/assets/premium/pig-gray-back-premium.png');
    this.load.image('pig-gray-left', '/assets/premium/pig-gray-left-premium.png');
    this.load.image('pig-gray-right', '/assets/premium/pig-gray-right-premium.png');
    this.load.image('pig-tan', '/assets/premium/pig-tan.png');
    this.load.image('pig-tan-back', '/assets/premium/pig-tan-back-premium.png');
    this.load.image('pig-tan-left', '/assets/premium/pig-tan-left-premium.png');
    this.load.image('pig-tan-right', '/assets/premium/pig-tan-right-premium.png');
    this.load.image('pig-orange', '/assets/premium/pig-orange.png');
    this.load.image('pig-orange-back', '/assets/premium/pig-orange-back-premium.png');
    this.load.image('pig-orange-left', '/assets/premium/pig-orange-left-premium.png');
    this.load.image('pig-orange-right', '/assets/premium/pig-orange-right-premium.png');
    this.load.image('pig-purple', '/assets/premium/pig-purple.png');
    this.load.image('pig-purple-back', '/assets/premium/pig-purple-back-premium.png');
    this.load.image('pig-purple-left', '/assets/premium/pig-purple-left-premium.png');
    this.load.image('pig-purple-right', '/assets/premium/pig-purple-right-premium.png');
    this.load.image('pig-teal', '/assets/premium/pig-teal.png');
    this.load.image('pig-teal-back', '/assets/premium/pig-teal-back-premium.png');
    this.load.image('pig-teal-left', '/assets/premium/pig-teal-left-premium.png');
    this.load.image('pig-teal-right', '/assets/premium/pig-teal-right-premium.png');
    [
      'red',
      'yellow',
      'green',
      'blue',
      'brown',
      'pink',
      'white',
      'black',
      'gray',
      'tan',
      'orange',
      'purple',
      'teal',
    ].forEach((color) => {
      this.load.image(`cube-${color}-top`, `/assets/premium/cube-${color}-top-premium.png`);
    });
    this.load.image('ui-dock-card', '/assets/premium-ui/dock-card.png');
    this.load.image('ui-queue-tray', '/assets/premium-ui/queue-tray.png');
    this.load.image('ui-bench-column', '/assets/premium-ui/bench-column-card.png');
  }

  createLoadingScreen() {
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;
    const barWidth = 620;
    const barHeight = 30;
    const barX = cx - barWidth / 2;
    const barY = cy + 68;
    const innerPad = 5;
    const maxFillWidth = barWidth - innerPad * 2;
    const fillHeight = barHeight - innerPad * 2;

    const backdrop = this.add.graphics();
    backdrop.fillGradientStyle(0x0b1b3a, 0x0b1b3a, 0x132f5e, 0x132f5e, 1);
    backdrop.fillRect(0, 0, this.scale.width, this.scale.height);
    backdrop.fillStyle(0x2899e8, 0.14);
    backdrop.fillCircle(cx, cy - 80, 340);
    backdrop.fillStyle(0x27e2c9, 0.08);
    backdrop.fillCircle(cx, cy + 40, 260);

    const emblems = this.add.graphics();
    const emblemColors = [0xed1f23, 0xffaa22, 0x7bc792, 0x2899e8];
    const tileSize = 44;
    const tileGap = 16;
    const totalRowWidth = emblemColors.length * tileSize + (emblemColors.length - 1) * tileGap;
    const startX = cx - totalRowWidth / 2;
    emblemColors.forEach((hex, idx) => {
      const tx = startX + idx * (tileSize + tileGap);
      const ty = cy - 210;
      emblems.fillStyle(0x071221, 0.45);
      emblems.fillRoundedRect(tx + 2, ty + 6, tileSize, tileSize, 12);
      emblems.fillStyle(hex, 1);
      emblems.fillRoundedRect(tx, ty, tileSize, tileSize, 12);
      emblems.fillStyle(0xffffff, 0.35);
      emblems.fillRoundedRect(tx + 7, ty + 6, tileSize - 14, 10, 5);
      emblems.lineStyle(2, 0xffffff, 0.45);
      emblems.strokeRoundedRect(tx + 1, ty + 1, tileSize - 2, tileSize - 2, 11);
    });

    const title = this.add
      .text(cx, cy - 92, 'PIXEL POWER', {
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        fontSize: '82px',
        fontStyle: 'bold',
        color: '#f4f9ff',
        letterSpacing: 4,
      })
      .setOrigin(0.5)
      .setShadow(0, 8, '#07142b', 18, false, true);

    const subtitle = this.add
      .text(cx, cy - 8, 'LOADING PIXELS...', {
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#8ec8f5',
        letterSpacing: 5,
      })
      .setOrigin(0.5);

    const track = this.add.graphics();
    track.fillStyle(0x071226, 0.85);
    track.fillRoundedRect(barX - 4, barY - 4, barWidth + 8, barHeight + 8, 19);
    track.lineStyle(2.5, 0x3b6ba6, 0.85);
    track.strokeRoundedRect(barX - 2, barY - 2, barWidth + 4, barHeight + 4, 17);

    const glow = this.add.graphics();
    const fill = this.add.graphics();

    const percentText = this.add
      .text(cx, barY + barHeight + 38, '0%', {
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#d8efff',
      })
      .setOrigin(0.5);

    const drawProgress = (value) => {
      const clamped = Math.max(0, Math.min(1, Number(value) || 0));
      const fillWidth = Math.max(clamped > 0 ? fillHeight : 0, Math.round(maxFillWidth * clamped));
      glow.clear();
      fill.clear();
      if (fillWidth > 0) {
        glow.fillStyle(0x27e2c9, 0.22);
        glow.fillRoundedRect(barX + innerPad - 4, barY + innerPad - 4, fillWidth + 8, fillHeight + 8, 14);
        fill.fillGradientStyle(0x2899e8, 0x27e2c9, 0x1a74c9, 0x1fbba8, 1);
        fill.fillRoundedRect(barX + innerPad, barY + innerPad, fillWidth, fillHeight, 10);
        fill.fillStyle(0xffffff, 0.32);
        fill.fillRoundedRect(
          barX + innerPad + 6,
          barY + innerPad + 3,
          Math.max(0, fillWidth - 12),
          6,
          3,
        );
      }
      percentText.setText(`${Math.round(clamped * 100)}%`);
    };

    drawProgress(0);

    this.loadingUI = [backdrop, emblems, title, subtitle, track, glow, fill, percentText];

    this.handleLoadProgress = (value) => {
      drawProgress(value);
    };

    this.handleLoadComplete = () => {
      drawProgress(1);
      subtitle.setText('READY');
    };

    this.load.on('progress', this.handleLoadProgress);
    this.load.on('complete', this.handleLoadComplete);
  }

  destroyLoadingScreen() {
    if (this.handleLoadProgress) {
      this.load.off('progress', this.handleLoadProgress);
      this.handleLoadProgress = null;
    }
    if (this.handleLoadComplete) {
      this.load.off('complete', this.handleLoadComplete);
      this.handleLoadComplete = null;
    }
    if (this.loadingUI) {
      this.loadingUI.forEach((item) => item?.destroy());
      this.loadingUI = null;
    }
  }

  create() {
    this.destroyLoadingScreen();
    this.createTextures();
    gameState.phase = 'menu';
    this.scene.start('MenuScene');
  }

  createTextures() {
    const graphics = this.add.graphics();
    this.createTrimmedUiTexture('ui-queue-tray', 'ui-queue-tray-trimmed', {
      x: 49,
      y: 70,
      width: 166,
      height: 50,
    });
    this.createTrimmedUiTexture('ui-bench-column', 'ui-bench-column-trimmed', {
      x: 84,
      y: 166,
      width: 100,
      height: 317,
    });
    if (!this.textures.exists('panel')) {
      this.createPanelTexture(graphics);
    }
    if (!this.textures.exists('pig-red')) {
      this.createPigTexture(graphics, 'pig-red', 0xff6c6c, 0xffd796);
    }
    if (!this.textures.exists('pig-yellow')) {
      this.createPigTexture(graphics, 'pig-yellow', 0xffd34d, 0xffefad);
    }
    if (!this.textures.exists('pig-green')) {
      this.createPigTexture(graphics, 'pig-green', 0x63d98f, 0xc7f8d9);
    }
    if (!this.textures.exists('pig-blue')) {
      this.createPigTexture(graphics, 'pig-blue', 0x77c2ff, 0xcff0ff);
    }
    if (!this.textures.exists('pig-brown')) {
      this.createPigTexture(graphics, 'pig-brown', 0x8b5a3c, 0xd4b08d);
    }
    if (!this.textures.exists('pig-pink')) {
      this.createPigTexture(graphics, 'pig-pink', 0xffa6cf, 0xffd6e7);
    }
    if (!this.textures.exists('pig-white')) {
      this.createPigTexture(graphics, 'pig-white', 0xf2f6fb, 0xd9e4ee);
    }
    if (!this.textures.exists('pig-black')) {
      this.createPigTexture(graphics, 'pig-black', 0x2b2f37, 0x4b515e);
    }
    if (!this.textures.exists('pig-gray')) {
      this.createPigTexture(graphics, 'pig-gray', 0x9ca3af, 0xd6d9df);
    }
    if (!this.textures.exists('pig-tan')) {
      this.createPigTexture(graphics, 'pig-tan', 0xe6d2ab, 0xf1e4c9);
    }
    if (!this.textures.exists('pig-orange')) {
      this.createPigTexture(graphics, 'pig-orange', 0xffa54d, 0xffd19a);
    }
    if (!this.textures.exists('pig-purple')) {
      this.createPigTexture(graphics, 'pig-purple', 0xa78bfa, 0xd4c5fd);
    }
    if (!this.textures.exists('pig-teal')) {
      this.createPigTexture(graphics, 'pig-teal', 0x2fd6c4, 0xb4fff4);
    }
    if (!this.textures.exists('cube-blue-top')) {
      this.createTopCubeTexture(graphics, 'cube-blue-top', 0x77c2ff, 0xcff0ff, 0x3e7fd8, 0x163d73);
    }
    if (!this.textures.exists('cube-brown-top')) {
      this.createTopCubeTexture(graphics, 'cube-brown-top', 0x8b5a3c, 0xdab79b, 0x6f4128, 0x3b2113);
    }
    if (!this.textures.exists('cube-pink-top')) {
      this.createTopCubeTexture(graphics, 'cube-pink-top', 0xffa6cf, 0xffe2ef, 0xe573ab, 0x7d2d57);
    }
    if (!this.textures.exists('cube-white-top')) {
      this.createTopCubeTexture(graphics, 'cube-white-top', 0xf2f6fb, 0xffffff, 0xd6e0ea, 0x7d8b99);
    }
    if (!this.textures.exists('cube-black-top')) {
      this.createTopCubeTexture(graphics, 'cube-black-top', 0x2b2f37, 0x737a88, 0x1b1f26, 0x080b10);
    }
    if (!this.textures.exists('cube-gray-top')) {
      this.createTopCubeTexture(graphics, 'cube-gray-top', 0x9ca3af, 0xe1e5eb, 0x7b838f, 0x47505c);
    }
    if (!this.textures.exists('cube-tan-top')) {
      this.createTopCubeTexture(graphics, 'cube-tan-top', 0xe6d2ab, 0xf8edd8, 0xc7aa78, 0x7b6541);
    }
    if (!this.textures.exists('cube-orange-top')) {
      this.createTopCubeTexture(graphics, 'cube-orange-top', 0xffa54d, 0xffd19a, 0xd47a28, 0x7f4a14);
    }
    if (!this.textures.exists('cube-purple-top')) {
      this.createTopCubeTexture(graphics, 'cube-purple-top', 0xa78bfa, 0xd4c5fd, 0x7b5ec7, 0x4a2d8a);
    }
    if (!this.textures.exists('cube-teal-top')) {
      this.createTopCubeTexture(graphics, 'cube-teal-top', 0x2fd6c4, 0xbafff6, 0x16aa9c, 0x0d5b59);
    }
    if (!this.textures.exists('cube-red-top')) {
      this.createTopCubeTexture(graphics, 'cube-red-top', 0xff6e7a, 0xffd2d7, 0xdb4358, 0x6a1f31);
    }
    if (!this.textures.exists('cube-yellow-top')) {
      this.createTopCubeTexture(graphics, 'cube-yellow-top', 0xffd74f, 0xfff2b6, 0xe2a91f, 0x7a5a14);
    }
    if (!this.textures.exists('cube-green-top')) {
      this.createTopCubeTexture(graphics, 'cube-green-top', 0x6be49a, 0xd6ffe5, 0x36b56a, 0x1f6a47);
    }
    graphics.destroy();
  }

  createTrimmedUiTexture(sourceKey, targetKey, crop) {
    if (this.textures.exists(targetKey)) {
      return;
    }

    const sourceImage = this.textures.get(sourceKey)?.getSourceImage();
    if (!sourceImage) {
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = crop.width;
    canvas.height = crop.height;
    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }

    context.drawImage(
      sourceImage,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      crop.width,
      crop.height,
    );
    this.textures.addCanvas(targetKey, canvas);
  }

  createPanelTexture(graphics) {
    graphics.clear();
    graphics.fillStyle(0xf8fdff, 1);
    graphics.fillRoundedRect(0, 0, 520, 180, 28);
    graphics.fillStyle(0xffffff, 0.6);
    graphics.fillRoundedRect(18, 14, 484, 36, 18);
    graphics.fillStyle(0xd8efff, 0.85);
    graphics.fillRoundedRect(0, 128, 520, 52, { tl: 0, tr: 0, bl: 28, br: 28 });
    graphics.lineStyle(8, 0x16325c, 1);
    graphics.strokeRoundedRect(0, 0, 520, 180, 28);
    graphics.lineStyle(3, 0xffffff, 0.45);
    graphics.strokeRoundedRect(12, 10, 496, 160, 24);
    graphics.generateTexture('panel', 520, 180);
    graphics.clear();
  }

  createPigTexture(graphics, key, bodyColor, snoutColor) {
    graphics.clear();
    graphics.fillStyle(0x0f223d, 0.18);
    graphics.fillEllipse(34, 50, 42, 18);
    graphics.fillStyle(bodyColor, 1);
    graphics.fillTriangle(18, 10, 28, 0, 32, 18);
    graphics.fillTriangle(46, 10, 36, 0, 32, 18);
    graphics.fillCircle(32, 32, 28);
    graphics.fillStyle(0xffffff, 0.25);
    graphics.fillEllipse(22, 20, 18, 10);
    graphics.fillStyle(0xffffff, 1);
    graphics.fillCircle(24, 26, 6);
    graphics.fillCircle(40, 26, 6);
    graphics.fillStyle(0x24365f, 1);
    graphics.fillCircle(24, 26, 3);
    graphics.fillCircle(40, 26, 3);
    graphics.fillStyle(snoutColor, 1);
    graphics.fillRoundedRect(17, 38, 30, 14, 7);
    graphics.fillStyle(0xd85c6f, 0.6);
    graphics.fillCircle(27, 45, 2);
    graphics.fillCircle(37, 45, 2);
    graphics.lineStyle(2, 0xffffff, 0.3);
    graphics.strokeCircle(32, 32, 27);
    graphics.generateTexture(key, 64, 64);
  }

  createTopCubeTexture(graphics, key, topColor, highlightColor, bevelColor, shadowColor) {
    graphics.clear();
    graphics.fillStyle(0x071221, 0.2);
    graphics.fillRoundedRect(8, 10, 48, 48, 14);
    graphics.fillStyle(shadowColor, 0.95);
    graphics.fillRoundedRect(6, 8, 52, 52, 14);
    graphics.fillStyle(bevelColor, 1);
    graphics.fillRoundedRect(8, 10, 48, 48, 13);
    graphics.fillStyle(topColor, 1);
    graphics.fillRoundedRect(12, 14, 40, 40, 11);
    graphics.fillStyle(highlightColor, 0.92);
    graphics.fillRoundedRect(16, 18, 24, 10, 6);
    graphics.fillStyle(0xffffff, 0.2);
    graphics.fillRoundedRect(18, 20, 18, 6, 4);
    graphics.lineStyle(2, 0xffffff, 0.68);
    graphics.strokeRoundedRect(11, 13, 42, 42, 11);
    graphics.lineStyle(3, 0xffffff, 0.18);
    graphics.strokeRoundedRect(8, 10, 48, 48, 13);
    graphics.generateTexture(key, 64, 64);
  }
}
