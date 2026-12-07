const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function load(file, imports = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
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
const auth = { user: owner, student, eligible: true }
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
