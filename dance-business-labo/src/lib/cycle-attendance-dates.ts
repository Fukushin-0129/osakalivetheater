import { participationType, type ParticipationType } from './attendance-participation'
type Row={lesson_id:string;lessons:unknown;participation_type:ParticipationType|null}
export function cycleAttendanceDates(rows:readonly Row[],trialDate:string|null|undefined,today:string) {
 const byLesson=new Map<string,string>()
 for(const row of rows){
  const lesson=row.lessons as {scheduled_at?:string}|null
  const date=lesson?.scheduled_at?.slice(0,10)
  if(date&&date<=today&&participationType(row.participation_type,date,trialDate)!=='trial')byLesson.set(row.lesson_id,date)
 }
 return [...byLesson.values()].sort()
}
