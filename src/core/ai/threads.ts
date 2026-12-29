import { v4 as uuidv4 } from 'uuid';
import type { ProfileProposal } from './profileProposal';
import type { ActivityProposal } from './activityProposal';
import type { ChatImage } from './providers/types';

export interface StoredAttachmentRef {
  activityId: string;
  title: string;
  startAt: string;
  sport: string;
  kind: 'training' | 'race';
}

export interface StoredChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  stopped?: boolean;
  usage?: { input: number; output: number };
  /** 随该条消息发送的活动附件，用于气泡内展示与后续追问定位。 */
  attachment?: StoredAttachmentRef;
  /** 随该条消息发送的图片（压缩后的 JPEG base64）。 */
  images?: ChatImage[];
  /** AI 在该轮提交、等待用户确认的档案更新提案。 */
  profileProposals?: ProfileProposal[];
  /** AI 在该轮提交、等待用户确认的训练记录提案。 */
  activityProposals?: ActivityProposal[];
  /** 提案校验失败原因：界面显示，避免静默丢失。 */
  proposalErrors?: string[];
}

export interface StoredThread {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** 用户自定义的对话名称；为空时使用第一条用户消息自动生成。 */
  title?: string;
  messages: StoredChatMessage[];
}

const THREADS_KEY = 'boji.chat.threads.v1';
const ACTIVE_KEY = 'boji.chat.active.v1';
const LEGACY_THREAD_KEY = 'boji.chat.v1';
const ATTACHMENT_KEY = 'boji.chat.attach.v1';
export const MAX_THREADS = 50;

export interface StoredAttachment {
  activityId: string;
  detailed: boolean;
}

export function loadAttachment(): StoredAttachment | null {
  try {
    const raw = localStorage.getItem(ATTACHMENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAttachment>;
    return parsed.activityId
      ? { activityId: parsed.activityId, detailed: parsed.detailed !== false }
      : null;
  } catch {
    return null;
  }
}

export function saveAttachment(attachment: StoredAttachment | null): void {
  try {
    if (attachment) localStorage.setItem(ATTACHMENT_KEY, JSON.stringify(attachment));
    else localStorage.removeItem(ATTACHMENT_KEY);
  } catch {
    // Storage may be unavailable; the attachment still works in memory.
  }
}

export function newThread(now = new Date()): StoredThread {
  const iso = now.toISOString();
  return { id: uuidv4(), createdAt: iso, updatedAt: iso, messages: [] };
}

/** 会话列表里的标题：第一条用户消息的第一行，截断到 28 字。 */
export function threadTitle(
  messages: StoredChatMessage[],
  fallback: string,
  imageFallback = fallback,
): string {
  const first = messages.find((message) => message.role === 'user');
  if (!first) return fallback;
  const text = first.content.replace(/\s+/g, ' ').trim();
  if (!text) return first.images?.length ? imageFallback : fallback;
  return text.length > 28 ? `${text.slice(0, 28)}…` : text;
}

/** 展示用标题：优先用户自定义名称，否则回退到自动标题。 */
export function threadDisplayTitle(
  thread: StoredThread,
  fallback: string,
  imageFallback = fallback,
): string {
  const custom = thread.title?.trim();
  if (custom) return custom;
  return threadTitle(thread.messages, fallback, imageFallback);
}

function isThread(value: unknown): value is StoredThread {
  if (!value || typeof value !== 'object') return false;
  const thread = value as Partial<StoredThread>;
  return (
    typeof thread.id === 'string' &&
    typeof thread.createdAt === 'string' &&
    typeof thread.updatedAt === 'string' &&
    Array.isArray(thread.messages)
  );
}

function migrateLegacyThread(): StoredThread[] {
  try {
    const raw = localStorage.getItem(LEGACY_THREAD_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    localStorage.removeItem(LEGACY_THREAD_KEY);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];
    const messages = parsed as StoredChatMessage[];
    const now = new Date().toISOString();
    const thread: StoredThread = {
      id: uuidv4(),
      createdAt: messages[0]?.createdAt ?? now,
      updatedAt: messages[messages.length - 1]?.createdAt ?? now,
      messages,
    };
    try {
      localStorage.setItem(THREADS_KEY, JSON.stringify([thread]));
    } catch {
      // Storage unavailable; the migrated thread still lives in memory.
    }
    return [thread];
  } catch {
    return [];
  }
}

/** 读取全部会话；旧版单线程数据会自动迁移为一条会话。 */
export function loadThreads(): StoredThread[] {
  try {
    const raw = localStorage.getItem(THREADS_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(isThread).map((thread) => ({ ...thread, messages: thread.messages }));
      }
    }
  } catch {
    // Corrupted data falls through to legacy migration (which usually finds nothing).
  }
  return migrateLegacyThread();
}

/**
 * 保存全部会话：按更新时间倒序，最多保留 MAX_THREADS 条。
 * 若 localStorage 配额不足，从最旧的会话开始剥离图片后重试。
 */
export function saveThreads(threads: StoredThread[]): void {
  const sorted = [...threads]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_THREADS)
    .map((thread) => ({ ...thread, messages: [...thread.messages] }));
  const write = (list: StoredThread[]) => localStorage.setItem(THREADS_KEY, JSON.stringify(list));
  try {
    write(sorted);
    return;
  } catch {
    // Likely quota exceeded; retry after stripping images from oldest threads.
  }
  const stripped = sorted.map((thread) => ({
    ...thread,
    messages: thread.messages.map((message) => ({ ...message })),
  }));
  for (let index = stripped.length - 1; index >= 0; index -= 1) {
    let changed = false;
    stripped[index].messages = stripped[index].messages.map((message) => {
      if (!message.images?.length) return message;
      changed = true;
      return { ...message, images: undefined };
    });
    if (!changed) continue;
    try {
      write(stripped);
      return;
    } catch {
      // Keep trimming older threads.
    }
  }
  try {
    write(stripped.slice(0, 1));
  } catch {
    // Storage may be unavailable; the conversation still works in memory.
  }
}

export function loadActiveThreadId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

/**
 * 删除一个会话并决定新的当前会话：
 * 删除当前会话时切到最近更新的其他会话；没有其他会话则新建空会话。
 */
export function removeThread(
  threads: StoredThread[],
  activeId: string,
  threadId: string,
): { threads: StoredThread[]; activeId: string } {
  const remaining = threads.filter((thread) => thread.id !== threadId);
  if (remaining.length === 0) {
    const fresh = newThread();
    return { threads: [fresh], activeId: fresh.id };
  }
  if (threadId !== activeId) return { threads: remaining, activeId };
  const nextActive = [...remaining].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  return { threads: remaining, activeId: nextActive.id };
}

export function saveActiveThreadId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // Storage may be unavailable; active thread still works in memory.
  }
}

export function newMessage(role: StoredChatMessage['role'], content: string, extra: Partial<StoredChatMessage> = {}): StoredChatMessage {
  return {
    id: uuidv4(),
    role,
    content,
    createdAt: new Date().toISOString(),
    ...extra,
  };
}

/** 删除一条用户消息及其紧随的助手回复。 */
export function removeTurn(messages: StoredChatMessage[], messageId: string): StoredChatMessage[] {
  const index = messages.findIndex((message) => message.id === messageId);
  if (index < 0) return messages;
  const removeCount = messages[index + 1]?.role === 'assistant' ? 2 : 1;
  return [...messages.slice(0, index), ...messages.slice(index + removeCount)];
}
