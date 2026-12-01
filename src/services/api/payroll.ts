import { apiClient } from '@/lib/axios/client'
import type { PayrollPaymentMethod, PayrollResponse } from '@/types/payroll'

export const payrollApi = {
  get: async (businessId: string, year: number, month: number): Promise<PayrollResponse> => {
    const params = new URLSearchParams({ year: String(year), month: String(month) })
    const { data } = await apiClient.get<PayrollResponse>(`businesses/${businessId}/payroll?${params}`)
    return data
  },

  setCompensation: async (
    businessId: string,
    userId: string,
    payload: { monthlySalaryCents: number; monthlyTargetCents: number; bonusPercent: number }
  ): Promise<void> => {
    await apiClient.put(`businesses/${businessId}/payroll/employees/${userId}/compensation`, payload)
  },

  simulatePayment: async (
    businessId: string,
    payload: { userId: string; year: number; month: number; paymentMethod: PayrollPaymentMethod }
  ): Promise<void> => {
    await apiClient.post(`businesses/${businessId}/payroll/payments`, payload)
  },
}
