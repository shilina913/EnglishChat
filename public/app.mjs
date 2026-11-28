import { scenarioCategories, scenarios } from './scenarios.mjs';

const main = document.querySelector('main');
const dialog = document.querySelector('dialog');
const practiceNav = document.querySelector('#practice-nav');
const historyNav = document.querySelector('#history-nav');
const storageKey = 'english-practice-history-v1';
const canRecord = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
const canSpeak = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
const canContinue = canRecord && canSpeak && Boolean(window.AudioContext);
const continuousTiming = {
  sampleMs: 25,
  speechLevel: 0.018,
  speechMs: 200,
  silenceMs: 1200,
  waitingMs: 20000,
  turnMs: 60000,
  playbackMs: 30000,
};
let session;
let historyView = false;
let records = [];
let storageError = '';
try {
  records = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (!Array.isArray(records)) records = [];
} catch {
  storageError = '无法读取本地练习记录。';
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action, primary = false) {
  const node = element('button', text, primary ? 'primary' : '');
  node.type = 'button';
  node.onclick = action;
  return node;
}

function show(view, ...content) {
  historyView = view === 'history';
  practiceNav.setAttribute('aria-current', historyView ? 'false' : 'page');
  historyNav.setAttribute('aria-current', historyView ? 'page' : 'false');
  main.replaceChildren(...content);
  main.focus();
}

function ask(title, copy, confirm) {
  document.querySelector('#dialog-title').textContent = title;
  document.querySelector('#dialog-copy').textContent = copy;
  document.querySelector('#confirm').textContent = confirm;
  dialog.returnValue = 'cancel';
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
    dialog.showModal();
  });
}

function home() {
  const hero = element('section', '', 'hero');
  hero.append(element('h1', '开口说英语'), element('p', '选一个生活情景，用语音或文字练一段英语对话。', 'muted'));
  const categories = element('div', '', 'actions scenario-filters');
  categories.setAttribute('role', 'group');
  categories.setAttribute('aria-label', '情景分类');
  const grid = element('div', '', 'grid');
  grid.id = 'scenario-list';

  function selectCategory(categoryId) {
    for (const control of categories.children) {
      control.setAttribute('aria-pressed', String(control.dataset.category === categoryId));
    }
    const cards = scenarios.filter(scenario => scenario.category === categoryId).map(scenario => {
      const card = element('article', '', 'card');
      const icon = element('span', scenario.icon, 'icon');
      icon.setAttribute('aria-hidden', 'true');
      card.append(icon, element('h3', scenario.title), element('p', scenario.goal, 'muted'),
        button('开始' + scenario.title, () => start(scenario)));
      return card;
    });
    grid.replaceChildren(...cards);
  }

  for (const category of scenarioCategories) {
    const control = button(category.title, () => selectCategory(category.id));
    control.dataset.category = category.id;
    control.setAttribute('aria-controls', grid.id);
    categories.append(control);
  }
  selectCategory(scenarioCategories[0].id);
  show('practice', hero, element('h2', '选择练习情景'), categories, grid);
}

function speak(text, onError = () => {}, onEnd) {
  if (!canSpeak) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.onend = onEnd ?? null;
  utterance.onerror = event => {
    if (onEnd || !['canceled', 'interrupted'].includes(event.error)) {
      onError('语音播放暂不可用，可以继续阅读英文回复。');
    }
  };
  speechSynthesis.speak(utterance);
}

function english(tag, text) {
  const node = element(tag, text, 'english');
  node.lang = 'en';
  return node;
}

function message(turn, scenario, onError) {
  const article = element('article', '', 'message ' + turn.role);
  article.append(element('small', turn.role === 'assistant' ? scenario.partner : '你'), english('p', turn.content));
  if (turn.role === 'assistant') {
    article.append(element('p', turn.translation, 'muted'));
    if (canSpeak) article.append(button('播放英语回复', () => speak(turn.content, onError)));
  }
  if (turn.feedback) {
    const feedback = element('details');
    feedback.append(element('summary', '查看本轮表达反馈'), english('p', turn.content));
    if (turn.feedback.rewrite) feedback.append(english('p', turn.feedback.rewrite));
    feedback.append(element('p', turn.feedback.explanation));
    feedback.append(element('small', turn.feedback.pronunciation
      ? '基于录音的发音反馈：' + turn.feedback.pronunciation : '基于文本的表达反馈 · 未评估发音'));
    article.append(feedback);
  }
  return article;
}

function transcript(record, onError) {
  const log = element('section', '', 'stack');
  log.setAttribute('aria-label', '对话记录');
  for (const turn of record.turns) log.append(message(turn, record.scenario, onError));
  return log;
}

function start(scenario) {
  session = {
    id: crypto.randomUUID(), scenario, started: Date.now(),
    turns: [{ role: 'assistant', content: scenario.opening, translation: scenario.translation }],
  };
  practice();
  speak(scenario.opening, session.ui.status);
}

function practice() {
  const current = session;
  const scenario = current.scenario;
  const heading = element('div', '', 'between');
  heading.append(element('h1', scenario.title), button('结束练习', finish));
  const form = element('form', '', 'panel');
  const label = element('label', '输入英语表达');
  label.htmlFor = 'expression';
  const input = element('textarea');
  input.id = 'expression';
  input.maxLength = 2000;
  input.placeholder = '在这里输入英语';
  const send = element('button', '发送', 'primary');
  send.type = 'submit';
  const mic = button('开始录音', () => record(current));
  const continuous = button('开始连续对话', () => {
    if (current.continuous) pauseContinuous(current, '连续对话已暂停。');
    else startContinuous(current);
  });
  const retry = button('重试', () => deliver(current, current.pending));
  const actions = element('div', '', 'actions');
  actions.append(send, mic, continuous, retry);
  const status = element('p');
  status.id = 'status';
  status.setAttribute('role', 'status');
  const log = transcript(current, setStatus);
  log.setAttribute('role', 'log');
  form.append(label, input, actions, status);
  if (!canContinue) form.append(element('small', '此浏览器无法使用连续对话，请使用可用的录音或文字方式。'));
  form.onsubmit = event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || current.busy || current.recording || current.continuous || current.consentPrompt) return;
    input.value = '';
    submitText(current, text);
  };
  function setStatus(text) {
    current.notice = text;
    status.textContent = text;
  }
  current.ui = {
    status: setStatus,
    append(turn) { log.append(message(turn, scenario, setStatus)); },
    feedback(turn) { log.lastElementChild.replaceWith(message(turn, scenario, setStatus)); },
    update() {
      const busy = Boolean(current.busy);
      const active = Boolean(current.continuous);
      const manualCapture = Boolean(current.recording && !active);
      const prompting = Boolean(current.consentPrompt);
      input.disabled = send.disabled = busy || manualCapture || active || prompting;
      mic.disabled = !canRecord || active || prompting || (busy && !manualCapture);
      mic.textContent = manualCapture ? '停止并发送' : '开始录音';
      continuous.textContent = active ? '暂停连续对话' : '开始连续对话';
      continuous.disabled = !active && (!canContinue || busy || manualCapture || prompting || Boolean(current.pending));
      retry.hidden = !current.pending;
      retry.disabled = busy || manualCapture || active || prompting;
      for (const play of log.querySelectorAll('.assistant button')) play.disabled = active;
    },
  };
  current.ui.update();
  setStatus(current.notice || (!canRecord ? '当前浏览器无法录音，可以使用文字练习。' : ''));
  show('practice', heading, element('p', '你是' + scenario.learner + '，对方是' + scenario.partner + '。' + scenario.goal, 'muted'), log, form);
}

async function api(path, body, type, signal) {
  const response = await fetch('/api/' + path, { method: 'POST', body, headers: { 'Content-Type': type }, signal });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function submitText(current, content) {
  const history = current.turns.slice(-16).map(({ role, content }) => ({ role, content }));
  const turn = { role: 'user', content };
  current.turns.push(turn);
  current.ui.append(turn);
  deliver(current, { turn, history });
}

async function deliver(current, pending) {
  if (session !== current || current.busy || !pending) return;
  current.pending = pending;
  const request = new AbortController();
  current.busy = request;
  current.ui.update();
  current.ui.status('正在获取对话回复和表达反馈…');
  try {
    const result = await api('reply', JSON.stringify({
      scenario: current.scenario.id, text: pending.turn.content, history: pending.history,
    }), 'application/json', request.signal);
    if (session !== current || current.busy !== request) return;
    pending.turn.feedback = result.feedback;
    current.ui.feedback(pending.turn);
    const turn = { role: 'assistant', content: result.reply, translation: result.translation };
    current.turns.push(turn);
    current.ui.append(turn);
    current.pending = null;
    if (current.continuous) playContinuous(current, turn.content);
    else {
      current.ui.status('');
      speak(turn.content, current.ui.status);
    }
  } catch (error) {
    if (session === current && current.busy === request) {
      const notice = error instanceof TypeError ? '连接失败，请重试或结束练习。' : error.message;
      if (current.continuous) pauseContinuous(current, '连续对话已暂停。' + notice);
      else current.ui.status(notice);
    }
  } finally {
    if (session === current && current.busy === request) {
      current.busy = null;
      current.ui.update();
    }
  }
}

async function microphoneConsent(current) {
  if (current.consent) return true;
  const prompt = {};
  current.consentPrompt = prompt;
  current.ui.update();
  const accepted = await ask('使用麦克风练习',
    '录音会临时用于转写和服务支持的语音反馈，应用处理后会丢弃原始录音。连续对话会在你说完后自动发送录音，并在回复播完后重新聆听。',
    '继续并请求权限');
  if (current.consentPrompt !== prompt) return false;
  current.consentPrompt = null;
  current.consent = accepted;
  current.ui.update();
  return accepted;
}

function releaseStream(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

function microphoneError(error) {
  return error.name === 'NotAllowedError'
    ? '麦克风权限未开启，可以改用文字练习。'
    : '无法使用麦克风，请检查设备或改用文字。';
}

function captureTurn(current, stream, request, continuous) {
  const recorder = new MediaRecorder(stream);
  const capture = { stream, recorder, continuous, chunks: [] };
  const active = () => session === current && current.recording === capture && current.busy === request;
  recorder.ondataavailable = event => {
    if (active() && event.data.size) capture.chunks.push(event.data);
  };
  recorder.onstop = () => {
    if (!active()) return;
    if (!capture.submitted) {
      captureFailed();
      return;
    }
    current.recording = null;
    upload(current, new Blob(capture.chunks, { type: recorder.mimeType || capture.chunks[0]?.type }));
  };
  recorder.onerror = captureFailed;
  function captureFailed() {
    if (!active()) return;
    interruptPractice(current, '录音中断，请重新开始录音或改用文字。');
  }
  recorder.start();
  current.recording = capture;
  return capture;
}

function stopCapture(current, capture, submit) {
  clearTimeout(capture.timer);
  clearInterval(capture.sampler);
  capture.submitted = submit;
  if (!submit) {
    current.recording = null;
    capture.chunks.length = 0;
  }
  if (capture.recorder.state !== 'inactive') capture.recorder.stop();
  if (capture.continuous) capture.stream.getAudioTracks().forEach(track => { track.enabled = false; });
  else releaseStream(capture.stream);
}

async function record(current) {
  if (current.recording) {
    stopCapture(current, current.recording, true);
    return;
  }
  if (!await microphoneConsent(current) || session !== current || document.hidden || historyView) return;
  const request = new AbortController();
  current.busy = request;
  current.ui.status('正在请求麦克风权限…');
  current.ui.update();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (session !== current || current.busy !== request) {
      releaseStream(stream);
      return;
    }
    if (canSpeak) speechSynthesis.cancel();
    const capture = captureTurn(current, stream, request, false);
    capture.timer = setTimeout(() => stopCapture(current, capture, true), continuousTiming.turnMs);
    current.ui.status('正在录音，最多 60 秒。');
    current.ui.update();
  } catch (error) {
    releaseStream(stream);
    if (session !== current || current.busy !== request) return;
    current.busy = null;
    current.ui.status(microphoneError(error));
    current.ui.update();
  }
}

function interruptPractice(current, notice) {
  const continuous = current.continuous;
  current.continuous = null;
  if (current.consentPrompt) {
    current.consentPrompt = null;
    if (dialog.open) dialog.close('cancel');
  }
  current.busy?.abort();
  current.busy = null;
  if (current.recording) stopCapture(current, current.recording, false);
  if (continuous) {
    clearTimeout(continuous.timer);
    continuous.cancelAudioWait?.();
    releaseStream(continuous.stream);
    continuous.context.close().catch(() => {});
  }
  if (canSpeak) speechSynthesis.cancel();
  if (notice) current.ui.status(notice);
  current.ui.update();
}

function pauseContinuous(current, notice) {
  if (current.continuous) interruptPractice(current, notice);
}

async function startContinuous(current) {
  if (!canContinue || current.continuous || current.busy || current.pending || document.hidden) return;
  let context;
  try {
    context = new AudioContext();
  } catch {
    current.ui.status('无法启动连续对话，请使用手动录音或文字。');
    return;
  }
  const run = { context };
  current.continuous = run;
  const active = () => session === current && current.continuous === run;
  // Resume from the button gesture, including on browsers that restrict autoplay.
  const resumed = context.resume().then(() => true, () => false);
  speechSynthesis.cancel();
  current.ui.update();
  current.ui.status('正在准备连续对话…');
  if (!await microphoneConsent(current) || !active()) {
    if (active()) pauseContinuous(current, '连续对话已暂停。');
    return;
  }
  current.ui.status('正在请求麦克风权限…');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
    if (!active()) {
      releaseStream(stream);
      return;
    }
    run.stream = stream;
    for (const track of stream.getAudioTracks()) {
      track.enabled = false;
      track.addEventListener('ended', () => {
        if (active()) pauseContinuous(current, '麦克风已断开，连续对话已暂停。');
      });
    }
  } catch (error) {
    if (active()) pauseContinuous(current, microphoneError(error));
    return;
  }
  const audioReady = await Promise.race([resumed, new Promise(resolve => {
    run.timer = setTimeout(() => resolve(false), 3000);
    run.cancelAudioWait = () => resolve(false);
  })]);
  if (!active()) return;
  clearTimeout(run.timer);
  run.cancelAudioWait = null;
  if (!audioReady) {
    pauseContinuous(current, '无法启动连续对话，请使用手动录音或文字。');
    return;
  }
  try {
    run.analyser = context.createAnalyser();
    context.createMediaStreamSource(run.stream).connect(run.analyser);
    listenContinuous(current, run);
  } catch {
    pauseContinuous(current, '无法启动连续对话，请使用手动录音或文字。');
  }
}

function listenContinuous(current, run) {
  const request = new AbortController();
  current.busy = request;
  run.stream.getAudioTracks().forEach(track => { track.enabled = true; });
  const capture = captureTurn(current, run.stream, request, true);
  const samples = new Float32Array(run.analyser.fftSize);
  const started = performance.now();
  let loudSince = null;
  let lastLoud = null;
  let heardSpeech = false;
  current.ui.status('请说话…');
  current.ui.update();
  capture.sampler = setInterval(() => {
    const now = performance.now();
    run.analyser.getFloatTimeDomainData(samples);
    const meanSquare = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
    if (Math.sqrt(meanSquare) >= continuousTiming.speechLevel) {
      loudSince ??= now;
      lastLoud = now;
      if (!heardSpeech && now - loudSince >= continuousTiming.speechMs) {
        heardSpeech = true;
        current.ui.status('正在聆听…');
      }
    } else {
      loudSince = null;
    }
    if (heardSpeech && (now - lastLoud >= continuousTiming.silenceMs || now - started >= continuousTiming.turnMs)) {
      stopCapture(current, capture, true);
    } else if (!heardSpeech && now - started >= continuousTiming.waitingMs) {
      pauseContinuous(current, '暂未听到说话，连续对话已暂停。');
    }
  }, continuousTiming.sampleMs);
}

function playContinuous(current, text) {
  const run = current.continuous;
  const playback = {};
  run.playback = playback;
  const active = () => session === current && current.continuous === run && run.playback === playback;
  const failed = message => {
    if (session === current && current.continuous === run) pauseContinuous(current, '连续对话已暂停。' + message);
  };
  current.ui.status('正在播放英语回复…');
  current.ui.update();
  run.timer = setTimeout(() => {
    if (active()) failed('语音播放超时，请阅读回复后重新开始。');
  }, continuousTiming.playbackMs);
  speak(text, message => {
    if (active()) failed(message);
  }, () => {
    if (!active()) return;
    run.playback = null;
    clearTimeout(run.timer);
    try {
      listenContinuous(current, run);
    } catch {
      failed('无法继续录音，请检查麦克风。');
    }
  });
}

async function upload(current, audio) {
  const request = current.busy;
  current.ui.update();
  current.ui.status('正在识别录音…');
  try {
    if (!audio.size) throw new Error('这段录音没有内容，请重新录制或改用文字。');
    const result = await api('transcribe', audio, audio.type, request.signal);
    if (session === current && current.busy === request) {
      current.busy = null;
      submitText(current, result.text);
    }
  } catch (error) {
    if (session === current && current.busy === request) {
      const notice = error instanceof TypeError ? '转写连接失败，请重新录制或改用文字。' : error.message;
      if (current.continuous) pauseContinuous(current, '连续对话已暂停。' + notice);
      else {
        current.busy = null;
        current.ui.status(notice);
        current.ui.update();
      }
    }
  }
}

function save(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
    records = next;
    storageError = '';
    return true;
  } catch {
    storageError = '无法更新本地练习记录，请检查浏览器的存储设置。';
    return false;
  }
}

function duration(seconds) {
  return Math.floor(seconds / 60) + ' 分 ' + (seconds % 60) + ' 秒';
}

function finish() {
  const current = session;
  session = null;
  interruptPractice(current);
  const date = Date.now();
  const attempts = current.turns.filter(turn => turn.role === 'user');
  const feedbackCount = attempts.filter(turn => turn.feedback).length;
  const summary = attempts.length
    ? '你提交了 ' + attempts.length + ' 轮表达，其中 ' + feedbackCount + ' 轮有表达反馈。'
    : '本次练习已结束，尚未提交英语表达。';
  const completed = {
    id: current.id, scenario: current.scenario, turns: current.turns, date,
    seconds: Math.floor((date - current.started) / 1000), summary,
  };
  review(completed, save([completed, ...records]), false);
}

function review(item, saved, fromHistory) {
  const status = element('p', '', 'muted');
  status.setAttribute('role', 'status');
  const summary = element('section', '', 'panel');
  summary.append(element('h2', '本次总结'), element('p', item.summary), element('p', '练习时长 ' + duration(item.seconds)));
  if (!saved) {
    status.textContent = storageError;
    summary.append(button('重试保存', () => review(item, save([item, ...records]), false)));
  }
  show(fromHistory ? 'history' : 'practice', element('h1', item.scenario.title),
    element('p', fromHistory ? '已保存的练习' : '练习已结束', 'muted'), summary, status,
    transcript(item, text => { status.textContent = text; }),
    button('返回练习记录', history), button('选择新情景', home));
}

function history() {
  const total = records.reduce((sum, item) => sum + item.seconds, 0);
  const panel = element('section', '', 'panel');
  const heading = element('div', '', 'between');
  heading.append(element('h2', '历史练习'));
  if (records.length) {
    heading.append(button('清空记录', async () => {
      if (await ask('清空练习记录', '确认删除当前浏览器中的全部练习记录？', '清空记录')) {
        save([]);
        history();
      }
    }));
  }
  panel.append(heading);
  if (!records.length) panel.append(element('p', '暂无练习记录，完成一次情景练习后即可回看。', 'muted'));
  for (const item of records) {
    const row = element('article', '', 'history-row between');
    const description = element('div');
    description.append(element('h3', item.scenario.title),
      element('p', new Date(item.date).toLocaleString('zh-CN') + ' · ' + duration(item.seconds), 'muted'));
    const actions = element('div', '', 'actions');
    actions.append(button('回看', () => review(item, true, true)), button('删除', () => {
      save(records.filter(record => record.id !== item.id));
      history();
    }));
    row.append(description, actions);
    panel.append(row);
  }
  const notice = element('p', storageError, 'muted');
  notice.setAttribute('role', 'status');
  show('history', element('h1', '练习记录'),
    element('p', '记录保存在当前浏览器，无法跨设备同步。', 'muted'),
    element('p', '已完成 ' + records.length + ' 次 · 累计 ' + duration(total)), notice, panel);
}

practiceNav.onclick = () => {
  if (session) {
    if (historyView) practice();
  } else home();
};
historyNav.onclick = () => {
  if (historyView || dialog.open) return;
  if (session) interruptPractice(session, session.continuous ? '连续对话已暂停。' : '');
  history();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && session) {
    interruptPractice(session, session.continuous ? '页面已切到后台，连续对话已暂停。' : '');
  }
});
window.addEventListener('pagehide', () => {
  if (session) interruptPractice(session);
});
home();
