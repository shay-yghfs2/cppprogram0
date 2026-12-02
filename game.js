(() => {
  const rules = globalThis.EinsteinRules;
  const ai = globalThis.EinsteinAI.standard;
  const $ = id => document.getElementById(id);
  const key = 'einstein-chess.v1';
  const color = rules.color;
  const team = side => side > 0 ? 'red' : 'blue';
  const coord = index => '(' + rules.xy(index).join(',') + ')';
  const pieceName = piece => color(piece) + Math.abs(piece) + '号';
  const icons = {
    dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.01M12 12h.01M16 16h.01" stroke-width="3"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3h.01"/>',
    grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18m6-18v18M3 9h18M3 15h18"/>',
    target: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/><circle cx="12" cy="12" r="2"/>',
    play: '<path d="m8 5 11 7-11 7z"/>',
    undo: '<path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    save: '<path d="M5 3h12l4 4v14H3V3zm3 0v6h8V3M7 21v-7h10v7"/>',
    folder: '<path d="M3 7V5h6l3 3h9v12H3z"/>',
    exit: '<path d="M12 4H4v16h8m3-12 4 4-4 4m-7-4h11"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
  };
  for (const element of document.querySelectorAll('[data-icon]')) {
    element.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      icons[element.dataset.icon] + '</svg>';
  }

  const cells = [];
  for (let index = 0; index < 25; index++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.addEventListener('click', () => clickCell(index));
    $('board').append(cell);
    cells.push(cell);
  }

  let game = null;
  let saved = null;
  let paused = true;
  let faction = rules.RED;
  let selected = null;
  let timer;
  let dialogAction;
  let stopBoardMotion;
  let stopApplause;
  const movingTime = 215;
  const reduceBoardMotion = matchMedia('(prefers-reduced-motion: reduce)');
  reduceBoardMotion.addEventListener('change', () => { stopBoardMotion?.(); stopDieFlight?.(); });
  window.addEventListener('resize', () => { stopBoardMotion?.(); stopDieFlight?.(); }, { passive: true });
  const home = rules.create(rules.RED).board;

  function readStorage() {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const stored = JSON.parse(raw);
    if (stored.version !== 1) throw new Error('存档版本无效');
    return stored;
  }

  function persist(manual = false) {
    try {
      let stored;
      try { stored = readStorage(); } catch { stored = { saved }; }
      if (manual) saved = game;
      const manualSlot = manual ? game : stored.saved;
      const slot = manualSlot?.id === game.id ?
        { ...manualSlot, used: Math.max(manualSlot.used, game.used) } : manualSlot;
      localStorage.setItem(key, JSON.stringify({ version: 1, current: game, saved: slot }));
      if (manual) flash('已保存当前棋盘、回合与骰点。');
    } catch {
      flash('浏览器存储不可用。对局可以继续，关闭页面前请留意进度。');
    }
  }

  function flash(message) { $('flash').textContent = message; }

  function canAct() { return game && !paused && !game.winner && !rollToken && game.side === game.human; }

  const dieFaces = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];
  const dieAngles = [[0, 0], [0, 0], [0, -90], [-90, 0], [90, 0], [0, 90], [0, 180]];
  const dieRotation = (x, y) => 'rotateX(' + x + 'deg) rotateY(' + y + 'deg)';
  let rollToken;
  let stopDieFlight;

  function makeDie(value) {
    const view = document.createElement('span');
    view.className = 'die-view';
    view.setAttribute('aria-hidden', 'true');
    const cube = document.createElement('span');
    cube.className = 'die-cube';
    cube.style.transform = dieRotation(...dieAngles[value]);
    const faces = [value ? 1 : 0, 2, 3, 4, 5, 6];
    for (const [index, number] of faces.entries()) {
      const face = document.createElement('span');
      face.className = 'die-face';
      face.dataset.face = index + 1;
      if (!number) face.textContent = '–';
      for (const position of dieFaces[number]) {
        const pip = document.createElement('i');
        pip.style.gridArea = Math.ceil(position / 3) + ' / ' + ((position - 1) % 3 + 1);
        face.append(pip);
      }
      cube.append(face);
    }
    view.append(cube);
    return view;
  }

  function showDie(value) {
    const slot = $('die');
    slot.setAttribute('aria-label', rollToken ? '正在掷骰' : value ? '骰子 ' + value + ' 点' : '尚未掷骰');
    slot.replaceChildren(makeDie(value));
  }

  function flyDie(value) {
    if (reduceBoardMotion.matches) return Promise.resolve();
    const slot = $('die');
    const origin = slot.getBoundingClientRect();
    const board = $('board').getBoundingClientRect();
    const size = origin.width;
    if (!size || !board.width) return Promise.resolve();
    const x = board.left + board.width / 2 - origin.left - size / 2;
    const y = Math.min(innerHeight - size - 12, Math.max(12, board.top + board.height * .29)) - origin.top;
    const flight = document.createElement('div');
    flight.className = 'die-flight';
    flight.setAttribute('aria-hidden', 'true');
    Object.assign(flight.style, { left: origin.left + 'px', top: origin.top + 'px', '--die-size': size + 'px' });
    const view = makeDie(1);
    const cube = view.firstElementChild;
    flight.append(view);
    document.body.append(flight);
    slot.classList.add('die-away');

    const travel = 270;
    const tumble = 440;
    const hold = 500;
    const returnTime = 260;
    const returnStart = travel + tumble + hold;
    const duration = returnStart + returnTime;
    const center = 'translate3d(' + x + 'px,' + y + 'px,0) scale(1.48)';
    const [rx, ry] = dieAngles[value];
    const path = flight.animate([
      { transform: 'translate3d(0,0,0) scale(1)', easing: 'cubic-bezier(.25,.8,.3,1)' },
      { offset: travel / duration, transform: center },
      { offset: returnStart / duration, transform: center, easing: 'cubic-bezier(.45,0,.3,1)' },
      { transform: 'translate3d(0,0,0) scale(1)' },
    ], { duration, fill: 'both' });
    const rotation = cube.animate([
      { transform: dieRotation(0, 0) },
      { transform: dieRotation(720 + rx, -360 + ry) },
    ], { delay: travel, duration: tumble, easing: 'cubic-bezier(.25,.58,.3,1)', fill: 'both' });
    const startTime = document.timeline.currentTime;
    if (startTime !== null) path.startTime = rotation.startTime = startTime;

    let soundFrame;
    let stopRollSound;
    const playRollOnSpin = () => {
      const time = rotation.currentTime;
      if (time === null || time < travel) {
        soundFrame = requestAnimationFrame(playRollOnSpin);
      } else if (time < travel + tumble) {
        stopRollSound = globalThis.EinsteinSound?.roll?.(tumble, time - travel);
      }
    };

    return new Promise(resolve => {
      const finish = () => {
        if (stopDieFlight !== finish) return;
        cancelAnimationFrame(soundFrame);
        stopRollSound?.();
        stopDieFlight = undefined;
        path.cancel();
        rotation.cancel();
        flight.remove();
        slot.classList.remove('die-away');
        resolve();
      };
      stopDieFlight = finish;
      soundFrame = requestAnimationFrame(playRollOnSpin);
      path.finished.then(finish, finish);
    });
  }

  function cancelDieRoll() {
    rollToken = undefined;
    stopDieFlight?.();
  }

  async function presentTurn(intro) {
    if (game.winner || reduceBoardMotion.matches || typeof $('die').animate !== 'function') {
      render();
      schedule();
      return;
    }
    const turn = {};
    rollToken = turn;
    render();
    if (intro) await intro;
    if (rollToken !== turn) return;
    await flyDie(game.die);
    if (rollToken !== turn) return;
    rollToken = undefined;
    render();
    schedule();
  }


  function renderBoard(board, last) {
    const available = canAct() ? rules.moves(game) : [];
    for (const [i, cell] of cells.entries()) {
      const piece = board[i];
      const eligible = available.some(move => move.from === i);
      const destination = available.some(move => move.from === selected && move.to === i);
      cell.className = 'cell';
      if (home[i]) cell.classList.add('home-' + team(home[i]));
      if (i === 0 || i === 24) cell.classList.add('goal');
      if (last?.from === i) cell.classList.add('origin');
      if (last?.to === i) cell.classList.add('last');
      if (eligible) cell.classList.add('eligible');
      if (selected === i) cell.classList.add('selected');
      if (destination) cell.classList.add('destination');
      if (destination && piece) cell.classList.add('capture');
      cell.disabled = !canAct();
      cell.setAttribute('aria-pressed', String(selected === i));
      cell.setAttribute('aria-label', [
        coord(i), piece ? pieceName(piece) : '空格', eligible && '可选',
        destination && (piece ? '可吃子' : '可到达'), (i === 0 || i === 24) && '目标角点',
      ].filter(Boolean).join('，'));
      if (cell.dataset.piece !== String(piece)) {
        cell.dataset.piece = String(piece);
        cell.innerHTML = piece ? '<span class="piece ' + team(piece) + '">' + Math.abs(piece) + '</span>' : '';
      }
    }
    $('red-count').textContent = board.filter(piece => piece > 0).length + ' / 6';
    $('blue-count').textContent = board.filter(piece => piece < 0).length + ' / 6';
  }

  function renderLog(log) {
    $('move-count').textContent = log.length + ' 步';
    $('empty').hidden = log.length > 0;
    $('log').replaceChildren(...log.map((move, index) => {
      const row = document.createElement('li');
      row.innerHTML = '<small style="grid-column:auto">' + String(index + 1).padStart(2, '0') +
        '</small><span class="log-piece ' + team(move.piece) + '">' + pieceName(move.piece) +
        '</span><span>' + coord(move.from) + ' → ' + coord(move.to) + '</span><small>骰 ' + move.die +
        (move.captured ? ' · 吃' + (move.captured * move.piece > 0 ? '己方 ' : ' ') + pieceName(move.captured) : '') + '</small>';
      return row;
    }).reverse());
    $('log').scrollTop = 0;
  }

  function notice(message, error = false) {
    $('notice').textContent = message;
    $('notice').classList.toggle('error', error);
    if (error) $('notice').animate?.(matchMedia('(prefers-reduced-motion: reduce)').matches ? [] :
      [{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }], 160);
  }

  function render(message) {
    stopBoardMotion?.();
    const playing = Boolean(game && !paused);
    const finished = playing && Boolean(game.winner);
    const waiting = playing && !finished && game.side !== game.human;
    const last = game?.log.at(-1);
    renderBoard(!playing && game?.human !== faction ? home : game?.board ?? home, playing ? last : null);
    renderLog(game?.log ?? []);
    $('setup').hidden = playing && !finished;
    $('resume').hidden = !game || playing;
    $('in-game').hidden = !playing;
    $('exit').disabled = !playing;
    $('round').textContent = playing ? finished ? '对局结束' : '第 ' + (game.log.length + 1) + ' 步' :
      game ? '对局已暂停' : '对局设置';
    $('turn').textContent = !playing ? '选择你的阵营' : finished ?
      color(game.winner) + '获胜' : rollToken ? '正在掷骰' : waiting ? '电脑正在思考' : '轮到你了';
    $('detail').textContent = playing ?
      '你执' + color(game.human) + ' · 电脑执' + color(-game.human) + ' · ' + color(game.first) + '先手' :
      '先手由系统随机决定';
    showDie(playing && !rollToken ? game.die : 0);
    if (!playing) return;
    const available = finished || rollToken ? [] : rules.candidates(game.board, game.side, game.die);
    $('eligible').textContent = available.length ? '' : '—';
    for (const number of available) {
      const chip = document.createElement('span');
      chip.className = 'chip ' + team(game.side);
      chip.textContent = number;
      $('eligible').append(chip);
    }
    const canUndo = rules.canUndo(game);
    $('undo').disabled = !canUndo;
    $('undo-left').textContent = '剩余 ' + (3 - game.used) + ' / 3';
    const undoLocked = '对局已结束，无法悔棋。';
    $('undo').title = finished ? undoLocked : game.used >= 3 ? '本局的三次悔棋已用完' :
      canUndo ? '撤回你和电脑最近的一组走棋' :
      '需要先完成你的一步和电脑的回应';
    const capture = last?.captured ?
      pieceName(last.piece) + '吃掉' + (last.captured * last.piece > 0 ? '己方' : '') + pieceName(last.captured) + '。' : '';
    notice(message ?? (finished ? game.reason + '。' + capture + undoLocked :
      capture + (rollToken ? '等待本回合骰点。' : waiting ? '电脑即将走棋。' : '先选高亮棋子，再选目标格。')));
  }

  function schedule() {
    clearTimeout(timer);
    if (!game || paused || game.winner || rollToken || game.human === game.side || $('modal').open) return;
    timer = setTimeout(() => {
      const move = ai(game);
      if (move) commit(move.from, move.to);
    }, 500);
  }

  function animateMove(from, to, moving, captured) {
    if (!moving || reduceBoardMotion.matches || typeof moving.animate !== 'function') return;
    const surface = $('board').parentElement;
    const layer = document.createElement('div');
    layer.className = 'board-motion';
    layer.setAttribute('aria-hidden', 'true');
    surface.append(layer);

    const surfaceRect = surface.getBoundingClientRect();
    const start = cells[from].getBoundingClientRect();
    const target = cells[to].querySelector('.piece');
    const end = target.getBoundingClientRect();
    const dx = start.left + (start.width - end.width) / 2 - end.left;
    const dy = start.top + (start.height - end.height) / 2 - end.top;
    const tracks = [];
    const center = [48, 53];
    const edge = [[0, 0], [47, 0], [100, 0], [100, 46], [100, 100], [56, 100], [0, 100], [0, 42]];
    const position = { left: end.left - surfaceRect.left + 'px', top: end.top - surfaceRect.top + 'px',
      width: end.width + 'px', height: end.height + 'px' };

    function addPiece(piece) {
      Object.assign(piece.style, position);
      layer.append(piece);
    }

    target.classList.add('motion-hidden');
    addPiece(moving);
    const slide = moving.animate([
      { transform: 'translate(' + dx + 'px,' + dy + 'px)' },
      { transform: 'translate(0,0)' },
    ], { duration: movingTime, easing: 'cubic-bezier(.21,.75,.28,1)', fill: 'both' });
    tracks.push(slide);

    if (captured) {
      // Keep the original face visible through the approach, then split it into contiguous facets.
      addPiece(captured);
      tracks.push(captured.animate([{ opacity: 0 }, { opacity: 0 }], {
        delay: movingTime, duration: 1, fill: 'forwards',
      }));
      edge.forEach((point, i) => {
        const next = edge[(i + 1) % edge.length];
        const fragment = captured.cloneNode(true);
        fragment.style.clipPath = 'polygon(' +
          [center, point, next].map(([x, y]) => x + '% ' + y + '%').join(',') + ')';
        addPiece(fragment);
        const x = ((point[0] + next[0]) / 2 - center[0]) * end.width * .009;
        const y = ((point[1] + next[1]) / 2 - center[1]) * end.height * .009;
        tracks.push(fragment.animate([
          { opacity: 0, transform: 'none' },
          { offset: .035, opacity: 1, transform: 'none' },
          { offset: .28, opacity: .9, transform: 'translate(' + x * .52 + 'px,' + y * .52 + 'px)' },
          { opacity: 0, transform: 'translate(' + x + 'px,' + (y + 7) + 'px) rotate(' +
            (i % 2 ? 1 : -1) * (14 + i * 5) + 'deg) scale(.68)' },
        ], { delay: movingTime, duration: 265, easing: 'ease-out', fill: 'both' }));
      });
    }

    const cleanup = () => {
      if (stopBoardMotion !== cleanup) return;
      stopBoardMotion = undefined;
      target.classList.remove('motion-hidden');
      layer.remove();
      for (const track of tracks) track.cancel();
    };
    stopBoardMotion = cleanup;
    Promise.all(tracks.map(track => track.finished)).then(cleanup, cleanup);
    return slide.finished;
  }


  function commit(from, to) {
    const previous = game;
    game = rules.play(previous, from, to);
    if (previous === game) return;
    selected = null;
    persist();
    const move = game.log.at(-1);
    const moving = cells[from].querySelector('.piece')?.cloneNode(true);
    const captured = move.captured ? cells[to].querySelector('.piece')?.cloneNode(true) : null;
    presentTurn();
    const landing = animateMove(from, to, moving, captured);
    globalThis.EinsteinSound?.slide(movingTime);
    if (game.winner) {
      const finished = game;
      const celebrate = () => {
        if (paused || game !== finished) return;
        globalThis.EinsteinVictory?.show(finished.winner);
        stopApplause = globalThis.EinsteinSound?.celebrate();
      };
      if (landing) landing.then(celebrate, celebrate);
      else celebrate();
    }
  }

  function clickCell(index) {
    if (!canAct()) return;
    const legal = rules.moves(game);
    if (legal.some(move => move.from === selected && move.to === index)) {
      commit(selected, index);
      return;
    }
    if (legal.some(move => move.from === index)) {
      selected = selected === index ? null : index;
      renderBoard(game.board, game.log.at(-1));
      notice(selected === null ? '先选高亮棋子，再选目标格。' :
        '已选' + pieceName(game.board[index]) + '。高亮格可落子，× 表示吃子。');
      return;
    }
    notice(selected === null ? '请先选择本回合可移动的己方棋子。' :
      '该目标格不符合移动规则，请选择高亮格。', true);
  }

  function clearCelebration() {
    globalThis.EinsteinVictory?.clear();
    stopApplause?.();
    stopApplause = undefined;
  }

  function activate(next, intro) {
    clearCelebration();
    cancelDieRoll();
    game = next;
    faction = game.human;
    updateSides();
    paused = false;
    selected = null;
    flash('');
    persist();
    if (intro) presentTurn(intro);
    else { render(); schedule(); }
  }

  function modal(title, body, label, action) {
    clearTimeout(timer);
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = body;
    $('cancel').hidden = !action;
    $('confirm').textContent = label;
    dialogAction = action;
    $('modal').returnValue = 'cancel';
    $('modal').showModal();
  }

  $('modal').addEventListener('close', () => {
    const action = dialogAction;
    dialogAction = null;
    if ($('modal').returnValue === 'confirm') action?.();
    schedule();
  });

  function updateSides() {
    for (const button of document.querySelectorAll('[data-side]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.side) === faction));
    }
  }

  for (const button of document.querySelectorAll('[data-side]')) {
    button.addEventListener('click', () => {
      faction = Number(button.dataset.side);
      updateSides();
      if (paused) render();
    });
  }

  $('start').onclick = () => {
    const start = () => {
      activate(rules.create(faction), globalThis.EinsteinLaunch?.() ?? Promise.resolve());
    };
    if (game && !game.winner) modal('开始新局？', '<p>新对局会替换当前进度。手动存档仍可读取。</p>', '开始新局', start);
    else start();
  };
  $('resume').onclick = () => activate(game);
  $('save').onclick = () => {
    if (!game) {
      flash('当前没有可保存的对局。');
      return;
    }
    persist(true);
  };
  $('load').onclick = () => {
    let loaded;
    try {
      const stored = readStorage();
      if (!stored.saved) {
        flash('没有手动存档。');
        return;
      }
      loaded = rules.restore(stored.saved);
      if (loaded.id === game?.id) loaded.used = Math.max(loaded.used, game.used);
    } catch {
      flash('无法读取存档。当前进度已保留。');
      return;
    }
    if (game) modal('读取手动存档？', '<p>当前进度会被替换，存档里的骰点会保留。</p>', '读取存档', () => activate(loaded));
    else activate(loaded);
  };
  $('exit').onclick = () => {
    clearCelebration();
    paused = true;
    cancelDieRoll();
    selected = null;
    clearTimeout(timer);
    render();
    flash('已退出棋盘操作，选择「继续游戏」可回到当前回合。');
  };
  $('undo').onclick = () => {
    const next = rules.undo(game);
    if (next === game) return;
    cancelDieRoll();
    game = next;
    selected = null;
    persist();
    render('已撤回你和电脑各一步。原骰点已恢复，轮到你走棋。');
    schedule();
  };
  $('help').onclick = () => modal('游戏规则', '<ul>' +
    '<li>红方从左上出发，每步可向右、下或右下走一格。蓝方从右下出发，每步可向左、上或左上走一格。</li>' +
    '<li>每回合自动掷骰。有同号棋子就必须走它，否则可走最接近的较小号或较大号剩余棋子。</li>' +
    '<li>落点有棋子就吃掉，包括己方棋子。先到达对方出发角点或吃光对方棋子即胜。</li>' +
    '<li>双方采用固定镜像布阵，先手随机。对局中最多悔棋三次，每次撤销你的一步和电脑的回应，恢复你原来的骰点。任一方获胜后无法悔棋。</li>' +
    '<li>浏览器自动保留当前进度。「保存」可另存一份手动存档，「读取」恢复该存档。</li>' +
    '</ul><p><a href="https://3-hirn-verlag.de/MasterGame/regel.html" target="_blank" rel="noopener">查看游戏作者的原版规则 ↗</a></p>', '关闭');

  $('board').addEventListener('keydown', event => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const index = cells.indexOf(event.target);
    if (index < 0) return;
    const [x, y] = rules.xy(index);
    const nx = x + (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0);
    const ny = y + (event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0);
    event.preventDefault();
    if (nx >= 1 && nx <= 5 && ny >= 1 && ny <= 5) cells[(ny - 1) * 5 + nx - 1].focus();
  });

  try {
    const stored = readStorage();
    saved = stored.saved ?? null;
    if (stored.current) {
      game = rules.restore(stored.current);
      faction = game.human;
      updateSides();
    }
  } catch {
    flash('当前进度无法自动恢复。你可以读取手动存档或开始新局。');
  }
  render();
})();
