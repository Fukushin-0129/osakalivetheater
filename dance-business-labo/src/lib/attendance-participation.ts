export type ParticipationType = 'regular' | 'trial'

// Explicit per-attendance choices override the old confirmed trial date.
// Keep the date fallback only for records made before per-attendance choices.
export function participationType(
  explicit: ParticipationType | null | undefined,
  lessonDate: string | undefined,
  confirmedTrialDate: string | null | undefined,
): ParticipationType {
  if (explicit === 'regular' || explicit === 'trial') return explicit
  return lessonDate && confirmedTrialDate && lessonDate === confirmedTrialDate ? 'trial' : 'regular'
}
