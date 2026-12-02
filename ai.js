((root) => {
  const rules = typeof module !== 'undefined' ? require('./rules.js') : root.EinsteinRules;
  const dice = [1, 2, 3, 4, 5, 6];
  const distances = [rules.RED, rules.BLUE].map(side => Array.from({ length: 25 }, (_, index) => {
    const [x, y] = rules.xy(index);
    const [gx, gy] = rules.xy(rules.goal(side));
    return Math.max(Math.abs(gx - x), Math.abs(gy - y));
  }));
  const rollChoices = Array.from({ length: 64 }, (_, mask) =>
    dice.map(die => rules.candidates(dice.filter(number => mask & (1 << (number - 1))), 1, die)));
  const exhausted = Symbol('search budget');

  function evaluate({ board, side }) {
    const profiles = [
      { mask: 0, count: 0, steps: [] },
      { mask: 0, count: 0, steps: [] },
    ];
    for (let i = 0; i < board.length; i++) {
      const piece = board[i];
      if (!piece) continue;
      const team = piece > 0 ? 0 : 1;
      const number = Math.abs(piece);
      const profile = profiles[team];
      profile.mask |= 1 << (number - 1);
      profile.count++;
      profile.steps[number] = distances[team][i];
    }
    const strength = ({ mask, count, steps }) => {
      let pressure = 0;
      for (const choices of rollChoices[mask]) {
        const distance = Math.min(...choices.map(number => steps[number]));
        pressure += 1 / distance ** 1.55;
      }
      return pressure / 6 + .10 * Math.log2(count);
    };
    const advantage = (strength(profiles[0]) - strength(profiles[1])) * side + .05;
    return .5 + .48 * Math.tanh(2.6 * advantage);
  }

  function advance(board, { from, to }) {
    const updated = board.slice();
    updated[to] = updated[from];
    updated[from] = 0;
    return updated;
  }

  function wins(board, side, to) {
    return to === rules.goal(side) || !board.some(piece => piece * side < 0);
  }

  function standard(game) {
    const options = rules.moves(game).map(move => {
      const board = advance(game.board, move);
      return { move, board, win: wins(board, game.side, move.to) };
    });
    const immediate = options.find(option => option.win);
    if (immediate || options.length < 2) return immediate?.move ?? options[0]?.move ?? null;

    let expanded = 0;
    const cache = new Map();
    // Search values are win probabilities for the side about to roll.
    function search(board, side, depth) {
      const position = { board, side };
      const key = depth + '/' + side + '/' + board.join(',');
      if (cache.has(key)) return cache.get(key);
      if (++expanded > 16000) throw exhausted;
      if (depth === 0) {
        const value = evaluate(position);
        cache.set(key, value);
        return value;
      }

      let sum = 0;
      const replies = new Map();
      const goal = rules.goal(side);
      const enemies = board.filter(piece => piece * side < 0).length;
      for (const die of dice) {
        const moves = rules.moves({ ...position, die });
        let best = 0;
        // A winning reply makes all other moves for this die irrelevant.
        if (moves.some(move => move.to === goal || (enemies === 1 && board[move.to] * side < 0))) {
          sum += 1;
          continue;
        }
        for (const move of moves) {
          const id = move.from * 25 + move.to;
          if (!replies.has(id)) {
            replies.set(id, 1 - search(advance(board, move), -side, depth - 1));
          }
          best = Math.max(best, replies.get(id));
          if (best === 1) break;
        }
        sum += best;
      }
      const value = sum / 6;
      cache.set(key, value);
      return value;
    }

    let choice = options[0];
    for (let depth = 1; depth <= 12; depth++) {
      try {
        let score = -Infinity;
        let best = choice;
        for (const option of options) {
          const value = 1 - search(option.board, -game.side, depth);
          if (value === 1) return option.move;
          if (value > score) {
            score = value;
            best = option;
          }
        }
        choice = best;
        if (score === 0) break;
      } catch (error) {
        if (error !== exhausted) throw error;
        break;
      }
    }
    return choice.move;
  }

  const policies = { standard };
  if (typeof module !== 'undefined') module.exports = policies;
  else root.EinsteinAI = policies;
})(globalThis);

