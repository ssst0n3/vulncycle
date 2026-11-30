/**
 * 多文章文档管理模块
 * 管理文章元数据（索引、标题、时间）、当前活动文章 id，
 * 正文与历史版本由 storageManager 按文章 id 隔离存储。
 */

import { logger } from './logger.js';
import { normalizeGithubTarget, type GithubTarget } from './githubConfig.js';
import {
  storageManager,
  articleKeyFor,
  LEGACY_CONTENT_KEY,
  LEGACY_HISTORY_KEY,
} from './storage.js';

// 存储键名
const ARTICLES_INDEX_KEY = 'vulncycleinsight_articles';
const ACTIVE_ARTICLE_KEY = 'vulncycleinsight_active_article';
const MIGRATED_KEY = 'vulncycleinsight_migrated_v1';

// 报告类型
// analysis: 漏洞分析报告（生命周期视角）；hunting: 漏洞挖掘报告（发现过程视角）
// brief: 漏洞简易上报（基本信息/漏洞介绍/漏洞复现）
export type ArticleType = 'analysis' | 'hunting' | 'brief';

export interface ArticleMeta {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  /** 报告类型（缺省视为 analysis，兼容旧数据） */
  type?: ArticleType;
  /** 手动重命名后锁定标题，不再随正文自动更新 */
  titleLocked?: boolean;
  /** 该报告的云端保存目标（按报告独立存储；未配置则无此字段，生效时取干净默认） */
  github?: GithubTarget;
}

export class DocumentStore {
  /**
   * 获取全部文章元数据（按创建时间升序）
   */
  listArticles(): ArticleMeta[] {
    return this.readIndex();
  }

  /**
   * 获取指定文章元数据
   */
  getArticleById(id: string): ArticleMeta | null {
    return this.readIndex().find(meta => meta.id === id) ?? null;
  }

  /**
   * 获取当前活动文章 id（无则返回 null）
   * 优先读会话存储：每个标签页独立记录自己的文章，刷新后仍显示本页的文章；
   * 会话值缺失或失效时回退 localStorage（新标签页的默认文章），并同步进会话存储
   */
  getActiveArticleId(): string | null {
    try {
      const index = this.readIndex();
      const session = this.readSessionActive();
      if (session && index.some(meta => meta.id === session)) {
        return session;
      }
      const stored = localStorage.getItem(ACTIVE_ARTICLE_KEY);
      if (stored && index.some(meta => meta.id === stored)) {
        // 回退值同步进会话存储，本标签页刷新后仍回到该文章
        this.writeSessionActive(stored);
        return stored;
      }
    } catch (error) {
      logger.error('读取活动文章失败:', error);
    }
    return null;
  }

  /**
   * 设置当前活动文章 id
   * 同时写会话存储（本标签页刷新后保持）与 localStorage（新标签页的默认文章）；
   * 两处写入互不阻塞，一处存储不可用不影响另一处
   */
  setActiveArticleId(id: string): void {
    this.writeSessionActive(id);
    try {
      localStorage.setItem(ACTIVE_ARTICLE_KEY, id);
    } catch (error) {
      logger.error('保存活动文章失败:', error);
    }
  }

  /** 读会话存储中的活动文章 id；会话存储不可用（被禁用/受限）时返回 null */
  private readSessionActive(): string | null {
    try {
      return sessionStorage.getItem(ACTIVE_ARTICLE_KEY);
    } catch {
      return null;
    }
  }

  /** 写会话存储中的活动文章 id；会话存储不可用时忽略，全局默认仍写 localStorage */
  private writeSessionActive(id: string): void {
    try {
      sessionStorage.setItem(ACTIVE_ARTICLE_KEY, id);
    } catch {
      // 忽略会话存储写入失败（如浏览器策略禁用）
    }
  }

  /**
   * 获取指定文章类型（缺省 analysis）
   */
  getArticleType(id: string): ArticleType {
    const type = this.getArticleById(id)?.type;
    return type === 'hunting' || type === 'brief' ? type : 'analysis';
  }

  /**
   * 新建文章：写入索引、保存正文、设为活动文章
   */
  createArticle(content: string, type: ArticleType = 'analysis'): ArticleMeta {
    const now = new Date().toISOString();
    const id = `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    const title = this.extractTitleFromContent(content) ?? this.nextUntitledName();
    const meta: ArticleMeta = { id, title, createdAt: now, updatedAt: now, type };

    const list = this.readIndex();
    list.push(meta);
    this.writeIndex(list);

    storageManager.setActiveArticleId(id);
    storageManager.manualSave(content);
    this.setActiveArticleId(id);
    return meta;
  }

  /**
   * 更新文章元数据（保存时间、自动提取标题）
   * 标题自动跟随正文中第一个 # 标题；手动重命名后不再自动更新
   */
  touchArticle(id: string, content: string): void {
    const list = this.readIndex();
    const meta = list.find(item => item.id === id);
    if (!meta) return;
    meta.updatedAt = new Date().toISOString();
    if (!meta.titleLocked) {
      const extracted = this.extractTitleFromContent(content);
      if (extracted) {
        meta.title = extracted;
      }
    }
    this.writeIndex(list);
  }

  /**
   * 手动重命名文章（锁定标题）
   */
  renameArticle(id: string, title: string): void {
    const trimmed = title.trim();
    if (!trimmed) return;
    const list = this.readIndex();
    const meta = list.find(item => item.id === id);
    if (!meta) return;
    meta.title = trimmed;
    meta.titleLocked = true;
    this.writeIndex(list);
  }

  /**
   * 获取指定报告的云端保存目标（无则返回 null）
   * 读取时规范化：兼容旧字段名（filename/owner/repo/branch/path）并补齐缺省
   */
  getArticleGithub(id: string): GithubTarget | null {
    const raw = this.getArticleById(id)?.github;
    return raw ? normalizeGithubTarget(raw) : null;
  }

  /**
   * 设置/更新指定报告的云端保存目标（传 null 清除）
   */
  setArticleGithub(id: string, github: GithubTarget | null): void {
    const list = this.readIndex();
    const meta = list.find(item => item.id === id);
    if (!meta) return;
    if (github) {
      meta.github = github;
    } else {
      delete meta.github;
    }
    this.writeIndex(list);
  }

  /**
   * 删除文章：从索引移除并清理存储
   * 若删除的是活动文章，活动文章切到列表第一篇（无则清空）
   */
  deleteArticle(id: string): void {
    const wasActive = this.getActiveArticleId() === id;
    const list = this.readIndex().filter(meta => meta.id !== id);
    this.writeIndex(list);
    storageManager.removeArticleStorage(id);
    const next = list[0]?.id ?? null;

    if (wasActive) {
      // 本标签页正在看被删文章：活动文章切到剩余第一篇（无则清空）
      if (next) {
        this.setActiveArticleId(next);
      } else {
        try {
          sessionStorage.removeItem(ACTIVE_ARTICLE_KEY);
          localStorage.removeItem(ACTIVE_ARTICLE_KEY);
        } catch (error) {
          logger.error('清除活动文章失败:', error);
        }
      }
      return;
    }

    // 本标签页未在看被删文章，但全局默认可能指向它（其他标签页设置的）：
    // 修正为剩余第一篇，避免悬挂 id 使新标签页误建空文章
    try {
      if (localStorage.getItem(ACTIVE_ARTICLE_KEY) === id) {
        if (next) {
          localStorage.setItem(ACTIVE_ARTICLE_KEY, next);
        } else {
          localStorage.removeItem(ACTIVE_ARTICLE_KEY);
        }
      }
    } catch (error) {
      logger.error('修正全局默认文章失败:', error);
    }
  }

  /**
   * 旧版单篇数据迁移：将旧键内容与历史迁入一篇文章
   * 仅在标记不存在时执行一次
   */
  migrateLegacyData(): boolean {
    try {
      if (localStorage.getItem(MIGRATED_KEY) !== null) {
        return false;
      }
      // 先写标记：若中途失败则回滚，避免重试时重复建文章
      localStorage.setItem(MIGRATED_KEY, '1');
      const legacyContent = localStorage.getItem(LEGACY_CONTENT_KEY);
      if (legacyContent !== null) {
        const meta = this.createArticle(legacyContent);
        const legacyHistory = localStorage.getItem(LEGACY_HISTORY_KEY);
        if (legacyHistory) {
          localStorage.setItem(articleKeyFor(meta.id, 'history'), legacyHistory);
        }
      }
      return true;
    } catch (error) {
      logger.error('迁移旧数据失败:', error);
      try {
        localStorage.removeItem(MIGRATED_KEY);
      } catch {
        // 忽略回滚失败
      }
      return false;
    }
  }

  /**
   * 从正文中提取标题（第一个 # 标题行），无则返回 null
   */
  private extractTitleFromContent(content: string): string | null {
    for (const line of content.split('\n')) {
      const match = line.match(/^#{1,6}\s+(.+)$/);
      if (match) {
        return match[1].trim();
      }
    }
    return null;
  }

  /**
   * 生成"未命名报告 N"标题（N 从 1 递增避免重复）
   */
  private nextUntitledName(): string {
    const existing = new Set(this.readIndex().map(meta => meta.title));
    let n = 1;
    while (existing.has(`未命名报告 ${n}`)) {
      n += 1;
    }
    return `未命名报告 ${n}`;
  }

  private readIndex(): ArticleMeta[] {
    try {
      const raw = localStorage.getItem(ARTICLES_INDEX_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(meta => this.isValidMeta(meta));
    } catch (error) {
      logger.error('读取文章索引失败:', error);
      return [];
    }
  }

  private writeIndex(list: ArticleMeta[]): void {
    try {
      localStorage.setItem(ARTICLES_INDEX_KEY, JSON.stringify(list));
    } catch (error) {
      logger.error('保存文章索引失败:', error);
    }
  }

  private isValidMeta(meta: unknown): meta is ArticleMeta {
    if (!meta || typeof meta !== 'object') return false;
    const record = meta as ArticleMeta;
    return (
      typeof record.id === 'string' &&
      typeof record.title === 'string' &&
      typeof record.createdAt === 'string' &&
      typeof record.updatedAt === 'string'
    );
  }
}

// 导出单例实例
export const documentStore = new DocumentStore();
