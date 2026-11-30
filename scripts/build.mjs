import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const games = JSON.parse(await readFile(new URL('data/games.json', root), 'utf8'));
const promptsDir = new URL('prompts/', root);
const ARCADE_URL = 'https://beatapi.github.io/awesome-ai-games/';

const MODEL_API = {
  'claude-fable-5-2': { name: 'Claude Fable 5.2', url: 'https://beatapi.io/claude-fable-5-2-api' },
  'gpt-6-2-astra': { name: 'GPT-6 / 6.2 Astra', url: 'https://beatapi.io/gpt-6-2-astra-api' },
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
function clip(s = '', max = 140) {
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

function renderGrid(items, lang) {
  const rows = [];
  for (let i = 0; i < items.length; i += 3) {
    const chunk = items.slice(i, i + 3);
    const tds = chunk.map((g) => {
      const title = clip(lang === 'zh' ? (g.titleZh || g.title) : g.title, 78);
      const summary = clip(lang === 'zh' ? (g.summaryZh || g.summary) : g.summary, 130);
      const clickUrl = primaryClickUrl(g);
      const imgUrl = g.mediaUrl || g.localPreview;
      const promptBtn = lang === 'zh' ? '✨ 免费 Prompt' : (lang === 'ja' ? '✨ 無料プロンプト' : (lang === 'ko' ? '✨ 무료 프롬프트' : '✨ Free Prompt'));
      const playLabel = lang === 'zh' ? '🎮 开玩' : '🎮 Play';
      const playBadge = g.playable && (g.liveUrl || g.gameUrl)
        ? ` · <a href="${esc(g.selfHosted ? g.gameUrl : g.liveUrl)}"><b>${playLabel}</b></a>`
        : '';
      const xLink = g.tweetUrl ? ` · <a href="${esc(g.tweetUrl)}">${lang === 'zh' ? '▶ 原帖' : '▶ X Post'}</a>` : '';
      const likes = fmtLikes(g.likes);
      const meta = [g.author, likes, g.modelLabel].filter(Boolean).join(' · ');
      return `<td width="33%" valign="top">
<a href="${esc(clickUrl)}"><img src="${esc(imgUrl)}" width="100%" alt="${esc(title)}"></a><br>
<b><a href="${esc(clickUrl)}">${esc(title)}</a></b><br>
<sub>${esc(meta)}${xLink}</sub><br>
<sub>${esc(summary)}</sub><br>
<sub><a href="${ARCADE_URL}?prompt=${esc(g.slug)}"><b>${promptBtn}</b></a>${playBadge} · <a href="./prompts/${esc(g.slug)}.md">MD</a></sub>
</td>`;
    });
    while (tds.length < 3) tds.push('<td width="33%" valign="top"></td>');
    rows.push(`<tr>\n${tds.join('\n')}\n</tr>`);
  }
  return `<table>\n${rows.join('\n')}\n</table>`;
}

function buildPromptMd(g) {
  const api = MODEL_API[g.modelId] || { name: 'BeatAPI Models', url: 'https://beatapi.io/model' };
  const imgUrl = g.mediaUrl || g.localPreview;
  const playUrl = g.selfHosted ? g.gameUrl : g.liveUrl;
  const lines = [
    `# ${g.title}`,
    '',
    ...(g.titleZh && g.titleZh !== g.title ? [`> ${g.titleZh}`, ''] : []),
    `<img src="${imgUrl}" alt="${esc(g.title)}" width="760" />`,
    '',
    [
      playUrl ? `**[🎮 Play Now in Browser](${playUrl})**` : '',
      g.selfHosted && g.gameRelPath ? `**[📄 View Single-File Source](.${g.gameRelPath})**` : '',
      g.tweetUrl ? `**[▶ Original Post on X](${g.tweetUrl})**` : '',
      g.videoUrl ? `**[🎬 Watch WebM Video](${g.videoUrl})**` : '',
    ].filter(Boolean).join(' · '),
    '',
    '## Metadata',
    '',
    `- **Model:** ${g.modelLabel}`,
    `- **Genre:** ${g.genre}`,
    `- **Tech Stack:** ${(g.stack || []).join(' · ')}`,
    ...(g.likes ? [`- **Community Heat:** ${fmtLikes(g.likes)}`] : []),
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
    `- **[Run ${api.name} via BeatAPI](${api.url}?utm_source=github&utm_medium=prompt_file&utm_campaign=awesome-ai-games)** — One API key for Claude Fable 5.2, Opus 5.5→5.6, GPT-6 / 6.2 Astra, Gemini 4, plus image & music APIs (Nano Banana, GPT Image 2.6, Suno v6).`,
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
const mostLoved = games.filter((g) => !g.selfHosted && g.playable).sort((a, b) => (b.likes || 0) - (a.likes || 0)).slice(0, 18);

const langCopy = {
  en: {
    h1: 'Awesome AI Games',
    sub: `The largest multi-model index of **playable AI-generated browser games, 3D worlds, animated GIF previews & 100% free prompts** across **Claude Fable 5.2, GPT-6 / 6.2 Astra, Gemini 4 Neon/Carbon & Claude Opus 5.5→5.6** — media hosted on \`media.beatapi.io\` by [BeatAPI](https://beatapi.io).`,
    arcadeCta: `🌐 Search & Play All ${games.length} AI Games in the Live BeatAPI Web Arcade (${totalPlayable} Playable Now)`,
    lovedSec: `⭐ Most Loved Playable AI Games (Top ${mostLoved.length} Viral Hits · Animated GIFs)`,
    lovedNote: 'Click any card to play the creator’s live browser build directly, jump to the original X post, or click **✨ Free Prompt** to copy the prompt and build your own with BeatAPI (100% free — no paywall).',
    selfSec: `⚡ BeatAPI Instant Arcade (${selfHostedList.length} Self-Hosted Single-File HTML5 Games)`,
    selfNote: 'Zero external redirects — click to play immediately inside `beatapi.github.io`, with full single-file source code + free prompt.',
    byModelSec: `🤖 Full Multi-Model Catalog (${games.length} Games)`,
    stackSec: '⚡ Build Your Own AI Game Stack with One BeatAPI Key',
    stackIntro: 'Use one BeatAPI key to combine frontier coding models (Fable 5.2 / Astra 6.2 / Gemini 4 / Opus 5.5) with image, music, and trailer APIs:',
    moreSec: 'More BeatAPI Evergreen & Pre-Release Galleries',
    creditsSec: 'Credits & License',
    credits: 'Original creator games remain the property of their creators and link directly to their live builds and original X posts. BeatAPI’s 12 single-file arcade demos in `games/` and repo scripts are MIT-licensed. All preview GIFs/WebPs are mirrored on `media.beatapi.io`. See [LICENSE.md](./LICENSE.md).',
  },
  zh: {
    h1: 'Awesome AI Games（跨全模型 AI 游戏总库）',
    sub: `由 [BeatAPI](https://beatapi.io) 打造的**全网最全跨模型 AI 游戏导航与在线试玩中心**——收录 **${games.length} 款**覆盖 **Claude Fable 5.2、GPT-6 / 6.2 Astra、Gemini 4 Neon/Carbon、Claude Opus 5.5→5.6** 的 AI 游戏（其中 **${totalPlayable} 款可直接点开在浏览器里玩**、**${totalAnim} 张自动循环动图**统一托管在 \`media.beatapi.io\`，全部 Prompt **100% 免费**）。`,
    arcadeCta: `🌐 打开 BeatAPI 在线游戏试玩中心（检索全部 ${games.length} 款 · ${totalPlayable} 款直接开玩 · 免费复制 Prompt）`,
    lovedSec: `⭐ 全网高赞爆款 AI 游戏（Top ${mostLoved.length} · 动态 GIF 预览 · 点开即玩）`,
    lovedNote: '点击卡片直接进入作者公开在线试玩页面或原 X 帖；点击 **✨ 免费 Prompt** 一键复制复现提示词并用 BeatAPI 低价跑同款模型（别人卖 $9，我们全部免费开放）。',
    selfSec: `⚡ BeatAPI 自托管零跳转街机区（${selfHostedList.length} 款单文件 HTML5 直接开玩）`,
    selfNote: '直接托管在 `beatapi.github.io`，零跳转、附完整单文件源码与 Prompt。',
    byModelSec: `🤖 按大模型分类浏览全部 ${games.length} 款游戏`,
    stackSec: '⚡ 用一个 BeatAPI Key 跑通「代码 + 美术 + 音乐 + 预告片」全链路造游戏',
    stackIntro: '一个 Key 同时调最强游戏编程模型与图片/音乐/视频 API：',
    moreSec: '更多 BeatAPI 开源画廊矩阵',
    creditsSec: '版权与署名说明',
    credits: '社区作品版权归原作者所有，直接链接至原作者公开试玩地址与 X 原帖；`games/` 下 12 款 BeatAPI 原创单文件游戏及仓库脚本采用 MIT 协议；所有预览动图与截图统一镜像在 `media.beatapi.io`。详见 [LICENSE.md](./LICENSE.md)。',
  },
  ja: {
    h1: 'Awesome AI Games（日本語）',
    sub: `**Claude Fable 5.2・GPT-6 / 6.2 Astra・Gemini 4・Claude Opus 5.5→5.6** で作られた **${games.length}作品（うち${totalPlayable}作品はブラウザで即プレイ可能）** のマルチモデル AI ゲーム総覧＆無料プロンプト集 — [BeatAPI](https://beatapi.io) 運営。`,
    arcadeCta: `🌐 BeatAPI Web Arcade で全${games.length}作品を検索＆プレイ（${totalPlayable}作品プレイ可能）`,
    lovedSec: `⭐ 人気 AI ゲーム Top ${mostLoved.length}（GIFプレビュー・クリックで即プレイ）`,
    lovedNote: 'カードをクリックすると作者の公開ゲームやX元投稿へ移動。**✨ 無料プロンプト** から誰でも無料でプロンプトをコピーし BeatAPI で再現できます。',
    selfSec: `⚡ BeatAPI セルフホスト・アーケード（${selfHostedList.length}作品）`,
    selfNote: '外部遷移なしで `beatapi.github.io` 上ですぐ遊べる単一 HTML5 ゲーム集。',
    byModelSec: `🤖 モデル別カタログ（全${games.length}作品）`,
    stackSec: '⚡ 1つの BeatAPI キーでAIゲーム開発（コード＋画像＋BGM）',
    stackIntro: 'Three.js / WebGL コード生成からテクスチャ・BGM生成まで 1 つの API キーで完結：',
    moreSec: 'その他の BeatAPI オープンソースギャラリー',
    creditsSec: 'クレジット＆ライセンス',
    credits: 'コミュニティ作品の権利は各作者に帰属し、公開URLおよびX元投稿へ直接リンクしています。`games/` 内の12作品とスクリプトは MIT ライセンス。',
  },
  ko: {
    h1: 'Awesome AI Games (한국어)',
    sub: `**Claude Fable 5.2 · GPT-6 / 6.2 Astra · Gemini 4 · Claude Opus 5.5→5.6** 기반 **${games.length}개 AI 게임 (${totalPlayable}개 브라우저 즉시 플레이)** 과 **100% 무료 프롬프트** 아카이브 — [BeatAPI](https://beatapi.io).`,
    arcadeCta: `🌐 BeatAPI 웹 아케이드에서 ${games.length}개 게임 검색 & 즉시 플레이`,
    lovedSec: `⭐ 최고 인기 AI 게임 Top ${mostLoved.length} (GIF 프리뷰 · 클릭 즉시 플레이)`,
    lovedNote: '카드를 클릭해 제작자의 라이브 게임이나 X 원문으로 바로 이동하고, **✨ 무료 프롬프트** 버튼으로 프롬프트를 복사해 BeatAPI에서 직접 만들어 보세요.',
    selfSec: `⚡ BeatAPI 자체 호스팅 아케이드 (${selfHostedList.length}종 단일 HTML5)`,
    selfNote: '`beatapi.github.io` 에서 외부 이동 없이 바로 실행되는 단일 파일 HTML5 게임입니다.',
    byModelSec: `🤖 모델별 전체 카탈로그 (${games.length}개)`,
    stackSec: '⚡ 하나의 BeatAPI 키로 게임 코드 + 아트 + BGM까지 한 번에',
    stackIntro: 'Three.js / WebGL 게임 코드부터 이미지 텍스처, 사운드트랙까지 하나의 API 키로 연결하세요:',
    moreSec: '더 많은 BeatAPI 오픈소스 갤러리',
    creditsSec: '크레딧 및 라이선스',
    credits: '커뮤니티 게임의 저작권은 원작자에게 있으며 라이브 URL과 X 원문에 직접 연결됩니다. `games/`의 12개 데모와 스크립트는 MIT 라이선스입니다.',
  },
};

function buildReadme(lang) {
  const c = langCopy[lang];
  const langBar = [
    lang === 'en' ? '**English**' : '[English](./README.md)',
    lang === 'zh' ? '**简体中文**' : '[简体中文](./README.zh-CN.md)',
    lang === 'ja' ? '**日本語**' : '[日本語](./README.ja.md)',
    lang === 'ko' ? '**한국어**' : '[한국어](./README.ko.md)',
  ].join(' · ');

  const modelGroups = [
    { id: 'claude-fable-5-2', title: 'Claude Fable 5.2 Playable Games', api: 'https://beatapi.io/claude-fable-5-2-api' },
    { id: 'gpt-6-2-astra', title: 'GPT-6 / 6.2 Astra 3D & Browser Games', api: 'https://beatapi.io/gpt-6-2-astra-api' },
    { id: 'gemini-4', title: 'Gemini 4 Neon / Carbon / Argon Games', api: 'https://beatapi.io/gemini-4-neon-api' },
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
    `[![Playable](https://img.shields.io/badge/playable_in_browser-${totalPlayable}-10b981?style=flat-square)](#) [![Total Games](https://img.shields.io/badge/total_ai_games-${games.length}-6366f1?style=flat-square)](#) [![Animated GIFs](https://img.shields.io/badge/animated_previews-${totalAnim}-f43f5e?style=flat-square)](#) [![Free Prompts](https://img.shields.io/badge/prompts-100%25_free-06b6d4?style=flat-square)](#)`,
    '',
    `**[${c.arcadeCta}](${ARCADE_URL})**`,
    '',
    `</div>`,
    '',
    c.sub,
    '',
    `**[Claude Fable 5.2 API](https://beatapi.io/claude-fable-5-2-api?utm_source=github&utm_medium=readme&utm_campaign=awesome-ai-games)** · **[GPT-6.2 Astra API](https://beatapi.io/gpt-6-2-astra-api?utm_source=github&utm_medium=readme&utm_campaign=awesome-ai-games)** · **[Gemini 4 Neon API](https://beatapi.io/gemini-4-neon-api?utm_source=github&utm_medium=readme&utm_campaign=awesome-ai-games)** · **[Claude Opus 5.5 API](https://beatapi.io/claude-opus-5-5-api?utm_source=github&utm_medium=readme&utm_campaign=awesome-ai-games)** · **[Submit a Game](https://github.com/BeatAPI/awesome-ai-games/issues/new?template=game.yml)**`,
    '',
    `## ${c.lovedSec}`,
    '',
    c.lovedNote,
    '',
    renderGrid(mostLoved, lang),
    '',
    `## ${c.selfSec}`,
    '',
    c.selfNote,
    '',
    renderGrid(selfHostedList, lang),
    '',
    `## ${c.byModelSec}`,
    '',
  ];

  for (const mg of modelGroups) {
    const items = games.filter((g) => !g.selfHosted && g.modelId === mg.id);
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
    '| **3D / HTML5 Game Engine Code** | Claude Fable 5.2 · Claude Opus 5.5 (→5.6) · GPT-6 / 6.2 Astra · Gemini 4 Neon / Carbon | [Fable 5.2 API](https://beatapi.io/claude-fable-5-2-api) · [Astra 6.2 API](https://beatapi.io/gpt-6-2-astra-api) |',
    '| **Textures, Sprites & Cover Art** | Nano Banana 2.1 · GPT Image 2.6 · Seedream 5.5 | [Nano Banana 2.1 API](https://beatapi.io/nano-banana-2-1-api) · [GPT Image 2.6 API](https://beatapi.io/gpt-image-2-6-api) |',
    '| **Game BGM & Audio Tracks** | Suno v6 · Google Lyria 3.5 | [Suno API](https://beatapi.io/suno-api) · [Lyria API](https://beatapi.io/lyria-api) |',
    '| **Trailers & Cutscenes** | Seedance 2.5 (→3.0) · MiniMax H3 · MAGI-2 | [Seedance 2.5 API](https://beatapi.io/seedance-2.5-api) · [MAGI-2 API](https://beatapi.io/magi-2-api) |',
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
      playUrl ? `[🎮 Play](${playUrl})` : '',
      g.tweetUrl ? `[𝕏 Post](${g.tweetUrl})` : '',
    ].filter(Boolean).join(' · ') || 'Showcase';
    lines.push(`| ${i + 1} | ${clip(g.title, 70).replaceAll('|', '\\|')} | ${g.modelLabel} | ${g.genre} | ${links} | ${fmtLikes(g.likes) || '—'} | [✨ Prompt](./${g.slug}.md) |`);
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
const readmeBytes = Buffer.byteLength(await readFile(new URL('README.md', root), 'utf8'));
console.log(`Built awesome-ai-games: ${games.length} total (${totalPlayable} playable, ${selfHostedList.length} self-hosted, ${totalAnim} animated GIF/WebP) | README.md = ${(readmeBytes / 1024).toFixed(1)} KB`);
