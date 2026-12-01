export default function RecordReadStatus({ revision, readAt }: {
  revision?: string | null
  readAt?: string | null
}) {
  if (!revision) return null
  return (
    <span className={`text-xs ${readAt ? 'text-gray-500' : 'text-amber-600'}`}>
      {readAt ? `既読 ${new Date(readAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '生徒未読'}
    </span>
  )
}
