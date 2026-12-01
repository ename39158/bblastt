const GRID_SIZE = 8;
const COLORS = ['#7c6cff', '#42d8ff', '#ff6b9d', '#ffd166', '#5ee6a8', '#ff8b5e'];
const SHAPES = [
  [[1]], [[1, 1]], [[1, 1, 1]], [[1, 1, 1, 1]],
  [[1], [1]], [[1], [1], [1]], [[1, 1], [1, 1]],
  [[1, 0], [1, 1]], [[0, 1], [1, 1]], [[1, 1, 0], [0, 1, 1]],
  [[1, 1, 1], [0, 1, 0]], [[1, 0], [1, 0], [1, 1]],
  [[0, 1], [0, 1], [1, 1]], [[1, 1, 1], [1, 1, 1]],
];

const boardElement = document.querySelector('#board');
const piecesElement = document.querySelector('#pieces');
const scoreElement = document.querySelector('#score');
const bestScoreElement = document.querySelector('#best-score');
const comboElement = document.querySelector('#combo');
const statusElement = document.querySelector('#status');
const modalElement = document.querySelector('#game-over');
const finalScoreElement = document.querySelector('#final-score');
const soundToggleElement = document.querySelector('#sound-toggle');

let board = [];
let pieces = [];
let selectedPiece = null;
const gridSize = GRID_SIZE;
let score = 0;
let combo = 0;
let bestScore = Number(localStorage.getItem('block-blast-best') || 0);
let draggingPiece = null;
let dragStarted = false;
let dragCell = null;
let suppressNextClick = false;
let soundEnabled = localStorage.getItem('block-puzzle-sound') !== 'off';
let audioContext = null;
let dragPreviewElement = null;
let dragSourceElement = null;

soundToggleElement.textContent = soundEnabled ? '♬' : '♩';

function newGame() {
  board = Array.from({ length: gridSize }, () => Array(gridSize).fill(null));
  pieces = createPieces();
  selectedPiece = null;
  score = 0;
  combo = 0;
  modalElement.classList.add('hidden');
  updateStats();
  renderBoard();
  renderPieces();
  setStatus('Перетащи фигуру на поле');
}

function createPieces() {
  return Array.from({ length: 3 }, () => {
    const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    return { shape, color: COLORS[Math.floor(Math.random() * COLORS.length)], used: false };
  });
}

function updateStats() {
  scoreElement.textContent = score;
  bestScoreElement.textContent = bestScore;
  comboElement.textContent = combo;
}

function setStatus(message) { statusElement.textContent = message; }

function playTone(frequency, duration = 0.06) {
  if (!soundEnabled) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  audioContext ||= new AudioContextClass();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.frequency.value = frequency;
  oscillator.type = 'sine';
  gain.gain.setValueAtTime(0.045, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function renderBoard() {
  boardElement.innerHTML = '';
  board.forEach((row, rowIndex) => row.forEach((value, colIndex) => {
    const cell = document.createElement('button');
    cell.className = 'cell';
    cell.type = 'button';
    cell.setAttribute('role', 'gridcell');
    cell.dataset.row = rowIndex;
    cell.dataset.col = colIndex;
    if (value) {
      cell.classList.add('filled');
      cell.style.background = value;
    }
    cell.addEventListener('mouseenter', () => preview(rowIndex, colIndex));
    cell.addEventListener('mouseleave', clearPreview);
    cell.addEventListener('click', () => placeSelected(rowIndex, colIndex));
    boardElement.appendChild(cell);
  }));
}

function renderPieces() {
  piecesElement.innerHTML = '';
  pieces.forEach((piece, index) => {
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = `piece-slot${piece.used ? ' used' : ''}${selectedPiece === index ? ' selected' : ''}`;
    slot.setAttribute('aria-label', `Фигура ${index + 1}`);
    slot.disabled = piece.used;
    slot.addEventListener('click', () => selectPiece(index));
    slot.addEventListener('pointerdown', event => startPieceDrag(event, index));
    const preview = document.createElement('div');
    preview.className = 'piece';
    piece.shape.forEach(row => {
      const previewRow = document.createElement('div');
      previewRow.className = 'piece-row';
      row.forEach(block => {
        const blockElement = document.createElement('span');
        blockElement.className = `piece-block${block ? '' : ' empty'}`;
        if (block) blockElement.style.background = piece.color;
        previewRow.appendChild(blockElement);
      });
      preview.appendChild(previewRow);
    });
    slot.appendChild(preview);
    piecesElement.appendChild(slot);
  });
}

function selectPiece(index) {
  if (pieces[index].used) return;
  if (suppressNextClick) {
    suppressNextClick = false;
    return;
  }
  selectedPiece = selectedPiece === index ? null : index;
  clearPreview();
  renderPieces();
  setStatus(selectedPiece === null ? 'Перетащи фигуру на поле' : 'Теперь выбери клетку для размещения');
}

function getCells(shape, row, col) {
  const cells = [];
  shape.forEach((shapeRow, r) => shapeRow.forEach((block, c) => {
    if (block) cells.push([row + r, col + c]);
  }));
  return cells;
}

function canPlace(shape, row, col) {
  return getCells(shape, row, col).every(([r, c]) => r >= 0 && r < gridSize && c >= 0 && c < gridSize && !board[r][c]);
}

function preview(row, col) {
  clearPreview();
  if (selectedPiece === null) return;
  const piece = pieces[selectedPiece];
  if (!canPlace(piece.shape, row, col)) return;
  getCells(piece.shape, row, col).forEach(([r, c]) => {
    const cell = boardElement.children[r * gridSize + c];
    cell.classList.add('preview');
  });
}

function clearPreview() { boardElement.querySelectorAll('.preview').forEach(cell => cell.classList.remove('preview')); }

function startPieceDrag(event, index) {
  if (pieces[index].used || event.button > 0) return;
  event.preventDefault();
  draggingPiece = index;
  dragStarted = false;
  dragCell = null;
  dragSourceElement = event.currentTarget;
  event.currentTarget.setPointerCapture(event.pointerId);
  event.currentTarget.addEventListener('pointermove', movePieceDrag);
  event.currentTarget.addEventListener('pointerup', endPieceDrag, { once: true });
  event.currentTarget.addEventListener('pointercancel', cancelPieceDrag, { once: true });
}

function movePieceDrag(event) {
  if (draggingPiece === null) return;
  if (!dragStarted) {
    dragStarted = true;
    selectedPiece = draggingPiece;
    dragPreviewElement = dragSourceElement.querySelector('.piece').cloneNode(true);
    dragPreviewElement.classList.add('drag-preview');
    document.body.appendChild(dragPreviewElement);
    dragSourceElement.classList.add('dragging-source');
    setStatus('Отпусти фигуру над подходящей клеткой');
  }
  dragPreviewElement.style.left = `${event.clientX}px`;
  dragPreviewElement.style.top = `${event.clientY}px`;
  const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest('.cell');
  clearPreview();
  dragCell = null;
  if (!cell || !boardElement.contains(cell)) return;
  const row = Number(cell.dataset.row);
  const col = Number(cell.dataset.col);
  dragCell = { row, col };
  preview(row, col);
}

function endPieceDrag(event) {
  event.currentTarget.removeEventListener('pointermove', movePieceDrag);
  if (draggingPiece !== null && dragStarted) {
    suppressNextClick = true;
    if (dragCell && canPlace(pieces[draggingPiece].shape, dragCell.row, dragCell.col)) {
      placeSelected(dragCell.row, dragCell.col);
    } else {
      selectedPiece = null;
      renderPieces();
      setStatus('Фигура не помещается в эту клетку');
    }
  }
  resetDragState();
  setTimeout(() => { suppressNextClick = false; }, 0);
}

function cancelPieceDrag(event) {
  event.currentTarget.removeEventListener('pointermove', movePieceDrag);
  resetDragState();
}

function resetDragState() {
  clearPreview();
  dragPreviewElement?.remove();
  dragSourceElement?.classList.remove('dragging-source');
  dragPreviewElement = null;
  dragSourceElement = null;
  draggingPiece = null;
  dragStarted = false;
  dragCell = null;
}

function placeSelected(row, col) {
  if (selectedPiece === null) { setStatus('Сначала выбери одну из фигур'); return; }
  const piece = pieces[selectedPiece];
  if (!canPlace(piece.shape, row, col)) { setStatus('Эта фигура сюда не помещается'); return; }
  getCells(piece.shape, row, col).forEach(([r, c]) => { board[r][c] = piece.color; });
  piece.used = true;
  score += getCells(piece.shape, row, col).length;
  playTone(360);
  selectedPiece = null;
  const cleared = findCompletedLines();
  if (cleared.total) {
    playTone(560, 0.12);
    combo += 1;
    score += cleared.total * 10 + Math.max(0, cleared.total - 1) * 10 * combo;
    clearLines(cleared.rows, cleared.cols);
    setStatus(`Отлично! Очищено линий: ${cleared.total}`);
  } else {
    combo = 0;
    setStatus('Хороший ход! Выбери следующую фигуру');
  }
  if (pieces.every(item => item.used)) pieces = createPieces();
  updateBestScore();
  renderBoard();
  renderPieces();
  updateStats();
  if (isGameOver()) showGameOver();
}

function findCompletedLines() {
  const rows = board.map((row, index) => row.every(Boolean) ? index : -1).filter(index => index >= 0);
  const cols = Array.from({ length: gridSize }, (_, col) => board.every(row => row[col]) ? col : -1).filter(index => index >= 0);
  return { rows, cols, total: rows.length + cols.length };
}

function clearLines(rows, cols) {
  rows.forEach(row => board[row].fill(null));
  cols.forEach(col => board.forEach(row => { row[col] = null; }));
}

function updateBestScore() {
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem('block-blast-best', String(bestScore));
  }
}

function isGameOver() {
  return pieces.filter(piece => !piece.used).every(piece => !hasAnyPlacement(piece.shape));
}

function hasAnyPlacement(shape) {
  for (let row = 0; row < gridSize; row += 1) {
    for (let col = 0; col < gridSize; col += 1) if (canPlace(shape, row, col)) return true;
  }
  return false;
}

function showGameOver() {
  finalScoreElement.textContent = score;
  modalElement.classList.remove('hidden');
}

document.querySelector('#new-game').addEventListener('click', newGame);
document.querySelector('#play-again').addEventListener('click', newGame);
soundToggleElement.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  localStorage.setItem('block-puzzle-sound', soundEnabled ? 'on' : 'off');
  soundToggleElement.textContent = soundEnabled ? '♬' : '♩';
});
newGame();
