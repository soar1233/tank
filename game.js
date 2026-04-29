const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const TILE_SIZE = 40;
const COLS = 20;
const ROWS = 15;

const DIRECTIONS = {
    UP: 0,
    RIGHT: 1,
    DOWN: 2,
    LEFT: 3
};

let gameState = 'menu';
let score = 0;
let lives = 3;
let level = 1;
let gameLoopId = null;

// 地图: 0=空地, 1=砖墙, 2=铁墙, 3=玩家基地
let map = [];

function generateMap() {
    map = [];
    for (let row = 0; row < ROWS; row++) {
        map[row] = [];
        for (let col = 0; col < COLS; col++) {
            if (row === 0 || row === ROWS - 1 || col === 0 || col === COLS - 1) {
                map[row][col] = 2;
            } else if (Math.random() < 0.15 && !(row > ROWS - 4 && col > COLS - 4)) {
                map[row][col] = Math.random() < 0.7 ? 1 : 2;
            } else {
                map[row][col] = 0;
            }
        }
    }
    // 玩家基地区域
    map[ROWS - 2][COLS - 2] = 3;
    map[ROWS - 2][COLS - 3] = 1;
    map[ROWS - 3][COLS - 2] = 1;
    map[ROWS - 3][COLS - 3] = 1;
}

class Tank {
    constructor(x, y, color, isPlayer = false) {
        this.x = x;
        this.y = y;
        this.width = 36;
        this.height = 36;
        this.direction = DIRECTIONS.UP;
        this.speed = isPlayer ? 3 : 1.5 + level * 0.3;
        this.color = color;
        this.isPlayer = isPlayer;
        this.bullets = [];
        this.lastShot = 0;
        this.shootCooldown = isPlayer ? 300 : 1500 - level * 100;
        this.alive = true;
        this.moveTimer = 0;
        this.moveDuration = 0;
    }

    draw() {
        if (!this.alive) return;
        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
        ctx.rotate(this.direction * Math.PI / 2);

        // 坦克主体
        ctx.fillStyle = this.color;
        ctx.fillRect(-15, -15, 30, 30);

        // 履带
        ctx.fillStyle = '#333';
        ctx.fillRect(-18, -16, 4, 32);
        ctx.fillRect(14, -16, 4, 32);

        // 炮塔
        ctx.fillStyle = this.isPlayer ? '#44ff44' : '#ff4444';
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();

        // 炮管
        ctx.fillStyle = '#666';
        ctx.fillRect(-3, -22, 6, 15);

        ctx.restore();
    }

    canMove(newX, newY) {
        const margin = 2;
        const points = [
            { x: newX + margin, y: newY + margin },
            { x: newX + this.width - margin, y: newY + margin },
            { x: newX + margin, y: newY + this.height - margin },
            { x: newX + this.width - margin, y: newY + this.height - margin }
        ];

        for (let p of points) {
            const col = Math.floor(p.x / TILE_SIZE);
            const row = Math.floor(p.y / TILE_SIZE);
            if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return false;
            if (map[row][col] === 1 || map[row][col] === 2) return false;
        }
        return true;
    }

    move() {
        if (!this.alive) return;
        let dx = 0, dy = 0;
        switch (this.direction) {
            case DIRECTIONS.UP: dy = -this.speed; break;
            case DIRECTIONS.RIGHT: dx = this.speed; break;
            case DIRECTIONS.DOWN: dy = this.speed; break;
            case DIRECTIONS.LEFT: dx = -this.speed; break;
        }
        const newX = this.x + dx;
        const newY = this.y + dy;
        if (this.canMove(newX, newY)) {
            this.x = newX;
            this.y = newY;
        }
    }

    shoot() {
        const now = Date.now();
        if (now - this.lastShot < this.shootCooldown) return;
        this.lastShot = now;

        let bx = this.x + this.width / 2 - 3;
        let by = this.y + this.height / 2 - 3;
        let bdx = 0, bdy = 0;
        const speed = 6;

        switch (this.direction) {
            case DIRECTIONS.UP: bdy = -speed; by -= 20; break;
            case DIRECTIONS.RIGHT: bdx = speed; bx += 20; break;
            case DIRECTIONS.DOWN: bdy = speed; by += 20; break;
            case DIRECTIONS.LEFT: bdx = -speed; bx -= 20; break;
        }

        this.bullets.push({ x: bx, y: by, dx: bdx, dy: bdy, width: 6, height: 6 });
    }

    updateBullets() {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.x += b.dx;
            b.y += b.dy;

            // 边界检测
            if (b.x < 0 || b.x > canvas.width || b.y < 0 || b.y > canvas.height) {
                this.bullets.splice(i, 1);
                continue;
            }

            // 地图碰撞
            const col = Math.floor((b.x + b.width / 2) / TILE_SIZE);
            const row = Math.floor((b.y + b.height / 2) / TILE_SIZE);
            if (row >= 0 && row < ROWS && col >= 0 && col < COLS) {
                if (map[row][col] === 1) {
                    map[row][col] = 0;
                    this.bullets.splice(i, 1);
                    continue;
                } else if (map[row][col] === 2 || map[row][col] === 3) {
                    this.bullets.splice(i, 1);
                    continue;
                }
            }
        }
    }

    drawBullets() {
        ctx.fillStyle = this.isPlayer ? '#ffff00' : '#ff8800';
        for (let b of this.bullets) {
            ctx.fillRect(b.x, b.y, b.width, b.height);
        }
    }

    aiUpdate() {
        if (!this.alive || this.isPlayer) return;
        this.moveTimer++;
        if (this.moveTimer > this.moveDuration) {
            this.moveTimer = 0;
            this.moveDuration = 30 + Math.random() * 60;
            this.direction = Math.floor(Math.random() * 4);
        }
        this.move();
        if (Math.random() < 0.02) this.shoot();
    }
}

let player;
let enemies = [];
let particles = [];

function createExplosion(x, y, color) {
    for (let i = 0; i < 15; i++) {
        particles.push({
            x: x,
            y: y,
            dx: (Math.random() - 0.5) * 6,
            dy: (Math.random() - 0.5) * 6,
            life: 30,
            color: color,
            size: 3 + Math.random() * 4
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.dx;
        p.y += p.dy;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    for (let p of particles) {
        ctx.globalAlpha = p.life / 30;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
}

function drawMap() {
    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
            const x = col * TILE_SIZE;
            const y = row * TILE_SIZE;
            switch (map[row][col]) {
                case 1: // 砖墙
                    ctx.fillStyle = '#c4956a';
                    ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
                    ctx.strokeStyle = '#8b6914';
                    ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
                    break;
                case 2: // 铁墙
                    ctx.fillStyle = '#888';
                    ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
                    ctx.strokeStyle = '#555';
                    ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
                    break;
                case 3: // 基地
                    ctx.fillStyle = '#00ff88';
                    ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
                    ctx.strokeStyle = '#fff';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(x + 5, y + 5, TILE_SIZE - 10, TILE_SIZE - 10);
                    ctx.lineWidth = 1;
                    break;
            }
        }
    }
}

function checkBulletCollisions() {
    // 玩家子弹打敌人
    for (let i = player.bullets.length - 1; i >= 0; i--) {
        const b = player.bullets[i];
        for (let enemy of enemies) {
            if (!enemy.alive) continue;
            if (b.x < enemy.x + enemy.width && b.x + b.width > enemy.x &&
                b.y < enemy.y + enemy.height && b.y + b.height > enemy.y) {
                enemy.alive = false;
                player.bullets.splice(i, 1);
                createExplosion(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, '#ff4444');
                score += 100;
                updateUI();
                break;
            }
        }
    }

    // 敌人子弹打玩家
    for (let enemy of enemies) {
        for (let i = enemy.bullets.length - 1; i >= 0; i--) {
            const b = enemy.bullets[i];
            if (b.x < player.x + player.width && b.x + b.width > player.x &&
                b.y < player.y + player.height && b.y + b.height > player.y) {
                enemy.bullets.splice(i, 1);
                lives--;
                createExplosion(player.x + player.width / 2, player.y + player.height / 2, '#ffff00');
                updateUI();
                if (lives <= 0) {
                    gameState = 'gameover';
                } else {
                    player.x = 60;
                    player.y = 60;
                    player.direction = DIRECTIONS.UP;
                }
                break;
            }
        }
    }

    // 子弹互消
    for (let pb of player.bullets) {
        for (let enemy of enemies) {
            for (let i = enemy.bullets.length - 1; i >= 0; i--) {
                const eb = enemy.bullets[i];
                if (pb.x < eb.x + eb.width && pb.x + pb.width > eb.x &&
                    pb.y < eb.y + eb.height && pb.y + pb.height > eb.y) {
                    enemy.bullets.splice(i, 1);
                    const idx = player.bullets.indexOf(pb);
                    if (idx > -1) player.bullets.splice(idx, 1);
                    createExplosion((pb.x + eb.x) / 2, (pb.y + eb.y) / 2, '#fff');
                    break;
                }
            }
        }
    }
}

function spawnEnemies() {
    enemies = [];
    const enemyCount = 2 + level;
    const spawnPoints = [
        { x: 60, y: canvas.height - 100 },
        { x: canvas.width / 2 - 20, y: 60 },
        { x: canvas.width - 100, y: canvas.height / 2 }
    ];
    for (let i = 0; i < enemyCount; i++) {
        const sp = spawnPoints[i % spawnPoints.length];
        enemies.push(new Tank(sp.x + (Math.random() - 0.5) * 40, sp.y + (Math.random() - 0.5) * 40, '#8b0000', false));
    }
}

function updateUI() {
    document.getElementById('score').textContent = score;
    document.getElementById('lives').textContent = lives;
    document.getElementById('level').textContent = level;
}

const keys = {};

function handleInput() {
    if (!player || !player.alive) return;
    if (keys['w'] || keys['arrowup']) {
        player.direction = DIRECTIONS.UP;
        player.move();
    }
    if (keys['s'] || keys['arrowdown']) {
        player.direction = DIRECTIONS.DOWN;
        player.move();
    }
    if (keys['a'] || keys['arrowleft']) {
        player.direction = DIRECTIONS.LEFT;
        player.move();
    }
    if (keys['d'] || keys['arrowright']) {
        player.direction = DIRECTIONS.RIGHT;
        player.move();
    }
}

document.addEventListener('keydown', (e) => {
    keys[e.key.toLowerCase()] = true;
    if (e.key === ' ' || e.key.toLowerCase() === 'j') {
        if (gameState === 'playing') player.shoot();
    }
});

document.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
});

function initGame() {
    score = 0;
    lives = 3;
    level = 1;
    generateMap();
    player = new Tank(60, 60, '#006400', true);
    spawnEnemies();
    updateUI();
}

function nextLevel() {
    level++;
    generateMap();
    player.x = 60;
    player.y = 60;
    player.direction = DIRECTIONS.UP;
    player.bullets = [];
    spawnEnemies();
    updateUI();
}

function gameLoop() {
    if (gameState !== 'playing') {
        ctx.fillStyle = 'rgba(0,0,0,0.8)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 40px Microsoft YaHei';
        ctx.textAlign = 'center';
        if (gameState === 'menu') {
            ctx.fillText('坦克大战', canvas.width / 2, canvas.height / 2 - 40);
            ctx.font = '20px Microsoft YaHei';
            ctx.fillText('点击"开始游戏"按钮开始', canvas.width / 2, canvas.height / 2 + 20);
        } else if (gameState === 'gameover') {
            ctx.fillStyle = '#ff4444';
            ctx.fillText('游戏结束', canvas.width / 2, canvas.height / 2 - 40);
            ctx.fillStyle = '#fff';
            ctx.font = '24px Microsoft YaHei';
            ctx.fillText(`最终得分: ${score}`, canvas.width / 2, canvas.height / 2 + 20);
        } else if (gameState === 'paused') {
            ctx.fillText('暂停', canvas.width / 2, canvas.height / 2);
        }
        ctx.textAlign = 'left';
        gameLoopId = requestAnimationFrame(gameLoop);
        return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawMap();

    handleInput();

    player.updateBullets();
    player.drawBullets();
    player.draw();

    let aliveEnemies = 0;
    for (let enemy of enemies) {
        enemy.aiUpdate();
        enemy.updateBullets();
        enemy.drawBullets();
        enemy.draw();
        if (enemy.alive) aliveEnemies++;
    }

    if (aliveEnemies === 0) {
        nextLevel();
    }

    checkBulletCollisions();
    updateParticles();
    drawParticles();

    gameLoopId = requestAnimationFrame(gameLoop);
}

// 防止坦克重叠
function checkTankCollision() {
    for (let enemy of enemies) {
        if (!enemy.alive) continue;
        if (player.x < enemy.x + enemy.width && player.x + player.width > enemy.x &&
            player.y < enemy.y + enemy.height && player.y + player.height > enemy.y) {
            // 简单推开
            const dx = player.x - enemy.x;
            const dy = player.y - enemy.y;
            if (Math.abs(dx) > Math.abs(dy)) {
                if (dx > 0) player.x = enemy.x + enemy.width + 1;
                else player.x = enemy.x - player.width - 1;
            } else {
                if (dy > 0) player.y = enemy.y + enemy.height + 1;
                else player.y = enemy.y - player.height - 1;
            }
        }
    }
}

// 在gameLoop中添加碰撞检测
const originalGameLoop = gameLoop;
gameLoop = function() {
    if (gameState === 'playing') {
        checkTankCollision();
    }
    originalGameLoop();
};

document.getElementById('startBtn').addEventListener('click', () => {
    if (gameLoopId) cancelAnimationFrame(gameLoopId);
    initGame();
    gameState = 'playing';
    gameLoop();
});

document.getElementById('pauseBtn').addEventListener('click', () => {
    if (gameState === 'playing') {
        gameState = 'paused';
    } else if (gameState === 'paused') {
        gameState = 'playing';
    }
});

// 初始画面
initGame();
gameState = 'menu';
gameLoop();
