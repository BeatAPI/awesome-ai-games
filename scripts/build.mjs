import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const games = JSON.parse(await readFile(new URL('data/games.json', root), 'utf8'));
const promptsDir = new URL('prompts/', root);
const ARCADE_URL = 'https://beatapi.github.io/awesome-ai-games/';
const check = process.argv.includes('--check');
const changed = [];

const FORBIDDEN_RE = new RegExp(
  Buffer.from(
    'cmVkZGl0fG9wZW5yb3V0ZXJ8ZmFsXC5haXxyZXBsaWNhdGVcLmNvbXx0b2dldGhlclwuYWl8a2llXC5haXxsYW96aGFuZ3xzaWxpY29uZmxvd3xwb2VcLmNvbXxhbWxhcGl8YWltbGFwaXx3YXZlc3BlZWR8MzAyXC5haXxwaWFwaXxjb21ldGFwaXxnb2FwaQ==',
    'base64',
  ).toString('utf8'),
  'i',
);

const MODEL_API = {
  'claude-fable-5-2': { name: 'Claude Fable 5.2', path: '/claude-fable-5-2-api' },
  'gpt-6-2-astra': { name: 'GPT-6 / 6.2 Astra', path: '/gpt-6-2-astra-api' },
  'gemini-4': { name: 'Gemini 4 Neon / Carbon', path: '/gemini-4-neon-api' },
  'claude-opus-5-5': { name: 'Claude Opus 5.5', path: '/claude-opus-5-5-api' },
};

function owned(path, zh = false, medium = 'readme') {
  const url = new URL(`${zh ? '/zh' : ''}${path}`, 'https://beatapi.io');
  url.searchParams.set('utm_source', 'github');
  url.searchParams.set('utm_medium', medium);
  url.searchParams.set('utm_campaign', 'awesome-ai-games');
  return url.href;
}

function docsUrl(medium = 'readme') {
  const url = new URL('/quick-guide', 'https://docs.beatapi.io');
  url.searchParams.set('utm_source', 'github');
  url.searchParams.set('utm_medium', medium);
  url.searchParams.set('utm_campaign', 'awesome-ai-games');
  return url.href;
}

function esc(s = '') {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function fmtLikes(n = 0) {
  if (!n) return '';
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`;
}

function clip(s = '', max = 72) {
  const c = String(s).replace(/\s+/g, ' ').trim();
  return c.length <= max ? c : `${c.slice(0, max - 1).trimEnd()}…`;
}

function primaryClickUrl(g) {
  if (g.selfHosted && g.gameUrl) return g.gameUrl;
  if (g.liveUrl) return g.liveUrl;
  if (g.tweetUrl) return g.tweetUrl;
  if (g.videoUrl) return g.videoUrl;
  return `${ARCADE_URL}?prompt=${g.slug}`;
}

async function emit(relPath, body) {
  assert.ok(!FORBIDDEN_RE.test(body), `Forbidden literal matched in ${relPath}`);
  assert.ok(!/beatapi\.io\/(docs|mcp)(\?|$|#)/.test(body), `Disallowed /docs or /mcp path in ${relPath}`);
  assert.ok(!/beatapi\.io\/prompts(\?|$|#)/.test(body), `Disallowed /prompts 301 path in ${relPath}`);
  const dest = new URL(relPath, root);
  let prior = '';
  try {
    prior = await readFile(dest, 'utf8');
  } catch {}
  if (prior !== body) {
    changed.push(relPath);
    if (!check) {
      await writeFile(dest, body, 'utf8');
    }
  }
}

function renderGrid(items, lang) {
  const promptLabel =
    lang === 'zh' ? '提示词' : lang === 'ja' ? 'プロンプト' : lang === 'ko' ? '프롬프트' : 'Prompt';
  const playLabel =
    lang === 'zh' ? '开玩' : lang === 'ja' ? 'プレイ' : lang === 'ko' ? '플레이' : 'Play';
  const rows = [];
  for (let i = 0; i < items.length; i += 3) {
    const chunk = items.slice(i, i + 3);
    const tds = chunk.map((g) => {
      const title = clip(lang === 'zh' ? g.titleZh || g.title : g.title, 72);
      const clickUrl = primaryClickUrl(g);
      const imgUrl = g.mediaUrl || g.localPreview;
      const playUrl = g.selfHosted ? g.gameUrl : g.liveUrl;
      const authorPart = g.tweetUrl
        ? `<a href="${esc(g.tweetUrl)}">${esc(g.author || 'Creator')}</a>`
        : esc(g.author || 'BeatAPI');
      const playPart = g.playable && playUrl ? ` · <a href="${esc(playUrl)}">${playLabel}</a>` : '';
      const likes = fmtLikes(g.likes);
      const meta = [g.modelLabel, likes ? `♥ ${likes}` : '', 'BeatAPI'].filter(Boolean).join(' · ');
      return `<td width="33%" valign="top">\n<a href="${esc(clickUrl)}"><img src="${esc(imgUrl)}" alt="${esc(title)}" width="100%" /></a><br>\n<a href="${esc(clickUrl)}"><strong>${esc(title)}</strong></a><br>\n${authorPart} · <a href="./prompts/${esc(g.slug)}.md">${promptLabel}</a>${playPart}<br>\n<sub>${esc(meta)}</sub>\n</td>`;
    });
    while (tds.length < 3) tds.push('<td width="33%" valign="top"></td>');
    rows.push(`<tr>\n${tds.join('\n')}\n</tr>`);
  }
  return `<table>\n${rows.join('\n')}\n</table>`;
}

function buildPromptMd(g) {
  const api = MODEL_API[g.modelId] || { name: 'BeatAPI Models', path: '/gallery' };
  const imgUrl = g.mediaUrl || g.localPreview;
  const playUrl = g.selfHosted ? g.gameUrl : g.liveUrl;
  const srcRel = g.selfHosted && g.gameRelPath ? `../${g.gameRelPath.replace(/^\.?\//, '')}` : '';
  const lines = [
    `# ${g.title}`,
    '',
    ...(g.titleZh && g.titleZh !== g.title ? [`> ${g.titleZh}`, ''] : []),
    `<img src="${imgUrl}" alt="${esc(g.title)}" width="760" />`,
    '',
    [
      playUrl ? `**[Play Now in Browser](${playUrl})**` : '',
      srcRel ? `**[View Single-File Source](${srcRel})**` : '',
      g.tweetUrl ? `**[Original Post on X](${g.tweetUrl})**` : '',
      g.videoUrl ? `**[Watch WebM Video](${g.videoUrl})**` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    '',
    '## Metadata',
    '',
    `- **Model:** ${g.modelLabel}`,
    `- **Genre:** ${g.genre}`,
    `- **Tech Stack:** ${(g.stack || []).join(' · ')}`,
    ...(g.likes ? [`- **Community Heat:** ♥ ${fmtLikes(g.likes)}`] : []),
    `- **Creator:** ${g.author}${g.tweetUrl ? ` ([Original Post on X](${g.tweetUrl}))` : ''}`,
    '',
    '## Description',
    '',
    g.summary || g.title,
    '',
    '## Free Reproducible Prompt',
    '',
    '~~~~text',
    g.prompt || g.summary || g.title,
    '~~~~',
    '',
    `## Build Your Own Game with ${api.name} on BeatAPI`,
    '',
    `- **[Run ${api.name} via BeatAPI](${owned(api.path, false, 'prompt_file')})** — One API key for Claude Fable 5.2, Opus 5.5→5.6, GPT-6 / 6.2 Astra, Gemini 4, plus image & music APIs.`,
    `- **[Open Interactive Prompt Drawer in BeatAPI Web Arcade](${ARCADE_URL}?prompt=${g.slug})**`,
    '',
    '[← Back to Awesome AI Games](../README.md)',
    '',
  ];
  return lines.join('\n');
}

const selfHostedList = games.filter((g) => g.selfHosted);
const totalPlayable = games.filter((g) => g.playable).length;
const totalAnim = games.filter((g) => g.animated).length;
const mostLoved = games
  .filter((g) => !g.selfHosted && g.playable)
  .sort((a, b) => (b.likes || 0) - (a.likes || 0))
  .slice(0, 18);

const modelGroups = [
  { id: 'claude-fable-5-2', title: 'Claude Fable 5.2 Playable Games', short: 'Claude Fable 5.2', path: '/claude-fable-5-2-api' },
  { id: 'gpt-6-2-astra', title: 'GPT-6 / 6.2 Astra 3D & Browser Games', short: 'GPT-6 / 6.2 Astra', path: '/gpt-6-2-astra-api' },
  { id: 'gemini-4', title: 'Gemini 4 Neon / Carbon / Argon Games', short: 'Gemini 4', path: '/gemini-4-neon-api' },
  { id: 'claude-opus-5-5', title: 'Claude Opus 5.5 → 5.6 Games', short: 'Claude Opus 5.5→5.6', path: '/claude-opus-5-5-api' },
];

const langCopy = {
  en: {
    zh: false,
    h1: 'Awesome AI Games',
    sub: `Curated index of **${games.length} multi-model AI browser games & 3D worlds** (${totalPlayable} playable in browser, ${totalAnim} animated previews, 100% free prompts) across **Claude Fable 5.2, GPT-6 / 6.2 Astra, Gemini 4 & Claude Opus 5.5→5.6** — hosted on \`media.beatapi.io\` by [BeatAPI](${owned('/gallery', false)}).`,
    playCta: 'Play in Browser (GitHub Pages)',
    galleryCta: 'BeatAPI Gallery',
    opusCta: 'Claude Opus 5.5 API',
    geminiCta: 'Gemini 4 Neon API',
    pricingCta: 'Pricing',
    docsCta: 'API Docs',
    allPromptsCta: `All ${games.length} Prompts`,
    lovedShort: `Most Loved (${mostLoved.length})`,
    selfShort: `Instant Arcade (${selfHostedList.length})`,
    lovedSec: `Most Loved Playable AI Games (Top ${mostLoved.length})`,
    selfSec: `BeatAPI Instant Arcade (${selfHostedList.length} Self-Hosted HTML5 Games)`,
    stackSec: 'Build Your Own AI Game Stack with One BeatAPI Key',
    stackIntro: 'Use one BeatAPI key to combine frontier coding models (Fable 5.2 / Astra 6.2 / Gemini 4 / Opus 5.5) with image, music, and trailer APIs:',
    moreSec: 'More BeatAPI Evergreen & Pre-Release Galleries',
    creditsSec: 'Credits & License',
    credits: 'Original creator games remain the property of their creators and link directly to their live builds and original X posts. BeatAPI’s 12 single-file arcade demos in `games/` and repo scripts are MIT-licensed. All preview GIFs/WebPs are mirrored on `media.beatapi.io`. See [LICENSE.md](./LICENSE.md).',
  },
  zh: {
    zh: true,
    h1: 'Awesome AI Games（跨全模型 AI 游戏总库）',
    sub: `由 [BeatAPI](${owned('/gallery', true)}) 维护的**跨模型 AI 游戏总库与在线试玩中心**——收录 **${games.length} 款**覆盖 **Claude Fable 5.2、GPT-6 / 6.2 Astra、Gemini 4、Claude Opus 5.5→5.6** 的浏览器游戏与 3D 世界（${totalPlayable} 款即点即玩、${totalAnim} 张动图预览、全部 Prompt 免费开放）。`,
    playCta: '浏览器直接开玩 (GitHub Pages)',
    galleryCta: 'BeatAPI 在线画廊',
    opusCta: 'Claude Opus 5.5 API',
    geminiCta: 'Gemini 4 Neon API',
    pricingCta: '实时定价',
    docsCta: 'API 文档',
    allPromptsCta: `全部 ${games.length} 条提示词`,
    lovedShort: `高赞爆款 (${mostLoved.length})`,
    selfShort: `零跳转街机 (${selfHostedList.length})`,
    lovedSec: `高赞爆款 AI 游戏（Top ${mostLoved.length}）`,
    selfSec: `BeatAPI 自托管零跳转街机（${selfHostedList.length} 款单文件 HTML5）`,
    stackSec: '用一个 BeatAPI Key 跑通「代码 + 美术 + 音乐 + 预告片」造游戏全链路',
    stackIntro: '一个 Key 同时调用前沿游戏编程模型与图片、音乐、视频 API：',
    moreSec: '更多 BeatAPI 开源画廊矩阵',
    creditsSec: '版权与署名说明',
    credits: '社区作品版权归原作者所有，直接链接至原作者公开试玩地址与 X 原帖；`games/` 下 12 款 BeatAPI 原创单文件游戏及仓库脚本采用 MIT 协议；所有预览动图与截图统一镜像在 `media.beatapi.io`。详见 [LICENSE.md](./LICENSE.md)。',
  },
  ja: {
    zh: false,
    h1: 'Awesome AI Games（日本語）',
    sub: `**Claude Fable 5.2・GPT-6 / 6.2 Astra・Gemini 4・Claude Opus 5.5→5.6** で作られた **${games.length}作品（${totalPlayable}作品がブラウザ即プレイ対応）** のマルチモデル AI ゲーム総覧＆無料プロンプト集 — [BeatAPI](${owned('/gallery', false)}) 運営。`,
    playCta: 'Play in Browser (GitHub Pages)',
    galleryCta: 'BeatAPI Gallery',
    opusCta: 'Claude Opus 5.5 API',
    geminiCta: 'Gemini 4 Neon API',
    pricingCta: 'Pricing',
    docsCta: 'API Docs',
    allPromptsCta: `全 ${games.length} プロンプト`,
    lovedShort: `人気 Top ${mostLoved.length}`,
    selfShort: `セルフホスト (${selfHostedList.length})`,
    lovedSec: `人気 AI ゲーム Top ${mostLoved.length}`,
    selfSec: `BeatAPI セルフホスト・アーケード（${selfHostedList.length}作品）`,
    stackSec: '1つの BeatAPI キーで AI ゲーム開発（コード＋画像＋BGM）',
    stackIntro: 'Three.js / WebGL コード生成からテクスチャ・BGM 生成まで 1 つの API キーで完結：',
    moreSec: 'その他の BeatAPI オープンソースギャラリー',
    creditsSec: 'クレジット＆ライセンス',
    credits: 'コミュニティ作品の権利は各作者に帰属し、公開 URL および X 元投稿へ直接リンクしています。`games/` 内の 12 作品とスクリプトは MIT ライセンスです。詳細は [LICENSE.md](./LICENSE.md) をご覧ください。',
  },
  ko: {
    zh: false,
    h1: 'Awesome AI Games (한국어)',
    sub: `**Claude Fable 5.2 · GPT-6 / 6.2 Astra · Gemini 4 · Claude Opus 5.5→5.6** 기반 **${games.length}개 AI 게임 (${totalPlayable}개 브라우저 즉시 플레이)** 과 100% 무료 프롬프트 아카이브 — [BeatAPI](${owned('/gallery', false)}).`,
    playCta: 'Play in Browser (GitHub Pages)',
    galleryCta: 'BeatAPI Gallery',
    opusCta: 'Claude Opus 5.5 API',
    geminiCta: 'Gemini 4 Neon API',
    pricingCta: 'Pricing',
    docsCta: 'API Docs',
    allPromptsCta: `전체 ${games.length}개 프롬프트`,
    lovedShort: `인기 Top ${mostLoved.length}`,
    selfShort: `자체 호스팅 (${selfHostedList.length})`,
    lovedSec: `최고 인기 AI 게임 Top ${mostLoved.length}`,
    selfSec: `BeatAPI 자체 호스팅 아케이드 (${selfHostedList.length}종 HTML5)`,
    stackSec: '하나의 BeatAPI 키로 게임 코드 + 아트 + BGM까지 한 번에',
    stackIntro: 'Three.js / WebGL 게임 코드부터 이미지 텍스처, 사운드트랙까지 하나의 API 키로 연결하세요:',
    moreSec: '더 많은 BeatAPI 오픈소스 갤러리',
    creditsSec: '크레딧 및 라이선스',
    credits: '커뮤니티 게임의 저작권은 원작자에게 있으며 라이브 URL과 X 원문에 직접 연결됩니다. `games/`의 12개 데모와 스크립트는 MIT 라이선스입니다. [LICENSE.md](./LICENSE.md) 참고.',
  },
};

function buildReadme(lang) {
  const c = langCopy[lang];
  const isZh = c.zh;
  const heroHref = owned('/gallery', isZh);
  const langBar = [
    lang === 'en' ? '**English**' : '[English](./README.md)',
    lang === 'zh' ? '**简体中文**' : '[简体中文](./README.zh-CN.md)',
    lang === 'ja' ? '**日本語**' : '[日本語](./README.ja.md)',
    lang === 'ko' ? '**한국어**' : '[한국어](./README.ko.md)',
  ].join(' · ');

  const ctaBar = [
    `**[${c.playCta}](${ARCADE_URL})**`,
    `**[${c.galleryCta}](${owned('/gallery', isZh)})**`,
    `**[${c.opusCta}](${owned('/claude-opus-5-5-api', isZh)})**`,
    `**[${c.geminiCta}](${owned('/gemini-4-neon-api', isZh)})**`,
    `[${c.pricingCta}](${owned('/pricing', isZh)})`,
    `[${c.docsCta}](${docsUrl()})`,
    `[${c.allPromptsCta}](./prompts/README.md)`,
  ].join(' · ');

  const catAnchors = [
    `[${c.lovedShort}](#most-loved)`,
    `[${c.selfShort}](#instant-arcade)`,
    ...modelGroups.map((mg) => {
      const count = games.filter((g) => !g.selfHosted && g.modelId === mg.id).length;
      return `[${mg.short} (${count})](#${mg.id})`;
    }),
  ].join(' · ');

  const sections = [
    '<!-- Generated by scripts/build.mjs. Edit data/games.json and run `node scripts/build.mjs`. -->',
    '',
    `<p align="center"><a href="${esc(heroHref)}"><img src="./assets/readme-hero.webp" alt="Awesome AI Games by BeatAPI" width="100%" /></a></p>`,
    '',
    `# ${c.h1}`,
    '',
    langBar,
    '',
    c.sub,
    '',
    ctaBar,
    '',
    catAnchors,
    '',
    '<a id="most-loved"></a>',
    '',
    `## ${c.lovedSec}`,
    '',
    renderGrid(mostLoved, lang),
    '',
    '<a id="instant-arcade"></a>',
    '',
    `## ${c.selfSec}`,
    '',
    renderGrid(selfHostedList, lang),
    '',
  ];

  for (const mg of modelGroups) {
    const items = games.filter((g) => !g.selfHosted && g.modelId === mg.id);
    if (!items.length) continue;
    sections.push(
      `<a id="${mg.id}"></a>`,
      '',
      `## ${mg.title} (${items.length})`,
      '',
      renderGrid(items, lang),
      '',
    );
  }

  sections.push(
    `## ${c.stackSec}`,
    '',
    c.stackIntro,
    '',
    '| Game Layer | Recommended Models on BeatAPI | Link |',
    '| --- | --- | --- |',
    `| **3D / HTML5 Game Engine Code** | Claude Fable 5.2 · Claude Opus 5.5 (→5.6) · GPT-6 / 6.2 Astra · Gemini 4 Neon / Carbon | [Fable 5.2 API](${owned('/claude-fable-5-2-api', isZh)}) · [Astra 6.2 API](${owned('/gpt-6-2-astra-api', isZh)}) |`,
    `| **Textures, Sprites & Cover Art** | Nano Banana 2.1 · GPT Image 2.6 · Seedream 5.5 | [Nano Banana 2.1 API](${owned('/nano-banana-2-1-api', false)}) · [GPT Image 2.6 API](${owned('/gpt-image-2-6-api', false)}) |`,
    `| **Game BGM & Audio Tracks** | Suno v6 · Google Lyria 3.5 | [Suno API](${owned('/suno-api', false)}) · [Lyria API](${owned('/lyria-api', false)}) |`,
    `| **Trailers & Cutscenes** | Seedance 2.5 (→3.0) · MiniMax H3 · MAGI-2 | [Seedance 2.5 API](${owned('/seedance-2.5-api', isZh)}) · [MAGI-2 API](${owned('/magi-2-api', false)}) |`,
    '',
    `## ${c.moreSec}`,
    '',
    '- [Awesome 3D Prompts (360 Multi-Model Cases + Live 3D Lab)](https://github.com/BeatAPI/awesome-3d-prompts)',
    '- [Awesome Opus 5.6 Videos](https://github.com/BeatAPI/awesome-opus-5-6-videos)',
    '- [Awesome Gemini 4 Krypton Videos](https://github.com/BeatAPI/awesome-gemini-4-krypton-videos)',
    '- [Awesome Seedance 3.0 Prompts](https://github.com/BeatAPI/awesome-seedance-3-prompts)',
    '- [Awesome Nano Banana 3 Prompts](https://github.com/BeatAPI/awesome-nano-banana-3-prompts)',
    '- [Awesome Midjourney V9 Prompts](https://github.com/BeatAPI/awesome-midjourney-v9-prompts)',
    '',
    `## ${c.creditsSec}`,
    '',
    c.credits,
    '',
  );
  return sections.join('\n');
}

function buildPromptsIndex() {
  const lines = [
    `# All ${games.length} AI Games & Free Prompts`,
    '',
    `Browse visually in the **[BeatAPI Web Arcade](${ARCADE_URL})** (${totalPlayable} playable in browser) · Raw catalog: [\`data/games.json\`](../data/games.json)`,
    '',
    '| # | Game | Model | Genre | Play / Source | Heat | Free Prompt |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  games.forEach((g, i) => {
    const playUrl = g.selfHosted ? g.gameUrl : g.liveUrl;
    const links = [
      playUrl ? `[Play](${playUrl})` : '',
      g.tweetUrl ? `[X Post](${g.tweetUrl})` : '',
    ]
      .filter(Boolean)
      .join(' · ') || 'Showcase';
    lines.push(
      `| ${i + 1} | ${clip(g.title, 70).replaceAll('|', '\\|')} | ${g.modelLabel} | ${g.genre} | ${links} | ${g.likes ? `♥ ${fmtLikes(g.likes)}` : '—'} | [Prompt](./${g.slug}.md) |`,
    );
  });
  lines.push('');
  return lines.join('\n');
}

assert.ok(existsSync(new URL('assets/readme-hero.webp', root)), 'Missing assets/readme-hero.webp');
assert.equal(new Set(games.map((g) => g.slug)).size, games.length, 'Duplicate game slug');

const expectedPromptFiles = new Set(['README.md', ...games.map((g) => `${g.slug}.md`)]);
if (!check) {
  await mkdir(promptsDir, { recursive: true });
  const existing = await readdir(promptsDir);
  for (const name of existing) {
    if (!expectedPromptFiles.has(name)) {
      await rm(new URL(name, promptsDir), { force: true });
      changed.push(`prompts/${name} (removed)`);
    }
  }
} else {
  const existing = await readdir(promptsDir);
  for (const name of existing) {
    if (!expectedPromptFiles.has(name)) {
      changed.push(`prompts/${name} (extra)`);
    }
  }
}

for (const g of games) {
  await emit(`prompts/${g.slug}.md`, buildPromptMd(g));
}
await emit('prompts/README.md', buildPromptsIndex());
await emit('README.md', buildReadme('en'));
await emit('README.zh-CN.md', buildReadme('zh'));
await emit('README.ja.md', buildReadme('ja'));
await emit('README.ko.md', buildReadme('ko'));

if (check && changed.length) {
  throw new Error(`Generated files differ (${changed.length}): ${changed.slice(0, 10).join(', ')}`);
}
const readmeBytes = Buffer.byteLength(await readFile(new URL('README.md', root), 'utf8'));
console.log(
  JSON.stringify({
    repo: 'awesome-ai-games',
    total: games.length,
    playable: totalPlayable,
    selfHosted: selfHostedList.length,
    animated: totalAnim,
    readmeKB: Number((readmeBytes / 1024).toFixed(1)),
    changed: changed.length,
    check,
  }),
);
