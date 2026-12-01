import { useState, useMemo, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CalendarDays,
  Plus,
  ChevronLeft,
  ChevronRight,
  Clock,
  User,
  Scissors,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { appointmentsApi } from '@/services/api/appointments'
import { staffApi } from '@/services/api/staff'
import { useAuth } from '@/app/providers/auth'
import { useActiveBusiness } from '@/app/hooks/use-active-business'
import { useWorkspace } from '@/app/providers/workspace'
import { AppointmentDetailsDialog } from '@/components/appointments/appointment-details-dialog'
import type { AppointmentStatus } from '@/types'
import { PageHeader, PageTitle, PageContent } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/shared/empty-state'
import { cn } from '@/lib/utils'

const HOURS = Array.from({ length: 12 }, (_, i) => i + 7)

const statusConfig: Record<AppointmentStatus, { label: string; className: string }> = {
  PENDING: { label: 'Pendente', className: 'bg-warning-soft text-warning-soft-fg border border-border' },
  CONFIRMED: { label: 'Confirmado', className: 'bg-primary-soft text-primary-soft-fg border border-border' },
  COMPLETED: { label: 'Concluído', className: 'bg-surface-sunken text-muted-foreground border border-border' },
  CANCELLED: { label: 'Cancelado', className: 'bg-surface-sunken text-muted-foreground border border-border line-through' },
  NO_SHOW: { label: 'Não compareceu', className: 'bg-destructive-soft text-destructive-soft-fg border border-border' },
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

export default function AppointmentsPage() {
  const [searchParams] = useSearchParams()
  const [selectedDate, setSelectedDate] = useState(() => {
    const startsAt = searchParams.get('startsAt')
    const deepLinkDate = startsAt ? new Date(startsAt) : null
    return deepLinkDate && !Number.isNaN(deepLinkDate.getTime()) ? deepLinkDate : new Date()
  })
  const [view, setView] = useState<'week' | 'day'>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) return 'day'
    return 'week'
  })
  /* Guardamos o ID, não o objeto: o painel precisa refletir o estado novo
   * depois de uma mutação (o backend devolve 204 e o front refaz o GET). */
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | null>(() =>
    searchParams.get('appointmentId')
  )

  useEffect(() => {
    const appointmentId = searchParams.get('appointmentId')
    const startsAt = searchParams.get('startsAt')
    if (appointmentId) setSelectedAppointmentId(appointmentId)
    if (startsAt) {
      const date = new Date(startsAt)
      if (!Number.isNaN(date.getTime())) setSelectedDate(date)
    }
  }, [searchParams])

  const weekStart = useMemo(() => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() - d.getDay())
    d.setHours(0, 0, 0, 0)
    return d
  }, [selectedDate])

  const weekEnd = useMemo(() => {
    const d = new Date(weekStart)
    d.setDate(d.getDate() + 6)
    d.setHours(23, 59, 59, 999)
    return d
  }, [weekStart])

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart)
      d.setDate(d.getDate() + i)
      return d
    })
  }, [weekStart])

  const { user } = useAuth()
  const { businessId, activeMode } = useActiveBusiness()
  const { activeMembership } = useWorkspace()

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

  const { data: appointments = [] } = useQuery({
    queryKey: ['appointments', activeMode, businessId, weekStart.toISOString(), weekEnd.toISOString()],
    queryFn: async () => {
      if (!businessId) return []
      if (activeMode === 'PROFESSIONAL') {
        return appointmentsApi.listProfessionalAgenda({
          businessId,
          dateFrom: weekStart.toISOString(),
          dateTo: weekEnd.toISOString(),
          limit: 100,
        })
      }
      const res = await appointmentsApi.listBusiness(businessId, {
        dateFrom: weekStart.toISOString(),
        dateTo: weekEnd.toISOString(),
        limit: 100,
      })
      return res?.data || []
    },
    enabled: !!businessId,
  })

  const selectedAppointment = useMemo(
    () => appointments.find((apt) => apt.id === selectedAppointmentId) ?? null,
    [appointments, selectedAppointmentId]
  )

  const prevWeek = () => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() - 7)
    setSelectedDate(d)
  }

  const nextWeek = () => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() + 7)
    setSelectedDate(d)
  }

  const goToToday = () => setSelectedDate(new Date())

  /**
   * Chave local (YYYY-MM-DD) de um instante.
   *
   * `toISOString()` devolve UTC, então `startsAt.split('T')[0]` agrupava o
   * agendamento no dia UTC — um atendimento às 21h em São Paulo caía no dia
   * seguinte. Comparamos sempre as partes locais dos dois lados.
   */
  const localDayKey = (date: Date): string => {
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }

  const getAppointmentsForDay = (date: Date) => {
    const dateStr = localDayKey(date)
    return appointments.filter((apt) => localDayKey(new Date(apt.startsAt)) === dateStr)
  }

  const getAppointmentsForHour = (date: Date, hour: number) => {
    return getAppointmentsForDay(date).filter((apt) => new Date(apt.startsAt).getHours() === hour)
  }

  const formatTime = (iso: string) => {
    const d = new Date(iso)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  const formatDuration = (startsAt: string, endsAt: string) =>
    Math.round((new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 60000)

  return (
    <>
      <PageHeader>
        <div>
          <PageTitle>Agendamentos</PageTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            {MONTHS[selectedDate.getMonth()]} {selectedDate.getFullYear()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border bg-surface">
            <button
              onClick={() => setView('week')}
              className={cn(
                'px-3 py-1.5 text-xs font-medium transition-colors rounded-l-lg',
                view === 'week' ? 'bg-primary-soft text-primary-soft-fg' : 'text-muted-foreground hover:bg-muted'
              )}
            >
              Semana
            </button>
            <button
              onClick={() => setView('day')}
              className={cn(
                'px-3 py-1.5 text-xs font-medium transition-colors rounded-r-lg',
                view === 'day' ? 'bg-primary-soft text-primary-soft-fg' : 'text-muted-foreground hover:bg-muted'
              )}
            >
              Dia
            </button>
          </div>
          {activeMode !== 'PROFESSIONAL' && (
            <Link to="/appointments/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                Novo
              </Button>
            </Link>
          )}
        </div>
      </PageHeader>

      <PageContent>
        <div className="animate-in">
          {/* Week Navigation */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-1">
                <button onClick={prevWeek} className="btn-ghost !p-1.5" aria-label="Semana anterior">
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button onClick={goToToday} className="btn-ghost text-xs">
                  Hoje
                </button>
                <button onClick={nextWeek} className="btn-ghost !p-1.5" aria-label="Próxima semana">
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
            <span className="text-sm font-medium text-foreground">
              {weekStart.getDate()} {MONTHS[weekStart.getMonth()]} - {weekEnd.getDate()} {MONTHS[weekEnd.getMonth()]}
            </span>
          </div>

          {/* Calendar Grid */}
          <div className="card overflow-x-auto">
            <div className="min-w-[640px]">
            {/* Day Headers */}
            <div className={cn('border-b border-border', view === 'week' ? 'grid grid-cols-[4rem_repeat(7,1fr)]' : 'grid grid-cols-[4rem_1fr]')}>
              <div className="border-r border-border bg-surface-sunken" />
              {(view === 'week' ? weekDays : [selectedDate]).map((day, i) => {
                const isToday = day.toDateString() === new Date().toDateString()
                const dayApts = getAppointmentsForDay(day)
                return (
                  <div
                    key={i}
                    className={cn(
                      'border-r border-border px-2 py-3 text-center',
                      isToday ? 'bg-primary-soft' : 'bg-surface-sunken'
                    )}
                  >
                    <p className={cn('text-xs', isToday ? 'text-primary-soft-fg font-bold' : 'text-muted-foreground')}>
                      {WEEKDAYS[day.getDay()]}
                    </p>
                    <p className={cn('text-lg font-bold', isToday ? 'text-primary-soft-fg' : 'text-foreground')}>
                      {day.getDate()}
                    </p>
                    {dayApts.length > 0 && (
                      <p className="text-xs text-primary-accent font-medium">
                        {dayApts.length} agendamento{dayApts.length > 1 ? 's' : ''}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Time Grid */}
            <div className={cn('min-w-[640px]', view === 'week' ? 'grid grid-cols-[4rem_repeat(7,1fr)]' : 'grid grid-cols-[4rem_1fr]')}>
              {HOURS.map((hour) => (
                <div key={hour} className="contents">
                  <div className="border-r border-b border-border-muted px-2 py-3 text-right">
                    <span className="text-xs text-muted-foreground">{String(hour).padStart(2, '0')}:00</span>
                  </div>

                  {(view === 'week' ? weekDays : [selectedDate]).map((day, dayIdx) => {
                    const hourApts = getAppointmentsForHour(day, hour)
                    const isToday = day.toDateString() === new Date().toDateString()
                    return (
                      <div
                        key={dayIdx}
                        className={cn(
                          'border-r border-b border-border-muted min-h-[5.5rem] p-0.5',
                            isToday && 'bg-primary-soft/30'
                        )}
                      >
                        {hourApts.map((apt) => {
                          const status = statusConfig[apt.status]
                          return (
                            <button
                              key={apt.id}
                              onClick={() => setSelectedAppointmentId(apt.id)}
                              title={`${formatTime(apt.startsAt)} · ${apt.service?.name || 'Agendamento'} · ${apt.customer?.name || 'Cliente'} · ${apt.employeeMembership?.user?.name || 'Profissional não informado'}`}
                              aria-label={`Agendamento às ${formatTime(apt.startsAt)}. Serviço: ${apt.service?.name || 'não informado'}. Cliente: ${apt.customer?.name || 'não informado'}. Profissional: ${apt.employeeMembership?.user?.name || 'não informado'}.`}
                              className={cn(
                                'w-full rounded-lg border-l-4 border-l-primary-accent p-1.5 text-left text-xs transition-colors hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-accent',
                                status.className
                              )}
                            >
                              <div className="flex min-w-0 items-center gap-1">
                                <Clock className="h-3 w-3" />
                                <span className="font-bold">{formatTime(apt.startsAt)}</span>
                                <span className="text-[10px]">
                                  {formatDuration(apt.startsAt, apt.endsAt)}min
                                </span>
                              </div>
                              {apt.service?.name && (
                                <p className="mt-0.5 flex min-w-0 items-center gap-1 truncate font-medium">
                                  <Scissors className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{apt.service.name}</span>
                                </p>
                              )}
                              <p className="mt-0.5 flex min-w-0 items-center gap-1 truncate">
                                <User className="h-3 w-3 shrink-0" />
                                <span className="truncate">{apt.customer?.name || 'Cliente'}</span>
                              </p>
                              <p className="mt-0.5 flex min-w-0 items-center gap-1 truncate font-medium">
                                <User className="h-3 w-3 shrink-0 text-primary-accent" />
                                <span className="truncate">
                                  {apt.employeeMembership?.user?.name || 'Profissional não informado'}
                                </span>
                              </p>
                            </button>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
          </div>

          {/* Empty State */}
          {appointments.length === 0 && (
            <EmptyState
              icon={CalendarDays}
              title="Nenhum agendamento esta semana"
              description="Os agendamentos dos seus clientes aparecerão aqui."
              action={activeMode === 'PROFESSIONAL' ? undefined : (
                <Link to="/appointments/new">
                  <Button>
                    <Plus className="h-4 w-4" />
                    Criar agendamento
                  </Button>
                </Link>
              )}
            />
          )}
        </div>
      </PageContent>

      {/* Appointment Detail Modal */}
      {selectedAppointment && (
        <AppointmentDetailsDialog
          appointment={selectedAppointment}
          role={currentRole}
          membershipId={
            activeMode === 'PROFESSIONAL'
              ? selectedAppointment.employeeMembershipId
              : currentMembershipId
          }
          onClose={() => setSelectedAppointmentId(null)}
        />
      )}
    </>
  )
}
