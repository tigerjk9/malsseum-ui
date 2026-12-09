// 오류를 사용자에게 보여 줄 한국어 안내 문구로 바꾼다.
// 원문(영어 SDK 메시지 등)은 화면에 내보내지 않고 호출한 쪽에서 콘솔에만 남긴다.

export type ErrorKind = 'auth' | 'quota' | 'model' | 'timeout' | 'network' | 'server' | 'unknown'

const MESSAGES: Record<ErrorKind, string> = {
  auth:
    'Gemini API 키가 올바르지 않거나 사용 권한이 없습니다. 오른쪽 위 자물쇠 버튼에서 키를 확인하거나 바꿀 수 있습니다.',
  quota:
    'Gemini 사용량 한도를 넘었습니다. 잠시 후 다시 시도해 주세요. 계속되면 Google AI Studio에서 사용량을 확인해 주세요.',
  model:
    '지금은 AI 모델을 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.',
  timeout:
    '응답이 너무 오래 걸려 중단되었습니다. 잠시 후 다시 시도해 주세요.',
  network:
    '서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.',
  server:
    '서버에서 응답을 받지 못했습니다. 잠시 후 다시 시도해 주세요.',
  unknown:
    '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
}

export function friendlyMessage(kind: ErrorKind): string {
  return MESSAGES[kind]
}

function rawText(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as { cause?: unknown }).cause
    const causeText = cause instanceof Error ? ` ${cause.name} ${cause.message}` : ''
    return `${err.name} ${err.message}${causeText}`
  }
  return typeof err === 'string' ? err : ''
}

function statusOf(err: unknown): number | undefined {
  if (err && typeof err === 'object' && 'status' in err) {
    const s = (err as { status?: unknown }).status
    if (typeof s === 'number') return s
  }
  return undefined
}

/** Gemini SDK·REST·fetch 오류를 종류별로 나눈다. status는 Gemini 응답 코드 기준이다. */
export function classifyError(err: unknown, status?: number): ErrorKind {
  const code = status ?? statusOf(err)
  const text = rawText(err)

  if (code === 429 || /\[429|RESOURCE_EXHAUSTED|quota|rate.?limit|spending cap/i.test(text)) return 'quota'
  if (
    code === 401 || code === 403 ||
    /API key not valid|API_KEY_INVALID|API key expired|PERMISSION_DENIED|\[40[13]|GEMINI_API_KEY/i.test(text)
  ) return 'auth'
  if (code === 404 || /\[404|not found|no longer available|is not supported for/i.test(text)) return 'model'
  if (
    code === 504 || code === 408 ||
    /timeout|timed out|ETIMEDOUT|DEADLINE_EXCEEDED|AbortError|aborted|\[504/i.test(text)
  ) return 'timeout'
  if (/fetch failed|Failed to fetch|NetworkError|network|ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|Load failed/i.test(text)) {
    return 'network'
  }
  if ((code !== undefined && code >= 500) || /\[50[023]|overloaded|UNAVAILABLE|INTERNAL/.test(text)) return 'server'
  return 'unknown'
}

export function toFriendlyMessage(err: unknown, status?: number): string {
  return friendlyMessage(classifyError(err, status))
}

/** 이 앱의 API 라우트가 돌려준 HTTP 상태를 종류로 나눈다. */
export function classifyHttpStatus(status: number): ErrorKind {
  if (status === 401 || status === 403) return 'auth'
  if (status === 429) return 'quota'
  if (status === 504 || status === 408) return 'timeout'
  if (status >= 500) return 'server'
  return 'unknown'
}

/**
 * 실패한 응답에서 보여 줄 문구를 고른다.
 * 서버가 분류해 둔 문구(`kind` 포함)나 400 입력 검증 문구는 그대로 쓰고,
 * 그 밖(HTML 오류 페이지, 원문 오류)은 상태 코드로 안내한다.
 */
export async function readErrorResponse(res: Response): Promise<string> {
  const body: unknown = await res.json().catch(() => null)
  const error = body && typeof body === 'object' ? (body as { error?: unknown }).error : undefined
  const kind = body && typeof body === 'object' ? (body as { kind?: unknown }).kind : undefined
  if (typeof error === 'string' && error) {
    if (typeof kind === 'string') return error
    if (res.status === 400) return error
  }
  if (typeof error === 'string' && error) console.error('[api]', res.status, error)
  return friendlyMessage(classifyHttpStatus(res.status))
}
