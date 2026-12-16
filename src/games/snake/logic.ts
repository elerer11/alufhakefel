/** סנייק ניאון – לוגיקה טהורה (סעיף 9.5.11). */
export type Dir = 'up' | 'down' | 'left' | 'right';
export interface Cell {
  x: number;
  y: number;
}

export interface SnakeState {
  grid: number;
  snake: Cell[]; // ראש ראשון
  dir: Dir;
  queue: Dir[];
  food: Cell | null;
  walls: 'open' | 'closed';
  score: number;
  status: 'playing' | 'won' | 'lost';
  crashAt: Cell | null;
}

const OPP: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const DELTA: Record<Dir, Cell> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

export function newSnake(grid: number, walls: 'open' | 'closed', rand: () => number): SnakeState {
  const c = Math.floor(grid / 2);
  const snake = [{ x: c, y: c }, { x: c, y: c + 1 }, { x: c, y: c + 2 }];
  const s: SnakeState = { grid, snake, dir: 'up', queue: [], food: null, walls, score: 0, status: 'playing', crashAt: null };
  s.food = placeFood(s, rand);
  return s;
}

/** תור כיוונים: מונע פנייה של 180° גם בשתי הקשות באותו צעד */
export function enqueueDir(s: SnakeState, d: Dir): SnakeState {
  const last = s.queue[s.queue.length - 1] ?? s.dir;
  if (d === last || d === OPP[last] || s.queue.length >= 3) return s;
  return { ...s, queue: [...s.queue, d] };
}

/** אוכל רק בתא פנוי; אין תא פנוי → null */
export function placeFood(s: Pick<SnakeState, 'grid' | 'snake'>, rand: () => number): Cell | null {
  const occupied = new Set(s.snake.map((c) => `${c.x},${c.y}`));
  const free: Cell[] = [];
  for (let y = 0; y < s.grid; y++) for (let x = 0; x < s.grid; x++) if (!occupied.has(`${x},${y}`)) free.push({ x, y });
  if (!free.length) return null;
  return free[Math.floor(rand() * free.length)]!;
}

export function step(s: SnakeState, rand: () => number, pointsPerFood = 10): SnakeState {
  if (s.status !== 'playing') return s;
  const [dir, ...queue] = s.queue.length ? s.queue : [s.dir];
  const head = s.snake[0]!;
  let nx = head.x + DELTA[dir!].x;
  let ny = head.y + DELTA[dir!].y;
  if (s.walls === 'open') {
    nx = (nx + s.grid) % s.grid;
    ny = (ny + s.grid) % s.grid;
  } else if (nx < 0 || ny < 0 || nx >= s.grid || ny >= s.grid) {
    return { ...s, dir: dir!, queue, status: 'lost', crashAt: head };
  }
  const eats = !!s.food && s.food.x === nx && s.food.y === ny;
  // התנגשות בזנב: אם לא אוכלים, הזנב מתפנה באותו צעד
  const body = eats ? s.snake : s.snake.slice(0, -1);
  if (body.some((c) => c.x === nx && c.y === ny)) return { ...s, dir: dir!, queue, status: 'lost', crashAt: { x: nx, y: ny } };
  const snake = [{ x: nx, y: ny }, ...body];
  const next: SnakeState = { ...s, snake, dir: dir!, queue, score: s.score + (eats ? pointsPerFood : 0) };
  if (eats) {
    next.food = placeFood(next, rand);
    if (next.food === null) next.status = 'won'; // לוח מלא = ניצחון
  }
  return next;
}
