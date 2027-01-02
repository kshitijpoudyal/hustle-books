#!/usr/bin/env node
/**
 * Seed a demo account for HustleBooks.
 *
 * Usage:
 *   SUPABASE_SERVICE_ROLE_KEY=<key> node scripts/seed-demo.mjs
 *
 * Creates the user if needed, then replaces all of the demo account's data.
 *
 * Demo credentials (also shown on the login page):
 *   Email:    demo@hustlebooks.app
 *   Password: HustleDemo2024
 */

const SUPABASE_URL = 'https://qmuwrxxwgdombwqkceeg.supabase.co'
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const DEMO_EMAIL = 'demo@hustlebooks.app'
const DEMO_PASSWORD = 'HustleDemo2024'

if (!SERVICE_ROLE_KEY) {
  console.error('Error: SUPABASE_SERVICE_ROLE_KEY env var is required.')
  process.exit(1)
}

const headers = {
  'Content-Type': 'application/json',
  'apikey': SERVICE_ROLE_KEY,
  'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
}

async function req(path, opts = {}) {
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    headers,
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  const text = await res.text()
  try { return { ok: res.ok, status: res.status, data: JSON.parse(text) } }
  catch { return { ok: res.ok, status: res.status, data: text } }
}

async function main() {
  console.log('→ Creating demo user…')

  // Create user via admin API
  const create = await req('/auth/v1/admin/users', {
    method: 'POST',
    body: {
      email: DEMO_EMAIL,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: 'Demo User' },
    },
  })

  if (create.ok) {
    console.log('  ✓ Created user')
  } else if (String(create.data?.error_code).includes('email_exists') || String(create.data?.msg).includes('already been registered')) {
    console.log('  ↩ User already exists')
  } else {
    console.error('Failed to create user:', create.data)
    process.exit(1)
  }

  // Same data as the nightly reset: supabase/migrations/20270102_security_hardening.sql
  console.log('→ Resetting demo data…')
  const reset = await req('/rest/v1/rpc/reset_demo_account', { method: 'POST', body: {} })
  if (!reset.ok) { console.error('Failed to reset demo data:', reset.data); process.exit(1) }

  console.log('\n✅ Demo account ready!')
  console.log(`   Email:    ${DEMO_EMAIL}`)
  console.log(`   Password: ${DEMO_PASSWORD}`)
}

main().catch(e => { console.error(e); process.exit(1) })
