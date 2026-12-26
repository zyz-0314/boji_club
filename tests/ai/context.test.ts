import { describe, expect, it } from 'vitest';
import { buildContextMessages, isSmallTalk } from '../../src/core/ai/context';
import {
  buildCoachSystemPrompt,
  maxTokensForReplyLength,
  replyLengthLevel,
} from '../../src/core/ai/prompts/coach.v1';
import type { AthleteProfile } from '../../src/core/models/profile';
import { fixtureActivities, fixtureRunning } from '../fixtures/activities';

describe('small talk detection', () => {
  it('treats greetings and acknowledgements as small talk', () => {
    for (const text of ['你好', '你好呀！', '您好', 'Hi', 'hello~', '在吗？', '谢谢', '好的']) {
      expect(isSmallTalk(text), text).toBe(true);
    }
  });

  it('does not swallow real training questions', () => {
    for (const text of ['你好，帮我看看昨天那次跑', '复盘最近一场比赛', '下周怎么排', '最近状态如何']) {
      expect(isSmallTalk(text), text).toBe(false);
    }
  });
});

describe('context messages', () => {
  it('skips the data blocks for small talk', () => {
    const messages = buildContextMessages({ lastUserMessage: '你好' });
    expect(messages).toHaveLength(3);
    expect(messages[0].content).toContain('本轮没有提供任何工具');
    expect(messages[0].content).toContain('不要输出 <tool_call>');
    expect(messages[1].content).toContain('运动员档案');
    expect(messages[2].content).toContain('寒暄');
    expect(messages[2].content).not.toContain('最近训练');
  });

  it('injects the athlete profile and recent training for a real question', () => {
    const profile: AthleteProfile = {
      schemaVersion: 2,
      nickname: '一政',
      primarySport: 'running',
      trainingDays: [1, 3, 5, 6],
      constraints: '右膝髌腱敏感',
      body: { birthYear: 1990, heightCm: 178, weightKg: 68.5, restingHr: 52, maxHr: 191 },
    };
    const messages = buildContextMessages({
      lastUserMessage: '帮我复盘最近的训练',
      profile,
      activities: fixtureActivities,
    });
    expect(messages).toHaveLength(3);
    expect(messages[1].content).toContain('主项 跑步');
    expect(messages[1].content).toContain('右膝髌腱敏感');
    expect(messages[1].content).not.toContain('BMI');
    expect(messages[2].content).toContain('最近训练');
  });

  it('tells the coach not to invent an empty profile', () => {
    const messages = buildContextMessages({
      lastUserMessage: '下周怎么排',
      profile: { schemaVersion: 2 },
      activities: [],
    });
    expect(messages[1].content).toContain('尚未填写运动档案');
    expect(messages[1].content).toContain('不要编造');
  });

  it('passes the reply length into the system prompt', () => {
    const short = buildContextMessages({ replyLength: 1, lastUserMessage: '下周怎么排' })[0].content;
    const long = buildContextMessages({ replyLength: 5, lastUserMessage: '下周怎么排' })[0].content;
    expect(short).toContain('极简');
    expect(long).toContain('详尽');
  });
});

describe('activity attachment', () => {
  const activity = fixtureRunning;

  it('injects the full detail on the first attached turn', () => {
    const messages = buildContextMessages({
      lastUserMessage: '复盘这次运动',
      attachment: { activity, detailed: true },
    });
    const block = messages[messages.length - 1].content;
    expect(block).toContain('用户附加的活动');
    expect(block).toContain('滨江轻松跑');
    expect(block).toContain('<attachment>');
  });

  it('falls back to a compact reference afterwards', () => {
    const messages = buildContextMessages({
      lastUserMessage: '那最后两公里呢',
      attachment: { activity, detailed: false },
    });
    const block = messages[messages.length - 1].content;
    expect(block).toContain(`id=${activity.id}`);
    expect(block).toContain('get_activity');
    expect(block).not.toContain('<attachment>');
  });

  it('does not inject an attachment for small talk', () => {
    const messages = buildContextMessages({
      lastUserMessage: '你好',
      attachment: { activity, detailed: true },
    });
    expect(messages.some((message) => message.content.includes('用户附加的活动'))).toBe(false);
  });
});

describe('reply length', () => {
  it('maps every level to a label and an output cap', () => {
    expect(replyLengthLevel(undefined).label).toBe('标准');
    expect(maxTokensForReplyLength(1)).toBe(400);
    expect(maxTokensForReplyLength(3)).toBe(1200);
    expect(maxTokensForReplyLength(5)).toBe(2400);
  });

  it('clamps out-of-range values', () => {
    expect(maxTokensForReplyLength(0)).toBe(400);
    expect(maxTokensForReplyLength(9)).toBe(2400);
  });

  it('tells the model that tools are unavailable on small-talk turns', () => {
    const noTools = buildCoachSystemPrompt('scientific', 3, {}, false);
    const withTools = buildCoachSystemPrompt('scientific', 3, {}, true);
    expect(noTools).toContain('本轮没有提供任何工具');
    expect(noTools).toContain('不要输出 <tool_call>');
    expect(withTools).not.toContain('本轮没有提供任何工具');
  });

  it('keeps greeting behaviour in the base prompt', () => {
    const prompt = buildCoachSystemPrompt('scientific', 3);
    expect(prompt).toContain('对话节奏');
    expect(prompt).toContain('不要罗列数据');
  });

  it('injects custom identity and instructions', () => {
    const prompt = buildCoachSystemPrompt('scientific', 3, {
      coachName: '阿博',
      addressAs: '队长',
      persona: '前中长跑运动员',
      customInstructions: '右膝敏感，避免连续高强度',
      askWhenInsufficient: false,
    });
    expect(prompt).toContain('阿博');
    expect(prompt).toContain('队长');
    expect(prompt).toContain('前中长跑运动员');
    expect(prompt).toContain('右膝敏感');
    expect(prompt).toContain('不要追问');
  });

  it('falls back to neutral defaults', () => {
    const prompt = buildCoachSystemPrompt();
    expect(prompt).toContain('Boji 教练');
    expect(prompt).toContain('直接称呼用户为「你」');
    expect(prompt).toContain('最多 2 个问题');
  });
});
