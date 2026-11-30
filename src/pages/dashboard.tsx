import { CalendarDays, Building2, Scissors, Users, DollarSign, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { MiniCalendar } from '@/components/dashboard/mini-calendar'
import { Timeline } from '@/components/dashboard/timeline'
import { StatCard } from '@/components/dashboard/stat-card'
import { appointmentsApi } from '@/services/api/appointments'
import { locationsApi } from '@/services/api/locations'
import { posApi } from '@/services/api/pos'
import { staffApi } from '@/services/api/staff'
import { useAuth } from '@/app/providers/auth'
import { useActiveBusiness } from '@/app/hooks/use-active-business'
import { useWorkspace } from '@/app/providers/workspace'
import { PageHeader, PageTitle, PageContent } from '@/components/ui/page'
import { getBusinessDateRange } from '@/lib/business-date'
import ProfessionalDashboardPage from '@/pages/professional-dashboard'
import ManagerDashboardPage from '@/pages/manager-dashboard'

export default function DashboardPage() {
  const { activeMode, activeMembership } = useWorkspace()
  if (activeMode === 'PROFESSIONAL') return <ProfessionalDashboardPage />
  if (activeMembership?.role === 'MANAGER') return <ManagerDashboardPage />

  return <ManagementDashboardPage />
}

function ManagementDashboardPage() {
  const { user } = useAuth()
  const { businessId, businesses, activeMode } = useActiveBusiness()
  const { activeMembership } = useWorkspace()

  const locationsQuery = useQuery({
    queryKey: ['business-locations', businessId],
    queryFn: () => locationsApi.list(businessId!),
    enabled: !!businessId,
  })
  const businessTimeZone = locationsQuery.data?.find((location) => location.isHeadquarter)?.timezone ?? 'UTC'
  const businessDateRange = getBusinessDateRange(new Date(), businessTimeZone)
  const today = businessDateRange.date

  const { data: employees = [] } = useQuery({
    queryKey: ['business-employees', activeMode, businessId],
    queryFn: () => staffApi.listByBusiness(businessId!),
    enabled: !!businessId,
  })

  /**
   * Vínculo do usuário no contexto ativo. A sessão (`GET /me/session`) é a
   * fonte de verdade (é location-aware); a lista de funcionários é apenas o
   * fallback para quando o contexto ainda não resolveu.
   */
  const fallbackMembership = employees.find((m) => m.userId === user?.id)
  const currentMembership = activeMembership ?? fallbackMembership
  const currentRole = currentMembership?.role
  const currentMembershipId = currentMembership?.id

  const {
    data: todayData,
    isPending: appointmentsPending,
    isError: appointmentsError,
  } = useQuery({
    queryKey: ['appointments-today', activeMode, businessId, today],
    queryFn: () =>
      appointmentsApi.listBusiness(businessId!, {
        dateFrom: today,
        dateTo: today,
        limit: 100,
      }),
    enabled: !!businessId && locationsQuery.isSuccess,
  })

  const {
    data: todaySales = [],
    isPending: salesQueryPending,
    isError: salesQueryError,
  } = useQuery({
    queryKey: ['pos-sales-today', activeMode, businessId, today],
    queryFn: async () => {
      const firstPage = await posApi.listSales(businessId!, {
        dateFrom: businessDateRange.start.toISOString(),
        dateTo: businessDateRange.end.toISOString(),
        page: 1,
        limit: 100,
      })
      const remainingPages = Math.ceil(firstPage.total / 100) - 1
      const otherPages = await Promise.all(
        Array.from({ length: remainingPages }, (_, index) =>
          posApi.listSales(businessId!, {
            dateFrom: businessDateRange.start.toISOString(),
            dateTo: businessDateRange.end.toISOString(),
            page: index + 2,
            limit: 100,
          })
        )
      )
      return [...firstPage.data, ...otherPages.flatMap((page) => page.data)]
    },
    enabled: !!businessId && locationsQuery.isSuccess,
  })

  const todayAppointments = todayData?.data ?? []
  const todayCount = todayAppointments.length
  const todaySalesError = locationsQuery.isError || salesQueryError || appointmentsError
  const todaySalesPending = Boolean(businessId) && (
    locationsQuery.isPending ||
    (locationsQuery.isSuccess && (appointmentsPending || salesQueryPending))
  )
  const todayRevenue = todayAppointments
    .filter((a) => a.status === 'COMPLETED' || a.status === 'CONFIRMED')
    .reduce((sum, a) => sum + (a.priceCents ?? a.service?.priceCents ?? 0), 0)
    + todaySales.reduce((sum, sale) => sum + sale.totalCents, 0)
  const uniqueClients = new Set(todayAppointments.map((a) => a.customerUserId)).size

  const appointmentDays = todayAppointments.map((a) => new Date(a.startsAt).getDate())

  return (
    <>
      <PageHeader>
        <div>
          <PageTitle>Dashboard</PageTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            {new Date().toLocaleDateString('pt-BR', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: businessTimeZone,
            })}
          </p>
        </div>
      </PageHeader>

      <PageContent>
        <div className="animate-in space-y-5">
          {/* Quick Actions */}
          <div className="card p-5">
              <h2 className="text-sm font-semibold text-foreground mb-4 font-display">Ações rápidas</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <QuickAction
                icon={Building2}
                label="Novo negócio"
                href="/businesses/new"
                color="primary"
              />
              <QuickAction
                icon={Scissors}
                label="Novo serviço"
                href="/services/new"
                color="success"
              />
              <QuickAction
                icon={Users}
                label="Adicionar funcionário"
                href="/staff/new"
                color="accent"
              />
              <QuickAction
                icon={CalendarDays}
                label="Novo agendamento"
                href="/appointments/new"
                color="warning"
              />
            </div>
          </div>

          {/* Stats */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={CalendarDays}
              label="Agendamentos hoje"
              value={String(todayCount)}
              color="primary"
            />
            <StatCard
              icon={DollarSign}
              label={todaySalesError ? 'Erro ao carregar faturamento' : !businessId ? 'Selecione um negocio' : 'Faturamento do dia'}
              value={
                !businessId ? '--' : todaySalesPending
                  ? 'Carregando...'
                  : todaySalesError
                    ? 'N/D'
                    : `R$ ${(todayRevenue / 100).toFixed(2).replace('.', ',')}`
              }
              color="success"
            />
            <StatCard
              icon={Users}
              label="Clientes atendidos"
              value={String(uniqueClients)}
              color="accent"
            />
            <StatCard
              icon={Building2}
              label="Negócios ativos"
              value={String(businesses.length)}
              color="warning"
            />
          </div>

          {/* Calendar + Timeline */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="lg:col-span-1">
              <MiniCalendar appointmentDays={appointmentDays} />
            </div>
            <div className="lg:col-span-2">
              <Timeline
                appointments={todayAppointments}
                role={currentRole}
                membershipId={currentMembershipId}
              />
            </div>
          </div>


        </div>
      </PageContent>
    </>
  )
}

function QuickAction({
  icon: Icon,
  label,
  href,
  color,
}: {
  icon: React.ElementType
  label: string
  href: string
  color: 'primary' | 'success' | 'accent' | 'warning'
}) {
  const colorMap = {
      primary: 'bg-primary-soft text-primary-soft-fg hover:border-primary-300 border-primary-100',
      success: 'bg-success-soft text-success-soft-fg hover:border-success-100 border-success-100',
      accent: 'bg-accent text-accent-foreground hover:bg-accent-100 border-accent-100',
      warning: 'bg-warning-soft text-warning-soft-fg hover:border-warning-100 border-warning-100',
  }

  return (
    <Link
      to={href}
      className={`flex items-center gap-3 rounded-xl border p-3 transition-all duration-150 hover:shadow-sm ${colorMap[color]}`}
    >
      <Icon className="h-5 w-5" />
      <span className="text-sm font-medium flex-1">{label}</span>
      <ArrowRight className="h-4 w-4 opacity-50" />
    </Link>
  )
}
