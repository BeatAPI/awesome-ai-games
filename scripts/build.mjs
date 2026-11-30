import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const games = JSON.parse(await readFile(new URL('data/games.json', root), 'utf8'));
const promptsDir = new URL('prompts/', root);
const ARCADE_URL = 'https://beatapi.github.io/awesome-ai-games/';

const MODEL_API = {
  'claude-fable-5-2': { name: 'Claude Fable 5.2', url: 'https://beatapi.io/claude-fable-5-2-api' },
  'gpt-6-2-astra': { name: 'GPT-6.2 Astra', url: 'https://beatapi.io/gpt-6-2-astra-api' },
  'gemini-4': { name: 'Gemini 4 Neon / Carbon', url: 'https://beatapi.io/gemini-4-neon-api' },
  'claude-opus-5-5': { name: 'Claude Opus 5.5', url: 'https://beatapi.io/claude-opus-5-5-api' },
};

function esc(s = '') {
  return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}
function fmtLikes(n = 0) {
  if (!n) return '';
  return n >= 1000 ? `♥ ${(n / 1000).toFixed(1)}k` : `♥ ${n}`;
}

function renderGrid(items, lang) {
  const rows = [];
  for (let i = 0; i < items.length; i += 3) {
    const chunk = items.slice(i, i + 3);
    const tds = chunk.map((g) => {
      const title = lang === 'zh' ? (g.titleZh || g.title) : g.title;
      const summary = lang === 'zh' ? (g.summaryZh || g.summary) : g.summary;
      const clickUrl = g.playable ? g.gameUrl : `${ARCADE_URL}?prompt=${g.slug}`;
      const imgUrl = g.mediaUrl || g.localPreview;
      const promptBtn = lang === 'zh' ? '✨ 免费获取 Prompt' : (lang === 'ja' ? '✨ 無料プロンプト' : (lang === 'ko' ? '✨ 무료 프롬프트' : '✨ Free Prompt'));
      const playBadge = g.playable ? ` · <a href="${g.gameUrl}"><b>🎮 ${lang === 'zh' ? '点此开玩' : 'Play Now'}</b></a>` : '';
      const xLink = g.tweetUrl ? ` · <a href="${esc(g.tweetUrl)}">${lang === 'zh' ? '▶ X 原帖' : '▶ X Post'}</a>` : '';
      const likes = fmtLikes(g.likes);
      const meta = [g.author, likes, g.modelLabel].filter(Boolean).join(' · ');
      return `<td width="33%" valign="top">
<a href="${esc(clickUrl)}"><img src="${esc(imgUrl)}" width="100%" alt="${esc(title)}"></a><br>
<b><a href="${esc(clickUrl)}">${esc(title)}</a></b><br>
<sub>${esc(meta)}${xLink}</sub><br>
<sub>${esc(summary)}</sub><br>
<sub><a href="./prompts/${g.slug}.md"><b>${promptBtn}</b></a>${playBadge}</sub>
</td>`;
    });
    while (tds.length < 3) tds.push('<td width="33%" valign="top"></td>');
    rows.push(`<tr>\n${tds.join('\n')}\n</tr>`);
  }
  return `<table>\n${rows.join('\n')}\n</table>`;
}

function buildPromptMd(g) {
  const api = MODEL_API[g.modelId] || { name: 'BeatAPI Models', url: 'https://beatapi.io/model' };
  const imgUrl = g.mediaUrl || `../${g.localPreview.replace(/^\.\//, '')}`;
  const lines = [
    `# ${g.title}`,
    '',
    ...(g.titleZh && g.titleZh !== g.title ? [`> ${g.titleZh}`, ''] : []),
    `<img src="${imgUrl}" alt="${esc(g.title)}" width="760" />`,
    '',
    ...(g.playable ? [`**[🎮 Play Now in Browser (BeatAPI Arcade)](${g.gameUrl})** · **[📄 View Single-File Source](.${g.gameRelPath})**`, ''] : []),
    '## Metadata',
    '',
    `- **Model:** ${g.modelLabel}`,
    `- **Genre:** ${g.genre}`,
    `- **Tech Stack:** ${(g.stack || []).join(' · ')}`,
    ...(g.likes ? [`- **Community Heat:** ${fmtLikes(g.likes)}`] : []),
    `- **Creator Credit:** ${g.author}${g.tweetUrl ? ` · [Original Post on X](${g.tweetUrl})` : ''}`,
    '',
    '## Description',
    '',
    g.summary || g.title,
    '',
    '## Free Prompt / Build Instructions',
    '',
    '~~~~text',
    g.prompt || g.summary || g.title,
    '~~~~',
    '',
    `## Build Your Own Game with ${api.name} on BeatAPI`,
    '',
    `- **[Run ${api.name} via BeatAPI](${api.url}?utm_source=github&utm_medium=prompt_file&utm_campaign=awesome-ai-games)** — One API key for Claude Fable 5.2, Opus 5.5, GPT-6.2 Astra, Gemini 4, plus image & music APIs (Nano Banana, GPT Image 2.6, Suno v6).`,
    `- **[Open BeatAPI AI Games Arcade](${ARCADE_URL}?prompt=${g.slug})**`,
    '',
    '[← Back to Awesome AI Games](../README.md)',
    '',
  ];
  return lines.join('\n');
}

const langCopy = {
  en: {
    h1: 'Awesome AI Games',
    sub: 'Playable AI-generated browser games, 3D worlds, animated gameplay previews & one-shot prompts across **Claude Fable 5.2, Claude Opus 5.5→5.6, GPT-6.2 Astra & Gemini 4** — 100% self-hosted by [BeatAPI](https://beatapi.io).',
    arcadeCta: `🌐 Play & Browse All ${games.length} Games in the Live BeatAPI Web Arcade`,
    playSec: `🎮 Playable Right Now in Your Browser (${games.filter((x) => x.playable).length} Self-Hosted HTML5 Games)`,
    playNote: 'Click **Play Now** to launch immediately on BeatAPI Arcade (`beatapi.github.io`) — zero installs, zero external redirects, full single-file source + **100% free prompt** included.',
    lovedSec: '🔥 Most Loved Multi-Model AI Games (Animated Previews · Free Prompts)',
    lovedNote: 'Top viral browser games and interactive 3D worlds across **Claude Fable 5.2, GPT-6.2 Astra, Gemini 4 Neon/Carbon, and Claude Opus 5.5**, sorted by community heat. All media hosted on `media.beatapi.io` with original X post attribution and 100% free prompts.',
    byModelSec: `🤖 Full Catalog by Frontier Model (${games.length} Games)`,
    stackSec: '⚡ Build Your Own AI Game Stack with One BeatAPI Key',
    stackIntro: 'Pure coding models write Three.js / WebGL logic fast, and pairing them with image + audio APIs unlocks textures, sprites, covers, and BGM — all under one BeatAPI key:',
    moreSec: 'More BeatAPI Evergreen & Pre-Release Galleries',
    creditsSec: 'Credits & License',
    credits: 'All playable single-file arcade demos in `games/` and repository build scripts are MIT-licensed. All preview images/animations are hosted on `media.beatapi.io` with direct original X post attribution and zero third-party aggregator redirects. See [LICENSE.md](./LICENSE.md).',
  },
  zh: {
    h1: 'Awesome AI Games（中文版）',
    sub: '由 [BeatAPI](https://beatapi.io) 打造的**跨模型 AI 游戏总库与在线试玩中心**——覆盖 **Claude Fable 5.2、Claude Opus 5.5→5.6、GPT-6.2 Astra、Gemini 4 Neon/Carbon**，含 **12 款浏览器点开即玩的单文件 HTML5 游戏**、动态预览图与 **100% 免费提示词**（媒体统一托管在 `media.beatapi.io`，保留原 X 帖溯源、不跳第三方站）。',
    arcadeCta: `🌐 打开 BeatAPI 在线游戏试玩中心（${games.length} 款可检索 · 12 款直接开玩 · 免费复制 Prompt）`,
    playSec: `🎮 点开即玩：${games.filter((x) => x.playable).length} 款单文件 HTML5 浏览器游戏（BeatAPI 自托管）`,
    playNote: '点击 **点此开玩** 直接在 BeatAPI Arcade（`beatapi.github.io`）运行——无需安装、不跳外站、附完整单文件源码与**免费 Prompt**。',
    lovedSec: '🔥 全模型高赞 AI 游戏精选（含动态玩法预览 · 免费 Prompt）',
    lovedNote: '精选 **Claude Fable 5.2、GPT-6.2 Astra、Gemini 4 Neon/Carbon、Claude Opus 5.5** 的高赞浏览器游戏与 3D 交互世界；预览媒体托管在 `media.beatapi.io`，支持回看原 X 帖并免费获取 Prompt 用 BeatAPI 一键复现。',
    byModelSec: `🤖 按大模型分类浏览全部 ${games.length} 款游戏`,
    stackSec: '⚡ 用一个 BeatAPI Key 跑通「代码 + 美术 + 音乐」全链路造游戏',
    stackIntro: '不仅能调最强代码模型写 Three.js / WebGL 游戏逻辑，还能用同一个 Key 直接调图片与音乐 API 生成贴图、角色立绘与 BGM：',
    moreSec: '更多 BeatAPI 开源画廊矩阵',
    creditsSec: '版权与署名说明',
    credits: '`games/` 下的原创单文件可玩游戏与仓库脚本采用 MIT 协议；所有预览图均托管在 `media.beatapi.io` 并保留原 X 帖溯源，不含第三方网站跳转。详见 [LICENSE.md](./LICENSE.md)。',
  },
  ja: {
    h1: 'Awesome AI Games（日本語）',
    sub: '**Claude Fable 5.2・Claude Opus 5.5→5.6・GPT-6.2 Astra・Gemini 4** で作られたブラウザゲーム、3Dワールド、アニメーションプレビュー＆無料プロンプト集 — [BeatAPI](https://beatapi.io) ホスティング。',
    arcadeCta: `🌐 BeatAPI Web Arcade で全${games.length}作品を検索＆プレイ（12作品すぐ遊べる）`,
    playSec: `🎮 今すぐブラウザで遊べる単一HTML5ゲーム（${games.filter((x) => x.playable).length}作品）`,
    playNote: 'クリックするだけですぐに BeatAPI Arcade 上でプレイ可能。ソースコードと無料プロンプトも同梱。',
    lovedSec: '🔥 マルチモデル人気AIゲーム（アニメーションプレビュー付き）',
    lovedNote: 'Claude Fable 5.2 / GPT-6.2 Astra / Gemini 4 / Claude Opus 5.5 の人気作を厳選。メディアは `media.beatapi.io` にホスト。',
    byModelSec: `🤖 モデル別カタログ（全${games.length}作品）`,
    stackSec: '⚡ 1つの BeatAPI キーでAIゲーム開発（コード＋画像＋BGM）',
    stackIntro: 'Three.js / WebGL のゲームコード生成から、テクスチャ・BGM生成まで 1 つの API キーで完結：',
    moreSec: 'その他の BeatAPI オープンソースギャラリー',
    creditsSec: 'クレジット＆ライセンス',
    credits: '`games/` のプレイ可能ゲームとスクリプトは MIT ライセンス。すべてのプレビュー画像は `media.beatapi.io` にセルフホストされています。詳細は [LICENSE.md](./LICENSE.md)。',
  },
  ko: {
    h1: 'Awesome AI Games (한국어)',
    sub: '**Claude Fable 5.2 · Claude Opus 5.5→5.6 · GPT-6.2 Astra · Gemini 4** 로 제작된 플레이 가능한 브라우저 게임, 3D 월드, 애니메이션 프리뷰 및 무료 프롬프트 아카이브 — [BeatAPI](https://beatapi.io) 자체 호스팅.',
    arcadeCta: `🌐 BeatAPI 웹 아케이드에서 ${games.length}개 게임 바로 플레이 & 검색 (12종 즉시 플레이)`,
    playSec: `🎮 브라우저에서 바로 플레이 가능한 단일 HTML5 게임 (${games.filter((x) => x.playable).length}종)`,
    playNote: '설치 없이 BeatAPI Arcade에서 즉시 플레이하며 전체 소스 코드와 무료 프롬프트를 확인할 수 있습니다.',
    lovedSec: '🔥 멀티 모델 인기 AI 게임 (애니메이션 프리뷰)',
    lovedNote: 'Claude Fable 5.2, GPT-6.2 Astra, Gemini 4, Claude Opus 5.5 기반 인기 브라우저 게임과 3D 월드를 `media.beatapi.io` 자체 호스팅으로 제공합니다.',
    byModelSec: `🤖 모델별 전체 카탈로그 (${games.length}개)`,
    stackSec: '⚡ 하나의 BeatAPI 키로 게임 코드 + 아트 + BGM까지 한 번에',
    stackIntro: 'Three.js / WebGL 게임 로직부터 텍스처 이미지, 사운드트랙 생성까지 단일 API 키로 연결하세요:',
    moreSec: '더 많은 BeatAPI 오픈소스 갤러리',
    creditsSec: '크레딧 및 라이선스',
    credits: '`games/`의 플레이 가능 게임 및 빌드 스크립트는 MIT 라이선스입니다. 모든 프리뷰는 본 저장소에 자체 호스팅됩니다. [LICENSE.md](./LICENSE.md) 참고.',
  },
};

function buildReadme(lang) {
  const c = langCopy[lang];
  const playableList = games.filter((g) => g.playable);
  const communityList = games.filter((g) => !g.playable);
  const featured = [...communityList].sort((a, b) => (b.animated - a.animated) || (b.likes - a.likes)).slice(0, 12);

  const langBar = [
    lang === 'en' ? '**English**' : '[English](./README.md)',
    lang === 'zh' ? '**简体中文**' : '[简体中文](./README.zh-CN.md)',
    lang === 'ja' ? '**日本語**' : '[日本語](./README.ja.md)',
    lang === 'ko' ? '**한국어**' : '[한국어](./README.ko.md)',
  ].join(' · ');

  const modelGroups = [
    { id: 'claude-fable-5-2', title: 'Claude Fable 5.2 Games', api: 'https://beatapi.io/claude-fable-5-2-api' },
    { id: 'gpt-6-2-astra', title: 'GPT-6.2 Astra Games', api: 'https://beatapi.io/gpt-6-2-astra-api' },
    { id: 'gemini-4', title: 'Gemini 4 Neon / Carbon Games', api: 'https://beatapi.io/gemini-4-neon-api' },
    { id: 'claude-opus-5-5', title: 'Claude Opus 5.5 → 5.6 Games', api: 'https://beatapi.io/claude-opus-5-5-api' },
  ];

  const sections = [
    '<!-- Generated by scripts/build.mjs. Edit data/games.json and run `node scripts/build.mjs`. -->',
    '',
    `<p align="center"><a href="${ARCADE_URL}"><img src="https://media.beatapi.io/showcase/awesome-ai-games/readme-hero.webp" alt="Awesome AI Games by BeatAPI" width="100%" /></a></p>`,
    '',
    `<div align="center">`,
    '',
    `# ${c.h1}`,
    '',
    langBar,
    '',
    `[![Playable Games](https://img.shields.io/badge/playable_in_browser-${playableList.length}-10b981?style=flat-square)](#) [![Total Games](https://img.shields.io/badge/curated_games-${games.length}-6366f1?style=flat-square)](#) [![Models](https://img.shields.io/badge/models-Fable_5.2_%7C_Astra_6.2_%7C_Gemini_4_%7C_Opus_5.6-06b6d4?style=flat-square)](#)`,
    '',
    `**[${c.arcadeCta}](${ARCADE_URL})**`,
    '',
    `</div>`,
    '',
    c.sub,
    '',
    `**[Claude Fable 5.2 API](https://beatapi.io/claude-fable-5-2-api?utm_source=github&utm_medium=readme&utm_campaign=awesome-ai-games)** · **[GPT-6.2 Astra API](https://beatapi.io/gpt-6-2-astra-api?utm_source=github&utm_medium=readme&utm_campaign=awesome-ai-games)** · **[Gemini 4 Neon API](https://beatapi.io/gemini-4-neon-api?utm_source=github&utm_medium=readme&utm_campaign=awesome-ai-games)** · **[Claude Opus 5.5 API](https://beatapi.io/claude-opus-5-5-api?utm_source=github&utm_medium=readme&utm_campaign=awesome-ai-games)** · **[Submit a Game](https://github.com/BeatAPI/awesome-ai-games/issues/new?template=game.yml)**`,
    '',
    `## ${c.playSec}`,
    '',
    c.playNote,
    '',
    renderGrid(playableList, lang),
    '',
    `## ${c.lovedSec}`,
    '',
    c.lovedNote,
    '',
    renderGrid(featured, lang),
    '',
    `## ${c.byModelSec}`,
    '',
  ];

  for (const mg of modelGroups) {
    const items = communityList.filter((g) => g.modelId === mg.id);
    if (!items.length) continue;
    sections.push(
      `### ${mg.title} (${items.length}) — [Run via BeatAPI](${mg.api}?utm_source=github&utm_medium=readme&utm_campaign=awesome-ai-games)`,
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
    '| **3D / HTML5 Game Engine Code** | Claude Fable 5.2 · Claude Opus 5.5 (→5.6) · GPT-6.2 Astra · Gemini 4 Neon / Carbon | [Fable 5.2 API](https://beatapi.io/claude-fable-5-2-api) · [Astra 6.2 API](https://beatapi.io/gpt-6-2-astra-api) |',
    '| **Textures, Sprites & Cover Art** | Nano Banana 2.1 · GPT Image 2.6 · Seedream 5.5 | [Nano Banana 2.1 API](https://beatapi.io/nano-banana-2-1-api) · [GPT Image 2.6 API](https://beatapi.io/gpt-image-2-6-api) |',
    '| **Game BGM & Audio Tracks** | Suno v6 · Google Lyria 3.5 | [Suno API](https://beatapi.io/suno-api) · [Lyria API](https://beatapi.io/lyria-api) |',
    '| **Trailers & Cutscenes** | Seedance 2.5 (→3.0) · MiniMax H3 · MAGI-2 | [Seedance 2.5 API](https://beatapi.io/seedance-2.5-api) · [MAGI-2 API](https://beatapi.io/magi-2-api) |',
    '',
    `## ${c.moreSec}`,
    '',
    '- [Awesome 3D Prompts (350+ Multi-Model Cases)](https://github.com/BeatAPI/awesome-3d-prompts)',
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
    `# All ${games.length} AI Games & Prompts`,
    '',
    `Browse visually in the **[BeatAPI Web Arcade](${ARCADE_URL})** · Raw catalog: [\`data/games.json\`](../data/games.json)`,
    '',
    '| # | Game | Model | Genre | Playable | Heat | Prompt |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  games.forEach((g, i) => {
    const play = g.playable ? `[🎮 Play](${g.gameUrl})` : 'Showcase';
    lines.push(`| ${i + 1} | ${g.title.replaceAll('|', '\\|')} | ${g.modelLabel} | ${g.genre} | ${play} | ${fmtLikes(g.likes) || '—'} | [Prompt](./${g.slug}.md) |`);
  });
  lines.push('');
  return lines.join('\n');
}

await rm(promptsDir, { recursive: true, force: true });
await mkdir(promptsDir, { recursive: true });
for (const g of games) {
  await writeFile(new URL(`${g.slug}.md`, promptsDir), buildPromptMd(g), 'utf8');
}
await writeFile(new URL('README.md', promptsDir), buildPromptsIndex(), 'utf8');
await writeFile(new URL('README.md', root), buildReadme('en'), 'utf8');
await writeFile(new URL('README.zh-CN.md', root), buildReadme('zh'), 'utf8');
await writeFile(new URL('README.ja.md', root), buildReadme('ja'), 'utf8');
await writeFile(new URL('README.ko.md', root), buildReadme('ko'), 'utf8');
console.log(`Built awesome-ai-games: ${games.length} games (${games.filter((x) => x.playable).length} playable + ${games.filter((x) => !x.playable).length} multi-model showcases) -> 4-language READMEs + prompts/`);
