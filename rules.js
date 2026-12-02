((root) => {
  const RED = 1;
  const BLUE = -1;
  const other = side => -side;
  const goal = side => side === RED ? 24 : 0;
  const xy = index => [index % 5 + 1, Math.floor(index / 5) + 1];
  const roll = (random = Math.random) => Math.floor(random() * 6) + 1;
  const color = side => side > 0 ? '红方' : '蓝方';
  const initial = () => {
    const board = Array(25).fill(0);
    [0, 1, 2, 5, 6, 10].forEach((index, i) => {
      board[index] = i + 1;
      board[24 - index] = -(i + 1);
    });
    return board;
  };

  function candidates(board, side, die) {
    const numbers = board.filter(piece => piece * side > 0).map(Math.abs);
    if (numbers.includes(die)) return [die];
    const lower = Math.max(0, ...numbers.filter(number => number < die));
    const higher = Math.min(7, ...numbers.filter(number => number > die));
    return [lower, higher].filter(number => number > 0 && number < 7);
  }

  function moves({ board, side, die, winner }) {
    if (winner) return [];
    const available = candidates(board, side, die);
    return available.flatMap(number => {
      const from = board.indexOf(side * number);
      const [x, y] = xy(from);
      return [[x + side, y], [x, y + side], [x + side, y + side]]
        .filter(([nx, ny]) => nx >= 1 && nx <= 5 && ny >= 1 && ny <= 5)
        .map(([nx, ny]) => ({ from, to: (ny - 1) * 5 + nx - 1 }));
    });
  }

  function create(human, random = Math.random) {
    const first = random() < .5 ? RED : BLUE;
    return {
      id: globalThis.crypto.randomUUID?.() ?? Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4))).join('-'),
      human, first, side: first, die: roll(random), board: initial(),
      winner: 0, reason: '', log: [], used: 0,
    };
  }

  function play(game, from, to, nextRoll = roll) {
    if (!moves(game).some(move => move.from === from && move.to === to)) return game;
    const { board, side, die } = game;
    const updated = board.slice();
    const piece = board[from];
    const captured = board[to];
    updated[from] = 0;
    updated[to] = piece;
    const reason = to === goal(side) ? '抵达对方角点' :
      updated.some(value => value * side < 0) ? '' : '对方已无棋子';
    const winner = reason ? side : 0;
    return {
      ...game, board: updated, side: winner || other(side), die: winner ? die : nextRoll(),
      reason, winner, log: [...game.log, { from, to, piece, captured, die }],
    };
  }

  function replay(game, log, die) {
    let result = {
      ...game, board: initial(), side: game.first, die: log[0]?.die ?? die,
      winner: 0, reason: '', log: [],
    };
    for (const [i, entry] of log.entries()) {
      if (!validDie(entry.die) || result.die !== entry.die) throw new Error('骰子点数无效');
      const next = play(result, entry.from, entry.to, () => log[i + 1]?.die ?? die);
      const actual = next.log.at(-1);
      if (next === result || actual.piece !== entry.piece || actual.captured !== entry.captured) {
        throw new Error('走棋记录无效');
      }
      result = next;
    }
    return result;
  }

  function canUndo(game) {
    return !game.winner && game.used < 3 && game.log.at(-2)?.piece * game.human > 0 &&
      game.log.at(-1)?.piece * game.human < 0;
  }

  function undo(game) {
    if (!canUndo(game)) return game;
    return { ...replay(game, game.log.slice(0, -2), game.log.at(-2).die), used: game.used + 1 };
  }

  const validDie = die => Number.isInteger(die) && die >= 1 && die <= 6;
  function restore(game) {
    if (!game || typeof game.id !== 'string' || !/^[\w-]{1,80}$/.test(game.id) ||
      ![RED, BLUE].includes(game.human) || ![RED, BLUE].includes(game.first) ||
      !validDie(game.die) || !Number.isInteger(game.used) || game.used < 0 || game.used > 3 ||
      !Array.isArray(game.log) || game.log.length > 96) throw new Error('存档格式无效');
    const { id, human, first, used, log, die } = game;
    const result = replay({ id, human, first, used }, log, die);
    if (result.side !== game.side || result.die !== die || result.winner !== game.winner ||
      JSON.stringify(result.board) !== JSON.stringify(game.board)) throw new Error('存档与走棋记录不符');
    return result;
  }

  const rules = { RED, BLUE, color, xy, goal, candidates, moves, create, play, canUndo, undo, restore };
  if (typeof module !== 'undefined') module.exports = rules;
  else root.EinsteinRules = rules;
})(globalThis);
