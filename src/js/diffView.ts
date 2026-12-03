/**
 * 仓库差异视图
 * 基线 = 按当前文章生效配置从云端（Repo/Gist）实时拉取的最新内容；
 * 基线缓存在内存中，按"解析后目标"指纹失效，绝不落 localStorage。
 */

import { readFromGist, readFromRepo } from './githubClient.js';
import { applyTemplate, type EffectiveGithubConfig } from './githubConfig.js';
import { formatSaveLocation } from './saveLocation.js';
import { buildUnifiedDiff, countDiffChanges, escapeHtml, renderDiffLine } from './diff.js';

export type BaselineFetchResult =
  | { ok: true; content: string }
  | { ok: false; kind: 'not-found' | 'config' | 'error'; message: string };

type BaselineStatus = 'loading' | 'ready' | 'not-found' | 'config' | 'error';

interface DiffBaselineState {
  fingerprint: string;
  status: BaselineStatus;
  content: string | null;
  message: string;
  fetchedAt: Date | null;
}

// LCS 全量表格的规模守卫：任一侧行数或行列积超限则跳过逐行对比
const MAX_DIFF_LINES = 3000;
const MAX_DIFF_CELLS = 4_000_000;

const DEFAULT_REPO_PATH = 'reports/{{date}}.md';

let baseline: DiffBaselineState | null = null;
let rerender: (() => void) | null = null;

// 拉取完成后由 main.ts 注册的回调触发重渲染（fetch 回调绝不直接碰 DOM）
export function registerDiffViewRerender(fn: (() => void) | null): void {
  rerender = fn;
}

export function invalidateDiffBaseline(): void {
  baseline = null;
}

// 解析后的 repo 拉取参数（与 initGithubIntegration 的 handleLoad 保持同一推导）
function resolvedRepoParams(config: EffectiveGithubConfig): { path: string; branch: string } {
  return {
    path: applyTemplate(config.repoPath || DEFAULT_REPO_PATH),
    branch: (config.repoBranch || 'main').trim(),
  };
}

function resolvedGistFilename(config: EffectiveGithubConfig): string | undefined {
  return config.gistFilename ? applyTemplate(config.gistFilename) : undefined;
}

// 解析后目标的指纹：{{date}} 跨天、路径/分支/Gist 任何一项变化都会触发重拉
function computeFingerprint(config: EffectiveGithubConfig): string {
  if (config.mode === 'gist') {
    return `gist|${config.gistId.trim()}|${resolvedGistFilename(config) ?? ''}`;
  }
  if (config.mode === 'repo') {
    const { path, branch } = resolvedRepoParams(config);
    return `repo|${config.repoOwner.trim()}/${config.repoName.trim()}@${branch}/${path}`;
  }
  return 'local';
}

function describeTarget(config: EffectiveGithubConfig): string {
  if (config.mode === 'gist') {
    return formatSaveLocation({
      mode: 'gist',
      gistId: config.gistId,
      filename: resolvedGistFilename(config),
    });
  }
  const { path, branch } = resolvedRepoParams(config);
  return formatSaveLocation({
    mode: 'repo',
    owner: config.repoOwner,
    repo: config.repoName,
    branch,
    path,
  });
}

export async function fetchBaselineContent(
  config: EffectiveGithubConfig
): Promise<BaselineFetchResult> {
  if (config.mode === 'local') {
    return { ok: false, kind: 'config', message: '当前为 Local 模式，未配置云端存储' };
  }
  if (!config.token) {
    return { ok: false, kind: 'config', message: '请先在 GitHub 设置中填写 PAT' };
  }

  if (config.mode === 'gist') {
    if (!config.gistId.trim()) {
      return { ok: false, kind: 'config', message: '请先在 GitHub 设置中填写 Gist ID' };
    }
    const result = await readFromGist({
      token: config.token,
      gistId: config.gistId,
      filename: resolvedGistFilename(config),
    });
    if (!result.ok) {
      if (result.status === 404) {
        return { ok: false, kind: 'not-found', message: 'Gist 不存在或其中尚无该文件' };
      }
      return { ok: false, kind: 'error', message: result.error || '从 Gist 读取失败' };
    }
    if (typeof result.data !== 'string') {
      return { ok: false, kind: 'error', message: '从 Gist 读取失败：返回内容为空' };
    }
    return { ok: true, content: result.data };
  }

  if (!config.repoOwner.trim() || !config.repoName.trim()) {
    return { ok: false, kind: 'config', message: '请先在 GitHub 设置中填写 owner/repo' };
  }
  const { path, branch } = resolvedRepoParams(config);
  const result = await readFromRepo({
    token: config.token,
    owner: config.repoOwner.trim(),
    repo: config.repoName.trim(),
    branch,
    path,
  });
  if (!result.ok) {
    if (result.status === 404) {
      return {
        ok: false,
        kind: 'not-found',
        message: '仓库中尚无此文件（或无权限访问），保存到 GitHub 后即可对比差异',
      };
    }
    return { ok: false, kind: 'error', message: result.error || '从仓库读取失败' };
  }
  if (typeof result.data !== 'string') {
    return { ok: false, kind: 'error', message: '从仓库读取失败：返回内容为空' };
  }
  return { ok: true, content: result.data };
}

function formatClockTime(date: Date): string {
  return date.toLocaleTimeString('zh-CN', { hour12: false });
}

function renderHintHtml(
  message: string,
  options: { showRefresh?: boolean; isError?: boolean } = {}
): string {
  const refresh = options.showRefresh
    ? '<button type="button" class="diff-view-refresh-btn">刷新基线</button>'
    : '';
  const errorClass = options.isError ? ' error' : '';
  return (
    `<div class="diff-view">` +
    `<div class="diff-view-hint${errorClass}">${escapeHtml(message)}${refresh}</div>` +
    `</div>`
  );
}

function applyFetchResult(state: DiffBaselineState, result: BaselineFetchResult): void {
  if (result.ok) {
    state.status = 'ready';
    state.content = result.content;
    state.message = '';
    state.fetchedAt = new Date();
  } else {
    state.status = result.kind;
    state.content = null;
    state.message = result.message;
    state.fetchedAt = null;
  }
}

// 渲染 ready 态正文；返回统计 HTML（超限/一致时为空）
function renderReadyBody(
  markdown: string,
  baselineContent: string
): { statsHtml: string; bodyHtml: string } {
  const currentLineCount = markdown.split('\n').length;
  const baselineLineCount = baselineContent.split('\n').length;
  const overLimit =
    currentLineCount > MAX_DIFF_LINES ||
    baselineLineCount > MAX_DIFF_LINES ||
    currentLineCount * baselineLineCount > MAX_DIFF_CELLS;
  if (overLimit) {
    return {
      statsHtml: '',
      bodyHtml: renderHintHtml(
        `内容行数过多，已跳过逐行对比（当前 ${currentLineCount} 行 / 基线 ${baselineLineCount} 行）`
      ),
    };
  }

  const diffLines = buildUnifiedDiff(markdown, baselineContent, {
    oldLabel: '当前内容',
    newLabel: '云端基线',
  });
  const { added, removed } = countDiffChanges(diffLines);
  if (added === 0 && removed === 0) {
    return { statsHtml: '', bodyHtml: renderHintHtml('与云端基线一致') };
  }

  const statsHtml =
    `<span class="diff-view-stats">` +
    `<span class="diff-view-stats-add">+${added} 行</span>` +
    `<span class="diff-view-stats-remove">-${removed} 行</span>` +
    `</span>`;
  const bodyHtml = `<pre class="diff-view-content">${diffLines.map(renderDiffLine).join('\n')}</pre>`;
  return { statsHtml, bodyHtml };
}

function renderBaselineState(
  container: HTMLElement,
  markdown: string,
  state: DiffBaselineState,
  config: EffectiveGithubConfig
): void {
  if (state.status === 'loading') {
    container.innerHTML = renderHintHtml('正在从 GitHub 获取云端基线...');
    return;
  }
  if (state.status === 'not-found' || state.status === 'error' || state.status === 'config') {
    container.innerHTML = renderHintHtml(state.message, {
      showRefresh: state.status !== 'config',
      isError: state.status === 'error',
    });
    return;
  }

  const { statsHtml, bodyHtml } = renderReadyBody(markdown, state.content ?? '');
  const meta = `基线：${escapeHtml(describeTarget(config))} · 获取于 ${formatClockTime(state.fetchedAt ?? new Date())}`;
  const headerHtml =
    `<div class="diff-view-header">` +
    statsHtml +
    `<span class="diff-view-meta">${meta}</span>` +
    `<button type="button" class="diff-view-refresh-btn">刷新基线</button>` +
    `</div>`;
  container.innerHTML = `<div class="diff-view">${headerHtml}${bodyHtml}</div>`;
}

// 同步入口：按当前状态渲染；指纹不匹配时发起拉取，完成后经 rerender 回调回流
export function renderDiffView(
  markdown: string,
  container: HTMLElement,
  config: EffectiveGithubConfig
): void {
  if (config.mode === 'local') {
    container.innerHTML = renderHintHtml(
      '当前为 Local 模式，未配置云端存储。请在 GitHub 设置中选择 Gist 或 Repo 模式后再对比差异',
      { showRefresh: false }
    );
    return;
  }

  const fingerprint = computeFingerprint(config);
  if (!baseline || baseline.fingerprint !== fingerprint) {
    const state: DiffBaselineState = {
      fingerprint,
      status: 'loading',
      content: null,
      message: '',
      fetchedAt: null,
    };
    baseline = state;
    void fetchBaselineContent(config).then(result => {
      // 目标已切换/基线已失效：丢弃过期响应
      if (baseline !== state) return;
      applyFetchResult(state, result);
      rerender?.();
    });
  }

  const current = baseline;
  if (!current) return;
  renderBaselineState(container, markdown, current, config);
}
