import { splitTicketCards, activeLessonTickets } from '@/lib/ticket-cards'
import CycleBadgePreview, { CycleAchievementEmblem } from '@/components/tickets/CycleBadgePreview'
import { cycleProgress } from '@/lib/member-cycles'
import { type ParticipationType } from '@/lib/attendance-participation'
import { cycleAttendanceDates } from '@/lib/cycle-attendance-dates'
import TicketHistory from '@/components/tickets/TicketHistory'
import TicketStampCard from '@/components/tickets/TicketStampCard'
import TicketDetailsLink from '@/components/tickets/TicketDetailsLink'
import { getAuthenticatedPortalStudent } from '@/lib/portal/auth'
import Link from 'next/link'
import { FileText, Calendar, AlertTriangle, Video, Play } from 'lucide-react'
import { getYouTubeId } from '@/lib/youtube'
import ReserveWidget from '@/components/portal/ReserveWidget'
import VideoThumb from '@/components/VideoThumb'
import { practiceVideoUrl, practiceWeekStart } from '@/lib/weekly-practice'
import { isPaymentTestOwner } from '@/lib/payment-test-policy'
import { readTestLedger } from '@/lib/payment-test-ledger'

// DBに保存されたタイムスタンプはタイムゾーンなし文字列として扱い、
// そのまま日本時間として解釈する（UTC変換しない）
function parseJST(s: string): Date {
  const clean = s.slice(0, 16).replace(' ', 'T')
  const [datePart, timePart] = clean.split('T')
  const [y, m, d] = datePart.split('-').map(Number)
  const [h, min] = (timePart ?? '00:00').split(':').map(Number)
  return new Date(y, m - 1, d, h, min)
}

async function readAllAttendance(admin: NonNullable<Awaited<ReturnType<typeof getAuthenticatedPortalStudent>>['admin']>, studentId: string) {
  const rows: {lesson_id: string; lessons: unknown; participation_type: ParticipationType | null}[] = []
  for (let offset = 0; ; offset += 500) {
    const {data,error} = await admin.from('attendance').select('lesson_id, participation_type, lessons(scheduled_at)').eq('student_id', studentId).in('status',['present','late']).order('id').range(offset, offset+499)
    if (error) throw new Error('出席記録を読み込めませんでした。再読み込みしてください。')
    rows.push(...(data ?? []))
    if ((data ?? []).length < 500) return {data: rows}
  }
}

export default async function PortalHome({ previewStudentId }: { previewStudentId?: string } = {}) {
  const { user, student, admin } = await getAuthenticatedPortalStudent(previewStudentId)

  if (!student) {
    return (
      <div className="text-center py-16">
        <div className="text-5xl mb-4">🕺</div>
        <h1 className="text-xl font-bold text-gray-800 mb-2">ようこそ！</h1>
        <p className="text-gray-500 text-sm">
          アカウントに生徒情報が紐付けられていません。<br />
          先生にご確認ください。
        </p>
        <p className="text-xs text-gray-400 mt-4">{user?.email}</p>
      </div>
    )
  }

  const showPaymentTest = !previewStudentId && isPaymentTestOwner(user, student)

  const [{ data: tickets }, { data: ticketPayments }, { data: records }, { data: reservations }, { data: attendedRows }, { data: practiceRows, error: practiceError }, { count: unreadRecords, error: unreadError }, testLedger] = await Promise.all([
    admin!.from('student_tickets')
      .select('*, ticket_types(name)')
      .eq('student_id', student.id)
      .order('expires_at'),
    admin!.from('student_payments').select('reference_id, status').eq('student_id', student.id).eq('payment_type', 'ticket_purchase'),
    admin!.from('student_records')
      .select('*')
      .eq('student_id', student.id)
      .order('record_date', { ascending: false })
      .limit(3),
    admin!.from('student_reservations')
      .select('lesson_id')
      .eq('student_id', student.id),
    readAllAttendance(admin!, student.id),
    admin!.from('student_weekly_practice')
      .select('curriculum_item_id, curriculum_items(name, video_url)')
      .eq('student_id', student.id)
      .eq('week_start', practiceWeekStart())
      .order('created_at')
      .order('curriculum_item_id'),
    admin!.from('student_records').select('id', { count: 'exact', head: true })
      .eq('student_id', student.id).not('portal_revision', 'is', null).is('portal_read_at', null),
    showPaymentTest && user && admin
      ? readTestLedger(admin, user.id, student.id).catch(() => null)
      : Promise.resolve(null),
  ])

  type PracticeRow = { curriculum_item_id: string; curriculum_items: { name: string; video_url: string | null } | null }
  const weeklyVideos = ((practiceRows ?? []) as unknown as PracticeRow[]).flatMap(row => {
    const item = row.curriculum_items
    const url = practiceVideoUrl(item?.video_url)
    return item && url ? [{ id: row.curriculum_item_id, name: item.name, url }] : []
  })

  const reservationLessonIds = (reservations ?? []).map((reservation) => reservation.lesson_id)
  const attendedLessonIds = [...new Set((attendedRows ?? []).map(r => r.lesson_id))]

  const [{ data: upcomingLessons }, { data: attendedLessons }, avatarSignedUrlResult] = await Promise.all([
    reservationLessonIds.length
      ? admin!.from('lessons')
          .select('id, title, scheduled_at, location')
          .in('id', reservationLessonIds)
          .gte('scheduled_at', new Date().toISOString())
          .order('scheduled_at')
          .limit(5)
      : Promise.resolve({ data: [] }),
    attendedLessonIds.length
      ? admin!.from('lessons')
          .select('id, scheduled_at, lesson_videos(id, url, label)')
          .in('id', attendedLessonIds)
          .order('scheduled_at', { ascending: false })
          .limit(8)
      : Promise.resolve({ data: [] }),
    student.avatar_url && !student.avatar_url.startsWith('http')
      ? admin!.storage.from('student-avatars').createSignedUrl(student.avatar_url, 3600)
      : Promise.resolve(null),
  ])

  type VideoWithLesson = { id: string; url: string; label: string | null; scheduledAt: string }
  const recentVideos: VideoWithLesson[] = (attendedLessons ?? [])
    .flatMap(l => (l.lesson_videos ?? []).map((v: { id: string; url: string; label: string | null }) => ({ ...v, scheduledAt: l.scheduled_at })))
    .slice(0, 6)

  const attendanceDates = cycleAttendanceDates(attendedRows ?? [], student.cycle_free_trial_date, new Date().toLocaleDateString('sv-SE', {timeZone:'Asia/Tokyo'}))
  const countedLessons = attendanceDates.length
  const progress = cycleProgress(countedLessons)
  const attendedCount = attendedLessonIds.length
  const daysSinceJoined = student.joined_at
    ? Math.max(0, Math.floor((Date.now() - new Date(student.joined_at).getTime()) / (1000 * 60 * 60 * 24)))
    : null

  const ticketGroups = splitTicketCards(tickets ?? [], ticketPayments ?? [], new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }), ticketPayments !== null)
  const activeTickets = activeLessonTickets(ticketGroups.current, new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }))
  const expiringTickets = (tickets ?? []).filter(t => {
    if (!t.expires_at) return false
    const diff = Math.ceil((new Date(t.expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    return diff >= 0 && diff <= 30 && t.total_count - t.used_count > 0
  })

  const remainingTickets = activeTickets.reduce((sum, ticket) =>
    sum + Math.max(0, ticket.total_count - (ticket.used_count ?? 0)), 0)
  const previewTestTickets = remainingTickets === 0 && showPaymentTest && !!testLedger?.tickets

  // プライベートバケットの署名付きURL（1時間有効）
  const avatarSignedUrl: string | null = student.avatar_url?.startsWith('http')
    ? student.avatar_url
    : avatarSignedUrlResult?.data?.signedUrl ?? null

  return (
    <div inert={!!previewStudentId}>
      <h1 className="sr-only">{student.name} さんのホーム</h1>
      {/* アーティスト写真を主役に、残数とお知らせを重ねる */}
      <section aria-label="プロフィールとお知らせ" className="relative isolate mb-4 overflow-hidden rounded-2xl bg-black shadow-lg">
        {avatarSignedUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarSignedUrl} alt={student.name} className="w-full aspect-[4/5] object-contain sm:aspect-[16/9] sm:max-h-[520px]" />
        ) : (
          <div className="flex w-full aspect-[4/5] items-center justify-center bg-gradient-to-br from-indigo-600 to-purple-600 text-6xl sm:aspect-[16/9]">🕺</div>
        )}
        <div className={`absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-2xl border border-white/20 bg-black/15 p-4 text-white sm:inset-x-auto sm:right-6 sm:w-80 sm:p-5`}>
          <p className="mb-1 text-[10px] uppercase tracking-[0.2em] text-white/70">Dance Labo Member</p>
          <div className="flex items-center gap-2"><h2 className="text-2xl font-bold drop-shadow-sm sm:text-3xl">{student.name} さん</h2>{previewTestTickets ? <CycleAchievementEmblem /> : <CycleAchievementEmblem completedRounds={progress.rounds} />}</div>
          <p className="mt-1 text-xs text-white/80">
            通算 {attendedCount}回 レッスン{daysSinceJoined !== null ? ` · ${daysSinceJoined}日目` : ''}
          </p>
          {previewTestTickets ? <CycleBadgePreview /> : <CycleBadgePreview attendanceCount={countedLessons} attendanceDates={attendanceDates} />}
          <TicketDetailsLink className="mt-2 block text-right text-xs text-white/80 underline underline-offset-4">レッスンチケット・予約 →</TicketDetailsLink>
          {!unreadError && !!unreadRecords && (
            <Link href="/portal/records" prefetch={false} className="mt-2 flex items-center gap-2 rounded-lg bg-black/25 px-3 py-2 text-xs text-white sm:max-w-sm">
              <FileText size={15} className="shrink-0" /> カルテが更新されました（未読{unreadRecords}件） →
            </Link>
          )}
        </div>
      </section>
      {showPaymentTest && <Link href="/portal/reserve/test" prefetch={false} className="mb-4 block rounded-xl bg-indigo-600 p-5 text-white shadow-sm">
        <span className="block text-lg font-bold">レッスン予約を試す（福山さん専用） →</span>
        <span className="mt-1 block text-sm text-indigo-100">レッスン選択 → 4回チケット購入 → テスト予約完了</span>
      </Link>}
      {showPaymentTest && <Link href="/portal/billing/line-coupon-test" prefetch={false} className="mb-4 block rounded-xl border border-indigo-200 bg-white p-4 font-semibold text-indigo-700">LINEクーポンを試す（福山さん専用） →</Link>}
      {/* レッスンチケットから予約へ */}
      <section id="my-tickets" aria-label="レッスンチケット" className="scroll-mt-20 mb-4 rounded-xl bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold text-gray-800">レッスンチケット</h2>
          <p className="text-sm text-gray-600">残り <strong className="text-2xl text-indigo-700">{remainingTickets}</strong> 回</p>
        </div>
        <Link href="/portal/reserve" prefetch={false} className="mt-4 flex min-h-12 items-center justify-center rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white">レッスンを予約する →</Link>
        {upcomingLessons?.[0] && <p className="mt-3 text-sm text-indigo-700">次の予約：{parseJST(upcomingLessons[0].scheduled_at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} {upcomingLessons[0].title}</p>}
        <p className="mt-3 text-xs leading-relaxed text-gray-500">予約では減らず、通常レッスンの出席確認で1回分を使います。体験参加は対象外です。{remainingTickets === 0 && 'チケットがなくても予約できます。次のレッスンでお支払いください。'}</p>
      <details className="group scroll-mt-20 mt-4 border-t border-gray-100 pt-4 open:[&_summary]:mb-4">
        <summary className="cursor-pointer font-semibold text-gray-700">チケットの内訳・利用履歴</summary>
        {activeTickets.length === 0 ? (
          <p className="text-gray-400 text-sm">現在、通常のレッスンで使えるチケットはありません。</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {activeTickets.map(t => (
              <TicketStampCard
                key={t.id}
                name={(t.ticket_types as { name: string } | null)?.name ?? 'レッスンチケット'}
                totalCount={t.total_count}
                usedCount={t.used_count}
                purchasedAt={t.purchased_at}
                expiresAt={t.expires_at}
              />
            ))}
          </div>
        )}
        {showPaymentTest && testLedger && testLedger.tickets > 0 && (
          <div className={activeTickets.length > 0 ? 'mt-4 border-t border-gray-100 pt-4' : 'mt-3'}>
            <p className="mb-2 text-xs font-semibold text-amber-800">福山さん専用・テスト購入分</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <TicketStampCard
                name="レッスンチケット（テスト）"
                totalCount={testLedger.tickets}
                usedCount={0}
                purchasedAt={null}
                expiresAt={null}
              />
            </div>
            <p className="mt-2 text-xs text-amber-800">テスト専用です。通常の残数には含まれず、実際のレッスンでは使用できません。</p>
          </div>
        )}
        {showPaymentTest && !testLedger && (
          <p className="mt-3 text-xs text-gray-500">テスト購入分を読み込めませんでした。</p>
        )}
        <TicketHistory cards={ticketGroups.history} />
      </details>
      </section>
      {/* 期限切れ警告 */}
      {expiringTickets.length > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 mb-4 flex items-start gap-3">
          <AlertTriangle size={18} className="text-orange-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-orange-700">チケットの期限が近づいています</p>
            <p className="text-xs text-orange-600 mt-0.5">
              {expiringTickets.map(t => (t.ticket_types as { name: string } | null)?.name).join('、')} が30日以内に期限切れになります
            </p>
          </div>
        </div>
      )}

      <section className="mb-4 rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-gray-700">
          <Video size={16} className="text-indigo-500" /> 今週の練習
        </h2>
        {practiceError ? (
          <p className="text-sm text-gray-500">練習動画を読み込めませんでした。</p>
        ) : weeklyVideos.length === 0 ? (
          <p className="text-sm text-gray-500">今週の練習動画はまだありません。</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {weeklyVideos.map(video => (
              <VideoThumb key={video.id} url={video.url} label={video.name} size="w-full min-w-0" />
            ))}
          </div>
        )}
      </section>

      {/* 予約済みのレッスン */}
      <div className="bg-white rounded-xl shadow-sm p-5 mb-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-700 flex items-center gap-2"><Calendar size={16} className="text-indigo-500" /> 予約済みのレッスン</h2>
          <Link href="/portal/reserve" className="text-xs text-indigo-600 hover:underline">一覧を見る →</Link>
        </div>
        {!upcomingLessons || upcomingLessons.length === 0 ? (
          <p className="text-gray-400 text-sm">予定されているレッスンはありません</p>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
            {upcomingLessons.map(l => {
              const d = parseJST(l.scheduled_at)
              return (
                <div key={l.id} className="flex-shrink-0 w-28 bg-indigo-50 rounded-xl p-3 text-center">
                  <div className="text-[10px] text-indigo-400 font-medium">{d.toLocaleDateString('ja-JP', { weekday: 'short' })}曜</div>
                  <div className="text-xl font-bold text-indigo-700 leading-tight">{d.getDate()}</div>
                  <div className="text-[10px] text-gray-400">{d.getMonth() + 1}月</div>
                  <div className="text-xs font-medium text-gray-700 mt-1.5">
                    {d.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className="text-[10px] text-gray-400 truncate mt-0.5" title={l.title}>{l.title}</div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* レッスン予約（その場で予約できる） */}
      {previewStudentId ? <p className="mb-4 rounded-xl bg-white p-4 text-sm text-gray-500">レッスン予約の操作は生徒本人の画面で行います。</p> : <ReserveWidget />}

      {/* レッスンの様子（動画） */}
      {recentVideos.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm p-5 mb-4">
          <h2 className="font-semibold text-gray-700 flex items-center gap-2 mb-3">
            <Video size={16} className="text-indigo-500" /> レッスンの様子
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
            {recentVideos.map(v => {
              const ytId = getYouTubeId(v.url)
              return (
                <a key={v.id} href={v.url} target="_blank" rel="noopener noreferrer" className="flex-shrink-0 w-36 group">
                  <div className="relative w-36 aspect-video rounded-lg overflow-hidden bg-gray-100">
                    {ytId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-300"><Video size={20} /></div>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/10 group-hover:bg-black/20 transition-colors">
                      <div className="w-8 h-8 rounded-full bg-white/90 flex items-center justify-center shadow-sm">
                        <Play size={14} className="text-indigo-600 ml-0.5" fill="currentColor" />
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-1.5 truncate">
                    {v.label ?? parseJST(v.scheduledAt).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })}
                  </p>
                </a>
              )
            })}
          </div>
        </div>
      )}

      {/* 最近のカルテ */}
      <div className="bg-white rounded-xl shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-700 flex items-center gap-2"><FileText size={16} className="text-indigo-500" /> 最近のカルテ</h2>
          <Link href="/portal/records" className="text-xs text-indigo-600 hover:underline">すべて見る →</Link>
        </div>
        {!records || records.length === 0 ? (
          <p className="text-gray-400 text-sm">記録がありません</p>
        ) : (
          <ul>
            {records.map((r, i) => (
              <li key={r.id} className="flex gap-3">
                <div className="flex flex-col items-center flex-shrink-0">
                  <div className="w-2 h-2 rounded-full bg-indigo-400 mt-2" />
                  {i < records.length - 1 && <div className="flex-1 w-px bg-indigo-100 my-0.5" />}
                </div>
                <div className={`flex-1 min-w-0 ${i < records.length - 1 ? 'pb-4' : ''}`}>
                  <div className="text-xs text-indigo-500 font-medium mb-1">{r.record_date}</div>
                  <div className="bg-indigo-50 rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-sm text-gray-700 leading-relaxed">
                    {r.content}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
