/**
 * 共享行级 diff 工具
 * 历史版本弹窗与仓库差异视图共用；LCS 全量表格，调用方需自行控制行数规模。
 */

export type DiffLineType = 'context' | 'add' | 'remove' | 'header' | 'hunk';

export interface DiffLine {
  type: DiffLineType;
  content: string;
}

export interface DiffLabels {
  oldLabel: string;
  newLabel: string;
}

const DEFAULT_DIFF_LABELS: DiffLabels = {
  oldLabel: '当前内容',
  newLabel: '选中版本',
};

// 对比 current（旧侧/-）与 target（新侧/+），labels 控制表头文案
export function buildUnifiedDiff(
  current: string,
  target: string,
  labels?: Partial<DiffLabels>
): DiffLine[] {
  const resolvedLabels = { ...DEFAULT_DIFF_LABELS, ...labels };
  const currentLines = current.split('\n');
  const targetLines = target.split('\n');
  const dp = buildLcsTable(currentLines, targetLines);
  const diffBody: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < currentLines.length && j < targetLines.length) {
    if (currentLines[i] === targetLines[j]) {
      diffBody.push({ type: 'context', content: currentLines[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      diffBody.push({ type: 'remove', content: currentLines[i] });
      i += 1;
    } else {
      diffBody.push({ type: 'add', content: targetLines[j] });
      j += 1;
    }
  }
  while (i < currentLines.length) {
    diffBody.push({ type: 'remove', content: currentLines[i] });
    i += 1;
  }
  while (j < targetLines.length) {
    diffBody.push({ type: 'add', content: targetLines[j] });
    j += 1;
  }

  const headerLines: DiffLine[] = [
    { type: 'header', content: `--- ${resolvedLabels.oldLabel}` },
    { type: 'header', content: `+++ ${resolvedLabels.newLabel}` },
  ];

  const removedCount = diffBody.filter(line => line.type !== 'add').length;
  const addedCount = diffBody.filter(line => line.type !== 'remove').length;
  const hunkLine: DiffLine = {
    type: 'hunk',
    content: `@@ -1,${Math.max(removedCount, 0)} +1,${Math.max(addedCount, 0)} @@`,
  };

  return [...headerLines, hunkLine, ...diffBody];
}

export function buildLcsTable(a: string[], b: string[]): number[][] {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }
  return dp;
}

export function renderDiffLine(line: DiffLine): string {
  const prefix =
    line.type === 'add'
      ? '+'
      : line.type === 'remove'
        ? '-'
        : line.type === 'header' || line.type === 'hunk'
          ? ''
          : ' ';
  const className =
    line.type === 'add'
      ? 'diff-add'
      : line.type === 'remove'
        ? 'diff-remove'
        : line.type === 'header'
          ? 'diff-header'
          : line.type === 'hunk'
            ? 'diff-hunk'
            : 'diff-context';
  return `<span class="${className}">${escapeHtml(prefix + line.content)}</span>`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 统计 diff 实际增删行数（不含表头/hunk 行）
export function countDiffChanges(lines: DiffLine[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  lines.forEach(line => {
    if (line.type === 'add') {
      added += 1;
    } else if (line.type === 'remove') {
      removed += 1;
    }
  });
  return { added, removed };
}
