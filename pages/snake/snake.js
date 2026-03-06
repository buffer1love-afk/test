const app = getApp();

// 游戏常量
const GRID = 20;          // 网格数量 (20x20)
const DIRECTIONS = {
  UP:    { x: 0,  y: -1 },
  DOWN:  { x: 0,  y:  1 },
  LEFT:  { x: -1, y:  0 },
  RIGHT: { x: 1,  y:  0 },
};

// 根据得分计算速度（ms/帧）
function getSpeed(score) {
  if (score >= 100) return 80;
  if (score >= 60)  return 100;
  if (score >= 30)  return 130;
  if (score >= 10)  return 160;
  return 200;
}

function getLevelName(score) {
  if (score >= 100) return 'MAX';
  if (score >= 60)  return 'LV4';
  if (score >= 30)  return 'LV3';
  if (score >= 10)  return 'LV2';
  return 'LV1';
}

Page({
  data: {
    score: 0,
    bestScore: 0,
    level: 'LV1',
    canvasSize: 320,
    showOverlay: true,
    gameOver: false,
    paused: false,
  },

  // 内部状态（不需要响应式）
  _snake: [],
  _food: null,
  _direction: DIRECTIONS.RIGHT,
  _nextDirection: DIRECTIONS.RIGHT,
  _timer: null,
  _ctx: null,
  _canvas: null,
  _cellSize: 0,
  _touchStartX: 0,
  _touchStartY: 0,

  onLoad() {
    const bestScore = app.globalData.bestScore;
    // 根据屏幕宽度确定画布大小
    const info = wx.getWindowInfo();
    const size = Math.min(Math.floor((info.windowWidth - 40) / GRID) * GRID, 320);
    this.setData({ bestScore, canvasSize: size });
    this._cellSize = size / GRID;
  },

  onReady() {
    this._initCanvas();
  },

  onUnload() {
    this._stopTimer();
  },

  _initCanvas() {
    const query = wx.createSelectorQuery();
    query.select('#snakeCanvas')
      .fields({ node: true, size: true })
      .exec(res => {
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getWindowInfo().pixelRatio;
        canvas.width  = this.data.canvasSize * dpr;
        canvas.height = this.data.canvasSize * dpr;
        ctx.scale(dpr, dpr);
        this._canvas = canvas;
        this._ctx = ctx;
        this._drawInitialBoard();
      });
  },

  _drawInitialBoard() {
    if (!this._ctx) return;
    const ctx = this._ctx;
    const size = this.data.canvasSize;
    ctx.fillStyle = '#0d1b2a';
    ctx.fillRect(0, 0, size, size);
    this._drawGrid();
  },

  _drawGrid() {
    const ctx = this._ctx;
    const size = this.data.canvasSize;
    const cell = this._cellSize;
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(size, i * cell);
      ctx.stroke();
    }
  },

  // ────────── 游戏控制 ──────────

  startGame() {
    this._stopTimer();
    const mid = Math.floor(GRID / 2);
    this._snake = [
      { x: mid,     y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
    ];
    this._direction     = DIRECTIONS.RIGHT;
    this._nextDirection = DIRECTIONS.RIGHT;
    this._food = this._spawnFood();

    this.setData({ score: 0, level: 'LV1', showOverlay: false, gameOver: false, paused: false });
    this._render();
    this._startTimer();
  },

  togglePause() {
    if (this.data.showOverlay) return;
    if (this.data.paused) {
      this.setData({ paused: false });
      this._startTimer();
    } else {
      this.setData({ paused: true });
      this._stopTimer();
    }
  },

  _startTimer() {
    const speed = getSpeed(this.data.score);
    this._timer = setInterval(() => this._tick(), speed);
  },

  _stopTimer() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  },

  _restartTimerIfSpeedChanged(oldScore) {
    const oldSpeed = getSpeed(oldScore);
    const newSpeed = getSpeed(this.data.score);
    if (oldSpeed !== newSpeed) {
      this._stopTimer();
      this._startTimer();
    }
  },

  // ────────── 游戏逻辑 ──────────

  _tick() {
    this._direction = this._nextDirection;
    const head = this._snake[0];
    const newHead = {
      x: head.x + this._direction.x,
      y: head.y + this._direction.y,
    };

    // 撞墙
    if (newHead.x < 0 || newHead.x >= GRID || newHead.y < 0 || newHead.y >= GRID) {
      this._endGame();
      return;
    }
    // 撞自身
    if (this._snake.some(s => s.x === newHead.x && s.y === newHead.y)) {
      this._endGame();
      return;
    }

    this._snake.unshift(newHead);

    let ate = false;
    if (newHead.x === this._food.x && newHead.y === this._food.y) {
      ate = true;
      const oldScore = this.data.score;
      const newScore = oldScore + 1;
      const newBest  = Math.max(newScore, this.data.bestScore);
      this.setData({ score: newScore, bestScore: newBest, level: getLevelName(newScore) });
      wx.setStorageSync('bestScore', newBest);
      app.globalData.bestScore = newBest;
      this._food = this._spawnFood();
      this._restartTimerIfSpeedChanged(oldScore);
    } else {
      this._snake.pop();
    }

    this._render(ate);
  },

  _spawnFood() {
    let pos;
    do {
      pos = {
        x: Math.floor(Math.random() * GRID),
        y: Math.floor(Math.random() * GRID),
      };
    } while (this._snake.some(s => s.x === pos.x && s.y === pos.y));
    return pos;
  },

  _endGame() {
    this._stopTimer();
    const score = this.data.score;
    const best  = Math.max(score, this.data.bestScore);
    this.setData({ showOverlay: true, gameOver: true, bestScore: best });
    wx.setStorageSync('bestScore', best);
    app.globalData.bestScore = best;

    // 震动反馈
    wx.vibrateShort({ type: 'heavy' });
    this._renderGameOver();
  },

  // ────────── 渲染 ──────────

  _render(ate) {
    if (!this._ctx) return;
    const ctx  = this._ctx;
    const cell = this._cellSize;
    const size = this.data.canvasSize;

    // 清屏
    ctx.fillStyle = '#0d1b2a';
    ctx.fillRect(0, 0, size, size);
    this._drawGrid();

    // 食物
    this._drawFood(ctx, cell);

    // 蛇身
    this._drawSnake(ctx, cell, ate);
  },

  _drawFood(ctx, cell) {
    const f  = this._food;
    const cx = f.x * cell + cell / 2;
    const cy = f.y * cell + cell / 2;
    const r  = cell * 0.38;

    // 外发光
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.8);
    glow.addColorStop(0, 'rgba(255,80,80,0.5)');
    glow.addColorStop(1, 'rgba(255,80,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.8, 0, Math.PI * 2);
    ctx.fill();

    // 食物主体
    const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r);
    grad.addColorStop(0, '#ff9a9e');
    grad.addColorStop(1, '#ff4757');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.28, cy - r * 0.28, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  },

  _drawSnake(ctx, cell, ate) {
    const snake = this._snake;
    const len   = snake.length;

    for (let i = 0; i < len; i++) {
      const seg = snake[i];
      const x   = seg.x * cell;
      const y   = seg.y * cell;
      const pad = cell * 0.08;
      const r   = cell * 0.3;

      let color;
      if (i === 0) {
        // 蛇头
        color = '#00e5a0';
      } else {
        // 身体渐变（从头到尾由亮变暗）
        const t = i / (len - 1);
        const green = Math.floor(229 * (1 - t * 0.6));
        color = `rgb(0, ${green}, ${Math.floor(120 * (1 - t * 0.5))})`;
      }

      ctx.fillStyle = color;
      this._roundRect(ctx, x + pad, y + pad, cell - pad * 2, cell - pad * 2, r);
      ctx.fill();

      // 蛇头眼睛
      if (i === 0) {
        this._drawEyes(ctx, seg, cell);
      }
    }

    // 吃食物时蛇头闪光
    if (ate) {
      const head = snake[0];
      const cx   = head.x * cell + cell / 2;
      const cy   = head.y * cell + cell / 2;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell);
      glow.addColorStop(0, 'rgba(0,229,160,0.5)');
      glow.addColorStop(1, 'rgba(0,229,160,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, cell, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  _drawEyes(ctx, seg, cell) {
    const dir  = this._direction;
    const cx   = seg.x * cell + cell / 2;
    const cy   = seg.y * cell + cell / 2;
    const dist = cell * 0.22;
    const er   = cell * 0.1;

    // 根据方向确定眼睛位置
    let e1, e2;
    if (dir === DIRECTIONS.RIGHT || dir === DIRECTIONS.LEFT) {
      e1 = { x: cx + dir.x * dist * 0.5, y: cy - dist };
      e2 = { x: cx + dir.x * dist * 0.5, y: cy + dist };
    } else {
      e1 = { x: cx - dist, y: cy + dir.y * dist * 0.5 };
      e2 = { x: cx + dist, y: cy + dir.y * dist * 0.5 };
    }

    ctx.fillStyle = '#0d1b2a';
    ctx.beginPath();
    ctx.arc(e1.x, e1.y, er, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e2.x, e2.y, er, 0, Math.PI * 2);
    ctx.fill();

    // 眼白高光
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(e1.x - er * 0.3, e1.y - er * 0.3, er * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e2.x - er * 0.3, e2.y - er * 0.3, er * 0.4, 0, Math.PI * 2);
    ctx.fill();
  },

  _renderGameOver() {
    if (!this._ctx) return;
    // 游戏结束时蛇变红
    const ctx  = this._ctx;
    const cell = this._cellSize;
    this._snake.forEach(seg => {
      const pad = cell * 0.08;
      const r   = cell * 0.3;
      ctx.fillStyle = '#ff4757';
      this._roundRect(ctx, seg.x * cell + pad, seg.y * cell + pad, cell - pad * 2, cell - pad * 2, r);
      ctx.fill();
    });
  },

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  },

  // ────────── 输入控制 ──────────

  _setDirection(newDir) {
    const cur = this._direction;
    // 禁止反向
    if (newDir.x === -cur.x && newDir.y === -cur.y) return;
    this._nextDirection = newDir;
  },

  ctrlUp()    { this._setDirection(DIRECTIONS.UP);    wx.vibrateShort({ type: 'light' }); },
  ctrlDown()  { this._setDirection(DIRECTIONS.DOWN);  wx.vibrateShort({ type: 'light' }); },
  ctrlLeft()  { this._setDirection(DIRECTIONS.LEFT);  wx.vibrateShort({ type: 'light' }); },
  ctrlRight() { this._setDirection(DIRECTIONS.RIGHT); wx.vibrateShort({ type: 'light' }); },

  // 滑动手势
  onTouchStart(e) {
    const t = e.touches[0];
    this._touchStartX = t.clientX;
    this._touchStartY = t.clientY;
  },

  onTouchEnd(e) {
    if (this.data.showOverlay || this.data.paused) return;
    const t  = e.changedTouches[0];
    const dx = t.clientX - this._touchStartX;
    const dy = t.clientY - this._touchStartY;
    const minSwipe = 20;

    if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      this._setDirection(dx > 0 ? DIRECTIONS.RIGHT : DIRECTIONS.LEFT);
    } else {
      this._setDirection(dy > 0 ? DIRECTIONS.DOWN : DIRECTIONS.UP);
    }
    wx.vibrateShort({ type: 'light' });
  },
});
