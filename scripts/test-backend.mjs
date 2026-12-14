import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

// ---------- env loading (.env then .env.test) ----------
function loadEnvFile(filename) {
  const fullPath = path.resolve(process.cwd(), filename)
  if (!fs.existsSync(fullPath)) return
  const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    let val = line.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!(key in process.env)) process.env[key] = val
  }
}

loadEnvFile('.env')
loadEnvFile('.env.test')

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
const A_EMAIL = process.env.TEST_USER_A_EMAIL
const A_PASS = process.env.TEST_USER_A_PASSWORD
const B_EMAIL = process.env.TEST_USER_B_EMAIL
const B_PASS = process.env.TEST_USER_B_PASSWORD
const C_EMAIL = process.env.TEST_USER_C_EMAIL // optional third account
const C_PASS = process.env.TEST_USER_C_PASSWORD

const missing = [
  ['VITE_SUPABASE_URL', SUPABASE_URL],
  ['VITE_SUPABASE_ANON_KEY', ANON_KEY],
  ['TEST_USER_A_EMAIL', A_EMAIL],
  ['TEST_USER_A_PASSWORD', A_PASS],
  ['TEST_USER_B_EMAIL', B_EMAIL],
  ['TEST_USER_B_PASSWORD', B_PASS],
]
  .filter(([, v]) => !v)
  .map(([k]) => k)
if (missing.length) {
  console.error(`Missing env vars: ${missing.join(', ')}`)
  process.exit(1)
}

const makeClient = () =>
  createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

const TINY_WEBP = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64')

// ---------- tiny test framework ----------
const stats = { pass: 0, fail: 0, warn: 0 }
const log = (kind, name, detail) => console.log(`${kind}  ${name}${detail ? ` — ${detail}` : ''}`)
const errText = (e) => (e instanceof Error ? e.message : String(e))

// Hard check: failure counts as FAIL
async function check(name, fn) {
  try {
    const d = await fn()
    stats.pass++
    log('PASS', name, d)
  } catch (e) {
    stats.fail++
    log('FAIL', name, errText(e))
  }
}

// Soft check: failure shows as WARN (for rules that need the 004 SQL)
async function softCheck(name, fn) {
  try {
    const d = await fn()
    stats.pass++
    log('PASS', name, d)
  } catch (e) {
    stats.warn++
    log('WARN', name, errText(e))
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

// A read/update/delete "was blocked" if it errored or touched zero rows
const hidden = (res) => !!res.error || (res.data?.length ?? 0) === 0
const short = (res) => (res.error ? `error: ${res.error.message}` : 'no rows returned')

async function signIn(client, email, password, label) {
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`Login ${label} failed: ${error.message}`)
  return data.user.id
}

async function main() {
  const anon = makeClient()
  const clientA = makeClient()
  const clientB = makeClient()
  const clientC = C_EMAIL && C_PASS ? makeClient() : null

  const userA = await signIn(clientA, A_EMAIL, A_PASS, 'A')
  const userB = await signIn(clientB, B_EMAIL, B_PASS, 'B')
  if (clientC) await signIn(clientC, C_EMAIL, C_PASS, 'C')

  const tag = crypto.randomUUID().slice(0, 8)
  console.log(`Run tag: ${tag}\n`)

  // everything we create is tracked here so cleanup can remove it
  const postIds = []
  const storyIds = []
  let uploaded = []
  const track = (bucket, p) => uploaded.push({ bucket, path: p })
  const forget = (bucket, p) => {
    uploaded = uploaded.filter((u) => !(u.bucket === bucket && u.path === p))
  }
  const upload = async (client, bucket, p, body, contentType) => {
    const res = await client.storage.from(bucket).upload(p, body, { contentType, upsert: false })
    if (!res.error) track(bucket, p)
    return res
  }

  // clean start: no leftover block or follow between A and B
  await clientA.from('blocks').delete().match({ blocker_id: userA, blocked_id: userB })
  await clientB.from('blocks').delete().match({ blocker_id: userB, blocked_id: userA })
  await clientB.from('follows').delete().match({ follower_id: userB, following_id: userA })

  let p1Id = null
  let notifId = null
  let m1Id = null
  let m2Id = null
  let m2Path = null
  let storyId = null
  let unreadBefore = null

  try {
    // ---------- setup: A creates the main test post ----------
    const setup = await clientA
      .from('posts')
      .insert({ user_id: userA, content: `main post ${tag} #test`, image_urls: [] })
      .select('id')
      .single()
    if (setup.error) throw new Error(`Setup failed, A could not create a post: ${setup.error.message}`)
    p1Id = setup.data.id
    postIds.push(p1Id)

    // ---------- A. notifications ----------
    await check('B likes A post -> A gets a like notification', async () => {
      const ins = await clientB.from('likes').insert({ user_id: userB, post_id: p1Id })
      assert(!ins.error, `Like insert failed: ${ins.error?.message}`)
      const res = await clientA
        .from('notifications')
        .select('id')
        .eq('user_id', userA)
        .eq('actor_id', userB)
        .eq('type', 'like')
        .eq('post_id', p1Id)
      assert(!res.error && res.data?.length === 1, `Like notification not found: ${res.error?.message ?? 'no rows'}`)
    })

    await check('B comments -> A gets a comment notification, and mark-read updates the row', async () => {
      const ins = await clientB.from('comments').insert({ post_id: p1Id, user_id: userB, content: `hello ${tag}` })
      assert(!ins.error, `Comment insert failed: ${ins.error?.message}`)
      const res = await clientA
        .from('notifications')
        .select('id')
        .eq('user_id', userA)
        .eq('actor_id', userB)
        .eq('type', 'comment')
        .eq('post_id', p1Id)
        .limit(1)
      assert(!res.error && res.data?.length === 1, `Comment notification not found: ${res.error?.message ?? 'no rows'}`)
      notifId = res.data[0].id
      const upd = await clientA.from('notifications').update({ read: true }).eq('id', notifId).select('read')
      assert(!upd.error && upd.data?.length === 1 && upd.data[0].read === true, `Mark read failed: ${upd.error?.message ?? 'no rows updated'}`)
    })

    await check("B cannot mark A's notification as read", async () => {
      assert(notifId, 'No notification id (previous check failed)')
      const res = await clientB.from('notifications').update({ read: false }).eq('id', notifId).select('id')
      assert(hidden(res), 'B changed a notification that belongs to A')
      return short(res)
    })

    await check('Comment over 500 characters is rejected', async () => {
      const res = await clientB.from('comments').insert({ post_id: p1Id, user_id: userB, content: 'x'.repeat(501) })
      assert(!!res.error, 'A 501-character comment was accepted')
      return res.error.message
    })

    await check("B cannot delete A's post", async () => {
      const res = await clientB.from('posts').delete().eq('id', p1Id).select('id')
      assert(hidden(res), "B deleted A's post")
      const still = await clientA.from('posts').select('id').eq('id', p1Id)
      assert(still.data?.length === 1, 'The post is gone')
      return short(res)
    })

    // ---------- B. length limits ----------
    await check('Post over 2000 characters is rejected', async () => {
      const res = await clientA.from('posts').insert({ user_id: userA, content: 'x'.repeat(2001), image_urls: [] }).select('id')
      if (res.data?.[0]?.id) postIds.push(res.data[0].id)
      assert(!!res.error, 'A 2001-character post was accepted')
      return res.error.message
    })

    await check('Message over 2000 characters is rejected', async () => {
      const res = await clientA.from('messages').insert({ sender_id: userA, receiver_id: userB, content: `${tag} ${'x'.repeat(2001)}` })
      assert(!!res.error, 'A 2001-character message was accepted')
      return res.error.message
    })

    // ---------- C. stories and follows ----------
    await check('A can create a text story', async () => {
      const res = await clientA
        .from('stories')
        .insert({ user_id: userA, type: 'text', content: `story ${tag}`, bg_color: '#ff4d6d' })
        .select('id')
        .single()
      assert(!res.error, `Story insert failed: ${res.error?.message}`)
      storyId = res.data.id
      storyIds.push(storyId)
    })

    await softCheck("Non-follower B cannot read A's story (needs the 004 SQL)", async () => {
      assert(storyId, 'No story (previous check failed)')
      const res = await clientB.from('stories').select('id').eq('id', storyId)
      assert(hidden(res), 'A non-follower can read the story. Run 004_fixes.sql to make stories follower-only')
      return short(res)
    })

    await check('B follows A -> B (a follower) can read the story', async () => {
      assert(storyId, 'No story (previous check failed)')
      const f = await clientB.from('follows').insert({ follower_id: userB, following_id: userA })
      assert(!f.error, `Follow failed: ${f.error?.message}`)
      const res = await clientB.from('stories').select('id').eq('id', storyId)
      assert(!res.error && res.data?.length === 1, `Follower cannot read the story: ${res.error?.message ?? 'no rows'}`)
    })

    // ---------- D. messages ----------
    await check('A sends a text message, B can read it', async () => {
      const ins = await clientA
        .from('messages')
        .insert({ sender_id: userA, receiver_id: userB, content: `dm-text ${tag}` })
        .select('id')
        .single()
      assert(!ins.error, `Message insert failed: ${ins.error?.message}`)
      m1Id = ins.data.id
      const res = await clientB.from('messages').select('id').eq('id', m1Id)
      assert(!res.error && res.data?.length === 1, 'B cannot read the message')
    })

    await check('Private chat image: B can open it, stranger and anonymous cannot', async () => {
      m2Path = `${userA}/msg-${tag}.webp`
      const up = await upload(clientA, 'messages', m2Path, TINY_WEBP, 'image/webp')
      assert(!up.error, `Image upload failed: ${up.error?.message}`)
      const ins = await clientA
        .from('messages')
        .insert({ sender_id: userA, receiver_id: userB, content: `dm-image ${tag}`, image_url: m2Path })
        .select('id')
        .single()
      assert(!ins.error, `Image message insert failed: ${ins.error?.message}`)
      m2Id = ins.data.id

      const signB = await clientB.storage.from('messages').createSignedUrl(m2Path, 60)
      assert(!signB.error && signB.data?.signedUrl, `B cannot open the image: ${signB.error?.message}`)

      const signAnon = await anon.storage.from('messages').createSignedUrl(m2Path, 60)
      assert(!signAnon.data?.signedUrl, 'An anonymous user can open the private image')

      if (clientC) {
        const signC = await clientC.storage.from('messages').createSignedUrl(m2Path, 60)
        assert(!signC.data?.signedUrl, 'Stranger C can open the private image')
        return 'B ok, anonymous and C denied'
      }
      return 'B ok, anonymous denied (no C account configured)'
    })

    await check('B marks a message seen, and A sees seen = true', async () => {
      assert(m1Id, 'No message (previous check failed)')
      const upd = await clientB.from('messages').update({ seen: true }).eq('id', m1Id).select('seen')
      assert(!upd.error && upd.data?.length === 1 && upd.data[0].seen === true, `Seen update failed: ${upd.error?.message ?? 'no rows updated'}`)
      const back = await clientA.from('messages').select('seen').eq('id', m1Id).single()
      assert(back.data?.seen === true, 'A does not see seen = true')
    })

    await check('Sender cannot mark their own message as seen', async () => {
      assert(m2Id, 'No image message (previous check failed)')
      const res = await clientA.from('messages').update({ seen: true }).eq('id', m2Id).select('seen')
      assert(hidden(res), 'The sender changed seen on their own message')
      return short(res)
    })

    await check("B's unread count includes A's unseen message", async () => {
      const res = await clientB.rpc('get_unread_count')
      assert(!res.error, `get_unread_count failed: ${res.error?.message}`)
      const n = Number(res.data)
      assert(Number.isFinite(n) && n >= 1, `Expected at least 1 unread, got ${res.data}`)
      unreadBefore = n
      return `unread = ${n}`
    })

    // ---------- E. storage ----------
    await check('Valid WebP avatar upload works, and deleting really removes the file', async () => {
      const name = `test-${tag}.webp`
      const p = `${userA}/${name}`
      const up = await upload(clientA, 'avatars', p, TINY_WEBP, 'image/webp')
      assert(!up.error, `Upload failed: ${up.error?.message}`)
      const l1 = await clientA.storage.from('avatars').list(userA, { search: name })
      assert(l1.data?.some((f) => f.name === name), 'Uploaded file not found in the listing')
      const rm = await clientA.storage.from('avatars').remove([p])
      assert(!rm.error && rm.data?.length === 1, `Remove deleted ${rm.data?.length ?? 0} files (delete policy problem)`)
      forget('avatars', p)
      const l2 = await clientA.storage.from('avatars').list(userA, { search: name })
      assert(!l2.data?.some((f) => f.name === name), 'File still listed after delete')
    })

    await check('Post with image: deleting the post and its file both work', async () => {
      const p = `${userA}/post-${tag}.webp`
      const up = await upload(clientA, 'posts', p, TINY_WEBP, 'image/webp')
      assert(!up.error, `Upload failed: ${up.error?.message}`)
      const url = clientA.storage.from('posts').getPublicUrl(p).data.publicUrl
      const ins = await clientA
        .from('posts')
        .insert({ user_id: userA, content: `image post ${tag}`, image_urls: [url] })
        .select('id')
        .single()
      assert(!ins.error, `Post insert failed: ${ins.error?.message}`)
      const del = await clientA.from('posts').delete().eq('id', ins.data.id).select('id')
      assert(!del.error && del.data?.length === 1, 'Post delete removed no row')
      const rm = await clientA.storage.from('posts').remove([p])
      assert(!rm.error && rm.data?.length === 1, `Remove deleted ${rm.data?.length ?? 0} files`)
      forget('posts', p)
    })

    await check('Non-image (text/plain) upload to avatars is rejected', async () => {
      const p = `${userA}/bad-${tag}.txt`
      const res = await upload(clientA, 'avatars', p, Buffer.from('not an image'), 'text/plain')
      assert(!!res.error, 'A text file was accepted in avatars')
      return res.error.message
    })

    await check('Oversized (> 1 MB) avatar upload is rejected', async () => {
      const p = `${userA}/big-${tag}.webp`
      const res = await upload(clientA, 'avatars', p, Buffer.alloc(1024 * 1024 + 2048, 0x41), 'image/webp')
      assert(!!res.error, 'A file over 1 MB was accepted')
      return res.error.message
    })

    await check("B cannot upload into A's folder", async () => {
      const p = `${userA}/intruder-${tag}.webp`
      const res = await clientB.storage.from('avatars').upload(p, TINY_WEBP, { contentType: 'image/webp', upsert: false })
      if (!res.error) track('avatars', p) // cleanup will remove it via A
      assert(!!res.error, "B uploaded a file into A's folder")
      return res.error.message
    })

    await check('Anonymous user cannot list the avatars bucket', async () => {
      const res = await anon.storage.from('avatars').list('', { limit: 5 })
      assert(!!res.error || (res.data?.length ?? 0) === 0, 'Anonymous user can list storage files')
      return res.error ? `error: ${res.error.message}` : 'empty listing'
    })

    // ---------- F. anonymous access ----------
    await check('Anonymous user cannot read posts, comments, likes, stories, profiles or messages', async () => {
      const leaks = []
      for (const table of ['posts', 'comments', 'likes', 'stories', 'profiles', 'messages']) {
        const res = await anon.from(table).select('*').limit(1)
        if (!hidden(res)) leaks.push(table)
      }
      assert(leaks.length === 0, `Anonymous can read: ${leaks.join(', ')}`)
    })

    // ---------- G. blocking ----------
    await check('A can block B', async () => {
      const res = await clientA.rpc('block_user', { p_target: userB })
      assert(!res.error, `block_user failed: ${res.error?.message}`)
    })

    await check("Blocked B cannot read A's post", async () => {
      const res = await clientB.from('posts').select('id').eq('id', p1Id)
      assert(hidden(res), "B can still read A's post")
      return short(res)
    })

    await softCheck("Blocked B cannot read comments on A's post (needs the 004 SQL)", async () => {
      const res = await clientB.from('comments').select('id').eq('post_id', p1Id)
      assert(hidden(res), 'B can still read the comments. Run 004_fixes.sql')
      return short(res)
    })

    await softCheck("Blocked B cannot read likes on A's post (needs the 004 SQL)", async () => {
      const res = await clientB.from('likes').select('post_id').eq('post_id', p1Id)
      assert(hidden(res), 'B can still read the likes. Run 004_fixes.sql')
      return short(res)
    })

    await check("Blocked B cannot read A's story", async () => {
      assert(storyId, 'No story (earlier check failed)')
      const res = await clientB.from('stories').select('id').eq('id', storyId)
      assert(hidden(res), "B can still read A's story")
      return short(res)
    })

    await check("Blocked B cannot see A's profile", async () => {
      const res = await clientB.from('profiles').select('id').eq('id', userA)
      assert(hidden(res), "B can still see A's profile")
      return short(res)
    })

    await check('Blocked B cannot message A', async () => {
      const res = await clientB.from('messages').insert({ sender_id: userB, receiver_id: userA, content: `blocked ${tag}` })
      assert(!!res.error, 'A blocked user could send a message')
      return res.error.message
    })

    await check('is_blocked() returns true for the pair', async () => {
      const res = await clientB.rpc('is_blocked', { a: userB, b: userA })
      assert(!res.error && res.data === true, `Expected true, got ${res.data ?? res.error?.message}`)
    })

    await check("Unread count ignores the blocked sender's messages", async () => {
      assert(unreadBefore !== null, 'No earlier unread count')
      const res = await clientB.rpc('get_unread_count')
      assert(!res.error, `get_unread_count failed: ${res.error?.message}`)
      const n = Number(res.data)
      assert(n < unreadBefore, `Unread count did not drop (before ${unreadBefore}, after ${n})`)
      return `before ${unreadBefore}, after ${n}`
    })

    await check('A can still read their own post while blocking B', async () => {
      const res = await clientA.from('posts').select('id').eq('id', p1Id)
      assert(!res.error && res.data?.length === 1, 'A cannot read their own post')
    })

    await check('Unblocking restores B\'s access to the post', async () => {
      const del = await clientA.from('blocks').delete().match({ blocker_id: userA, blocked_id: userB }).select('blocked_id')
      assert(!del.error && del.data?.length === 1, `Unblock failed: ${del.error?.message ?? 'no row deleted'}`)
      const res = await clientB.from('posts').select('id').eq('id', p1Id)
      assert(!res.error && res.data?.length === 1, 'B still cannot read the post after unblock')
    })
  } finally {
    // ---------- cleanup (always runs) ----------
    const safe = async (label, fn) => {
      try {
        const r = await fn()
        if (r?.error) console.log(`WARN  cleanup ${label}: ${r.error.message}`)
      } catch (e) {
        console.log(`WARN  cleanup ${label}: ${errText(e)}`)
      }
    }

    console.log('\nCleaning up...')
    await safe('unblock', () => clientA.from('blocks').delete().match({ blocker_id: userA, blocked_id: userB }))
    await safe('unfollow', () => clientB.from('follows').delete().match({ follower_id: userB, following_id: userA }))
    for (const id of storyIds) await safe('story', () => clientA.from('stories').delete().eq('id', id))
    for (const id of postIds) await safe('post', () => clientA.from('posts').delete().eq('id', id))

    const byBucket = {}
    for (const u of uploaded) (byBucket[u.bucket] ??= []).push(u.path)
    for (const [bucket, paths] of Object.entries(byBucket)) {
      await safe(`files in ${bucket}`, () => clientA.storage.from(bucket).remove(paths))
    }
    if (m2Path && !byBucket.messages) {
      await safe('message image', () => clientA.storage.from('messages').remove([m2Path]))
    }

    await clientA.auth.signOut().catch(() => {})
    await clientB.auth.signOut().catch(() => {})
    if (clientC) await clientC.auth.signOut().catch(() => {})

    console.log(`\nSummary: ${stats.pass} passed, ${stats.fail} failed, ${stats.warn} warnings`)
    if (stats.warn > 0) console.log('Warnings mean a rule from 004_fixes.sql is not applied yet (not a bug in the test).')
    console.log('\nUsers cannot delete messages, so run this in the Supabase SQL Editor to remove this run\'s messages:')
    console.log(`  delete from messages where content like '%${tag}%';`)
    if (stats.fail > 0) process.exitCode = 1
  }
}

main().catch((err) => {
  console.error('FATAL:', errText(err))
  process.exit(1)
})