import PortalHome from '@/components/portal/PortalHome'
import { getAuthenticatedPortalStudent } from '@/lib/portal/auth'
import Link from 'next/link'
export default async function Preview({params}: {params: Promise<{id:string}>}) {
  const {id} = await params
  const {student} = await getAuthenticatedPortalStudent(id)
  return <div><div className="mb-4 rounded-xl bg-indigo-50 p-4"><h1 className="font-bold">{student?.name}さんの生徒ホーム</h1><p className="my-2 text-sm">閲覧専用です。画面内の操作は無効で、予約・購入・カルテ既読は変更されません。</p><Link href={`/students/${id}`} className="text-indigo-700 underline">生徒詳細に戻る</Link></div><div className="mx-auto max-w-4xl rounded-xl bg-indigo-50 p-4"><PortalHome previewStudentId={id}/></div></div>
}
