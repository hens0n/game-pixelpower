/**
 * Shared color theme definitions and colorblind-accessible geometric emblems
 * for Pixel Power's 13 playable colors.
 *
 * Note: `pig-yellow-right` was removed from BootScene preloading to save asset
 * weight. Consumers rendering a right-facing yellow pig should check
 * `textures.exists(theme.pigTextureRight)` and fall back to
 * `theme.pigTextureLeft` flipped horizontally (`setFlipX(true)`).
 */

export const COLOR_THEMES = {
  red: {
    label: 'Ruby',
    fill: 0xed1f23,
    stroke: 0x7d2534,
    accent: 0xed1f23,
    shadow: 0x7d2534,
    text: '#ffffff',
    css: '#ed1f23',
    shape: 'circle',
    cubeTexture: 'cube-red-top',
    pigTexture: 'pig-red',
    pigTextureBack: 'pig-red-back',
    pigTextureLeft: 'pig-red-left',
    pigTextureRight: 'pig-red-right',
  },
  yellow: {
    label: 'Gold',
    fill: 0xffaa22,
    stroke: 0x7f6214,
    accent: 0xffaa22,
    shadow: 0x7f6214,
    text: '#1c2434',
    css: '#ffaa22',
    shape: 'star',
    cubeTexture: 'cube-yellow-top',
    pigTexture: 'pig-yellow',
    pigTextureBack: 'pig-yellow-back',
    pigTextureLeft: 'pig-yellow-left',
    pigTextureRight: 'pig-yellow-right',
  },
  green: {
    label: 'Mint',
    fill: 0x7bc792,
    stroke: 0x1f6f4a,
    accent: 0x7bc792,
    shadow: 0x1f6f4a,
    text: '#10261e',
    css: '#7bc792',
    shape: 'triangle',
    cubeTexture: 'cube-green-top',
    pigTexture: 'pig-green',
    pigTextureBack: 'pig-green-back',
    pigTextureLeft: 'pig-green-left',
    pigTextureRight: 'pig-green-right',
  },
  blue: {
    label: 'Sky',
    fill: 0x2899e8,
    stroke: 0x163d73,
    accent: 0x2899e8,
    shadow: 0x163d73,
    text: '#ffffff',
    css: '#2899e8',
    shape: 'diamond',
    cubeTexture: 'cube-blue-top',
    pigTexture: 'pig-blue',
    pigTextureBack: 'pig-blue-back',
    pigTextureLeft: 'pig-blue-left',
    pigTextureRight: 'pig-blue-right',
  },
  orange: {
    label: 'Amber',
    fill: 0xf3801e,
    stroke: 0x7f4a14,
    accent: 0xf3801e,
    shadow: 0x7f4a14,
    text: '#ffffff',
    css: '#f3801e',
    shape: 'hex',
    cubeTexture: 'cube-orange-top',
    pigTexture: 'pig-orange',
    pigTextureBack: 'pig-orange-back',
    pigTextureLeft: 'pig-orange-left',
    pigTextureRight: 'pig-orange-right',
  },
  purple: {
    label: 'Violet',
    fill: 0xad28e5,
    stroke: 0x4a2d8a,
    accent: 0xad28e5,
    shadow: 0x4a2d8a,
    text: '#ffffff',
    css: '#ad28e5',
    shape: 'ring',
    cubeTexture: 'cube-purple-top',
    pigTexture: 'pig-purple',
    pigTextureBack: 'pig-purple-back',
    pigTextureLeft: 'pig-purple-left',
    pigTextureRight: 'pig-purple-right',
  },
  brown: {
    label: 'Cocoa',
    fill: 0x7a4a24,
    stroke: 0x3b2113,
    accent: 0x7a4a24,
    shadow: 0x3b2113,
    text: '#ffffff',
    css: '#7a4a24',
    shape: 'square',
    cubeTexture: 'cube-brown-top',
    pigTexture: 'pig-brown',
    pigTextureBack: 'pig-brown-back',
    pigTextureLeft: 'pig-brown-left',
    pigTextureRight: 'pig-brown-right',
  },
  pink: {
    label: 'Blush',
    fill: 0xf099b5,
    stroke: 0x7d2d57,
    accent: 0xf099b5,
    shadow: 0x7d2d57,
    text: '#381326',
    css: '#f099b5',
    shape: 'heart',
    cubeTexture: 'cube-pink-top',
    pigTexture: 'pig-pink',
    pigTextureBack: 'pig-pink-back',
    pigTextureLeft: 'pig-pink-left',
    pigTextureRight: 'pig-pink-right',
  },
  white: {
    label: 'Pearl',
    fill: 0xd9dde0,
    stroke: 0x7d8b99,
    accent: 0xd9dde0,
    shadow: 0x7d8b99,
    text: '#162436',
    css: '#d9dde0',
    shape: 'plus',
    cubeTexture: 'cube-white-top',
    pigTexture: 'pig-white',
    pigTextureBack: 'pig-white-back',
    pigTextureLeft: 'pig-white-left',
    pigTextureRight: 'pig-white-right',
  },
  black: {
    label: 'Onyx',
    fill: 0x2d3036,
    stroke: 0x080b10,
    accent: 0x2d3036,
    shadow: 0x080b10,
    text: '#f2f6fb',
    css: '#2d3036',
    shape: 'bolt',
    cubeTexture: 'cube-black-top',
    pigTexture: 'pig-black',
    pigTextureBack: 'pig-black-back',
    pigTextureLeft: 'pig-black-left',
    pigTextureRight: 'pig-black-right',
  },
  gray: {
    label: 'Slate',
    fill: 0x898a8e,
    stroke: 0x47505c,
    accent: 0x898a8e,
    shadow: 0x47505c,
    text: '#ffffff',
    css: '#898a8e',
    shape: 'bar',
    cubeTexture: 'cube-gray-top',
    pigTexture: 'pig-gray',
    pigTextureBack: 'pig-gray-back',
    pigTextureLeft: 'pig-gray-left',
    pigTextureRight: 'pig-gray-right',
  },
  tan: {
    label: 'Sand',
    fill: 0xdcbc90,
    stroke: 0x7b6541,
    accent: 0xdcbc90,
    shadow: 0x7b6541,
    text: '#2d2415',
    css: '#dcbc90',
    shape: 'chevron',
    cubeTexture: 'cube-tan-top',
    pigTexture: 'pig-tan',
    pigTextureBack: 'pig-tan-back',
    pigTextureLeft: 'pig-tan-left',
    pigTextureRight: 'pig-tan-right',
  },
  teal: {
    label: 'Teal',
    fill: 0x27e2c9,
    stroke: 0x0d5b59,
    accent: 0x27e2c9,
    shadow: 0x0d5b59,
    text: '#092e2d',
    css: '#27e2c9',
    shape: 'drop',
    cubeTexture: 'cube-teal-top',
    pigTexture: 'pig-teal',
    pigTextureBack: 'pig-teal-back',
    pigTextureLeft: 'pig-teal-left',
    pigTextureRight: 'pig-teal-right',
  },
};

export const FALLBACK_COLOR_THEME = COLOR_THEMES.gray;

/**
 * Returns the color theme entry for a color id, falling back safely to Slate.
 */
export function getColorTheme(color) {
  if (typeof color === 'string' && Object.prototype.hasOwnProperty.call(COLOR_THEMES, color)) {
    return COLOR_THEMES[color];
  }
  return FALLBACK_COLOR_THEME;
}

function getRegularPolygonPoints(x, y, radius, sides, rotationOffset = -Math.PI / 2) {
  const points = [];
  for (let i = 0; i < sides; i += 1) {
    const angle = rotationOffset + (i * Math.PI * 2) / sides;
    points.push({ x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius });
  }
  return points;
}

function getStarPoints(x, y, outerRadius, innerRadius, spikes = 5) {
  const points = [];
  for (let i = 0; i < spikes * 2; i += 1) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = -Math.PI / 2 + (i * Math.PI) / spikes;
    points.push({ x: x + Math.cos(angle) * r, y: y + Math.sin(angle) * r });
  }
  return points;
}

function getBoltPoints(x, y, size) {
  return [
    { x: x + size * 0.18, y: y - size * 0.98 },
    { x: x - size * 0.62, y: y + size * 0.1 },
    { x: x - size * 0.05, y: y + size * 0.1 },
    { x: x - size * 0.24, y: y + size * 0.98 },
    { x: x + size * 0.62, y: y - size * 0.16 },
    { x: x + size * 0.06, y: y - size * 0.16 },
  ];
}

function getHeartPoints(x, y, size) {
  const points = [];
  const steps = 20;
  for (let i = 0; i < steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    points.push({
      x: x + (hx / 17) * size,
      y: y + ((hy + 1.5) / 16.5) * size,
    });
  }
  return points;
}

function getDropPoints(x, y, size) {
  const points = [{ x, y: y - size }];
  const arcSteps = 12;
  const bulbRadius = size * 0.66;
  const bulbCenterY = y + size * 0.26;
  for (let i = 0; i <= arcSteps; i += 1) {
    const angle = -Math.PI * 0.18 + (i / arcSteps) * Math.PI * 1.36;
    points.push({
      x: x + Math.cos(angle) * bulbRadius,
      y: bulbCenterY + Math.sin(angle) * bulbRadius,
    });
  }
  return points;
}

/**
 * Draws a crisp, minimal geometric colorblind emblem centered at (x, y)
 * inside radius `size` using a Phaser Graphics object.
 */
export function drawColorEmblem(graphics, shape, x, y, size, color = 0xffffff, alpha = 0.85) {
  if (!graphics || size <= 0 || alpha <= 0) {
    return;
  }

  const strokeWidth = Math.max(1.5, size * 0.34);

  switch (shape) {
    case 'circle':
      graphics.fillStyle(color, alpha);
      graphics.fillCircle(x, y, size * 0.82);
      break;

    case 'star':
      graphics.fillStyle(color, alpha);
      graphics.fillPoints(getStarPoints(x, y + size * 0.04, size, size * 0.45, 5), true);
      break;

    case 'triangle':
      graphics.fillStyle(color, alpha);
      graphics.fillPoints(
        [
          { x, y: y - size * 0.9 },
          { x: x + size * 0.92, y: y + size * 0.72 },
          { x: x - size * 0.92, y: y + size * 0.72 },
        ],
        true,
      );
      break;

    case 'diamond':
      graphics.fillStyle(color, alpha);
      graphics.fillPoints(
        [
          { x, y: y - size },
          { x: x + size * 0.82, y },
          { x, y: y + size },
          { x: x - size * 0.82, y },
        ],
        true,
      );
      break;

    case 'hex':
      graphics.fillStyle(color, alpha);
      graphics.fillPoints(getRegularPolygonPoints(x, y, size * 0.92, 6, 0), true);
      break;

    case 'ring':
      graphics.lineStyle(strokeWidth, color, alpha);
      graphics.strokeCircle(x, y, size * 0.68);
      break;

    case 'square': {
      const half = size * 0.74;
      graphics.fillStyle(color, alpha);
      graphics.fillRoundedRect(x - half, y - half, half * 2, half * 2, Math.max(1.5, size * 0.2));
      break;
    }

    case 'heart':
      graphics.fillStyle(color, alpha);
      graphics.fillPoints(getHeartPoints(x, y, size * 0.95), true);
      break;

    case 'plus': {
      const arm = size * 0.88;
      const thickness = Math.max(2, size * 0.54);
      const radius = thickness * 0.35;
      graphics.fillStyle(color, alpha);
      graphics.fillRoundedRect(x - thickness / 2, y - arm, thickness, arm * 2, radius);
      graphics.fillRoundedRect(x - arm, y - thickness / 2, arm * 2, thickness, radius);
      break;
    }

    case 'bolt':
      graphics.fillStyle(color, alpha);
      graphics.fillPoints(getBoltPoints(x, y, size * 0.98), true);
      break;

    case 'bar': {
      const width = size * 1.72;
      const height = Math.max(2.5, size * 0.56);
      graphics.fillStyle(color, alpha);
      graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, height * 0.4);
      break;
    }

    case 'chevron':
      graphics.lineStyle(strokeWidth, color, alpha);
      graphics.beginPath();
      graphics.moveTo(x - size * 0.78, y + size * 0.34);
      graphics.lineTo(x, y - size * 0.48);
      graphics.lineTo(x + size * 0.78, y + size * 0.34);
      graphics.strokePath();
      break;

    case 'drop':
      graphics.fillStyle(color, alpha);
      graphics.fillPoints(getDropPoints(x, y, size * 0.95), true);
      break;

    default:
      graphics.fillStyle(color, alpha);
      graphics.fillCircle(x, y, size * 0.65);
      break;
  }
}

/**
 * Convenience Canvas 2D equivalent of `drawColorEmblem` for HTML/menu previews.
 */
export function drawCubeEmblemOnCanvas(ctx, shape, x, y, size, color = '#ffffff', alpha = 0.85) {
  if (!ctx || size <= 0 || alpha <= 0) {
    return;
  }

  const strokeWidth = Math.max(1.5, size * 0.34);
  const tracePoints = (points) => {
    ctx.beginPath();
    points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
  };

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (shape) {
    case 'circle':
      ctx.beginPath();
      ctx.arc(x, y, size * 0.82, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'star':
      tracePoints(getStarPoints(x, y + size * 0.04, size, size * 0.45, 5));
      ctx.fill();
      break;

    case 'triangle':
      tracePoints([
        { x, y: y - size * 0.9 },
        { x: x + size * 0.92, y: y + size * 0.72 },
        { x: x - size * 0.92, y: y + size * 0.72 },
      ]);
      ctx.fill();
      break;

    case 'diamond':
      tracePoints([
        { x, y: y - size },
        { x: x + size * 0.82, y },
        { x, y: y + size },
        { x: x - size * 0.82, y },
      ]);
      ctx.fill();
      break;

    case 'hex':
      tracePoints(getRegularPolygonPoints(x, y, size * 0.92, 6, 0));
      ctx.fill();
      break;

    case 'ring':
      ctx.lineWidth = strokeWidth;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      break;

    case 'square': {
      const half = size * 0.74;
      const r = Math.max(1.5, size * 0.2);
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x - half, y - half, half * 2, half * 2, r);
      } else {
        ctx.rect(x - half, y - half, half * 2, half * 2);
      }
      ctx.fill();
      break;
    }

    case 'heart':
      tracePoints(getHeartPoints(x, y, size * 0.95));
      ctx.fill();
      break;

    case 'plus': {
      const arm = size * 0.88;
      const thickness = Math.max(2, size * 0.54);
      const r = thickness * 0.35;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x - thickness / 2, y - arm, thickness, arm * 2, r);
        ctx.roundRect(x - arm, y - thickness / 2, arm * 2, thickness, r);
      } else {
        ctx.rect(x - thickness / 2, y - arm, thickness, arm * 2);
        ctx.rect(x - arm, y - thickness / 2, arm * 2, thickness);
      }
      ctx.fill();
      break;
    }

    case 'bolt':
      tracePoints(getBoltPoints(x, y, size * 0.98));
      ctx.fill();
      break;

    case 'bar': {
      const width = size * 1.72;
      const height = Math.max(2.5, size * 0.56);
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x - width / 2, y - height / 2, width, height, height * 0.4);
      } else {
        ctx.rect(x - width / 2, y - height / 2, width, height);
      }
      ctx.fill();
      break;
    }

    case 'chevron':
      ctx.lineWidth = strokeWidth;
      ctx.beginPath();
      ctx.moveTo(x - size * 0.78, y + size * 0.34);
      ctx.lineTo(x, y - size * 0.48);
      ctx.lineTo(x + size * 0.78, y + size * 0.34);
      ctx.stroke();
      break;

    case 'drop':
      tracePoints(getDropPoints(x, y, size * 0.95));
      ctx.fill();
      break;

    default:
      ctx.beginPath();
      ctx.arc(x, y, size * 0.65, 0, Math.PI * 2);
      ctx.fill();
      break;
  }

  ctx.restore();
}
