import { describe, it, expect, vi } from 'vitest'
import {
  classifyError, classifyHttpStatus, friendlyMessage, readErrorResponse, toFriendlyMessage,
} from '../error-messages'

const sdkError = (msg: string, status?: number) =>
  Object.assign(new Error(`[GoogleGenerativeAI Error]: Error fetching from https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse: ${msg}`), status ? { status } : {})

describe('classifyError', () => {
  it('잘못된 키 → auth', () => {
    expect(classifyError(sdkError('[400 Bad Request] API key not valid. Please pass a valid API key.', 400))).toBe('auth')
  })
  it('권한 없음(403) → auth', () => {
    expect(classifyError(sdkError('[403 Forbidden] Permission denied', 403))).toBe('auth')
  })
  it('서버 키 미설정 → auth', () => {
    expect(classifyError(new Error('GEMINI_API_KEY 환경 변수가 설정되지 않았습니다.'))).toBe('auth')
  })
  it('사용량 초과 → quota', () => {
    expect(classifyError(sdkError('[429 Too Many Requests] Resource has been exhausted', 429))).toBe('quota')
    expect(classifyError(new Error('exceeded its monthly spending cap'))).toBe('quota')
  })
  it('모델 없음 → model', () => {
    expect(classifyError(sdkError('[404 Not Found] models/gemini-x is not found for API version v1beta', 404))).toBe('model')
  })
  it('네트워크 실패 → network', () => {
    expect(classifyError(sdkError('fetch failed'))).toBe('network')
    expect(classifyError(new TypeError('Failed to fetch'))).toBe('network')
  })
  it('시간 초과 → timeout', () => {
    const abort = new Error('This operation was aborted')
    abort.name = 'AbortError'
    expect(classifyError(abort)).toBe('timeout')
  })
  it('과부하(503) → server', () => {
    expect(classifyError(sdkError('[503 Service Unavailable] The model is overloaded.', 503))).toBe('server')
  })
  it('알 수 없는 값 → unknown', () => {
    expect(classifyError(new Error('Gemini가 유효한 JSON을 반환하지 않았습니다.'))).toBe('unknown')
    expect(classifyError(undefined)).toBe('unknown')
  })
})

describe('toFriendlyMessage', () => {
  it('영어 원문을 노출하지 않고 한국어 안내를 돌려준다', () => {
    const msg = toFriendlyMessage(sdkError('[400 Bad Request] API key not valid', 400))
    expect(msg).toMatch(/자물쇠 버튼/)
    expect(msg).not.toMatch(/GoogleGenerativeAI|API key not valid/)
  })
})

describe('classifyHttpStatus', () => {
  it('앱 API 상태 코드를 분류한다', () => {
    expect(classifyHttpStatus(401)).toBe('auth')
    expect(classifyHttpStatus(429)).toBe('quota')
    expect(classifyHttpStatus(504)).toBe('timeout')
    expect(classifyHttpStatus(502)).toBe('server')
    expect(classifyHttpStatus(404)).toBe('unknown')
  })
})

describe('readErrorResponse', () => {
  const res = (status: number, body: unknown) => ({
    status,
    json: async () => {
      if (body === undefined) throw new SyntaxError('Unexpected token <')
      return body
    },
  }) as unknown as Response

  it('서버가 분류한 문구(kind 포함)는 그대로 쓴다', async () => {
    expect(await readErrorResponse(res(502, { error: '분류된 안내', kind: 'quota' }))).toBe('분류된 안내')
  })
  it('400 입력 검증 문구는 그대로 쓴다', async () => {
    expect(await readErrorResponse(res(400, { error: 'q 파라미터 필요' }))).toBe('q 파라미터 필요')
  })
  it('원문 오류는 상태 코드 안내로 바꾼다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await readErrorResponse(res(502, { error: 'fetch failed' }))).toBe(friendlyMessage('server'))
  })
  it('HTML 오류 페이지(504)도 안내로 바꾼다', async () => {
    expect(await readErrorResponse(res(504, undefined))).toBe(friendlyMessage('timeout'))
  })
})
