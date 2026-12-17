export const CYCLE_START_DATE = '過去の全記録'
export function cycleProgress(count: number) {
  const lessons = Math.max(0, Math.trunc(count))
  const cycles = Math.floor(lessons / 4)
  return { rounds: Math.floor(cycles / 14), cyclesInRound: cycles % 14, lessonsInCycle: lessons % 4 }
}
