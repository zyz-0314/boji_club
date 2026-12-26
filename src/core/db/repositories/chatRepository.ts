import { v4 as uuidv4 } from 'uuid';
import { getDb, transaction } from '../client';

export interface ChatThread {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRecord {
  id: string;
  threadId: string;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  createdAt: string;
}

export interface ChatRepository {
  threads(): Promise<ChatThread[]>;
  messages(threadId: string): Promise<ChatMessageRecord[]>;
  appendMessage(message: Omit<ChatMessageRecord, 'id' | 'createdAt'>): Promise<ChatMessageRecord>;
  createThread(title: string): Promise<ChatThread>;
}

interface ThreadRow {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  thread_id: string;
  role: ChatMessageRecord['role'];
  content: string;
  created_at: string;
}

function rowToThread(row: ThreadRow): ChatThread {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToMessage(row: MessageRow): ChatMessageRecord {
  return {
    id: row.id,
    threadId: row.thread_id,
    role: row.role,
    content: row.content,
    createdAt: row.created_at,
  };
}

export const chatRepository: ChatRepository = {
  async threads() {
    const db = await getDb();
    const rows = await db.select<ThreadRow[]>(
      'SELECT id, title, created_at, updated_at FROM chat_threads ORDER BY updated_at DESC',
    );
    return rows.map(rowToThread);
  },

  async messages(threadId) {
    const db = await getDb();
    const rows = await db.select<MessageRow[]>(
      `SELECT id, thread_id, role, content, created_at FROM chat_messages
       WHERE thread_id = ? ORDER BY created_at, id`,
      [threadId],
    );
    return rows.map(rowToMessage);
  },

  async appendMessage(message) {
    const timestamp = new Date().toISOString();
    const record: ChatMessageRecord = {
      ...message,
      id: uuidv4(),
      createdAt: timestamp,
    };

    await transaction(async (tx) => {
      await tx.execute(
        `INSERT INTO chat_messages (id, thread_id, role, content, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [record.id, record.threadId, record.role, record.content, record.createdAt],
      );
      await tx.execute('UPDATE chat_threads SET updated_at = ? WHERE id = ?', [
        timestamp,
        record.threadId,
      ]);
    });

    return record;
  },

  async createThread(title) {
    const db = await getDb();
    const timestamp = new Date().toISOString();
    const thread: ChatThread = {
      id: uuidv4(),
      title,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await db.execute(
      'INSERT INTO chat_threads (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
      [thread.id, thread.title, thread.createdAt, thread.updatedAt],
    );
    return thread;
  },
};
