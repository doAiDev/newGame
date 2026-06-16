import './styles.css';
import { QUESTIONS, Question, Difficulty } from './questions';

type Screen = 'home' | 'game' | 'ad-prompt' | 'result';

interface GameState {
  difficulty: Difficulty;
  lives: number;
  score: number;
  highScore: number;
  questionPool: Question[];
  currentIdx: number;
  timeLeft: number;
  maxTime: number;
  userSpaces: Set<number>;
  screen: Screen;
  adUsed: boolean;
  correctCount: number;
  timerInterval: ReturnType<typeof setInterval> | null;
}

const DIFFICULTY_CONFIG = {
  easy:   { label: '하', baseTime: 15, decrement: 0.5, minTime: 7,  baseScore: 100 },
  medium: { label: '중', baseTime: 12, decrement: 0.6, minTime: 5,  baseScore: 150 },
  hard:   { label: '상', baseTime: 10, decrement: 0.7, minTime: 4,  baseScore: 200 },
} as const;

const STORAGE_KEY = 'spacing-quiz-highscore';

const state: GameState = {
  difficulty: 'easy',
  lives: 3,
  score: 0,
  highScore: parseInt(localStorage.getItem(STORAGE_KEY) ?? '0', 10),
  questionPool: [],
  currentIdx: 0,
  timeLeft: 15,
  maxTime: 15,
  userSpaces: new Set(),
  screen: 'home',
  adUsed: false,
  correctCount: 0,
  timerInterval: null,
};

const app = document.getElementById('app')!;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getCorrectSpaces(answer: string): Set<number> {
  const positions = new Set<number>();
  const chars = answer.split('');
  let charIdx = 0;
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] === ' ') {
      positions.add(charIdx - 1);
    } else {
      charIdx++;
    }
  }
  return positions;
}

function checkAnswer(): boolean {
  const correct = getCorrectSpaces(state.questionPool[state.currentIdx].answer);
  if (state.userSpaces.size !== correct.size) return false;
  for (const p of state.userSpaces) {
    if (!correct.has(p)) return false;
  }
  return true;
}

function calculateScore(): number {
  const { baseScore } = DIFFICULTY_CONFIG[state.difficulty];
  const timeBonus = Math.ceil(state.timeLeft) * 10;
  return baseScore + timeBonus;
}

function stopTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

function startTimer() {
  stopTimer();
  const TICK = 100;
  state.timerInterval = setInterval(() => {
    state.timeLeft = Math.max(0, state.timeLeft - TICK / 1000);
    updateTimerUI();
    if (state.timeLeft <= 0) {
      stopTimer();
      onWrongAnswer();
    }
  }, TICK);
}

function updateTimerUI() {
  const bar = document.getElementById('timer-bar');
  const label = document.getElementById('timer-label');
  if (!bar || !label) return;
  const pct = (state.timeLeft / state.maxTime) * 100;
  bar.style.width = pct + '%';
  bar.className = `timer-fill${pct < 30 ? ' danger' : pct < 60 ? ' warning' : ''}`;
  label.textContent = Math.ceil(state.timeLeft) + 's';
}

function onWrongAnswer() {
  stopTimer();
  state.lives -= 1;
  updateLivesUI();
  const display = document.querySelector('.word-display');
  display?.classList.add('shake');
  setTimeout(() => display?.classList.remove('shake'), 400);
  showFeedback(false, () => {
    if (state.lives <= 0) {
      if (!state.adUsed) { state.screen = 'ad-prompt'; render(); }
      else { endGame(); }
    } else {
      nextQuestion();
    }
  });
}

function onCorrectAnswer() {
  stopTimer();
  const points = calculateScore();
  state.score += points;
  state.correctCount += 1;
  const scoreEl = document.getElementById('score-value');
  if (scoreEl) scoreEl.textContent = state.score.toLocaleString();
  showFeedback(true, () => nextQuestion());
}

function nextQuestion() {
  state.currentIdx += 1;
  state.userSpaces = new Set();
  if (state.currentIdx >= state.questionPool.length) { endGame(); return; }
  const cfg = DIFFICULTY_CONFIG[state.difficulty];
  state.maxTime = Math.max(cfg.minTime, state.maxTime - cfg.decrement);
  state.timeLeft = state.maxTime;
  renderGameContent();
  startTimer();
}

function endGame() {
  stopTimer();
  if (state.score > state.highScore) {
    state.highScore = state.score;
    localStorage.setItem(STORAGE_KEY, String(state.highScore));
  }
  state.screen = 'result';
  render();
}

function startGame() {
  const cfg = DIFFICULTY_CONFIG[state.difficulty];
  stopTimer();
  state.lives = 3;
  state.score = 0;
  state.correctCount = 0;
  state.adUsed = false;
  state.currentIdx = 0;
  state.userSpaces = new Set();
  state.maxTime = cfg.baseTime;
  state.timeLeft = cfg.baseTime;
  state.questionPool = shuffle(QUESTIONS[state.difficulty]);
  state.screen = 'game';
  render();
  startTimer();
}

function watchAd() {
  try {
    const w = window as typeof window & { AppsInToss?: { loadFullScreenAd?: Function } };
    if (w.AppsInToss?.loadFullScreenAd) {
      w.AppsInToss.loadFullScreenAd({
        onEvent: (event: { type: string }) => {
          if (event.type === 'loaded') {
            (w.AppsInToss as any).showFullScreenAd({
              onEvent: (e: { type: string }) => {
                if (e.type === 'closed' || e.type === 'rewarded') grantAdReward();
              },
              onError: () => grantAdReward(),
            });
          }
        },
        onError: () => grantAdReward(),
      });
      return;
    }
  } catch { /* fallthrough */ }
  const btn = document.getElementById('watch-ad-btn') as HTMLButtonElement | null;
  if (btn) { btn.textContent = '광고 시청 중…'; btn.disabled = true; }
  setTimeout(() => grantAdReward(), 2000);
}

function grantAdReward() {
  state.lives = 2;
  state.adUsed = true;
  state.timeLeft = state.maxTime;
  state.screen = 'game';
  render();
  startTimer();
}

function showFeedback(correct: boolean, onDone: () => void) {
  const overlay = document.getElementById('feedback-overlay');
  if (!overlay) { onDone(); return; }
  overlay.className = `feedback-overlay ${correct ? 'correct' : 'wrong'} visible`;
  overlay.textContent = correct ? '정답! ✓' : '오답! ✗';
  setTimeout(() => { overlay.className = 'feedback-overlay'; onDone(); }, 650);
}

function updateLivesUI() {
  const el = document.getElementById('lives-display');
  if (!el) return;
  el.innerHTML = Array.from({ length: 3 }, (_, i) =>
    `<span class="heart ${i < state.lives ? 'alive' : 'dead'}">❤️</span>`
  ).join('');
}

function render() {
  switch (state.screen) {
    case 'home':      renderHome();      break;
    case 'game':      renderGame();      break;
    case 'ad-prompt': renderAdPrompt();  break;
    case 'result':    renderResult();    break;
  }
}

function renderHome() {
  const hs = state.highScore;
  app.innerHTML = `
    <div class="screen home-screen">
      <div class="home-header">
        <div class="logo">✏️</div>
        <h1 class="title">띄어쓰기 퀴즈</h1>
        <p class="subtitle">올바른 위치에 띄어쓰기를 눌러보세요!</p>
      </div>
      <div class="home-content">
        ${hs > 0 ? `<div class="highscore-badge">🏆 최고 기록: ${hs.toLocaleString()}점</div>` : ''}
        <p class="difficulty-label">난이도 선택</p>
        <div class="difficulty-buttons">
          ${(['easy', 'medium', 'hard'] as Difficulty[]).map(d => `
            <button class="diff-btn diff-${d} ${state.difficulty === d ? 'active' : ''}" data-diff="${d}">
              <span class="diff-name">${DIFFICULTY_CONFIG[d].label}</span>
              <span class="diff-desc">${d === 'easy' ? '쉬운 문장' : d === 'medium' ? '보통 문장' : '어려운 문장'}</span>
            </button>
          `).join('')}
        </div>
        <button class="primary-btn" id="start-btn">게임 시작</button>
      </div>
    </div>
  `;
  document.querySelectorAll<HTMLButtonElement>('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.difficulty = btn.dataset.diff as Difficulty;
      document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
  document.getElementById('start-btn')?.addEventListener('click', startGame);
}

function buildQuestionHTML(): string {
  const q = state.questionPool[state.currentIdx];
  const chars = q.text.split('');
  let html = '<div class="word-display">';
  chars.forEach((char, i) => {
    html += `<span class="char">${char}</span>`;
    if (i < chars.length - 1) {
      const active = state.userSpaces.has(i);
      html += `<button class="gap${active ? ' active' : ''}" data-idx="${i}"><span class="gap-dot"></span></button>`;
    }
  });
  html += '</div>';
  if (state.difficulty === 'hard' && q.hint) {
    html += `<div class="hint-box">💡 ${q.hint}</div>`;
  }
  return html;
}

function renderGame() {
  app.innerHTML = `
    <div class="screen game-screen">
      <div class="game-header">
        <div id="lives-display" class="lives-display">
          ${Array.from({ length: 3 }, (_, i) =>
            `<span class="heart ${i < state.lives ? 'alive' : 'dead'}">❤️</span>`
          ).join('')}
        </div>
        <div class="score-display"><span id="score-value">${state.score.toLocaleString()}</span>점</div>
      </div>
      <div class="timer-container">
        <div class="timer-bar"><div id="timer-bar" class="timer-fill" style="width:100%"></div></div>
        <span id="timer-label" class="timer-label">${Math.ceil(state.timeLeft)}s</span>
      </div>
      <div class="question-counter">문제 ${state.currentIdx + 1} / ${state.questionPool.length}</div>
      <div id="game-content" class="game-content">
        <div class="instruction">띄어야 할 곳을 눌러보세요</div>
        ${buildQuestionHTML()}
        <button class="primary-btn submit-btn" id="submit-btn">정답 확인</button>
      </div>
      <div id="feedback-overlay" class="feedback-overlay"></div>
    </div>
  `;
  attachGapListeners();
  attachSubmitListener();
}

function renderGameContent() {
  const content = document.getElementById('game-content');
  if (!content) return;
  content.innerHTML = `
    <div class="instruction">띄어야 할 곳을 눌러보세요</div>
    ${buildQuestionHTML()}
    <button class="primary-btn submit-btn" id="submit-btn">정답 확인</button>
  `;
  const counter = document.querySelector('.question-counter');
  if (counter) counter.textContent = `문제 ${state.currentIdx + 1} / ${state.questionPool.length}`;
  attachGapListeners();
  attachSubmitListener();
}

function attachGapListeners() {
  document.querySelectorAll<HTMLButtonElement>('.gap').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.idx!, 10);
      if (state.userSpaces.has(idx)) {
        state.userSpaces.delete(idx);
        btn.classList.remove('active');
      } else {
        state.userSpaces.add(idx);
        btn.classList.add('active');
      }
    });
  });
}

function attachSubmitListener() {
  document.getElementById('submit-btn')?.addEventListener('click', () => {
    stopTimer();
    if (checkAnswer()) onCorrectAnswer();
    else onWrongAnswer();
  });
}

function renderAdPrompt() {
  app.innerHTML = `
    <div class="screen ad-screen">
      <div class="ad-content">
        <div class="ad-icon">😢</div>
        <h2>목숨이 모두 소진됐어요</h2>
        <p>광고를 보면 <strong>❤️❤️ 두 번의 기회</strong>를 드릴게요!</p>
        <div class="ad-score-preview">현재 점수: <strong>${state.score.toLocaleString()}점</strong></div>
        <div class="ad-buttons">
          <button class="primary-btn" id="watch-ad-btn">광고 보고 계속하기</button>
          <button class="secondary-btn" id="skip-ad-btn">그냥 종료할게요</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('watch-ad-btn')?.addEventListener('click', watchAd);
  document.getElementById('skip-ad-btn')?.addEventListener('click', endGame);
}

function renderResult() {
  const isNew = state.score > 0 && state.score >= state.highScore;
  const cfg = DIFFICULTY_CONFIG[state.difficulty];
  app.innerHTML = `
    <div class="screen result-screen">
      <div class="result-content">
        ${isNew ? '<div class="new-record">🎉 새 최고 기록!</div>' : ''}
        <h2>게임 종료</h2>
        <div class="result-score">
          <span class="result-score-value">${state.score.toLocaleString()}</span>
          <span class="result-score-label">점</span>
        </div>
        <div class="result-stats">
          <div class="stat-item"><span class="stat-label">정답 수</span><span class="stat-value">${state.correctCount} / ${state.questionPool.length}</span></div>
          <div class="stat-item"><span class="stat-label">난이도</span><span class="stat-value">${cfg.label}</span></div>
          <div class="stat-item"><span class="stat-label">최고 기록</span><span class="stat-value">${state.highScore.toLocaleString()}점</span></div>
        </div>
        <div class="result-buttons">
          <button class="primary-btn" id="retry-btn">다시 하기</button>
          <button class="secondary-btn" id="home-btn">홈으로</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('retry-btn')?.addEventListener('click', startGame);
  document.getElementById('home-btn')?.addEventListener('click', () => { stopTimer(); state.screen = 'home'; render(); });
}

render();
