import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { KeyRound, Check, History, ImagePlus, Paperclip, Pencil, Plus, RotateCcw, Send, Sparkles, Square, Trash2, Wrench, X } from 'lucide-react';
import { PageHeader } from '@/shared/components/PageHeader';
import { EmptyState } from '@/shared/components/EmptyState';
import { CitationChip } from '@/shared/components/CitationChip';
import { Sheet } from '@/shared/components/Sheet';
import { useKeyboardOpen } from '@/shared/hooks/useKeyboardOpen';
import { cn } from '@/shared/cn';
import { allActivities } from '@/core/dev/savedActivities';
import type { Activity } from '@/core/models/activity';
import { formatDay } from '@/core/utils/format';
import { loadProfile } from '@/core/profile/store';
import { loadCoachSettings } from '@/core/ai/settings';
import { SYNC_APPLIED_EVENT } from '@/core/sync/browserSync';
import { createProvider } from '@/core/ai/providers';
import { buildContextMessages, isSmallTalk } from '@/core/ai/context';
import { executeTool, readOnlyTools } from '@/core/ai/tools';
import {
  applyProfileProposal,
  parseProfileProposal,
  proposeProfileTool,
  PROPOSE_PROFILE_TOOL_NAME,
  type ProfileProposal,
} from '@/core/ai/profileProposal';
import {
  applyActivityProposal,
  parseActivityProposal,
  proposeActivityTool,
  PROPOSE_ACTIVITY_TOOL_NAME,
  type ActivityProposal,
} from '@/core/ai/activityProposal';
import { runConversation } from '@/core/ai/orchestrator';
import { MAX_CHAT_IMAGES, prepareChatImage } from '@/core/ai/images';
import { imageDataUrl, type ChatImage, type ChatMessage, type LlmEvent } from '@/core/ai/providers/types';
import {
  loadActiveThreadId,
  loadAttachment,
  loadThreads,
  newMessage,
  newThread,
  removeThread,
  removeTurn,
  saveActiveThreadId,
  saveAttachment,
  saveThreads,
  threadDisplayTitle,
  type StoredAttachmentRef,
  type StoredChatMessage,
  type StoredThread,
} from '@/core/ai/threads';
import { ProfileProposalCard } from './ProfileProposalCard';
import { ActivityProposalCard } from './ActivityProposalCard';

const CITATION_PATTERN = '\\[(?:活动|赛事|Activity|Race):[^\\]]+\\]';
const TOKEN = new RegExp(`(\\*\\*[^*]+\\*\\*|${CITATION_PATTERN})`, 'g');
const CITATION_ONLY = new RegExp(`^${CITATION_PATTERN}$`);
const TOOL_CALL_TEXT = /<(tool_call|function_call)>[\s\S]*?<\/\1>/gi;

/** 有些模型不支持 Function Calling 时会把调用写成 <tool_call> 文本，展示前剥离。 */
function stripToolCallText(text: string): string {
  return text.replace(TOOL_CALL_TEXT, '').replace(/\n{3,}/g, '\n\n').trim();
}

function richText(text: string): ReactNode[] {
  return text.split('\n').map((line, lineIndex) => {
    const parts = line.split(TOKEN);
    return (
      <span key={lineIndex} className="block">
        {parts.map((part, i) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={i} className="font-semibold text-text">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (CITATION_ONLY.test(part)) {
            return <CitationChip key={i}>{part}</CitationChip>;
          }
          return <span key={i}>{part}</span>;
        })}
      </span>
    );
  });
}

function toAttachmentRef(activity: Activity): StoredAttachmentRef {
  return {
    activityId: activity.id,
    title: activity.title ?? activity.sport,
    startAt: activity.startAt,
    sport: activity.sport,
    kind: activity.kind,
  };
}

interface ChatState {
  threads: StoredThread[];
  activeId: string;
}

function initChatState(): ChatState {
  const loaded = loadThreads();
  const threads = loaded.length ? loaded : [newThread()];
  const storedActive = loadActiveThreadId();
  const activeId =
    storedActive && threads.some((thread) => thread.id === storedActive)
      ? storedActive
      : threads[0].id;
  if (!loaded.length) saveThreads(threads);
  if (storedActive !== activeId) saveActiveThreadId(activeId);
  return { threads, activeId };
}

function threadTimeLabel(iso: string, language: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${formatDay(iso, language)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function UserImages({ images }: { images?: ChatImage[] }) {
  if (!images?.length) return null;
  return (
    <div className="flex max-w-full flex-wrap gap-1.5">
      {images.map((image) => (
        <img
          key={image.id}
          src={imageDataUrl(image)}
          alt={image.name ?? ''}
          className="max-h-44 max-w-full rounded-[2px] border border-bg/20 object-contain"
        />
      ))}
    </div>
  );
}

function AttachmentCard({
  attachment,
  language,
}: {
  attachment: StoredAttachmentRef;
  language: string;
}) {
  return (
    <Link
      to={
        attachment.kind === 'race'
          ? `/race/${attachment.activityId}`
          : `/activity/${attachment.activityId}`
      }
      className="flex items-center gap-1.5 rounded-[2px] border border-bg/25 px-1.5 py-1 text-[11px] text-bg/90 transition-colors hover:bg-bg/10"
    >
      <Paperclip size={11} strokeWidth={1.8} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">{attachment.title}</span>
      <span className="shrink-0 text-bg/70 num">
        {formatDay(attachment.startAt, language)}
      </span>
    </Link>
  );
}

export function ChatPage() {
  const { t, i18n } = useTranslation();
  const keyboardOpen = useKeyboardOpen();
  const coach = loadCoachSettings();
  const configured = Boolean(coach.apiKey?.trim());
  const coachLabel = coach.coachName?.trim() || 'Boji Coach';

  const [chat, setChat] = useState<ChatState>(initChatState);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pendingDeleteThread, setPendingDeleteThread] = useState<StoredThread | null>(null);
  const [mobileDeleteThreadId, setMobileDeleteThreadId] = useState<string | null>(null);
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [threadTitleDraft, setThreadTitleDraft] = useState('');
  const activeThread =
    chat.threads.find((thread) => thread.id === chat.activeId) ?? chat.threads[0];
  const messages = activeThread.messages;
  const historyThreads = chat.threads
    .filter((thread) => thread.messages.length > 0)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [toolName, setToolName] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [attachment, setAttachment] = useState<{ activity: Activity; detailed: boolean } | null>(
    () => {
      const stored = loadAttachment();
      if (!stored) return null;
      const activity = allActivities().find((item) => item.id === stored.activityId);
      return activity ? { activity, detailed: stored.detailed } : null;
    },
  );
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const proposalsRef = useRef<ProfileProposal[]>([]);
  const activityProposalsRef = useRef<ActivityProposal[]>([]);
  const proposalErrorsRef = useRef<{ kind: 'profile' | 'activity'; error: string }[]>([]);
  const [proposalErrors, setProposalErrors] = useState<Record<string, boolean>>({});
  const [pendingImages, setPendingImages] = useState<ChatImage[]>([]);
  const [imageNotice, setImageNotice] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const attachParam = searchParams.get('attach');

  const persistChat = (next: ChatState) => {
    saveThreads(next.threads);
    saveActiveThreadId(next.activeId);
    setChat(next);
  };

  const updateActiveMessages = (
    updater: (current: StoredChatMessage[]) => StoredChatMessage[],
  ) => {
    setChat((current) => {
      const threads = current.threads.map((thread) =>
        thread.id === current.activeId
          ? { ...thread, messages: updater(thread.messages), updatedAt: new Date().toISOString() }
          : thread,
      );
      saveThreads(threads);
      return { ...current, threads };
    });
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, streamText, toolName, failure]);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [draft]);

  useEffect(() => {
    const onApplied = () => {
      // Reload threads merged from other devices unless a reply is streaming.
      if (busy) return;
      setChat(initChatState());
    };
    window.addEventListener(SYNC_APPLIED_EVENT, onApplied);
    return () => window.removeEventListener(SYNC_APPLIED_EVENT, onApplied);
  }, [busy]);

  useEffect(() => {
    if (!pendingDeleteThread) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPendingDeleteThread(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pendingDeleteThread]);

  useEffect(() => {
    if (!attachParam) return;
    const activity = allActivities().find((item) => item.id === attachParam);
    if (activity) {
      if (messages.length > 0) {
        const thread = newThread();
        persistChat({ threads: [thread, ...chat.threads], activeId: thread.id });
        setFailure(null);
        setEditingId(null);
        setConfirmDeleteId(null);
        setPendingImages([]);
        setImageNotice(null);
      }
      setAttachment({ activity, detailed: true });
      saveAttachment({ activityId: activity.id, detailed: true });
      setDraft(
        (previous) =>
          previous ||
          (activity.kind === 'race'
            ? t('chat.reviewRaceDraft')
            : t('chat.reviewActivityDraft')),
      );
    }
    const next = new URLSearchParams(searchParams);
    next.delete('attach');
    setSearchParams(next, { replace: true });
  }, [attachParam, searchParams, setSearchParams, t]);

  const quickCommands = [
    t('chat.quickReviewTraining'),
    t('chat.quickReviewRace'),
    t('chat.quickWeekSummary'),
    t('chat.quickPlan'),
  ];

  interface SendOptions {
    images?: ChatImage[];
    attachmentRef?: StoredAttachmentRef;
    keepComposer?: boolean;
  }

  const send = async (
    input?: string,
    history: StoredChatMessage[] = messages,
    options: SendOptions = {},
  ) => {
    const images = options.images ?? pendingImages;
    const content = (input ?? draft).trim();
    if ((!content && !images.length) || busy || !configured) return;

    const hasAttachmentOverride = 'attachmentRef' in options;
    const pendingAttachment = hasAttachmentOverride ? null : attachment;
    const attachedRef = hasAttachmentOverride
      ? options.attachmentRef
      : pendingAttachment
        ? toAttachmentRef(pendingAttachment.activity)
        : undefined;
    const settings = loadCoachSettings();
    const user = newMessage('user', content, {
      attachment: attachedRef,
      images: images.length ? images : undefined,
    });
    const withUser = [...history, user];
    updateActiveMessages(() => withUser);
    setConfirmDeleteId(null);
    if (!options.keepComposer) {
      setDraft('');
      setPendingImages([]);
      setImageNotice(null);
    }
    setFailure(null);
    setBusy(true);
    setStreamText('');
    setToolName(null);

    const controller = new AbortController();
    abortRef.current = controller;
    proposalsRef.current = [];
    activityProposalsRef.current = [];
    proposalErrorsRef.current = [];

    let acc = '';
    let usage: { input: number; output: number } | undefined;
    let errorCode: string | null = null;

    const hasImages = images.length > 0;
    const smallTalk = !hasImages && isSmallTalk(content);
    const previousRef = [...history].reverse().find((message) => message.attachment)?.attachment;
    const previousActivity = previousRef
      ? allActivities().find((item) => item.id === previousRef.activityId)
      : undefined;
    const attachedActivity = attachedRef
      ? allActivities().find((item) => item.id === attachedRef.activityId)
      : undefined;
    const contextAttachment = pendingAttachment
      ? pendingAttachment
      : attachedActivity
        ? { activity: attachedActivity, detailed: true }
        : previousActivity
          ? { activity: previousActivity, detailed: false }
          : undefined;
    const conversation: ChatMessage[] = [
      ...buildContextMessages({
        style: settings.style,
        replyLength: settings.replyLength,
        identity: {
          coachName: settings.coachName,
          addressAs: settings.addressAs,
          persona: settings.persona,
          customInstructions: settings.customInstructions,
          askWhenInsufficient: settings.askWhenInsufficient,
        },
        attachment: contextAttachment,
        lastUserMessage: content,
        hasImages,
      }),
      ...withUser.slice(-16).map((message) => ({
        role: message.role,
        content: message.content,
        images: message.images,
      })),
    ];

    try {
      await runConversation({
        provider: createProvider(settings),
        messages: conversation,
        tools: smallTalk ? [] : [...readOnlyTools, proposeProfileTool, proposeActivityTool],
        signal: controller.signal,
        executeTool: async (call) => {
          if (call.name === PROPOSE_PROFILE_TOOL_NAME) {
            const result = parseProfileProposal(call.arguments, loadProfile());
            if ('error' in result) {
              proposalErrorsRef.current.push({ kind: 'profile', error: result.error });
              return JSON.stringify({
                error: result.error,
                hint: '提案未生成，界面上不会出现确认卡片。请向用户说明原因或修正参数后重试，不要声称已生成。',
              });
            }
            proposalsRef.current.push(result.proposal);
            return '档案更新提案已生成，界面上会显示确认卡片；在用户确认前不要声称已经写入。';
          }
          if (call.name === PROPOSE_ACTIVITY_TOOL_NAME) {
            const result = parseActivityProposal(call.arguments, new Date());
            if ('error' in result) {
              proposalErrorsRef.current.push({ kind: 'activity', error: result.error });
              return JSON.stringify({
                error: result.error,
                hint: '提案未生成，界面上不会出现确认卡片。请向用户说明原因或修正参数后重试，不要声称已生成。',
              });
            }
            activityProposalsRef.current.push(result.proposal);
            return '训练记录提案已生成，界面上会显示确认卡片；在用户确认前不要声称已经添加。';
          }
          return executeTool(call.name, call.arguments);
        },
        onToolCall: (call) => setToolName(call.name),
        onEvent: (event: LlmEvent) => {
          if (event.type === 'text') {
            acc += event.delta;
            setStreamText(acc);
          } else if (event.type === 'usage') {
            usage = { input: event.input, output: event.output };
          } else if (event.type === 'error') {
            errorCode = event.code ?? 'http';
          }
        },
      });
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === 'AbortError';
      if (!aborted) errorCode = 'network';
    }

    const stopped = controller.signal.aborted;
    const proposals = proposalsRef.current;
    proposalsRef.current = [];
    const activityProposals = activityProposalsRef.current;
    activityProposalsRef.current = [];
    const proposalErrorMessages = proposalErrorsRef.current
      .filter((entry) =>
        entry.kind === 'activity' ? activityProposals.length === 0 : proposals.length === 0,
      )
      .map((entry) => entry.error);
    proposalErrorsRef.current = [];
    const next = [...withUser];
    const reply = stripToolCallText(acc);
    if (acc.trim()) {
      if (reply) {
        next.push(
          newMessage('assistant', reply, {
            usage,
            stopped: stopped || undefined,
            profileProposals: !errorCode && proposals.length ? proposals : undefined,
            activityProposals:
              !errorCode && activityProposals.length ? activityProposals : undefined,
            proposalErrors:
              !errorCode && proposalErrorMessages.length ? proposalErrorMessages : undefined,
          }),
        );
      } else {
        errorCode = 'toolsText';
      }
    } else if (
      !errorCode &&
      (proposals.length || activityProposals.length || proposalErrorMessages.length)
    ) {
      next.push(
        newMessage('assistant', '', {
          usage,
          stopped: stopped || undefined,
          profileProposals: proposals.length ? proposals : undefined,
          activityProposals: activityProposals.length ? activityProposals : undefined,
          proposalErrors: proposalErrorMessages.length ? proposalErrorMessages : undefined,
        }),
      );
    }
    updateActiveMessages(() => next);
    if (errorCode && !stopped) setFailure(errorCode);
    if (!errorCode && !stopped && pendingAttachment) {
      setAttachment(null);
      saveAttachment(null);
    }
    setBusy(false);
    setStreamText('');
    setToolName(null);
    abortRef.current = null;
  };

  const stop = () => abortRef.current?.abort();

  const retry = () => {
    const lastUserIndex = messages.map((message) => message.role).lastIndexOf('user');
    if (lastUserIndex < 0 || busy) return;
    const lastUser = messages[lastUserIndex];
    const content = lastUser.content;
    const trimmed = messages.slice(0, lastUserIndex);
    updateActiveMessages(() => trimmed);
    setFailure(null);
    void send(content, trimmed, {
      images: lastUser.images ?? [],
      attachmentRef: lastUser.attachment,
      keepComposer: true,
    });
  };

  const resetComposer = () => {
    setFailure(null);
    setDraft('');
    setAttachment(null);
    saveAttachment(null);
    setPendingImages([]);
    setImageNotice(null);
    setEditingId(null);
    setEditDraft('');
    setConfirmDeleteId(null);
    setStreamText('');
    setToolName(null);
    setEditingThreadId(null);
    setThreadTitleDraft('');
    setMobileDeleteThreadId(null);
  };

  const startNew = () => {
    if (busy) return;
    resetComposer();
    setHistoryOpen(false);
    if (messages.length === 0) return;
    const thread = newThread();
    persistChat({ threads: [thread, ...chat.threads], activeId: thread.id });
  };

  const switchThread = (threadId: string) => {
    if (busy || threadId === activeThread.id) return;
    resetComposer();
    setHistoryOpen(false);
    saveActiveThreadId(threadId);
    setChat((current) => ({ ...current, activeId: threadId }));
  };

  const requestDeleteThread = (thread: StoredThread) => {
    if (busy) return;
    setPendingDeleteThread(thread);
  };

  const startEditThreadTitle = (thread: StoredThread) => {
    if (busy) return;
    setPendingDeleteThread(null);
    setMobileDeleteThreadId(null);
    setEditingThreadId(thread.id);
    setThreadTitleDraft(
      threadDisplayTitle(thread, t('chat.newChat'), t('chat.imageOnlyTitle')),
    );
  };

  const cancelEditThreadTitle = () => {
    setEditingThreadId(null);
    setThreadTitleDraft('');
  };

  const saveThreadTitle = (threadId: string) => {
    const title = threadTitleDraft.replace(/\s+/g, ' ').trim().slice(0, 40);
    cancelEditThreadTitle();
    if (!chat.threads.some((thread) => thread.id === threadId)) return;
    persistChat({
      ...chat,
      threads: chat.threads.map((thread) =>
        thread.id === threadId ? { ...thread, title: title || undefined } : thread,
      ),
    });
  };

  const deleteThreadNow = (target: StoredThread) => {
    if (!chat.threads.some((thread) => thread.id === target.id)) return;
    if (editingThreadId === target.id) cancelEditThreadTitle();
    if (target.id === chat.activeId) resetComposer();
    persistChat(removeThread(chat.threads, chat.activeId, target.id));
  };

  const confirmDeleteThread = () => {
    const target = pendingDeleteThread;
    if (!target || busy) return;
    setPendingDeleteThread(null);
    deleteThreadNow(target);
  };

  const confirmMobileDeleteThread = (target: StoredThread) => {
    if (busy) return;
    setMobileDeleteThreadId(null);
    deleteThreadNow(target);
  };

  const detach = () => {
    setAttachment(null);
    saveAttachment(null);
  };

  const addImages = async (files: File[]) => {
    if (!files.length) return;
    setImageNotice(null);
    const room = MAX_CHAT_IMAGES - pendingImages.length;
    if (room <= 0) {
      setImageNotice(t('chat.imageTooMany', { max: MAX_CHAT_IMAGES }));
      return;
    }
    const accepted: ChatImage[] = [];
    let failure: 'unsupported' | 'tooLarge' | 'decode' | null = null;
    for (const file of files.slice(0, room)) {
      const result = await prepareChatImage(file);
      if (result.ok) accepted.push(result.image);
      else failure = result.code;
    }
    if (accepted.length) {
      setPendingImages((current) => [...current, ...accepted].slice(0, MAX_CHAT_IMAGES));
    }
    if (files.length > room) {
      setImageNotice(t('chat.imageTooMany', { max: MAX_CHAT_IMAGES }));
    } else if (failure) {
      setImageNotice(
        t(failure === 'tooLarge' ? 'chat.imageTooLarge' : 'chat.imageUnsupported'),
      );
    }
  };

  const onPickFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    void addImages(files);
  };

  const onPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files: File[] = [];
    for (const item of Array.from(event.clipboardData.items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (!files.length) return;
    event.preventDefault();
    void addImages(files);
  };

  const removeImage = (id: string) => {
    setPendingImages((current) => current.filter((image) => image.id !== id));
    setImageNotice(null);
  };

  const updateProposalStatus = (
    messageId: string,
    proposalId: string,
    status: ProfileProposal['status'],
  ) => {
    updateActiveMessages((current) =>
      current.map((message) =>
        message.id === messageId && message.profileProposals
          ? {
              ...message,
              profileProposals: message.profileProposals.map((proposal) =>
                proposal.id === proposalId ? { ...proposal, status } : proposal,
              ),
            }
          : message,
      ),
    );
  };

  const confirmProposal = (messageId: string, proposalId: string) => {
    const proposal = messages
      .find((message) => message.id === messageId)
      ?.profileProposals?.find((item) => item.id === proposalId);
    if (!proposal || proposal.status !== 'pending') return;
    if (!applyProfileProposal(proposal)) {
      setProposalErrors((current) => ({ ...current, [proposalId]: true }));
      return;
    }
    setProposalErrors((current) => {
      const next = { ...current };
      delete next[proposalId];
      return next;
    });
    updateProposalStatus(messageId, proposalId, 'applied');
  };

  const dismissProposal = (messageId: string, proposalId: string) => {
    updateProposalStatus(messageId, proposalId, 'dismissed');
  };

  const updateActivityProposalStatus = (
    messageId: string,
    proposalId: string,
    status: ActivityProposal['status'],
  ) => {
    updateActiveMessages((current) =>
      current.map((message) =>
        message.id === messageId && message.activityProposals
          ? {
              ...message,
              activityProposals: message.activityProposals.map((proposal) =>
                proposal.id === proposalId ? { ...proposal, status } : proposal,
              ),
            }
          : message,
      ),
    );
  };

  const confirmActivityProposal = (messageId: string, proposalId: string) => {
    const proposal = messages
      .find((message) => message.id === messageId)
      ?.activityProposals?.find((item) => item.id === proposalId);
    if (!proposal || proposal.status !== 'pending') return;
    if (!applyActivityProposal(proposal)) {
      setProposalErrors((current) => ({ ...current, [proposalId]: true }));
      return;
    }
    setProposalErrors((current) => {
      const next = { ...current };
      delete next[proposalId];
      return next;
    });
    updateActivityProposalStatus(messageId, proposalId, 'applied');
  };

  const dismissActivityProposal = (messageId: string, proposalId: string) => {
    updateActivityProposalStatus(messageId, proposalId, 'dismissed');
  };

  const startEdit = (message: StoredChatMessage) => {
    if (busy || !configured) return;
    setConfirmDeleteId(null);
    setEditingId(message.id);
    setEditDraft(message.content);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft('');
  };

  const submitEdit = (message: StoredChatMessage) => {
    if (busy || !configured) return;
    const nextContent = editDraft.trim();
    const images = message.images ?? [];
    if (!nextContent && !images.length) return;
    if (nextContent === message.content.trim()) {
      cancelEdit();
      return;
    }
    const index = messages.findIndex((item) => item.id === message.id);
    if (index < 0) return;
    const history = messages.slice(0, index);
    cancelEdit();
    void send(nextContent, history, {
      images,
      attachmentRef: message.attachment,
      keepComposer: true,
    });
  };

  const requestDelete = (message: StoredChatMessage) => {
    if (busy) return;
    setConfirmDeleteId(message.id);
  };

  const cancelDelete = () => {
    setConfirmDeleteId(null);
  };

  const confirmDelete = (message: StoredChatMessage) => {
    if (busy) return;
    const next = removeTurn(messages, message.id);
    setConfirmDeleteId(null);
    if (next === messages) return;
    updateActiveMessages(() => next);
    if (editingId === message.id) cancelEdit();
    setFailure(null);
  };

  const resendMessage = (message: StoredChatMessage) => {
    if (busy || !configured) return;
    const images = message.images ?? [];
    if (!message.content.trim() && !images.length) return;
    const index = messages.findIndex((item) => item.id === message.id);
    if (index < 0) return;
    setConfirmDeleteId(null);
    cancelEdit();
    const history = messages.slice(0, index);
    void send(message.content, history, {
      images,
      attachmentRef: message.attachment,
      keepComposer: true,
    });
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  const renderHistoryList = (mobile: boolean) => (
    <>
      {historyThreads.length === 0 ? (
        <p className="px-2 py-3 text-[11.5px] text-text-3">{t('chat.historyEmpty')}</p>
      ) : (
        historyThreads.map((thread) => {
          const active = thread.id === activeThread.id;
          const title = threadDisplayTitle(
            thread,
            t('chat.newChat'),
            t('chat.imageOnlyTitle'),
          );
          if (editingThreadId === thread.id) {
            return (
              <div
                key={thread.id}
                className="flex items-center gap-0.5 rounded-[2px] border border-border bg-surface px-1 py-1"
              >
                <input
                  autoFocus
                  value={threadTitleDraft}
                  maxLength={40}
                  onChange={(event) => setThreadTitleDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      saveThreadTitle(thread.id);
                    } else if (event.key === 'Escape') {
                      cancelEditThreadTitle();
                    }
                  }}
                  aria-label={t('chat.editThreadTitle')}
                  placeholder={t('chat.newChat')}
                  className="min-w-0 flex-1 bg-transparent px-1 text-[12px] text-text outline-none placeholder:text-text-3"
                />
                <button
                  type="button"
                  onClick={() => saveThreadTitle(thread.id)}
                  aria-label={t('common.save')}
                  title={t('common.save')}
                  className={cn(
                    'touch-target flex shrink-0 items-center justify-center rounded-[2px] text-text-2 transition-colors hover:bg-surface-2 hover:text-text',
                    mobile ? 'h-9 w-9' : 'h-7 w-6',
                  )}
                >
                  <Check size={mobile ? 15 : 13} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  onClick={cancelEditThreadTitle}
                  aria-label={t('common.cancel')}
                  title={t('common.cancel')}
                  className={cn(
                    'touch-target flex shrink-0 items-center justify-center rounded-[2px] text-text-2 transition-colors hover:bg-surface-2 hover:text-text',
                    mobile ? 'h-9 w-9' : 'h-7 w-6',
                  )}
                >
                  <X size={mobile ? 15 : 13} strokeWidth={2} />
                </button>
              </div>
            );
          }
          if (mobile && mobileDeleteThreadId === thread.id) {
            return (
              <div
                key={thread.id}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setMobileDeleteThreadId(null);
                }}
                className="rounded-[2px] border border-danger/40 bg-danger/5 px-2 py-1.5 text-[11.5px] text-danger"
              >
                <div className="truncate font-medium">{title}</div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 leading-snug">
                    {t('chat.deleteThreadConfirm')}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      autoFocus
                      onClick={() => setMobileDeleteThreadId(null)}
                      disabled={busy}
                      className="inline-flex h-8 items-center rounded-[2px] px-2 text-text-2 transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmMobileDeleteThread(thread)}
                      disabled={busy}
                      className="inline-flex h-8 items-center rounded-[2px] bg-danger px-2.5 font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                    >
                      {t('chat.delete')}
                    </button>
                  </div>
                </div>
              </div>
            );
          }
          return (
            <div
              key={thread.id}
              className={cn(
                'flex items-center gap-0.5 rounded-[2px] transition-colors duration-150 ease-standard',
                active
                  ? 'bg-accent-muted text-text'
                  : 'text-text-2 hover:bg-surface-2 hover:text-text',
              )}
            >
              <button
                type="button"
                onClick={() => switchThread(thread.id)}
                disabled={busy}
                aria-current={active ? 'true' : undefined}
                className="flex min-w-0 flex-1 flex-col gap-0.5 px-2 py-1.5 text-left disabled:opacity-50"
              >
                <span className={cn('truncate text-[12px]', active && 'font-semibold')}>
                  {title}
                </span>
                <span className="text-[11px] text-text-3 num">
                  {threadTimeLabel(thread.updatedAt, i18n.language)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => startEditThreadTitle(thread)}
                disabled={busy}
                aria-label={`${t('chat.editThreadTitle')}：${title}`}
                title={t('chat.editThreadTitle')}
                className={cn(
                  'touch-target shrink-0 rounded-[2px] text-text-3 transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40',
                  mobile
                    ? 'inline-flex h-9 items-center justify-center gap-1 px-2 text-[11.5px]'
                    : 'flex h-7 w-6 items-center justify-center',
                )}
              >
                <Pencil size={mobile ? 13 : 12} strokeWidth={1.8} />
                {mobile && t('chat.rename')}
              </button>
              <button
                type="button"
                onClick={() =>
                  mobile
                    ? setMobileDeleteThreadId(thread.id)
                    : requestDeleteThread(thread)
                }
                disabled={busy}
                aria-label={`${t('chat.deleteThread')}：${title}`}
                title={t('chat.deleteThread')}
                className={cn(
                  'touch-target mr-1 shrink-0 rounded-[2px] text-text-3 transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-40',
                  mobile
                    ? 'inline-flex h-9 items-center justify-center gap-1 px-2 text-[11.5px]'
                    : 'flex h-7 w-6 items-center justify-center',
                )}
              >
                <Trash2 size={13} strokeWidth={1.8} />
                {mobile && t('chat.delete')}
              </button>
            </div>
          );
        })
      )}
    </>
  );

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-5">
        <aside className="hidden w-52 shrink-0 flex-col gap-2 lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100dvh-2rem)]">
          <button
            type="button"
            onClick={startNew}
            disabled={busy}
            className="btn-primary h-9 w-full justify-start gap-2 px-3 text-[12.5px]"
          >
            <Plus size={15} strokeWidth={1.8} />
            {t('chat.newChat')}
          </button>
          <div className="micro px-1 pt-1">{t('chat.history')}</div>
          <nav
            className="flex min-h-0 flex-col gap-0.5 overflow-y-auto pb-1"
            aria-label={t('chat.history')}
          >
            {renderHistoryList(false)}
          </nav>
        </aside>

        <div className="flex min-h-[calc(100dvh-4rem)] min-w-0 flex-1 flex-col md:min-h-[calc(100dvh-4.5rem)] lg:min-h-[calc(100dvh-8rem)]">
          <div className="sticky top-0 z-20 -mx-4 mb-3 flex items-center justify-between gap-2 border-b border-border-soft bg-bg/95 px-4 py-2 backdrop-blur md:mx-0 md:px-0 lg:hidden">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[17px] font-semibold leading-tight tracking-[-0.01em] text-text">
                {t('chat.title')}
              </h1>
              <p className="truncate text-[11px] leading-tight text-text-3">
                {configured ? `${coachLabel} · ${coach.model ?? ''}` : coachLabel}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                disabled={busy}
                aria-label={t('chat.history')}
                className="btn-ghost h-9 px-2 text-[12px]"
              >
                <History size={14} strokeWidth={1.8} />
                {t('chat.history')}
              </button>
              <button
                type="button"
                onClick={startNew}
                disabled={busy || !messages.length}
                className="btn-ghost h-9 px-2 text-[12px]"
              >
                <Plus size={14} strokeWidth={1.8} />
                {t('chat.newChat')}
              </button>
            </div>
          </div>

          <div className="hidden lg:block">
            <PageHeader
              title={t('chat.title')}
              description={configured ? `${coachLabel} · ${coach.model ?? ''}` : coachLabel}
            />
          </div>

      {!configured && (
        <div className="mb-3 flex items-start gap-1.5 rounded-md border border-border-soft bg-surface px-2.5 py-2 text-[11px] text-text-3">
          <KeyRound size={13} strokeWidth={1.8} className="mt-0.5 shrink-0" />
          <span className="flex-1">{t('chat.notConfiguredTitle')}</span>
          <Link
            to="/settings/ai"
            className="tap-expand inline-flex items-center font-medium text-accent-text hover:underline"
          >
            {t('chat.goSettings')}
          </Link>
        </div>
      )}

      <div className="flex flex-1 flex-col gap-3 pb-3">
        {!messages.length && !busy && (
          <EmptyState icon={Sparkles} title={t('chat.emptyTitle')} description={t('chat.emptyDesc')} />
        )}

        {messages.map((message) => {
          if (message.role === 'user') {
            const editing = editingId === message.id;
            const hasMedia = Boolean(message.images?.length || message.attachment);
            return (
              <div key={message.id} className="flex flex-col items-end gap-1">
                {editing ? (
                  <>
                    {hasMedia && (
                      <div className="flex max-w-[85%] flex-col gap-1.5 rounded-lg rounded-br-sm bg-accent px-3 py-2 text-[13px] text-bg">
                        <UserImages images={message.images} />
                        {message.attachment && (
                          <AttachmentCard
                            attachment={message.attachment}
                            language={i18n.language}
                          />
                        )}
                      </div>
                    )}
                    <div className="w-full max-w-[85%] rounded-lg border border-border bg-surface p-2">
                      <textarea
                        autoFocus
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            submitEdit(message);
                          } else if (e.key === 'Escape') {
                            cancelEdit();
                          }
                        }}
                        rows={2}
                        disabled={busy}
                        className="w-full resize-none rounded-[2px] border border-border bg-input-bg px-2 py-1.5 text-[13px] text-text outline-none focus:border-alert disabled:opacity-60"
                      />
                      <div className="mt-1.5 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          disabled={busy}
                          className="btn-ghost h-7 px-2 text-[11.5px]"
                        >
                          {t('chat.cancelEdit')}
                        </button>
                        <button
                          type="button"
                          onClick={() => submitEdit(message)}
                          disabled={
                            busy || (!editDraft.trim() && !message.images?.length)
                          }
                          className="btn-primary h-7 px-2.5 text-[11.5px]"
                        >
                          {t('chat.resend')}
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="max-w-[85%] rounded-lg rounded-br-sm bg-accent px-3 py-2 text-[13px] text-bg">
                      {message.images && message.images.length > 0 && (
                        <div
                          className={
                            message.content || message.attachment ? 'mb-1.5' : undefined
                          }
                        >
                          <UserImages images={message.images} />
                        </div>
                      )}
                      {message.content && (
                        <div className="whitespace-pre-wrap">{message.content}</div>
                      )}
                      {message.attachment && (
                        <div
                          className={
                            message.content || message.images?.length ? 'mt-1.5' : undefined
                          }
                        >
                          <AttachmentCard
                            attachment={message.attachment}
                            language={i18n.language}
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 pr-0.5">
                      {confirmDeleteId === message.id ? (
                        <div
                          role="alertdialog"
                          aria-label={t('chat.deleteConfirm')}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') cancelDelete();
                          }}
                          className="flex items-center gap-1.5 rounded-[2px] border border-danger/40 bg-danger/5 px-2 py-1 text-[11px] text-danger"
                        >
                          <span>{t('chat.deleteConfirm')}</span>
                          <button
                            type="button"
                            onClick={cancelDelete}
                            disabled={busy}
                            className="rounded-[2px] px-1.5 py-0.5 text-text-2 transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
                          >
                            {t('common.cancel')}
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmDelete(message)}
                            disabled={busy}
                            className="rounded-[2px] bg-danger px-1.5 py-0.5 font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                          >
                            {t('chat.delete')}
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(message)}
                            disabled={busy || !configured}
                            className="touch-target inline-flex items-center justify-center gap-1 rounded-[2px] px-1.5 py-1 text-[11px] text-text-3 transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
                          >
                            <Pencil size={11} strokeWidth={1.8} />
                            {t('chat.edit')}
                          </button>
                          <button
                            type="button"
                            onClick={() => resendMessage(message)}
                            disabled={
                              busy ||
                              !configured ||
                              (!message.content.trim() && !message.images?.length)
                            }
                            className="touch-target inline-flex items-center justify-center gap-1 rounded-[2px] px-1.5 py-1 text-[11px] text-text-3 transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
                          >
                            <RotateCcw size={11} strokeWidth={1.8} />
                            {t('chat.resendMessage')}
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDelete(message)}
                            disabled={busy}
                            className="touch-target inline-flex items-center justify-center gap-1 rounded-[2px] px-1.5 py-1 text-[11px] text-text-3 transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-40"
                          >
                            <Trash2 size={11} strokeWidth={1.8} />
                            {t('chat.delete')}
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          }
          return (
            <div key={message.id} className="flex flex-col gap-1.5">
              {(message.content ||
                (!message.profileProposals?.length &&
                  !message.activityProposals?.length &&
                  !message.proposalErrors?.length)) && (
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded bg-accent-muted text-accent-text">
                    <Sparkles size={12} strokeWidth={1.8} />
                  </span>
                  <div className="min-w-0 max-w-[85%] rounded-lg border border-border bg-surface px-3 py-2 text-[13px] leading-relaxed text-text-2">
                    {richText(message.content)}
                  </div>
                </div>
              )}
              {message.profileProposals?.map((proposal) => (
                <div key={proposal.id} className="ml-7">
                  <ProfileProposalCard
                    proposal={proposal}
                    error={proposalErrors[proposal.id] ? 'save failed' : undefined}
                    onConfirm={() => confirmProposal(message.id, proposal.id)}
                    onDismiss={() => dismissProposal(message.id, proposal.id)}
                  />
                </div>
              ))}
              {message.activityProposals?.map((proposal) => (
                <div key={proposal.id} className="ml-7">
                  <ActivityProposalCard
                    proposal={proposal}
                    error={proposalErrors[proposal.id] ? 'save failed' : undefined}
                    onConfirm={() => confirmActivityProposal(message.id, proposal.id)}
                    onDismiss={() => dismissActivityProposal(message.id, proposal.id)}
                  />
                </div>
              ))}
              {message.proposalErrors?.map((reason, index) => (
                <div
                  key={index}
                  role="alert"
                  className="ml-7 max-w-[85%] rounded-[2px] border border-danger/30 bg-danger/5 px-2.5 py-2 text-[11.5px] leading-relaxed text-danger"
                >
                  {t('chat.proposalFailed', { reason })}
                </div>
              ))}
              {(message.usage || message.stopped) && (
                <div className="ml-7 flex flex-wrap items-center gap-2">
                  {message.stopped && (
                    <span className="text-[11px] text-text-3">{t('chat.stopped')}</span>
                  )}
                  {message.usage && (
                    <span className="text-[11px] text-text-3 num">
                      {t('chat.usage', { input: message.usage.input, output: message.usage.output })}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {busy && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded bg-accent-muted text-accent-text">
                <Sparkles size={12} strokeWidth={1.8} />
              </span>
              <div className="min-w-0 max-w-[85%] rounded-lg border border-border bg-surface px-3 py-2 text-[13px] leading-relaxed text-text-2">
                {streamText ? richText(streamText) : <span className="text-text-3">…</span>}
              </div>
            </div>
            {toolName && (
              <div className="ml-7 flex items-center gap-1 text-[11px] text-text-3">
                <Wrench size={11} strokeWidth={1.8} />
                {t('chat.readingData')}
              </div>
            )}
          </div>
        )}

        {failure && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-danger/30 bg-danger/5 px-2.5 py-2 text-[11.5px] text-danger">
            <span className="flex-1">{t(`chat.errors.${failure}`, { defaultValue: t('chat.errors.unknown') })}</span>
            {failure !== 'toolsText' && (
              <button type="button" onClick={retry} className="inline-flex items-center gap-1 font-medium hover:underline">
                <RotateCcw size={11} strokeWidth={1.8} />
                {t('chat.retry')}
              </button>
            )}
          </div>
        )}

        <div ref={endRef} />
      </div>

      <div
        className={cn(
          'sticky bottom-0 z-10 mt-auto flex flex-col gap-2 bg-bg/95 pt-2 backdrop-blur lg:bottom-0 lg:pb-1',
          keyboardOpen
            ? 'pb-1'
            : 'pb-[calc(72px_+_env(safe-area-inset-bottom,0px))] lg:pb-1',
        )}
      >
        {attachment && (
          <div className="flex items-center gap-1.5 rounded-[2px] border border-border bg-surface px-2 py-1.5">
            <Paperclip size={12} strokeWidth={1.8} className="shrink-0 text-text-3" />
            <span className="micro shrink-0">{t('chat.attachment')}</span>
            <span className="min-w-0 flex-1 truncate text-[11.5px] text-text-2">
              {attachment.activity.title ?? t(`sports.${attachment.activity.sport}`)}
            </span>
            <span className="shrink-0 text-[11px] text-text-3 num">
              {formatDay(attachment.activity.startAt, i18n.language)}
            </span>
            <button
              type="button"
              onClick={detach}
              disabled={busy}
              aria-label={t('chat.removeAttachment')}
              className="-m-1.5 tap-expand shrink-0 p-1.5 text-text-3 transition-colors hover:text-text disabled:opacity-40"
            >
              <X size={12} strokeWidth={2} />
            </button>
          </div>
        )}
        {pendingImages.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {pendingImages.map((image) => (
              <div
                key={image.id}
                className="relative h-16 w-16 overflow-hidden rounded-[2px] border border-border bg-surface"
              >
                <img
                  src={imageDataUrl(image)}
                  alt={image.name ?? ''}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeImage(image.id)}
                  disabled={busy}
                  aria-label={t('chat.removeImage')}
                  className="absolute right-0 top-0 flex h-7 w-7 items-center justify-center bg-bg/80 text-text-2 transition-colors hover:text-text disabled:opacity-40"
                >
                  <X size={12} strokeWidth={2} />
                </button>
              </div>
            ))}
          </div>
        )}
        {imageNotice && (
          <p role="status" className="text-[11px] text-danger">
            {imageNotice}
          </p>
        )}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
          {quickCommands.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => setDraft(cmd)}
              disabled={busy}
              className="chip shrink-0 disabled:opacity-50"
            >
              {cmd}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-1.5 rounded-md border border-border bg-surface-raised p-1.5 focus-within:border-accent">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={onPickFiles}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!configured || busy}
            aria-label={t('chat.addImage')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-text-3 transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40 sm:h-8 sm:w-8"
          >
            <ImagePlus size={16} strokeWidth={1.8} />
          </button>
          <textarea
            ref={composerRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            rows={1}
            placeholder={t('chat.inputPlaceholder')}
            disabled={!configured}
            className="max-h-32 min-h-[32px] flex-1 resize-none bg-transparent px-1 py-1.5 text-[13px] text-text outline-none placeholder:text-text-3 disabled:opacity-60"
          />
          {busy ? (
            <button
              type="button"
              onClick={stop}
              aria-label={t('chat.stop')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border text-text-2 transition-colors hover:bg-surface-2 sm:h-8 sm:w-8"
            >
              <Square size={12} strokeWidth={2} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void send()}
              aria-label={t('chat.send')}
              disabled={(!draft.trim() && !pendingImages.length) || !configured}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-accent text-bg transition-colors hover:bg-accent-hover disabled:opacity-40 sm:h-8 sm:w-8"
            >
              <Send size={14} strokeWidth={1.8} />
            </button>
          )}
        </div>
      </div>
        </div>
      </div>

      <Sheet
        open={historyOpen}
        onClose={() => {
          setHistoryOpen(false);
          setMobileDeleteThreadId(null);
        }}
        title={t('chat.history')}
        footer={
          <button
            type="button"
            onClick={startNew}
            disabled={busy}
            className="btn-primary h-9 w-full gap-2"
          >
            <Plus size={15} strokeWidth={1.8} />
            {t('chat.newChat')}
          </button>
        }
      >
        <nav className="flex flex-col gap-0.5" aria-label={t('chat.history')}>
          {renderHistoryList(true)}
        </nav>
      </Sheet>

      {pendingDeleteThread && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-5"
          role="alertdialog"
          aria-modal="true"
          aria-label={t('chat.deleteThread')}
        >
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => setPendingDeleteThread(null)}
            className="absolute inset-0"
            style={{ backgroundColor: 'var(--scrim)' }}
          />
          <div className="relative w-full max-w-sm rounded-[2px] border border-border bg-surface p-4 shadow-sheet">
            <h2 className="text-[13.5px] font-semibold text-text">
              {t('chat.deleteThread')}
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-text-2">
              {t('chat.deleteThreadConfirm')}
            </p>
            <p className="mt-1 truncate text-[11.5px] text-text-3">
              {threadDisplayTitle(
                pendingDeleteThread,
                t('chat.newChat'),
                t('chat.imageOnlyTitle'),
              )}
            </p>
            <div className="mt-4 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setPendingDeleteThread(null)}
                className="btn-secondary h-8 px-3 text-[12px]"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={confirmDeleteThread}
                className="inline-flex h-8 items-center justify-center rounded-[2px] bg-danger px-3 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
              >
                {t('chat.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
