/**
 * 贪吃蛇游戏 - JavaScript核心逻辑
 * 使用原生JavaScript + HTML5 Canvas实现
 * 作者：HTML5 Canvas游戏开发
 * 版本：1.0.0
 */

// ==================== 游戏配置常量 ====================
const GAME_CONFIG = {
    // 游戏画布尺寸（像素）- 与HTML/CSS中的canvas尺寸保持一致
    CANVAS_SIZE: 400,
    // 每个格子的大小（像素）
    GRID_SIZE: 20,
    // 游戏速度（毫秒/帧）- 数字越小速度越快
    BASE_SPEED: 150,
    // 每吃一个食物的得分
    SCORE_PER_FOOD: 10,
    // 初始蛇的长度
    INITIAL_SNAKE_LENGTH: 1
};

// ==================== 游戏状态变量 ====================
let canvas, ctx;
let snake = [];                      // 蛇身数组，每个元素是 {x, y} 坐标
let food = { x: 0, y: 0 };           // 食物坐标
let direction = 'right';             // 当前移动方向
let nextDirection = 'right';        // 下一帧的方向（防止快速按键导致180度掉头）
let score = 0;                       // 当前得分
let highScore = 0;                   // 最高分
let gameState = 'start';             // 游戏状态：start(开始)、playing(游戏中)、paused(暂停)、over(结束)
let gameLoop = null;                 // 游戏循环定时器ID
let gamesPlayed = 0;                 // 游戏次数统计
let totalScore = 0;                  // 总得分统计
let totalFood = 0;                   // 总食物数统计
let playTime = 0;                   // 游戏时间（秒）
let playTimeInterval = null;        // 计时器
let currentSpeed = GAME_CONFIG.BASE_SPEED; // 当前游戏速度
let soundEnabled = true;            // 音效开关
let audioContext = null;           // Web Audio API上下文
let lastRenderTime = 0;             // 上次渲染时间（用于吃食物特效）
let eatEffect = { active: false, x: 0, y: 0, alpha: 1 }; // 吃食物特效

// ==================== 音效系统 ====================

/**
 * 初始化Web Audio API上下文
 * 必须在用户交互后调用（浏览器自动播放策略）
 */
function initAudio() {
    if (!audioContext) {
        try {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            console.log('音效系统初始化成功');
        } catch (e) {
            console.warn('您的浏览器不支持Web Audio API，音效功能将不可用');
            soundEnabled = false;
        }
    }
    // 确保AudioContext处于运行状态
    if (audioContext && audioContext.state === 'suspended') {
        audioContext.resume();
    }
}

/**
 * 播放指定频率和时长的声音
 * @param {number} frequency - 频率（Hz）
 * @param {number} duration - 持续时间（秒）
 * @param {string} type - 波形类型：sine(正弦)、square(方波)、sawtooth(锯齿)、triangle(三角)
 * @param {number} volume - 音量（0-1）
 */
function playTone(frequency, duration, type = 'sine', volume = 0.3) {
    if (!soundEnabled || !audioContext) return;

    try {
        // 创建振荡器
        const oscillator = audioContext.createOscillator();
        // 创建增益节点（控制音量）
        const gainNode = audioContext.createGain();

        // 设置波形类型
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);

        // 设置音量（带淡出效果避免爆音）
        gainNode.gain.setValueAtTime(volume, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);

        // 连接节点：振荡器 -> 增益 -> 输出
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        // 播放
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + duration);
    } catch (e) {
        console.warn('播放音效时出错:', e);
    }
}

/**
 * 播放按钮点击音效
 */
function playButtonClickSound() {
    playTone(800, 0.08, 'sine', 0.2);
}

/**
 * 播放游戏开始音效（上升音阶）
 */
function playGameStartSound() {
    if (!soundEnabled || !audioContext) return;
    // 上升音阶
    setTimeout(() => playTone(523, 0.15, 'sine', 0.25), 0);    // C5
    setTimeout(() => playTone(659, 0.15, 'sine', 0.25), 100);  // E5
    setTimeout(() => playTone(784, 0.2, 'sine', 0.25), 200);  // G5
}

/**
 * 播放吃食物音效（愉快的上升音）
 */
function playEatSound() {
    if (!soundEnabled || !audioContext) return;
    // 快速上升的小二度
    playTone(880, 0.08, 'sine', 0.25);
    setTimeout(() => playTone(1047, 0.12, 'sine', 0.25), 50);
}

/**
 * 播放游戏结束音效（下降音阶）
 */
function playGameOverSound() {
    if (!soundEnabled || !audioContext) return;
    // 下降音阶
    setTimeout(() => playTone(392, 0.2, 'sawtooth', 0.2), 0);   // G4
    setTimeout(() => playTone(330, 0.2, 'sawtooth', 0.2), 150); // E4
    setTimeout(() => playTone(262, 0.3, 'sawtooth', 0.2), 300); // C4
}

/**
 * 播放暂停音效
 */
function playPauseSound() {
    playTone(440, 0.1, 'square', 0.15);
    setTimeout(() => playTone(330, 0.1, 'square', 0.15), 100);
}

/**
 * 播放方向改变音效（轻微的咔嗒声）
 */
function playDirectionChangeSound() {
    playTone(1200, 0.03, 'sine', 0.1);
}

// ==================== DOM元素缓存 ====================
const DOM_ELEMENTS = {
    score: null,
    highScore: null,
    snakeLength: null,
    finalScore: null,
    finalLength: null,
    gamesPlayed: null,
    totalScore: null,
    totalFood: null,
    playTime: null,
    speedValue: null,
    startScreen: null,
    gameOverScreen: null,
    pauseScreen: null,
    helpModal: null
};

// ==================== 初始化函数 ====================

/**
 * 页面加载完成后初始化游戏
 */
function init() {
    // 获取Canvas和绘图上下文
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');

    // 缓存DOM元素
    cacheDOMElements();

    // 从localStorage读取最高分
    loadHighScore();

    // 绑定事件监听器
    bindEventListeners();

    // 绘制初始界面
    drawStartScreen();

    console.log('贪吃蛇游戏初始化完成！');
}

/**
 * 缓存需要频繁操作的DOM元素，提升性能
 */
function cacheDOMElements() {
    DOM_ELEMENTS.score = document.getElementById('score');
    DOM_ELEMENTS.highScore = document.getElementById('high-score');
    DOM_ELEMENTS.snakeLength = document.getElementById('snake-length');
    DOM_ELEMENTS.finalScore = document.getElementById('final-score');
    DOM_ELEMENTS.finalLength = document.getElementById('final-length');
    DOM_ELEMENTS.gamesPlayed = document.getElementById('games-played');
    DOM_ELEMENTS.totalScore = document.getElementById('total-score');
    DOM_ELEMENTS.totalFood = document.getElementById('total-food');
    DOM_ELEMENTS.playTime = document.getElementById('play-time');
    DOM_ELEMENTS.speedValue = document.getElementById('speed-value');
    DOM_ELEMENTS.startScreen = document.getElementById('start-screen');
    DOM_ELEMENTS.gameOverScreen = document.getElementById('game-over-screen');
    DOM_ELEMENTS.pauseScreen = document.getElementById('pause-screen');
    DOM_ELEMENTS.helpModal = document.getElementById('help-modal');
}

/**
 * 从localStorage读取最高分记录
 */
function loadHighScore() {
    const saved = localStorage.getItem('snakeHighScore');
    if (saved) {
        highScore = parseInt(saved, 10);
        DOM_ELEMENTS.highScore.textContent = highScore;
    }
}

/**
 * 将最高分保存到localStorage
 */
function saveHighScore() {
    if (score > highScore) {
        highScore = score;
        localStorage.setItem('snakeHighScore', highScore.toString());
        DOM_ELEMENTS.highScore.textContent = highScore;
    }
}

// ==================== 事件绑定 ====================

/**
 * 绑定所有事件监听器
 */
function bindEventListeners() {
    // 键盘事件
    document.addEventListener('keydown', handleKeyDown);

    // 初始化音频（在用户首次交互时）
    const initAudioOnInteraction = () => {
        initAudio();
        document.removeEventListener('click', initAudioOnInteraction);
        document.removeEventListener('keydown', initAudioOnInteraction);
    };
    document.addEventListener('click', initAudioOnInteraction);
    document.addEventListener('keydown', initAudioOnInteraction);

    // 包装按钮点击以播放音效
    const wrapWithSound = (func) => {
        return function(...args) {
            playButtonClickSound();
            func.apply(this, args);
        };
    };

    // 按钮点击事件
    document.getElementById('start-btn').addEventListener('click', wrapWithSound(startGame));
    document.getElementById('restart-btn').addEventListener('click', wrapWithSound(restartGame));
    document.getElementById('back-to-menu-btn').addEventListener('click', wrapWithSound(backToMenu));
    document.getElementById('pause-btn').addEventListener('click', wrapWithSound(togglePause));
    document.getElementById('resume-btn').addEventListener('click', wrapWithSound(resumeGame));
    document.getElementById('sound-toggle').addEventListener('click', wrapWithSound(toggleSound));
    document.getElementById('help-btn').addEventListener('click', wrapWithSound(showHelp));
    document.getElementById('close-help').addEventListener('click', wrapWithSound(hideHelp));

    // 难度选择按钮
    document.querySelectorAll('.difficulty-btn').forEach(btn => {
        btn.addEventListener('click', wrapWithSound(handleDifficultyChange));
    });
}

/**
 * 处理键盘按键事件
 * @param {KeyboardEvent} event - 键盘事件对象
 */
function handleKeyDown(event) {
    // 如果帮助模态框打开，只响应ESC关闭
    if (DOM_ELEMENTS.helpModal.classList.contains('active')) {
        if (event.key === 'Escape') {
            hideHelp();
        }
        return;
    }

    // 游戏中的键盘控制
    if (gameState === 'playing') {
        switch (event.key) {
            case 'ArrowUp':
                // 禁止180度掉头：当前向下时不允许向上
                if (direction !== 'down') {
                    nextDirection = 'up';
                    playDirectionChangeSound();
                }
                event.preventDefault();
                break;
            case 'ArrowDown':
                if (direction !== 'up') {
                    nextDirection = 'down';
                    playDirectionChangeSound();
                }
                event.preventDefault();
                break;
            case 'ArrowLeft':
                if (direction !== 'right') {
                    nextDirection = 'left';
                    playDirectionChangeSound();
                }
                event.preventDefault();
                break;
            case 'ArrowRight':
                if (direction !== 'left') {
                    nextDirection = 'right';
                    playDirectionChangeSound();
                }
                event.preventDefault();
                break;
            case ' ':
                // 空格键暂停
                togglePause();
                event.preventDefault();
                break;
            case 'Escape':
                // ESC返回菜单
                backToMenu();
                event.preventDefault();
                break;
        }
    } else if (gameState === 'paused') {
        // 暂停时按空格继续
        if (event.key === ' ') {
            resumeGame();
            event.preventDefault();
        } else if (event.key === 'Escape') {
            backToMenu();
            event.preventDefault();
        }
    } else if (gameState === 'start' || gameState === 'over') {
        // 开始/结束界面按回车开始
        if (event.key === 'Enter') {
            if (gameState === 'start') {
                startGame();
            } else {
                restartGame();
            }
            event.preventDefault();
        }
    }
}

/**
 * 处理难度选择
 * @param {Event} event - 点击事件
 */
function handleDifficultyChange(event) {
    const btn = event.currentTarget;
    const speed = parseInt(btn.dataset.speed, 10);

    // 更新UI
    document.querySelectorAll('.difficulty-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    // 更新速度
    currentSpeed = speed;
    DOM_ELEMENTS.speedValue.textContent = speed;

    // 如果游戏正在进行，重启游戏应用新速度
    if (gameState === 'playing') {
        restartGame();
    }
}

// ==================== 游戏状态管理 ====================

/**
 * 开始新游戏
 */
function startGame() {
    // 重置游戏状态
    resetGameState();

    // 播放游戏开始音效
    playGameStartSound();

    // 更新界面显示
    DOM_ELEMENTS.startScreen.classList.remove('active');
    DOM_ELEMENTS.score.textContent = '0';
    DOM_ELEMENTS.snakeLength.textContent = '1';

    // 开始游戏
    gameState = 'playing';
    gamesPlayed++;
    DOM_ELEMENTS.gamesPlayed.textContent = gamesPlayed;

    // 启动游戏循环
    gameLoop = setInterval(gameStep, currentSpeed);

    // 启动计时器
    playTimeInterval = setInterval(() => {
        playTime++;
        DOM_ELEMENTS.playTime.textContent = playTime + 's';
    }, 1000);
}

/**
 * 重新开始游戏（从结束界面）
 */
function restartGame() {
    // 隐藏结束界面
    DOM_ELEMENTS.gameOverScreen.classList.remove('active');

    // 重置并开始
    resetGameState();
    gameState = 'playing';
    gamesPlayed++;
    DOM_ELEMENTS.gamesPlayed.textContent = gamesPlayed;

    // 启动游戏循环
    gameLoop = setInterval(gameStep, currentSpeed);

    // 启动计时器
    playTimeInterval = setInterval(() => {
        playTime++;
        DOM_ELEMENTS.playTime.textContent = playTime + 's';
    }, 1000);
}

/**
 * 返回主菜单
 */
function backToMenu() {
    // 停止游戏循环
    if (gameLoop) {
        clearInterval(gameLoop);
        gameLoop = null;
    }

    // 停止计时器
    if (playTimeInterval) {
        clearInterval(playTimeInterval);
        playTimeInterval = null;
    }

    // 隐藏所有覆盖层
    DOM_ELEMENTS.gameOverScreen.classList.remove('active');
    DOM_ELEMENTS.pauseScreen.classList.remove('active');

    // 显示开始界面
    DOM_ELEMENTS.startScreen.classList.add('active');

    // 重置游戏状态
    gameState = 'start';
    resetGameState();

    // 绘制开始画面
    drawStartScreen();
}

/**
 * 重置游戏状态（用于开始新游戏）
 */
function resetGameState() {
    // 停止现有游戏循环
    if (gameLoop) {
        clearInterval(gameLoop);
        gameLoop = null;
    }

    // 停止计时器
    if (playTimeInterval) {
        clearInterval(playTimeInterval);
        playTimeInterval = null;
    }

    // 重置游戏变量
    score = 0;
    playTime = 0;
    direction = 'right';
    nextDirection = 'right';

    // 初始化蛇（从左侧开始）
    snake = [];
    const initialX = Math.floor(GAME_CONFIG.CANVAS_SIZE / GAME_CONFIG.GRID_SIZE / 4) * GAME_CONFIG.GRID_SIZE;
    const initialY = Math.floor(GAME_CONFIG.CANVAS_SIZE / GAME_CONFIG.GRID_SIZE / 2) * GAME_CONFIG.GRID_SIZE;
    for (let i = 0; i < GAME_CONFIG.INITIAL_SNAKE_LENGTH; i++) {
        snake.push({ x: initialX - i * GAME_CONFIG.GRID_SIZE, y: initialY });
    }

    // 生成第一个食物
    generateFood();

    // 更新UI
    DOM_ELEMENTS.score.textContent = '0';
    DOM_ELEMENTS.snakeLength.textContent = snake.length;
    DOM_ELEMENTS.playTime.textContent = '0s';
}

/**
 * 切换暂停/继续状态
 */
function togglePause() {
    if (gameState === 'playing') {
        pauseGame();
    } else if (gameState === 'paused') {
        resumeGame();
    }
}

/**
 * 暂停游戏
 */
function pauseGame() {
    if (gameState !== 'playing') return;

    // 播放暂停音效
    playPauseSound();

    gameState = 'paused';
    clearInterval(gameLoop);
    gameLoop = null;
    clearInterval(playTimeInterval);
    playTimeInterval = null;

    // 显示暂停界面
    DOM_ELEMENTS.pauseScreen.classList.add('active');
}

/**
 * 继续游戏
 */
function resumeGame() {
    if (gameState !== 'paused') return;

    // 播放继续游戏音效
    playPauseSound();

    // 隐藏暂停界面
    DOM_ELEMENTS.pauseScreen.classList.remove('active');

    // 恢复游戏
    gameState = 'playing';
    gameLoop = setInterval(gameStep, currentSpeed);

    // 恢复计时器
    playTimeInterval = setInterval(() => {
        playTime++;
        DOM_ELEMENTS.playTime.textContent = playTime + 's';
    }, 1000);
}

/**
 * 游戏结束
 */
function gameOver() {
    gameState = 'over';

    // 播放游戏结束音效
    playGameOverSound();

    // 停止游戏循环
    clearInterval(gameLoop);
    gameLoop = null;
    clearInterval(playTimeInterval);
    playTimeInterval = null;

    // 更新统计数据
    totalScore += score;
    totalFood += Math.floor(score / GAME_CONFIG.SCORE_PER_FOOD);
    DOM_ELEMENTS.totalScore.textContent = totalScore;
    DOM_ELEMENTS.totalFood.textContent = totalFood;

    // 保存最高分
    saveHighScore();

    // 更新结束界面显示
    DOM_ELEMENTS.finalScore.textContent = score;
    DOM_ELEMENTS.finalLength.textContent = snake.length;

    // 显示结束界面
    DOM_ELEMENTS.gameOverScreen.classList.add('active');
}

// ==================== 游戏核心逻辑 ====================

/**
 * 游戏主循环的每一步
 */
function gameStep() {
    // 更新方向
    direction = nextDirection;

    // 计算蛇头新位置
    const head = { ...snake[0] };
    switch (direction) {
        case 'up':
            head.y -= GAME_CONFIG.GRID_SIZE;
            break;
        case 'down':
            head.y += GAME_CONFIG.GRID_SIZE;
            break;
        case 'left':
            head.x -= GAME_CONFIG.GRID_SIZE;
            break;
        case 'right':
            head.x += GAME_CONFIG.GRID_SIZE;
            break;
    }

    // 检测碰撞（撞墙或撞自己）
    if (checkCollision(head)) {
        gameOver();
        return;
    }

    // 将新蛇头添加到蛇身
    snake.unshift(head);

    // 检测是否吃到食物
    if (head.x === food.x && head.y === food.y) {
        // 吃到食物：加分、加长、播放特效、播放音效、生成新食物
        score += GAME_CONFIG.SCORE_PER_FOOD;
        DOM_ELEMENTS.score.textContent = score;
        DOM_ELEMENTS.snakeLength.textContent = snake.length;

        // 触发吃食物特效
        eatEffect = { active: true, x: food.x, y: food.y, alpha: 1 };

        // 播放吃食物音效
        playEatSound();

        // 生成新食物
        generateFood();
    } else {
        // 没吃到食物：移除蛇尾（保持长度不变）
        snake.pop();
    }

    // 绘制游戏画面
    draw();
}

/**
 * 检测碰撞
 * @param {Object} head - 蛇头位置 {x, y}
 * @returns {boolean} - 是否碰撞
 */
function checkCollision(head) {
    // 检测撞墙
    if (head.x < 0 || head.x >= GAME_CONFIG.CANVAS_SIZE ||
        head.y < 0 || head.y >= GAME_CONFIG.CANVAS_SIZE) {
        return true;
    }

    // 检测撞自己（排除蛇头本身）
    for (let i = 0; i < snake.length; i++) {
        if (snake[i].x === head.x && snake[i].y === head.y) {
            return true;
        }
    }

    return false;
}

/**
 * 生成新食物（确保不生成在蛇身上）
 */
function generateFood() {
    const gridCount = GAME_CONFIG.CANVAS_SIZE / GAME_CONFIG.GRID_SIZE;
    let newFood;
    let isOnSnake;

    // 循环直到找到不在蛇身上的位置
    do {
        isOnSnake = false;
        newFood = {
            x: Math.floor(Math.random() * gridCount) * GAME_CONFIG.GRID_SIZE,
            y: Math.floor(Math.random() * gridCount) * GAME_CONFIG.GRID_SIZE
        };

        // 检查是否与蛇身重叠
        for (const segment of snake) {
            if (segment.x === newFood.x && segment.y === newFood.y) {
                isOnSnake = true;
                break;
            }
        }
    } while (isOnSnake);

    food = newFood;
}

// ==================== 绘制函数 ====================

/**
 * 绘制游戏画面（每帧调用）
 */
function draw() {
    // 清空画布
    ctx.clearRect(0, 0, GAME_CONFIG.CANVAS_SIZE, GAME_CONFIG.CANVAS_SIZE);

    // 绘制背景网格
    drawGrid();

    // 绘制食物
    drawFood();

    // 绘制蛇
    drawSnake();

    // 绘制吃食物特效
    if (eatEffect.active) {
        drawEatEffect();
    }
}

/**
 * 绘制背景网格
 */
function drawGrid() {
    ctx.strokeStyle = 'rgba(74, 111, 165, 0.2)';
    ctx.lineWidth = 0.5;

    const gridCount = GAME_CONFIG.CANVAS_SIZE / GAME_CONFIG.GRID_SIZE;

    // 绘制垂直线
    for (let i = 0; i <= gridCount; i++) {
        ctx.beginPath();
        ctx.moveTo(i * GAME_CONFIG.GRID_SIZE, 0);
        ctx.lineTo(i * GAME_CONFIG.GRID_SIZE, GAME_CONFIG.CANVAS_SIZE);
        ctx.stroke();
    }

    // 绘制水平线
    for (let i = 0; i <= gridCount; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * GAME_CONFIG.GRID_SIZE);
        ctx.lineTo(GAME_CONFIG.CANVAS_SIZE, i * GAME_CONFIG.GRID_SIZE);
        ctx.stroke();
    }
}

/**
 * 绘制食物
 */
function drawFood() {
    // 绘制食物主体（红色圆形）
    ctx.fillStyle = '#ff4757';
    ctx.beginPath();
    const centerX = food.x + GAME_CONFIG.GRID_SIZE / 2;
    const centerY = food.y + GAME_CONFIG.GRID_SIZE / 2;
    const radius = GAME_CONFIG.GRID_SIZE / 2 - 2;
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.fill();

    // 绘制食物高光效果
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.beginPath();
    ctx.arc(centerX - 2, centerY - 2, radius / 3, 0, Math.PI * 2);
    ctx.fill();
}

/**
 * 绘制蛇
 */
function drawSnake() {
    snake.forEach((segment, index) => {
        if (index === 0) {
            // 绘制蛇头（深绿色）
            ctx.fillStyle = '#00ff88';
            ctx.shadowColor = '#00ff88';
            ctx.shadowBlur = 10;
        } else {
            // 绘制蛇身（浅绿色，越靠后越浅）
            const greenValue = Math.max(150, 204 - index * 5);
            ctx.fillStyle = `rgb(0, ${greenValue}, 70)`;
            ctx.shadowBlur = 0;
        }

        // 绘制圆角矩形
        const padding = 1;
        const size = GAME_CONFIG.GRID_SIZE - padding * 2;
        roundRect(ctx, segment.x + padding, segment.y + padding, size, size, 4);
        ctx.fill();

        // 绘制蛇头眼睛
        if (index === 0) {
            drawSnakeEyes(segment);
        }

        ctx.shadowBlur = 0;
    });
}

/**
 * 绘制蛇头眼睛（根据移动方向）
 */
function drawSnakeEyes(head) {
    ctx.fillStyle = '#000';
    const eyeSize = 3;
    const eyeOffset = 5;

    let eye1X, eye1Y, eye2X, eye2Y;
    const centerX = head.x + GAME_CONFIG.GRID_SIZE / 2;
    const centerY = head.y + GAME_CONFIG.GRID_SIZE / 2;

    switch (direction) {
        case 'up':
            eye1X = centerX - eyeOffset;
            eye1Y = centerY - 2;
            eye2X = centerX + eyeOffset;
            eye2Y = centerY - 2;
            break;
        case 'down':
            eye1X = centerX - eyeOffset;
            eye1Y = centerY + 2;
            eye2X = centerX + eyeOffset;
            eye2Y = centerY + 2;
            break;
        case 'left':
            eye1X = centerX - 2;
            eye1Y = centerY - eyeOffset;
            eye2X = centerX - 2;
            eye2Y = centerY + eyeOffset;
            break;
        case 'right':
            eye1X = centerX + 2;
            eye1Y = centerY - eyeOffset;
            eye2X = centerX + 2;
            eye2Y = centerY + eyeOffset;
            break;
    }

    ctx.beginPath();
    ctx.arc(eye1X, eye1Y, eyeSize, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eye2X, eye2Y, eyeSize, 0, Math.PI * 2);
    ctx.fill();
}

/**
 * 绘制吃食物特效
 */
function drawEatEffect() {
    ctx.save();
    ctx.globalAlpha = eatEffect.alpha;
    ctx.fillStyle = '#ffdd59';
    ctx.beginPath();
    const centerX = eatEffect.x + GAME_CONFIG.GRID_SIZE / 2;
    const centerY = eatEffect.y + GAME_CONFIG.GRID_SIZE / 2;
    const radius = (1 - eatEffect.alpha) * 30 + 10;
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 逐渐消失
    eatEffect.alpha -= 0.1;
    if (eatEffect.alpha <= 0) {
        eatEffect.active = false;
    }
}

/**
 * 绘制开始界面
 */
function drawStartScreen() {
    ctx.clearRect(0, 0, GAME_CONFIG.CANVAS_SIZE, GAME_CONFIG.CANVAS_SIZE);
    drawGrid();

    // 绘制装饰性蛇（居中显示在400x400画布上）
    const startX = (GAME_CONFIG.CANVAS_SIZE / 2) - 60;
    const startY = GAME_CONFIG.CANVAS_SIZE / 2;
    const demoSnake = [
        { x: startX, y: startY },
        { x: startX + GAME_CONFIG.GRID_SIZE, y: startY },
        { x: startX + GAME_CONFIG.GRID_SIZE * 2, y: startY },
        { x: startX + GAME_CONFIG.GRID_SIZE * 3, y: startY },
        { x: startX + GAME_CONFIG.GRID_SIZE * 4, y: startY },
        { x: startX + GAME_CONFIG.GRID_SIZE * 5, y: startY }
    ];

    demoSnake.forEach((segment, index) => {
        ctx.fillStyle = index === 0 ? '#00ff88' : '#00cc6a';
        const padding = 1;
        const size = GAME_CONFIG.GRID_SIZE - padding * 2;
        roundRect(ctx, segment.x + padding, segment.y + padding, size, size, 4);
        ctx.fill();
    });

    // 绘制装饰性食物（在蛇头左前方）
    ctx.fillStyle = '#ff4757';
    ctx.beginPath();
    ctx.arc(startX - 15, startY + GAME_CONFIG.GRID_SIZE / 2, 8, 0, Math.PI * 2);
    ctx.fill();
}

/**
 * 绘制圆角矩形辅助函数
 * @param {CanvasRenderingContext2D} ctx - 绘图上下文
 * @param {number} x - 左上角x坐标
 * @param {number} y - 左上角y坐标
 * @param {number} width - 宽度
 * @param {number} height - 高度
 * @param {number} radius - 圆角半径
 */
function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

// ==================== UI辅助函数 ====================

/**
 * 切换音效开关
 */
function toggleSound() {
    soundEnabled = !soundEnabled;
    const btn = document.getElementById('sound-toggle');
    btn.querySelector('i').className = soundEnabled ? 'fas fa-volume-up' : 'fas fa-volume-mute';
}

/**
 * 显示帮助模态框
 */
function showHelp() {
    if (gameState === 'playing') {
        pauseGame();
    }
    DOM_ELEMENTS.helpModal.classList.add('active');
}

/**
 * 隐藏帮助模态框
 */
function hideHelp() {
    DOM_ELEMENTS.helpModal.classList.remove('active');
}

// ==================== 页面加载完成后初始化 ====================
window.addEventListener('load', init);
