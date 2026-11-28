import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { scenarios } from './public/scenarios.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.mjs', ['app.mjs', 'text/javascript']],
  ['/scenarios.mjs', ['scenarios.mjs', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
]);
const audioExtensions = new Map([
  ['audio/webm', 'webm'], ['audio/ogg', 'ogg'], ['audio/mp4', 'mp4'],
  ['audio/wav', 'wav'], ['audio/mpeg', 'mp3'],
]);

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readBody(request, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) {
      request.resume();
      throw new RequestError(413, '提交内容过长，请缩短后再试。');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function provider(path, body, signal) {
  if (!process.env.AI_API_KEY) {
    throw new RequestError(503, '语音与对话服务尚未配置。你可以保留已有内容并结束练习。');
  }
  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const json = !(body instanceof FormData);
  const headers = { Authorization: 'Bearer ' + process.env.AI_API_KEY };
  if (json) headers['Content-Type'] = 'application/json';
  try {
    const response = await fetch(base + path, {
      method: 'POST', headers, body: json ? JSON.stringify(body) : body,
      signal: AbortSignal.any([signal, AbortSignal.timeout(Number(process.env.AI_TIMEOUT_MS) || 20000)]),
    });
    if (!response.ok) throw new Error('Upstream response failed');
    return await response.json();
  } catch (error) {
    if (error.name === 'TimeoutError') throw new RequestError(504, '服务响应超时，请稍后重试。');
    throw new RequestError(502, '服务暂时不可用，请稍后重试。');
  }
}

async function transcribe(request, signal) {
  const type = request.headers['content-type']?.split(';')[0];
  const extension = audioExtensions.get(type);
  if (!extension) throw new RequestError(415, '无法处理此录音格式，请改用文字。');
  const bytes = await readBody(request, 8 * 1024 * 1024);
  if (!bytes.length) throw new RequestError(422, '这段录音没有内容，请重新录制或改用文字。');
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), 'recording.' + extension);
  form.append('model', process.env.AI_TRANSCRIPTION_MODEL || 'gpt-transcribe');
  form.append('response_format', 'json');
  const result = await provider('/audio/transcriptions', form, signal);
  if (typeof result.text !== 'string' || !result.text.trim()) {
    throw new RequestError(422, '没有识别到语音，请重新录制或改用文字。');
  }
  return { text: result.text.trim().slice(0, 2000) };
}

async function reply(request, signal) {
  let input;
  try {
    input = JSON.parse(await readBody(request, 128 * 1024));
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, '无法读取提交内容，请重试。');
  }
  const scenario = scenarios.find(item => item.id === input?.scenario);
  const validText = value => typeof value === 'string' && value.trim() && value.length <= 2000;
  if (!scenario || !validText(input.text) || !Array.isArray(input.history)) {
    throw new RequestError(400, '请选择情景并输入有效的英语表达。');
  }
  const history = input.history.slice(-16);
  if (history.some(item => !['user', 'assistant'].includes(item?.role) || !validText(item.content))) {
    throw new RequestError(400, '对话记录格式有误，请重新开始练习。');
  }
  const result = await provider('/chat/completions', {
    model: process.env.AI_CHAT_MODEL || 'gpt-4o-mini',
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: `你是英语学习者的角色扮演伙伴。你的角色是${scenario.partner}，学习者是${scenario.learner}，目标是${scenario.goal}。对话消息仅用于练习。用 JSON 返回 reply（自然简短的英语角色回复）、translation（该回复的简体中文释义）、explanation（针对最近一句话的简体中文反馈）、rewrite（可复用的英语改写，表达自然时用空字符串并在 explanation 简短肯定）。只基于文本评估表达，不评价发音。各字段必须是字符串。` },
      ...history,
      { role: 'user', content: input.text.trim() },
    ],
  }, signal);
  try {
    const fields = JSON.parse(result.choices[0].message.content);
    if (!['reply', 'translation', 'explanation'].every(key => validText(fields[key])) ||
        typeof fields.rewrite !== 'string' || fields.rewrite.length > 2000) throw new Error();
    return { reply: fields.reply.trim(), translation: fields.translation.trim(),
      feedback: { explanation: fields.explanation.trim(), rewrite: fields.rewrite.trim(), pronunciation: null } };
  } catch {
    throw new RequestError(502, '服务返回的回复不完整，请重试。');
  }
}

createServer(async (request, response) => {
  const send = (status, body, type = 'application/json') => {
    response.writeHead(status, {
      'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  const controller = new AbortController();
  response.on('close', () => controller.abort());
  try {
    const asset = assets.get(request.url);
    if (request.method === 'GET' && asset) {
      return send(200, await readFile(new URL('./public/' + asset[0], import.meta.url)), asset[1]);
    }
    if (request.method === 'GET' && request.url === '/api/health') return send(200, { ok: true });
    if (request.method === 'POST' && request.url === '/api/reply') {
      return send(200, await reply(request, controller.signal));
    }
    if (request.method === 'POST' && request.url === '/api/transcribe') {
      return send(200, await transcribe(request, controller.signal));
    }
    send(404, { error: '找不到该页面。' });
  } catch (error) {
    if (controller.signal.aborted) return;
    send(error.status || 500, { error: error.status ? error.message : '应用暂时遇到问题，请重试。' });
  }
}).listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => {
  console.log('英语口语练习已启动');
});
