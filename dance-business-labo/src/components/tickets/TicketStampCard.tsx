// Five ticket colours are available; every student starts with the same blue card.
export const TICKET_CARD_COLOURS = {
  blue: { ink: '#1d4ed8', paper: '#eff6ff', edge: '#93c5fd' },
  pink: { ink: '#be185d', paper: '#fdf2f8', edge: '#f9a8d4' },
  green: { ink: '#047857', paper: '#ecfdf5', edge: '#6ee7b7' },
  orange: { ink: '#c2410c', paper: '#fff7ed', edge: '#fdba74' },
  purple: { ink: '#7e22ce', paper: '#faf5ff', edge: '#d8b4fe' },
} as const

export const DEFAULT_TICKET_CARD_COLOUR: keyof typeof TICKET_CARD_COLOURS = 'blue'

type Props = {
  name: string
  totalCount: number
  usedCount: number | null
  purchasedAt: string | null
  expiresAt: string | null
  colour?: keyof typeof TICKET_CARD_COLOURS
}

export default function TicketStampCard({
  name, totalCount, usedCount, purchasedAt, expiresAt,
  colour = DEFAULT_TICKET_CARD_COLOUR,
}: Props) {
  const total = Math.max(0, Math.trunc(totalCount))
  const used = Math.min(total, Math.max(0, Math.trunc(usedCount ?? 0)))
  const remaining = total - used
  const palette = TICKET_CARD_COLOURS[colour]
  // Large/manual ticket packs keep accurate totals without drawing thousands of stamps.
  const visibleSlots = Math.min(total, 20)
  const columns = Math.min(visibleSlots, 5)
  const rows = columns ? Math.ceil(visibleSlots / columns) : 0
  const height = 204 + rows * 88

  return (
    <article className="min-w-0">
      <h3 className="text-sm font-semibold text-gray-800 mb-2 break-words">{name}</h3>
      <svg
        viewBox={`0 0 560 ${height}`}
        className="block w-full h-auto"
        role="img"
        aria-label={`${name}：全${total}回、使用済み${used}回、残り${remaining}回`}
        style={{ fontFamily: 'sans-serif' }}
      >
        <rect x="2" y="2" width="556" height={height - 4} rx="24" fill={palette.paper} stroke={palette.edge} strokeWidth="2" />
        <text x="28" y="39" fill={palette.ink} fontSize="17" fontWeight="700" letterSpacing="2">DANCE LABO</text>
        <text x="532" y="39" textAnchor="end" fill={palette.ink} fontSize="16">{total}回チケット</text>
        <text x="28" y="109" fill={palette.ink} fontSize="24" fontWeight="700">残り</text>
        <text x="94" y="113" fill={palette.ink} fontSize="58" fontWeight="800">{remaining}<tspan fontSize="24" dx="8">回</tspan></text>
        <text x="532" y="105" textAnchor="end" fill={palette.ink} fontSize="18">{used} / {total}回 使用済み</text>
        <path d="M 16 142 H 544" stroke={palette.edge} strokeWidth="2" strokeDasharray="6 6" />
        <circle cx="0" cy="142" r="11" fill="white" />
        <circle cx="560" cy="142" r="11" fill="white" />
        {Array.from({ length: visibleSlots }, (_, index) => {
          const stamped = index < used
          const x = 280 + (index % columns - (columns - 1) / 2) * 100
          const y = 193 + Math.floor(index / columns) * 88
          return (
            <g key={index}>
              <circle cx={x} cy={y} r="29" fill={stamped ? palette.ink : 'white'} stroke={palette.ink} strokeWidth="2" strokeDasharray={stamped ? undefined : '4 4'} />
              {stamped ? (
                <path d={`M ${x - 12} ${y} l 8 9 l 17 -19`} fill="none" stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <text x={x} y={y + 8} textAnchor="middle" fill={palette.ink} fontSize="23" fontWeight="700">{index + 1}</text>
              )}
              <text x={x} y={y + 49} textAnchor="middle" fill={palette.ink} fontSize="13">{stamped ? '使用済み' : '使えます'}</text>
            </g>
          )
        })}
        <text x="28" y={height - 20} fill={palette.ink} fontSize="14">
          {total > visibleSlots ? `最初の${visibleSlots}回を表示・残り回数は上の数字をご確認ください` : remaining === 0 ? '使い切りました。次回のご購入をお願いします。' : 'レッスンに参加するとスタンプが増えます'}
        </text>
      </svg>
      <p className="mt-2 text-xs text-gray-500 flex flex-wrap gap-x-3 gap-y-1">
        {purchasedAt && <span>購入日：{purchasedAt.slice(0, 10)}</span>}
        <span>有効期限：{expiresAt ? expiresAt.slice(0, 10) : 'なし'}</span>
      </p>
    </article>
  )
}
