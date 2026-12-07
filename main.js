// ♞ Chess: tap a piece, then one of the squares it can move to.
// The rules and the computer player live in chess.js.

const PIECES = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
const OUTLINES = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' };
const NAMES = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
const POINTS = { Q: 9, R: 5, B: 3, N: 3, P: 1 };

const boardEl = document.querySelector('#board');
const movesEl = document.querySelector('#moves');
const promotionEl = document.querySelector('#promotion');
const resultEl = document.querySelector('#result');

let game = Chess.newGame();
let history = [];       // { game, move, san } for each move played
let selected = -1;      // the square of the piece in hand
let vsComputer = true;  // the computer plays Black
let thinking = false;

// The 64 squares, from a8 to h1, with the files and ranks along the edges
const squares = Array.from({ length: 64 }, (_, sq) => {
  const square = document.createElement('button');
  const [row, col] = [Math.floor(sq / 8), sq % 8];
  square.className = 'square ' + ((row + col) % 2 ? 'dark' : 'light');
  if (col === 0) square.dataset.rank = 8 - row;
  if (row === 7) square.dataset.file = 'abcdefgh'[col];
  square.addEventListener('click', () => tap(sq));
  boardEl.append(square);
  return square;
});

function pieceHtml (piece) {
  const [color, type] = piece;
  return `<span class="piece ${color}" data-outline="${OUTLINES[type]}">${PIECES[type]}</span>`;
}

const myTurn = () => !thinking && (!vsComputer || game.turn === 'w');

function tap (sq) {
  if (!myTurn() || Chess.status(game) !== 'play') return;
  const move = Chess.legalMoves(game).find(m => m.from === selected && m.to === sq);
  if (move) {
    selected = -1;
    if (move.promotion) choosePromotion(move);
    else play(move);
    return;
  }
  const piece = game.board[sq];
  selected = piece && piece[0] === game.turn && sq !== selected ? sq : -1;
  render();
}

function play (move) {
  history.push({ game, move, san: Chess.notation(game, move) });
  game = Chess.play(game, move);
  render();
  slide(move.from, move.to);
  if (move.castle) slide(...move.castle);

  const status = Chess.status(game);
  if (status !== 'play') {
    showResult(status);
  } else if (vsComputer && game.turn === 'b') {
    computerMove();
  }
}

function computerMove () {
  const position = game;
  thinking = true;
  renderPlayers();
  // Let the board draw the last move before the computer thinks
  setTimeout(() => {
    if (game !== position) return; // undone, or a new game
    thinking = false;
    play(Chess.bestMove(game));
  }, 500);
}

// The piece glides from where it was to where it is now
function slide (from, to) {
  const piece = squares[to].querySelector('.piece');
  const a = squares[from].getBoundingClientRect();
  const b = squares[to].getBoundingClientRect();
  piece?.animate(
    [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }],
    { duration: 220, easing: 'cubic-bezier(.2, .8, .2, 1)' }
  );
}

function choosePromotion (move) {
  const color = move.piece[0];
  const choices = promotionEl.querySelector('.choices');
  choices.innerHTML = '';
  for (const type of 'QRBN') {
    const button = document.createElement('button');
    button.className = 'choice';
    button.setAttribute('aria-label', NAMES[type]);
    button.innerHTML = pieceHtml(color + type);
    button.addEventListener('click', () => {
      promotionEl.hidden = true;
      play({ ...move, promotion: type });
    });
    choices.append(button);
  }
  promotionEl.hidden = false;
}

function showResult (status) {
  const winner = game.turn === 'w' ? 'b' : 'w';
  const names = vsComputer ? { w: 'You win!', b: 'The computer wins' } : { w: 'White wins', b: 'Black wins' };
  const titles = { checkmate: 'Checkmate', stalemate: 'Stalemate', draw: 'Draw' };
  resultEl.querySelector('.result-glyph').innerHTML = pieceHtml(status === 'checkmate' ? winner + 'K' : 'wQ');
  resultEl.querySelector('.result-title').textContent = titles[status];
  resultEl.querySelector('.result-text').textContent = status === 'checkmate' ? names[winner] : 'Nobody can win from here';
  resultEl.hidden = false;
}

function undo () {
  // Against the computer, take back its reply too
  const steps = Math.min(history.length, vsComputer && game.turn === 'w' ? 2 : 1);
  if (!steps) return;
  game = history[history.length - steps].game;
  history = history.slice(0, -steps);
  thinking = false;
  reset();
}

function restart () {
  game = Chess.newGame();
  history = [];
  thinking = false;
  reset();
}

function reset () {
  selected = -1;
  promotionEl.hidden = true;
  resultEl.hidden = true;
  render();
  if (vsComputer && game.turn === 'b' && Chess.status(game) === 'play') computerMove();
}

// ── Drawing ──

function render () {
  const moves = Chess.legalMoves(game).filter(m => m.from === selected);
  const last = history[history.length - 1]?.move;
  const king = Chess.inCheck(game) ? game.board.indexOf(game.turn + 'K') : -1;

  squares.forEach((square, sq) => {
    const piece = game.board[sq];
    const target = moves.find(m => m.to === sq);
    square.classList.toggle('selected', sq === selected);
    square.classList.toggle('last', sq === last?.from || sq === last?.to);
    square.classList.toggle('check', sq === king);
    square.classList.toggle('target', !!target);
    square.classList.toggle('capture', !!target?.captured);
    square.innerHTML = (piece ? pieceHtml(piece) : '') + (target ? '<span class="hint"></span>' : '');
    const label = Chess.name(sq) + (piece ? `, ${piece[0] === 'w' ? 'white' : 'black'} ${NAMES[piece[1]]}` : '');
    square.setAttribute('aria-label', label);
  });
  renderPlayers();
  renderMoves();
}

function renderPlayers () {
  const status = Chess.status(game);
  const material = color => game.board
    .filter(piece => piece && piece[0] === color)
    .reduce((sum, piece) => sum + (POINTS[piece[1]] || 0), 0);
  const lead = material('w') - material('b');

  for (const color of ['w', 'b']) {
    const player = document.querySelector('#player-' + color);
    const turn = game.turn === color && status === 'play';
    const enemy = color === 'w' ? 'b' : 'w';
    player.classList.toggle('turn', turn);
    player.classList.toggle('in-check', turn && Chess.inCheck(game));
    player.querySelector('.avatar').innerHTML = pieceHtml(color + 'K');
    player.querySelector('.name').textContent = vsComputer
      ? (color === 'w' ? 'You' : 'Computer')
      : (color === 'w' ? 'White' : 'Black');

    // The pieces this side has taken, and its lead in points
    const taken = Object.keys(POINTS).flatMap(type => {
      const left = game.board.filter(piece => piece === enemy + type).length;
      const start = { Q: 1, R: 2, B: 2, N: 2, P: 8 }[type];
      return Array(Math.max(0, start - left)).fill(PIECES[type]);
    });
    const points = color === 'w' ? lead : -lead;
    player.querySelector('.taken').innerHTML = (taken.length ? `<span class="taken-pieces">${taken.join('')}</span>` : '') +
      (points > 0 ? `<span class="lead">+${points}</span>` : '');

    let badge = '';
    if (turn) badge = thinking && color === 'b' ? 'Thinking…' : Chess.inCheck(game) ? 'Check!' : 'To move';
    player.querySelector('.badge').textContent = badge;
  }
}

function renderMoves () {
  movesEl.innerHTML = '';
  for (let i = 0; i < history.length; i += 2) {
    const item = document.createElement('li');
    item.innerHTML = `<span class="number">${i / 2 + 1}.</span>` +
      history.slice(i, i + 2).map(({ san }) => `<span class="san">${san}</span>`).join('');
    movesEl.append(item);
  }
  movesEl.lastElementChild?.lastElementChild.classList.add('latest');
  movesEl.scrollLeft = movesEl.scrollWidth;
}

// ── Buttons ──

document.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'undo') undo();
  if (action === 'restart') restart();
});

// Tap beside the result to see the final position
resultEl.addEventListener('click', event => {
  if (event.target === resultEl) resultEl.hidden = true;
});

document.querySelectorAll('[data-mode]').forEach(button => {
  button.addEventListener('click', () => {
    vsComputer = button.dataset.mode === 'computer';
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-checked', b === button));
    restart();
  });
});

render();
