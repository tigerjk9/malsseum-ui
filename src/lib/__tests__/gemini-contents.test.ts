import { describe, it, expect } from 'vitest'
import { buildGeminiContents } from '../gemini'
import type { ChatMessage } from '../types'

const msg = (id: string, role: ChatMessage['role'], content: string, extra: Partial<ChatMessage> = {}): ChatMessage =>
  ({ id, role, content, verses: [], suggestions: [], ...extra })

describe('buildGeminiContents', () => {
  it('user/model 역할로 바꾼다', () => {
    const out = buildGeminiContents([msg('1', 'user', '안녕'), msg('2', 'assistant', '반갑습니다')])
    expect(out.map(c => c.role)).toEqual(['user', 'model'])
  })

  it('오류 안내 말풍선은 빼고, 이어진 user 턴은 하나로 합친다', () => {
    const out = buildGeminiContents([
      msg('1', 'user', '첫 질문'),
      msg('2', 'assistant', '오류 안내', { isError: true }),
      msg('3', 'user', '다시 질문'),
    ])
    expect(out).toHaveLength(1)
    expect(out[0].role).toBe('user')
    expect(out[0].parts[0]).toEqual({ text: '첫 질문\n\n다시 질문' })
  })

  it('스트리밍 중인 메시지는 제외', () => {
    const out = buildGeminiContents([msg('1', 'user', '질문'), msg('2', 'assistant', '', { isStreaming: true })])
    expect(out).toHaveLength(1)
  })
})
