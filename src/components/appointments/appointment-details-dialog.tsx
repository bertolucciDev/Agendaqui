import { useEffect } from 'react'
import { CalendarDays, Clock, MapPin, Scissors, UserRound, X } from 'lucide-react'
import type { Appointment, MembershipRole } from '@/types'
import { AppointmentActions } from '@/components/appointments/appointment-actions'
import { cn } from '@/lib/utils'

const statusLabels: Record<Appointment['status'], string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  COMPLETED: 'Concluído',
  CANCELLED: 'Cancelado',
  NO_SHOW: 'Não compareceu',
}

interface AppointmentDetailsDialogProps {
  appointment: Appointment
  onClose: () => void
  role?: MembershipRole
  membershipId?: string
}

function formatDate(value: string, timeZone?: string) {
  const date = new Date(value)
  try {
    return date.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...(timeZone ? { timeZone } : {}),
    })
  } catch {
    return date.toLocaleDateString('pt-BR')
  }
}

function formatTime(value: string, timeZone?: string) {
  const date = new Date(value)
  try {
    return date.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      ...(timeZone ? { timeZone } : {}),
    })
  } catch {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  }
}

export function AppointmentDetailsDialog({
  appointment,
  onClose,
  role,
  membershipId,
}: AppointmentDetailsDialogProps) {
  const timeZone = appointment.location?.timezone
  const duration = Math.round(
    (new Date(appointment.endsAt).getTime() - new Date(appointment.startsAt).getTime()) / 60000,
  )

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay-scrim)] p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="appointment-details-title"
        className="card w-full max-w-md p-5 animate-in-scale"
      >
        <header className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 id="appointment-details-title" className="text-lg font-bold text-foreground font-display">
              Detalhes do agendamento
            </h2>
            <span
              className={cn(
                'mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-medium',
                appointment.status === 'PENDING' && 'bg-warning-soft text-warning-soft-fg',
                appointment.status === 'CONFIRMED' && 'bg-primary-soft text-primary-soft-fg',
                appointment.status === 'COMPLETED' && 'bg-muted text-muted-foreground',
                appointment.status === 'CANCELLED' && 'bg-muted text-muted-foreground',
                appointment.status === 'NO_SHOW' && 'bg-destructive-soft text-destructive-soft-fg',
              )}
            >
              {statusLabels[appointment.status]}
            </span>
          </div>
          <button onClick={onClose} className="btn-ghost !p-1.5" aria-label="Fechar detalhes">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-4">
          <DetailRow icon={CalendarDays} label="Data">
            <p className="text-sm font-medium capitalize text-foreground">
              {formatDate(appointment.startsAt, timeZone)}
            </p>
          </DetailRow>

          <DetailRow icon={Clock} label="Horário">
            <p className="text-sm font-medium text-foreground">
              {formatTime(appointment.startsAt, timeZone)}–{formatTime(appointment.endsAt, timeZone)}
            </p>
            <p className="text-xs text-muted-foreground">Duração: {duration} minutos</p>
          </DetailRow>

          <DetailRow icon={Scissors} label="Serviço">
            <p className="text-sm font-medium text-foreground">
              {appointment.service?.name ?? 'Serviço não informado'}
            </p>
          </DetailRow>

          <DetailRow icon={UserRound} label="Cliente">
            <p className="text-sm font-medium text-foreground">
              {appointment.customer?.name ?? 'Cliente não informado'}
            </p>
            {appointment.customer?.phone ? (
              <p className="text-xs text-muted-foreground">{appointment.customer.phone}</p>
            ) : null}
          </DetailRow>

          <DetailRow icon={UserRound} label="Profissional">
            <p className="text-sm font-medium text-foreground">
              {appointment.employeeMembership?.user?.name ?? 'Profissional não informado'}
            </p>
          </DetailRow>

          {appointment.location ? (
            <DetailRow icon={MapPin} label="Local">
              <p className="text-sm font-medium text-foreground">{appointment.location.name}</p>
              <p className="text-xs text-muted-foreground">{appointment.location.address}</p>
            </DetailRow>
          ) : null}

          {appointment.cancellationReason ? (
            <p className="rounded-lg border border-border bg-muted p-3 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Motivo do cancelamento: </span>
              {appointment.cancellationReason}
            </p>
          ) : null}

          {role ? (
            <div className="border-t border-border pt-3">
              <AppointmentActions
                appointment={appointment}
                role={role}
                membershipId={membershipId}
                onUpdated={onClose}
              />
            </div>
          ) : null}
        </div>
      </section>
    </div>
  )
}

function DetailRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof CalendarDays
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-accent">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        {children}
      </div>
    </div>
  )
}
