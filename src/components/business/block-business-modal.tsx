import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

import { Button } from '@/components/ui/button'

export type BlockBusinessMode = 'block' | 'unblock'

/**
 * Confirmação de bloqueio/desbloqueio de um negócio.
 *
 * Vive aqui, e não na tela de aprovação, porque a MESMA decisão aparece em
 * dois lugares: a fila de verificação (`/admin/verifications/:id`) e as telas
 * de Negócios (`/admin/businesses`). As duas chamam a mesma rota — a da
 * verificação — então a confirmação também é a mesma.
 *
 * O bloqueio é punitivo sobre um negócio já aprovado: o revisor precisa ver o
 * efeito (o negócio volta a `ACTIVE`... e `BLOCKED`: perde acesso às escritas
 * e o agendamento do cliente passa a dar 403) antes de confirmar. O motivo é
 * opcional na API, mas o campo existe porque o que não for registrado na
 * auditoria não pode ser reconstruído depois.
 */
export function BlockBusinessModal({
  mode,
  businessName,
  reason,
  setReason,
  onCancel,
  onConfirm,
  isActing,
}: {
  mode: BlockBusinessMode
  businessName: string
  reason: string
  setReason: (value: string) => void
  onCancel: () => void
  onConfirm: () => void
  isActing: boolean
}) {
  const titleId = useId()
  const descId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const restoreRef = useRef<HTMLElement | null>(null)
  const isBlock = mode === 'block'

  useEffect(() => {
    restoreRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const panel = panelRef.current
    if (panel) {
      const focusable = panel.querySelectorAll<HTMLElement>(
        'button, input, select, textarea'
      )
      ;(focusable[0] ?? panel).focus()
    }
    return () => {
      const prev = restoreRef.current
      if (prev && document.contains(prev)) prev.focus()
    }
  }, [])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isActing) onCancel()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [isActing, onCancel])

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--overlay-scrim)]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isActing) onCancel()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        className="w-full max-w-md rounded-xl border border-border bg-surface-overlay p-5 shadow-xl outline-none"
      >
        <h2 id={titleId} className="text-base font-semibold text-foreground">
          {isBlock ? 'Bloquear negócio' : 'Desbloquear negócio'}
        </h2>
        <p id={descId} className="mt-2 text-sm text-muted-foreground">
          {isBlock
            ? `“${businessName}” será bloqueado: o negócio deixa de aceitar alterações e agendamentos enquanto estiver bloqueado. O titular recebe 403 nas escritas.`
            : `“${businessName}” volta a ficar ativo e volta a aceitar alterações e agendamentos.`}
        </p>

        {isBlock && (
          <div className="mt-4">
            <label className="text-sm font-medium text-foreground mb-1.5 block">
              Motivo do bloqueio
            </label>
            <textarea
              placeholder="Descreva o motivo (opcional)..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              className="block w-full rounded-lg border border-border bg-input-bg px-3 py-2 text-sm text-foreground transition-colors duration-150 hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {reason.length}/500 caracteres — fica registrado na auditoria
            </p>
          </div>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onCancel} disabled={isActing}>
            Cancelar
          </Button>
          <Button
            variant={isBlock ? 'destructive' : 'primary'}
            onClick={onConfirm}
            loading={isActing}
          >
            {isBlock ? 'Bloquear' : 'Desbloquear'}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}
