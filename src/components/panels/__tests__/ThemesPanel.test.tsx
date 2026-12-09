import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ThemesPanel from '../ThemesPanel'

global.fetch = vi.fn()

// 주제를 누르면 먼저 /api/search 로 관련 구절을 찾고,
// 실패하거나 0건이면 큐레이션 구절을 보여 준다.
beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({ results: [] }),
  } as Response)
})

describe('ThemesPanel', () => {
  it('12개 주제 칩 렌더링', () => {
    render(<ThemesPanel onPickTheme={vi.fn()} />)
    expect(screen.getByText('사랑')).toBeInTheDocument()
    expect(screen.getByText('용서')).toBeInTheDocument()
    expect(screen.getByText('순종')).toBeInTheDocument()
  })

  it('주제 클릭 → 검색 0건이면 큐레이션 본문 목록 노출', async () => {
    render(<ThemesPanel onPickTheme={vi.fn()} />)
    fireEvent.click(screen.getByText('사랑'))
    expect(screen.getByText(/← 주제 목록/)).toBeInTheDocument()
    expect(await screen.findByText(/요한일서 4:8/)).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/search?q='),
      expect.objectContaining({ headers: expect.any(Object) })
    )
  })

  it('검색 실패 시에도 큐레이션 본문 노출', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    render(<ThemesPanel onPickTheme={vi.fn()} />)
    fireEvent.click(screen.getByText('사랑'))
    expect(await screen.findByText(/요한일서 4:8/)).toBeInTheDocument()
  })

  it('검색 결과가 있으면 RAG 구절 노출', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        results: [{
          ref: { book: 'John', chapter: 3, verse: 16, translation: 'KRV' },
          text: '하나님이 세상을 이처럼 사랑하사',
          bookNameKo: '요한복음',
        }],
      }),
    } as Response)
    render(<ThemesPanel onPickTheme={vi.fn()} />)
    fireEvent.click(screen.getByText('사랑'))
    expect(await screen.findByText(/하나님이 세상을 이처럼 사랑하사/)).toBeInTheDocument()
    expect(screen.queryByText(/큐레이션 구절/)).not.toBeInTheDocument()
  })

  it('뒤로 버튼 → 주제 목록 복귀', async () => {
    render(<ThemesPanel onPickTheme={vi.fn()} />)
    fireEvent.click(screen.getByText('사랑'))
    await screen.findByText(/요한일서 4:8/)
    fireEvent.click(screen.getByText(/← 주제 목록/))
    expect(screen.getByText('사랑')).toBeInTheDocument()
    expect(screen.queryByText(/요한일서 4:8/)).not.toBeInTheDocument()
  })

  it('본문 클릭 → onPickTheme(prompt) 호출', async () => {
    const onPickTheme = vi.fn()
    render(<ThemesPanel onPickTheme={onPickTheme} />)
    fireEvent.click(screen.getByText('사랑'))
    const verseBtn = (await screen.findByText(/요한일서 4:8/)).closest('button')!
    fireEvent.click(verseBtn)
    await waitFor(() => {
      expect(onPickTheme).toHaveBeenCalledWith(expect.stringContaining('사랑'))
    })
    expect(onPickTheme).toHaveBeenCalledWith(
      expect.stringContaining('요한일서 4:8')
    )
  })
})
