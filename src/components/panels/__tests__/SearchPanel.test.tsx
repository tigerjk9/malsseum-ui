import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SearchPanel from '../SearchPanel'

global.fetch = vi.fn()
beforeEach(() => vi.clearAllMocks())

describe('SearchPanel', () => {
  it('초기 안내 문구', () => {
    render(<SearchPanel onPickVerse={vi.fn()} />)
    expect(screen.getByPlaceholderText(/검색어/)).toBeInTheDocument()
  })

  it('검색 버튼 클릭 시 /api/search 호출', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        query: '용서',
        results: [
          {
            ref: { book: '1John', chapter: 1, verse: 9, translation: 'KRV' },
            text: '만일 우리가 우리 죄를 자백하면',
            bookNameKo: '요한일서',
          },
        ],
      }),
    } as Response)

    render(<SearchPanel onPickVerse={vi.fn()} />)
    await userEvent.type(screen.getByPlaceholderText(/검색어/), '용서')
    fireEvent.click(screen.getByRole('button', { name: /검색/ }))

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('q=%EC%9A%A9%EC%84%9C'),
        expect.objectContaining({ headers: expect.any(Object) })
      )
    })
    await waitFor(() => {
      expect(screen.getByText(/만일 우리가 우리 죄를 자백하면/)).toBeInTheDocument()
    })
  })

  it('빈 검색어는 호출 안 됨', () => {
    render(<SearchPanel onPickVerse={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /검색/ }))
    expect(fetch).not.toHaveBeenCalled()
  })

  it('결과 클릭 시 onPickVerse 호출', async () => {
    const onPickVerse = vi.fn()
    const verse = {
      ref: { book: '1John', chapter: 1, verse: 9, translation: 'KRV' as const },
      text: '만일 우리가 우리 죄를 자백하면',
      bookNameKo: '요한일서',
    }
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ query: '용서', results: [verse] }),
    } as Response)

    render(<SearchPanel onPickVerse={onPickVerse} />)
    await userEvent.type(screen.getByPlaceholderText(/검색어/), '용서')
    fireEvent.click(screen.getByRole('button', { name: /검색/ }))

    await waitFor(() => {
      expect(screen.getByText(/만일 우리가 우리 죄를 자백하면/)).toBeInTheDocument()
    })
    fireEvent.click(screen.getByText(/만일 우리가 우리 죄를 자백하면/).closest('button')!)
    expect(onPickVerse).toHaveBeenCalledWith(verse)
  })

  it('API 실패 시 원문 대신 한국어 안내 표시', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => ({ error: '[GoogleGenerativeAI Error]: fetch failed' }),
    } as Response)

    render(<SearchPanel onPickVerse={vi.fn()} />)
    await userEvent.type(screen.getByPlaceholderText(/검색어/), '용서')
    fireEvent.click(screen.getByRole('button', { name: /검색/ }))

    await waitFor(() => {
      expect(screen.getByText(/서버에서 응답을 받지 못했습니다/)).toBeInTheDocument()
    })
    expect(screen.queryByText(/GoogleGenerativeAI/)).not.toBeInTheDocument()
  })

  it('키 오류(401)면 자물쇠 버튼 안내', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ error: 'API 키 또는 관리자 인증이 필요합니다.' }),
    } as Response)

    render(<SearchPanel onPickVerse={vi.fn()} geminiKey="AIzaFAKE" />)
    await userEvent.type(screen.getByPlaceholderText(/검색어/), '용서')
    fireEvent.click(screen.getByRole('button', { name: /검색/ }))

    expect(await screen.findByText(/자물쇠 버튼/)).toBeInTheDocument()
  })

  it('"주제로 검색" 토글 → THEMES 매칭, fetch 호출 없음', async () => {
    render(<SearchPanel onPickVerse={vi.fn()} />)
    fireEvent.click(screen.getByRole('tab', { name: /주제로 검색/ }))
    await userEvent.type(screen.getByPlaceholderText(/주제 키워드/), '용서')
    fireEvent.click(screen.getByRole('button', { name: /검색/ }))
    expect(await screen.findByText(/마태복음 6:14/)).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('주제 모드 결과 클릭 → /api/verse 호출 후 onPickVerse', async () => {
    const onPickVerse = vi.fn()
    const verse = {
      ref: { book: '1John', chapter: 4, verse: 8, translation: 'KRV' as const },
      text: '사랑하지 아니하는 자는 하나님을 알지 못하나니',
      bookNameKo: '요한일서',
    }
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => verse,
    } as Response)

    render(<SearchPanel onPickVerse={onPickVerse} />)
    fireEvent.click(screen.getByRole('tab', { name: /주제로 검색/ }))
    await userEvent.type(screen.getByPlaceholderText(/주제 키워드/), '사랑')
    fireEvent.click(screen.getByRole('button', { name: /검색/ }))
    fireEvent.click(await screen.findByRole('button', { name: '요한일서 4:8' }))
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/verse?ref=1John:4:8&translation=KRV')
      )
      expect(onPickVerse).toHaveBeenCalledWith(verse)
    })
  })

  it('주제 모드 매칭 없음 → 안내 문구', async () => {
    render(<SearchPanel onPickVerse={vi.fn()} />)
    fireEvent.click(screen.getByRole('tab', { name: /주제로 검색/ }))
    await userEvent.type(screen.getByPlaceholderText(/주제 키워드/), 'zzznotfound')
    fireEvent.click(screen.getByRole('button', { name: /검색/ }))
    expect(await screen.findByText(/일치하는 주제가 없습니다/)).toBeInTheDocument()
  })
})
