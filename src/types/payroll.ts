export type PayrollPaymentMethod = 'PIX' | 'BANK_TRANSFER' | 'CASH'

export interface PayrollEmployee {
  userId: string
  name: string
  role: 'MANAGER' | 'EMPLOYEE'
  position: string
  active: boolean
  compensation: {
    monthlySalaryCents: number
    monthlyTargetCents: number
    bonusPercent: number
  }
  revenueCents: number
  bonusCents: number
  totalCents: number
  payment: { id: string; method: PayrollPaymentMethod; paidAt: string } | null
}

export interface PayrollPaymentRecord {
  id: string
  employeeName: string
  userId: string
  periodYear: number
  periodMonth: number
  salaryCents: number
  targetCents: number
  revenueCents: number
  bonusPercentBps: number
  bonusCents: number
  totalCents: number
  paymentMethod: PayrollPaymentMethod
  status: 'SIMULATED_PAID'
  paidAt: string
}

export interface PayrollResponse {
  period: { year: number; month: number }
  employees: PayrollEmployee[]
  history: PayrollPaymentRecord[]
}
