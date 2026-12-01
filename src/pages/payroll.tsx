import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { BadgeDollarSign, CheckCircle2, Clock3, FileText, ReceiptText } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useActiveBusiness } from '@/app/hooks/use-active-business'
import { useSession } from '@/app/providers/session'
import { payrollApi } from '@/services/api/payroll'
import { Button } from '@/components/ui/button'
import { PageContent, PageHeader, PageTitle } from '@/components/ui/page'
import { CardSkeleton } from '@/components/ui/skeleton'
import { useConfirm } from '@/components/ui/use-confirm'
import { notify } from '@/lib/notify'
import type { PayrollEmployee, PayrollPaymentMethod, PayrollPaymentRecord } from '@/types/payroll'

type Draft = { salary: string; target: string; bonusPercent: string }

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const roleLabel = { MANAGER: 'Gerente', EMPLOYEE: 'Funcionário' } as const
const methodLabel: Record<PayrollPaymentMethod, string> = {
  PIX: 'PIX',
  BANK_TRANSFER: 'Transferência',
  CASH: 'Dinheiro',
}

function centsInput(cents: number): string {
  return (cents / 100).toFixed(2)
}

function parseCents(value: string): number | null {
  const normalized = value.trim().replace(',', '.')
  if (!normalized || !/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const cents = Math.round(Number(normalized) * 100)
  return Number.isSafeInteger(cents) ? cents : null
}

function monthValue(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`
}

function formatPeriod(year: number, month: number): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)))
}

function makeDraft(employee: PayrollEmployee): Draft {
  return {
    salary: centsInput(employee.compensation.monthlySalaryCents),
    target: centsInput(employee.compensation.monthlyTargetCents),
    bonusPercent: String(employee.compensation.bonusPercent),
  }
}

export default function PayrollPage() {
  const queryClient = useQueryClient()
  const { session } = useSession()
  const { businessId, business } = useActiveBusiness()
  const today = new Date()
  const [periodValue, setPeriodValue] = useState(monthValue(today.getFullYear(), today.getMonth() + 1))
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [methods, setMethods] = useState<Record<string, PayrollPaymentMethod>>({})
  const [receipt, setReceipt] = useState<PayrollPaymentRecord | null>(null)
  const { confirm, confirmDialog } = useConfirm()
  const [year, month] = periodValue.split('-').map(Number)

  const ownMemberships = session?.businesses.find((item) => item.id === businessId)?.memberships ?? []
  const isOwner = ownMemberships.some((membership) => membership.role === 'OWNER')

  const payrollQuery = useQuery({
    queryKey: ['payroll', businessId, year, month],
    queryFn: () => payrollApi.get(businessId!, year, month),
    enabled: !!businessId && isOwner,
  })

  useEffect(() => {
    if (!payrollQuery.data) return
    setDrafts(Object.fromEntries(payrollQuery.data.employees.map((employee) => [employee.userId, makeDraft(employee)])))
  }, [payrollQuery.data])

  const refreshPayroll = () =>
    queryClient.invalidateQueries({ queryKey: ['payroll', businessId] })

  const saveMutation = useMutation({
    mutationFn: ({ userId, draft }: { userId: string; draft: Draft }) => {
      const monthlySalaryCents = parseCents(draft.salary)
      const monthlyTargetCents = parseCents(draft.target)
      const bonusPercent = Number(draft.bonusPercent.replace(',', '.'))
      if (monthlySalaryCents === null || monthlyTargetCents === null || !Number.isFinite(bonusPercent) || bonusPercent < 0 || bonusPercent > 100) {
        throw new Error('Informe valores válidos para salário, meta e percentual de bônus.')
      }
      return payrollApi.setCompensation(businessId!, userId, {
        monthlySalaryCents,
        monthlyTargetCents,
        bonusPercent,
      })
    },
    onSuccess: () => {
      void refreshPayroll()
      notify.success('Remuneração salva')
    },
    onError: (error: unknown) => notify.error(error),
  })

  const paymentMutation = useMutation({
    mutationFn: (payload: { userId: string; year: number; month: number; paymentMethod: PayrollPaymentMethod }) =>
      payrollApi.simulatePayment(businessId!, payload),
    onSuccess: () => {
      void refreshPayroll()
      notify.success('Pagamento demonstrativo registrado')
    },
    onError: (error: unknown) => notify.error(error),
  })

  const totals = useMemo(() => {
    const employees = payrollQuery.data?.employees ?? []
    return {
      payrollCents: employees.reduce((sum, employee) => sum + employee.totalCents, 0),
      revenueCents: employees.reduce((sum, employee) => sum + employee.revenueCents, 0),
      paidCount: employees.filter((employee) => employee.payment).length,
    }
  }, [payrollQuery.data?.employees])

  const requestPayment = async (employee: PayrollEmployee) => {
    const paymentMethod = methods[employee.userId] ?? 'PIX'
    const approved = await confirm({
      title: 'Registrar pagamento demonstrativo?',
      description: `${employee.name}: ${money.format(employee.totalCents / 100)} por ${methodLabel[paymentMethod]} em ${formatPeriod(year, month)}. Nenhum dinheiro será transferido.`,
      confirmLabel: 'Confirmar simulação',
    })
    if (approved) paymentMutation.mutate({ userId: employee.userId, year, month, paymentMethod })
  }

  if (!isOwner) return <Navigate to="/dashboard" replace />

  return (
    <>
      <PageHeader>
        <div>
          <PageTitle>Folha de pagamento</PageTitle>
          <p className="text-xs text-muted-foreground">{business?.name} · simulação demonstrativa</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Período
          <input
            aria-label="Período da folha"
            type="month"
            value={periodValue}
            onChange={(event) => setPeriodValue(event.target.value)}
            className="rounded-lg border border-border bg-muted px-3 py-2 text-foreground"
          />
        </label>
      </PageHeader>

      <PageContent className="space-y-6">
        <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">
          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p>Os pagamentos são apenas demonstrativos: o Agendaqui não envia PIX, não movimenta dinheiro e não calcula encargos trabalhistas.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <SummaryCard icon={<BadgeDollarSign />} label="Total previsto" value={money.format(totals.payrollCents / 100)} />
          <SummaryCard icon={<Clock3 />} label="Receita atribuída" value={money.format(totals.revenueCents / 100)} />
          <SummaryCard icon={<CheckCircle2 />} label="Simulações registradas" value={`${totals.paidCount} de ${payrollQuery.data?.employees.length ?? 0}`} />
        </div>

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Salário, meta e bônus</h2>
            <p className="mt-1 text-sm text-muted-foreground">O bônus percentual incide somente sobre a receita acima da meta individual.</p>
          </div>

          {payrollQuery.isLoading ? (
            <div className="grid gap-3 lg:grid-cols-2"><CardSkeleton /><CardSkeleton /></div>
          ) : payrollQuery.isError ? (
            <div className="rounded-xl border border-border p-5 text-sm text-muted-foreground">
              Não foi possível carregar a folha. <Button className="ml-2" size="sm" variant="outline" onClick={() => void payrollQuery.refetch()}>Tentar novamente</Button>
            </div>
          ) : payrollQuery.data?.employees.length ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {payrollQuery.data.employees.map((employee) => {
                const draft = drafts[employee.userId] ?? makeDraft(employee)
                const alreadyPaid = !!employee.payment
                return (
                  <article key={employee.userId} className="rounded-xl border border-border bg-surface p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-foreground">{employee.name}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">{employee.position || roleLabel[employee.role]} · {roleLabel[employee.role]}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs ${employee.active ? 'bg-success-soft text-success-soft-fg' : 'bg-muted text-muted-foreground'}`}>
                        {employee.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <MoneyField label="Salário mensal" value={draft.salary} onChange={(salary) => setDrafts((current) => ({ ...current, [employee.userId]: { ...draft, salary } }))} />
                      <MoneyField label="Meta mensal" value={draft.target} onChange={(target) => setDrafts((current) => ({ ...current, [employee.userId]: { ...draft, target } }))} />
                      <label className="block text-xs text-muted-foreground">
                        Bônus (%)
                        <input type="number" min="0" max="100" step="0.01" value={draft.bonusPercent} onChange={(event) => setDrafts((current) => ({ ...current, [employee.userId]: { ...draft, bonusPercent: event.target.value } }))} className="mt-1.5 w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground" />
                      </label>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-muted/60 p-3 text-sm sm:grid-cols-4">
                      <Amount label="Receita no período" value={employee.revenueCents} />
                      <Amount label="Meta" value={employee.compensation.monthlyTargetCents} />
                      <Amount label={`Bônus (${employee.compensation.bonusPercent}%)`} value={employee.bonusCents} />
                      <Amount label="Total simulado" value={employee.totalCents} strong />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <Button size="sm" variant="outline" loading={saveMutation.isPending} onClick={() => saveMutation.mutate({ userId: employee.userId, draft })}>
                        Salvar remuneração
                      </Button>
                      <div className="flex flex-wrap items-center gap-2">
                        <select aria-label={`Forma de pagamento de ${employee.name}`} value={methods[employee.userId] ?? 'PIX'} onChange={(event) => setMethods((current) => ({ ...current, [employee.userId]: event.target.value as PayrollPaymentMethod }))} disabled={alreadyPaid} className="rounded-lg border border-border bg-muted px-2.5 py-2 text-xs text-foreground">
                          {Object.entries(methodLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                        <Button size="sm" loading={paymentMutation.isPending} disabled={alreadyPaid || employee.totalCents <= 0} onClick={() => void requestPayment(employee)}>
                          {alreadyPaid ? 'Simulação registrada' : 'Simular pagamento'}
                        </Button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-border p-8 text-center text-sm text-muted-foreground">Cadastre funcionários ou gerentes na aba Equipe para configurar a folha.</div>
          )}
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Histórico de pagamentos simulados</h2>
            <p className="mt-1 text-sm text-muted-foreground">Os valores ficam registrados como uma fotografia do cálculo confirmado.</p>
          </div>
          {payrollQuery.data?.history.length ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="px-4 py-3">Período</th><th className="px-4 py-3">Pessoa</th><th className="px-4 py-3">Forma</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Registro</th><th className="px-4 py-3"></th></tr></thead>
                <tbody>
                  {payrollQuery.data.history.map((record) => (
                    <tr key={record.id} className="border-t border-border">
                      <td className="px-4 py-3 capitalize">{formatPeriod(record.periodYear, record.periodMonth)}</td>
                      <td className="px-4 py-3 font-medium text-foreground">{record.employeeName}</td>
                      <td className="px-4 py-3">{methodLabel[record.paymentMethod]}</td>
                      <td className="px-4 py-3 font-medium text-foreground">{money.format(record.totalCents / 100)}</td>
                      <td className="px-4 py-3">{new Date(record.paidAt).toLocaleDateString('pt-BR')}</td>
                      <td className="px-4 py-3"><Button size="sm" variant="ghost" onClick={() => setReceipt(record)}><ReceiptText className="h-4 w-4" /> Comprovante</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="rounded-xl border border-border p-5 text-sm text-muted-foreground">Nenhum pagamento simulado registrado.</div>}
        </section>
      </PageContent>
      {confirmDialog}
      {receipt && <ReceiptDialog record={receipt} onClose={() => setReceipt(null)} />}
    </>
  )
}

function SummaryCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <div className="rounded-xl border border-border bg-surface p-4"><div className="flex items-center gap-2 text-xs text-muted-foreground">{icon}{label}</div><p className="mt-2 text-xl font-semibold text-foreground">{value}</p></div>
}

function MoneyField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="block text-xs text-muted-foreground">{label}<input type="number" min="0" step="0.01" value={value} onChange={(event) => onChange(event.target.value)} className="mt-1.5 w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground" /></label>
}

function Amount({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) {
  return <div><p className="text-[11px] text-muted-foreground">{label}</p><p className={`mt-1 ${strong ? 'font-semibold text-foreground' : 'text-foreground'}`}>{money.format(value / 100)}</p></div>
}

function ReceiptDialog({ record, onClose }: { record: PayrollPaymentRecord; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section role="dialog" aria-modal="true" aria-labelledby="payroll-receipt-title" className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-wide text-primary">Agendaqui · demonstrativo</p><h2 id="payroll-receipt-title" className="mt-1 text-lg font-semibold text-foreground">Comprovante de pagamento</h2></div><button className="btn-ghost" onClick={onClose} aria-label="Fechar comprovante">×</button></div>
        <div className="mt-5 space-y-3 text-sm">
          <ReceiptLine label="Pessoa" value={record.employeeName} />
          <ReceiptLine label="Período" value={formatPeriod(record.periodYear, record.periodMonth)} />
          <ReceiptLine label="Salário fixo" value={money.format(record.salaryCents / 100)} />
          <ReceiptLine label="Receita atribuída" value={money.format(record.revenueCents / 100)} />
          <ReceiptLine label="Meta" value={money.format(record.targetCents / 100)} />
          <ReceiptLine label={`Bônus (${record.bonusPercentBps / 100}%)`} value={money.format(record.bonusCents / 100)} />
          <ReceiptLine label="Forma escolhida" value={methodLabel[record.paymentMethod]} />
          <div className="border-t border-border pt-3"><ReceiptLine label="Total demonstrativo" value={money.format(record.totalCents / 100)} strong /></div>
          <p className="rounded-lg bg-warning-soft p-3 text-xs text-warning-soft-fg">Registro de demonstração. Não é comprovante bancário e não confirma transferência de valores.</p>
          <p className="text-xs text-muted-foreground">Registrado em {new Date(record.paidAt).toLocaleString('pt-BR')}</p>
        </div>
        <div className="mt-5 flex justify-end"><Button variant="outline" onClick={onClose}>Fechar</Button></div>
      </section>
    </div>
  )
}

function ReceiptLine({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div className="flex items-center justify-between gap-4"><span className="text-muted-foreground">{label}</span><span className={strong ? 'font-semibold text-foreground' : 'text-foreground'}>{value}</span></div>
}
