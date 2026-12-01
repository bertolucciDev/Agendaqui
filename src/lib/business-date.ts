function datePartsInTimeZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  }
}

function localMidnightToUtc(year: number, month: number, day: number, timeZone: string) {
  const localAsUtc = Date.UTC(year, month - 1, day)
  let guess = localAsUtc

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const parts = datePartsInTimeZone(new Date(guess), timeZone)
    const representedAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    )
    guess = localAsUtc - (representedAsUtc - guess)
  }

  return new Date(guess)
}

export function getBusinessDateRange(now: Date, timeZone: string) {
  let parts: ReturnType<typeof datePartsInTimeZone>
  try {
    parts = datePartsInTimeZone(now, timeZone)
  } catch {
    parts = datePartsInTimeZone(now, 'UTC')
    timeZone = 'UTC'
  }

  const date = [parts.year, String(parts.month).padStart(2, '0'), String(parts.day).padStart(2, '0')].join('-')
  const nextDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1))
  const start = localMidnightToUtc(parts.year, parts.month, parts.day, timeZone)
  const end = new Date(
    localMidnightToUtc(nextDay.getUTCFullYear(), nextDay.getUTCMonth() + 1, nextDay.getUTCDate(), timeZone).getTime() - 1,
  )

  return { date, start, end }
}

export function getDateRangeInTimeZone(date: string, timeZone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) throw new Error('Data inválida')

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const calendarDate = new Date(Date.UTC(year, month - 1, day))
  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) {
    throw new Error('Data inválida')
  }

  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(calendarDate)
  } catch {
    timeZone = 'UTC'
  }

  const nextDay = new Date(Date.UTC(year, month - 1, day + 1))
  const start = localMidnightToUtc(year, month, day, timeZone)
  const end = new Date(
    localMidnightToUtc(
      nextDay.getUTCFullYear(),
      nextDay.getUTCMonth() + 1,
      nextDay.getUTCDate(),
      timeZone,
    ).getTime() - 1,
  )

  return { start, end }
}
