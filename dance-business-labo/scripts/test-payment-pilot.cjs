const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function load(file, imports = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', code)((name) => {
    if (Object.hasOwn(imports, name)) return imports[name]
    throw new Error(`Unexpected dependency: ${name}`)
  }, mod, mod.exports)
  return mod.exports
}

const policy = load('src/lib/payment-test-policy.ts')
const owner = { id: 'owner-auth', email: 'osakalivetheater@yahoo.co.jp', email_confirmed_at: '2026-01-01' }
const student = { id: 'owner-student', name: '福山 隆志' }
const session = {
  id: 'cs_test_example', livemode: false, mode: 'payment', currency: 'jpy', amount_total: 1000,
  status: 'complete', payment_status: 'paid', url: 'https://checkout.stripe.com/c/pay/cs_test_example',
  metadata: { kind: policy.TEST_PAYMENT_KIND, test_user_id: owner.id, test_student_id: student.id },
}

test('only verified owner and linked Fukuyama student qualify; other pilots remain excluded', () => {
  assert.equal(policy.isPaymentTestOwner(owner, student), true)
  for (const name of ['中村希久子', '石川ゆかり', '山本琉翔']) {
    assert.equal(policy.isPaymentTestOwner(owner, { ...student, name }), false)
  }
  assert.equal(policy.isPaymentTestOwner({ ...owner, email: 'other@example.com' }, student), false)
  assert.equal(policy.isPaymentTestOwner({ ...owner, email_confirmed_at: null }, student), false)
  assert.equal(policy.isPaymentTestOwner(owner, null), false)
  assert.equal(policy.isPaymentTestOwner(null, student), false)
})

test('disabled, missing, live, and restricted-live keys fail closed', () => {
  for (const key of ['', 'sk_live_example', 'rk_live_example', 'rk_test_example']) {
    assert.equal(policy.isTestPaymentConfigured({ STRIPE_TEST_PAYMENTS_ENABLED: 'true', STRIPE_TEST_SECRET_KEY: key }), false)
  }
  assert.equal(policy.isTestPaymentConfigured({ STRIPE_TEST_SECRET_KEY: 'sk_test_example' }), false)
  assert.equal(policy.isTestPaymentConfigured({ STRIPE_TEST_PAYMENTS_ENABLED: 'true', STRIPE_TEST_SECRET_KEY: 'sk_test_example' }), true)
})

test('receipts require sandbox, exact owner, JPY amount and paid status', () => {
  assert.equal(policy.isOwnedTestCheckout(session, owner.id, student.id), true)
  for (const patch of [{ livemode: true }, { id: 'cs_live_example' }, { amount_total: 10 }, { currency: 'usd' }, { metadata: {} }]) {
    assert.equal(policy.isOwnedTestCheckout({ ...session, ...patch }, owner.id, student.id), false)
  }
  assert.equal(policy.isOwnedTestCheckout(session, 'someone-else', student.id), false)
  assert.equal(policy.isOwnedTestCheckout(session, owner.id, 'someone-else'), false)
  assert.equal(policy.isPaidTestCheckout(session), true)
  assert.equal(policy.isPaidTestCheckout({ ...session, payment_status: 'unpaid' }), false)
  assert.equal(policy.isPaidTestCheckout({ ...session, status: 'open' }), false)
})

function routes(auth, ready = true, checkout = session) {
  const calls = []
  return {
    calls,
    ...load('src/app/api/portal/billing/test-checkout/route.ts', {
      'next/server': { NextResponse: { json: (data, options) => Response.json(data, options) } },
      '@/lib/payment-test-policy': policy,
      '@/lib/payment-test-ledger': { readTestLedger: async () => ({}), recordTestOrder: async () => {} },
      '@/lib/payment-test': {
        getPaymentTestOwner: async () => auth,
        paymentTestReady: () => ready,
        requestTestCheckout: async (...args) => { calls.push(args); return checkout },
      },
    }),
  }
}
const request = (path = '', body) => {
  const url = `https://osakalivetheater.vercel.app/api/portal/billing/test-checkout${path}`
  const req = new Request(url, body ? { method: 'POST', headers: { Origin: 'https://osakalivetheater.vercel.app' }, body: JSON.stringify(body) } : {})
  req.nextUrl = new URL(url)
  return req
}
const auth = { user: owner, student, eligible: true, admin: {} }
const attempt = { attemptId: '12345678-1234-1234-1234-123456789abc', student_id: 'forged', amount: 1 }

test('checkout denies anonymous, nonparticipants, disabled config and invalid attempts before Stripe', async () => {
  for (const [identity, ready, body, expected] of [
    [{ user: null }, true, attempt, 401], [ { ...auth, eligible: false }, true, attempt, 403],
    [auth, false, attempt, 503], [auth, true, {}, 400],
  ]) {
    const api = routes(identity, ready)
    assert.equal((await api.POST(request('', body))).status, expected)
    assert.equal(api.calls.length, 0)
  }
})

test('checkout uses authenticated identity and fixed JPY price, with stable retry key', async () => {
  const api = routes(auth)
  assert.equal((await api.POST(request('', attempt))).status, 200)
  assert.equal((await api.POST(request('', attempt))).status, 200)
  const [, params, key] = api.calls[0]
  assert.equal(params.get('line_items[0][price_data][unit_amount]'), '1000')
  assert.equal(params.get('metadata[test_student_id]'), student.id)
  assert.equal(params.has('metadata[student_id]'), false)
  assert.equal(params.has('customer_email'), false)
  assert.equal(api.calls[1][2], key)
})

test('forged return URL cannot display success for live or unrelated checkout', async () => {
  assert.equal((await routes(auth).GET(request('?session_id=cs_live_fake'))).status, 400)
  const wrong = routes(auth, true, { ...session, metadata: { ...session.metadata, test_user_id: 'other' } })
  assert.equal((await wrong.GET(request('?session_id=cs_test_example'))).status, 404)
  const unpaid = routes(auth, true, { ...session, payment_status: 'unpaid' })
  assert.equal((await (await unpaid.GET(request('?session_id=cs_test_example'))).json()).paid, false)
  const paid = await routes(auth).GET(request('?session_id=cs_test_example'))
  assert.equal((await paid.json()).paid, true)
  assert.match(paid.headers.get('cache-control'), /no-store/)
})

test('no test flow writes live tables, and live webhook rejects sandbox events before DB use', () => {
  for (const file of ['src/lib/payment-test.ts', 'src/app/api/portal/billing/test-checkout/route.ts']) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /\.from\(|\.insert\(|\.update\(|\.rpc\(/)
  }
  const webhook = fs.readFileSync('src/app/api/webhooks/stripe/route.ts', 'utf8')
  assert.ok(webhook.indexOf('event.livemode !== true') < webhook.indexOf('const supabase = getSupabase()'))
})

const ledgerModule = load('src/lib/payment-test-ledger.ts', {
  'server-only': {}, './payment-test-policy': policy,
})
test('test ledger totals only completed orders in JPY and scopes every read to authenticated owner', async () => {
  const scope = []
  const db = { from: name => { assert.equal(name, 'stripe_test_orders'); return db }, select: () => db,
    eq: (key, value) => { scope.push([key, value]); return db },
    order: async () => ({ data: [
      { session_id: 'cs_test_paid', status: 'completed', ticket_count: 1, amount_jpy: 1000 },
      { session_id: 'cs_test_pending', status: 'pending', ticket_count: 1, amount_jpy: 1000 },
      { session_id: 'cs_test_expired', status: 'expired', ticket_count: 1, amount_jpy: 1000 },
    ], error: null }),
  }
  const result = await ledgerModule.readTestLedger(db, owner.id, student.id)
  assert.deepEqual(scope, [['user_id', owner.id], ['student_id', student.id]])
  assert.equal(result.tickets, 1)
  assert.equal(result.sales, 1000)
  assert.equal(result.purchases.length, 1)
  assert.deepEqual(result.pending, ['cs_test_pending'])
})
test('only verified Stripe sandbox receipts reach test-only atomic credit RPC; persistence errors propagate', async () => {
  const calls = []
  const db = { rpc: async (...args) => { calls.push(args); return { error: null } } }
  for (const patch of [{ livemode: true }, { amount_total: 1 }, { metadata: { kind: 'owner_payment_test_v1' } }]) {
    await assert.rejects(ledgerModule.recordTestOrder(db, { ...session, ...patch }, owner.id, student.id))
  }
  assert.equal(calls.length, 0)
  await ledgerModule.recordTestOrder(db, { ...session, payment_status: 'unpaid' }, owner.id, student.id)
  await ledgerModule.recordTestOrder(db, session, owner.id, student.id)
  assert.equal(calls[0][0], 'record_owner_test_order')
  assert.equal(calls[0][1].p_status, 'pending')
  assert.equal(calls[1][1].p_status, 'completed')
  assert.equal(calls[1][1].p_user_id, owner.id)
  await assert.rejects(ledgerModule.recordTestOrder({ rpc: async () => ({ error: {} }) }, session, owner.id, student.id))
})
function reconcileApi(identity = auth, checkout = session, saveFails = false) {
  const writes = []
  let saves = 0
  const api = load('src/app/api/portal/billing/test-checkout/reconcile/route.ts', {
    'next/server': { NextResponse: { json: (data, options) => Response.json(data, options) } },
    '@/lib/payment-test-policy': policy,
    '@/lib/payment-test': { getPaymentTestOwner: async () => identity, paymentTestReady: () => true,
      requestTestCheckout: async () => checkout },
    '@/lib/payment-test-ledger': {
      readTestLedger: async () => ({ tickets: saves, sales: saves * 1000, purchases: [], pending: [session.id] }),
      recordTestOrder: async (...args) => { if (saveFails) throw Error('DB failed'); writes.push(args); saves = policy.isPaidTestCheckout(args[1]) ? 1 : 0 },
    },
  })
  return { ...api, writes }
}
test('reconciliation recovers pending receipts, deduplicates return session, rejects forged owner and reports DB failure', async () => {
  const api = reconcileApi()
  const res = await api.POST(request('', { sessionId: session.id, student_id: 'forged', paid: true }))
  assert.equal(res.status, 200)
  assert.equal(api.writes.length, 1)
  const data = await res.json()
  assert.equal(data.paid, true)
  assert.equal(data.ledger.tickets, 1)
  assert.equal(data.ledger.sales, 1000)
  assert.match(res.headers.get('cache-control'), /no-store/)
  assert.equal((await reconcileApi({ user: null }).POST(request('', {}))).status, 401)
  assert.equal((await reconcileApi({ ...auth, eligible: false }).POST(request('', {}))).status, 403)
  assert.equal((await reconcileApi().POST(request('', { sessionId: 'cs_live_fake' }))).status, 400)
  const foreign = reconcileApi(auth, { ...session, metadata: {} })
  assert.equal((await foreign.POST(request('', {}))).status, 502)
  assert.equal(foreign.writes.length, 0)
  const failure = await reconcileApi(auth, session, true).POST(request('', { sessionId: session.id }))
  assert.equal(failure.status, 502)
  assert.equal((await failure.json()).paid, undefined)
  const unpaid = await reconcileApi(auth, { ...session, payment_status: 'unpaid' }).POST(request('', {}))
  assert.equal((await unpaid.json()).ledger.tickets, 0)
})

test('saved completed receipt displays without Stripe or a second ledger write', async () => {
  const ledger = { tickets: 2, sales: 2000, purchases: [{ session_id: session.id }], pending: [] }
  const api = load('src/app/api/portal/billing/test-checkout/reconcile/route.ts', {
    'next/server': { NextResponse: { json: (data, options) => Response.json(data, options) } },
    '@/lib/payment-test-policy': policy,
    '@/lib/payment-test': { getPaymentTestOwner: async () => auth, paymentTestReady: () => true,
      requestTestCheckout: async () => { throw Error('Must not request Stripe again') } },
    '@/lib/payment-test-ledger': { readTestLedger: async () => ledger,
      recordTestOrder: async () => { throw Error('Must not credit again') } },
  })
  const response = await api.POST(request('', { sessionId: session.id }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { paid: true, expired: false, ledger })
})

test('student can open actual ticket balance and purchase history pages; other accounts cannot', async () => {
  const React = require('react')
  const jsx = require('react/jsx-runtime')
  const { renderToStaticMarkup } = require('react-dom/server')
  const ledger = { tickets: 2, sales: 2000, pending: [], purchases: [
    { session_id: session.id, paid_at: '2026-12-08T12:00:00Z', amount_jpy: 1000, ticket_count: 1 },
  ] }
  const notice = load('src/components/TestPurchaseNotice.tsx', { 'react/jsx-runtime': jsx }).default
  function details(identity) {
    return load('src/app/(portal)/portal/billing/test/[view]/page.tsx', {
      'react/jsx-runtime': jsx,
      'next/link': { default: props => React.createElement('a', props, props.children) },
      'next/navigation': { notFound: () => { throw Error('NOT_FOUND') } },
      '@/lib/payment-test': { getPaymentTestOwner: async () => identity },
      '@/lib/payment-test-ledger': { readTestLedger: async () => ledger },
      '@/components/TestPurchaseNotice': { default: notice },
    }).default
  }
  const page = details(auth)
  const tickets = renderToStaticMarkup(await page({ params: Promise.resolve({ view: 'tickets' }) }))
  assert.match(tickets, /持っているチケット/)
  assert.match(tickets, />2<span/)
  assert.match(tickets, /href="\/portal\/billing\/test\/history"/)
  const history = renderToStaticMarkup(await page({ params: Promise.resolve({ view: 'history' }) }))
  assert.match(history, /購入完了画面を見る/)
  assert.match(history, /2,000円/)
  assert.match(history, /test_session=cs_test_example/)
  await assert.rejects(page({ params: Promise.resolve({ view: 'invalid' }) }), /NOT_FOUND/)
  await assert.rejects(details({ ...auth, eligible: false })({ params: Promise.resolve({ view: 'tickets' }) }), /NOT_FOUND/)
})
