import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { AdminVerificationSummary } from '@/types/admin'

/**
 * Tela de revisão da solicitação — a ação de BLOQUEAR.
 *
 * O que este arquivo trava:
 *
 * 1. `PENDING` oferece Aprovar/Rejeitar e nada de bloqueio (não há negócio
 *    para bloquear antes da aprovação).
 * 2. Depois do aceite, a tela NÃO volta para a fila: o revisor precisa ver,
 *    no mesmo lugar, a ação de bloquear o negócio que acabou de aprovar.
 * 3. `APPROVED` oferece "Bloquear Negócio" — inclusive no painel de SUPORTE,
 *    que é onde a aprovação também acontece.
 * 4. O bloqueio exige confirmação e leva o motivo para a API.
 */

const getVerification = vi.fn()
const approveVerification = vi.fn()
const blockBusiness = vi.fn()
const unblockBusiness = vi.fn()
const getBusinessDetail = vi.fn()

vi.mock('@/services/api/admin', () => ({
  adminApi: {
    getVerification: (...a: unknown[]) => getVerification(...a),
    approveVerification: (...a: unknown[]) => approveVerification(...a),
    blockBusiness: (...a: unknown[]) => blockBusiness(...a),
    unblockBusiness: (...a: unknown[]) => unblockBusiness(...a),
    getBusinessDetail: (...a: unknown[]) => getBusinessDetail(...a),
  },
}))

const notifySuccess = vi.fn()
const notifyError = vi.fn()
vi.mock('@/lib/notify', () => ({
  notify: {
    success: (...a: unknown[]) => notifySuccess(...a),
    error: (...a: unknown[]) => notifyError(...a),
  },
}))

import AdminVerificationDetailPage from './verification-detail'

function summary(
  overrides: Partial<AdminVerificationSummary> = {},
): AdminVerificationSummary {
  return {
    verificationId: 'verif_1',
    ownerUserId: 'user_1',
    ownerName: 'Titular',
    status: 'PENDING',
    businessType: 'COMPANY',
    document: '04252011000110',
    tradeName: 'Barbearia Teste',
    legalName: 'Barbearia Teste LTDA',
    categoryId: 'cat_1',
    attemptCount: 1,
    submittedAt: new Date().toISOString(),
    expiresAt: null,
    documents: [],
    approvedBusinessId: null,
    approvedBusinessStatus: null,
    approvedBusinessBlockedReason: null,
    rejectionReason: null,
    rejectionComment: null,
    ...overrides,
  }
}

function renderDetail(options: { supportMode?: boolean } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/verifications/verif_1']}>
        <Routes>
          <Route
            path="/admin/verifications/:id"
            element={
              <AdminVerificationDetailPage
                supportMode={options.supportMode}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AdminVerificationDetailPage — bloqueio do negócio aprovado', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getBusinessDetail.mockResolvedValue(null)
  })

  afterEach(() => {
    cleanup()
  })

  it('não oferece bloqueio enquanto a solicitação está pendente', async () => {
    getVerification.mockResolvedValue(summary({ status: 'PENDING' }))

    renderDetail()

    expect(
      await screen.findByRole('button', { name: /Aprovar/i }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: /Rejeitar/i })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Bloquear Negócio/i })).toBeNull()
  })

  it('depois do aceite a tela permanece e passa a oferecer o bloqueio', async () => {
    getVerification.mockResolvedValue(summary({ status: 'PENDING' }))
    approveVerification.mockImplementation(async () => {
      // O backend devolve a solicitação já aprovada: o refetch da tela é o que
      // troca o painel "Ações" de Aprovar para Bloquear.
      getVerification.mockResolvedValue(
        summary({
          status: 'APPROVED',
          approvedBusinessId: 'biz_1',
          approvedBusinessStatus: 'ACTIVE',
        }),
      )
      return {
        verificationId: 'verif_1',
        businessId: 'biz_1',
        locationId: 'loc_1',
      }
    })

    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: /Aprovar/i }))

    await waitFor(() => expect(approveVerification).toHaveBeenCalledWith('verif_1'))

    // A fila não substitui a tela: é nela que o revisor bloqueia o negócio.
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Bloquear Negócio/i }),
      ).toBeTruthy(),
    )
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.stringContaining('biz_1'),
    )
  })

  it('oferece bloqueio para a solicitação já aprovada', async () => {
    getVerification.mockResolvedValue(
      summary({
        status: 'APPROVED',
        approvedBusinessId: 'biz_1',
        approvedBusinessStatus: 'ACTIVE',
      }),
    )

    renderDetail()

    expect(
      await screen.findByRole('button', { name: /Bloquear Negócio/i }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: /Desbloquear Negócio/i }),
    ).toBeNull()
  })

  it('oferece desbloqueio quando o negócio já está bloqueado', async () => {
    getVerification.mockResolvedValue(
      summary({
        status: 'APPROVED',
        approvedBusinessId: 'biz_1',
        approvedBusinessStatus: 'BLOCKED',
      }),
    )

    renderDetail()

    expect(
      await screen.findByRole('button', { name: /Desbloquear Negócio/i }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: /^Bloquear Negócio$/i }),
    ).toBeNull()
  })

  it('o painel de suporte também oferece o bloqueio', async () => {
    getVerification.mockResolvedValue(
      summary({
        status: 'APPROVED',
        approvedBusinessId: 'biz_1',
        approvedBusinessStatus: 'ACTIVE',
      }),
    )

    renderDetail({ supportMode: true })

    expect(
      await screen.findByRole('button', { name: /Bloquear Negócio/i }),
    ).toBeTruthy()
  })

  it('pede confirmação e envia o motivo do bloqueio', async () => {
    getVerification.mockResolvedValue(
      summary({
        status: 'APPROVED',
        approvedBusinessId: 'biz_1',
        approvedBusinessStatus: 'ACTIVE',
      }),
    )
    blockBusiness.mockResolvedValue({ businessId: 'biz_1', status: 'BLOCKED' })

    renderDetail()

    fireEvent.click(
      await screen.findByRole('button', { name: /Bloquear Negócio/i }),
    )

    const dialog = await screen.findByRole('dialog')
    const textarea = dialog.querySelector('textarea')
    expect(textarea).toBeTruthy()
    fireEvent.change(textarea!, { target: { value: 'Documento falso' } })

    const confirm = screen.getByRole('button', { name: /^Bloquear$/i })
    fireEvent.click(confirm)

    await waitFor(() =>
      expect(blockBusiness).toHaveBeenCalledWith('verif_1', {
        reason: 'Documento falso',
      }),
    )
  })
})
