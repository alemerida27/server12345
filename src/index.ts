import express from 'express'
import cors from 'cors'
import path from 'path'
import { fileURLToPath } from 'url'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { db, sites, users, presence } from './store.js'
import type { UserProfile, Connection } from './types.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const app = express()
app.use(cors())
app.use(express.json({ limit: '12mb' }))

// --- Static SPA (production build from web/dist) ---
const webDist = path.resolve(__dirname, '..', '..', 'web', 'dist')
app.use(express.static(webDist))
// Diagnóstico: 404 explícito para rutas que ya no usamos, así los Service
// Workers antiguos del navegador se desactivan y dejan de interceptar.
app.get(/^\/(sw|workbox-.+|registerSW|manifest\.webmanifest)/, (_req, res) => {
  res.status(404).end()
})
app.get(/^\/(?!api).*/, (_req, res) => {
  res.sendFile(path.join(webDist, 'index.html'))
})

// --- Users ---
app.post('/api/users', (req, res) => {
  const body = req.body as Partial<UserProfile>
  const user: UserProfile = {
    id: crypto.randomUUID(),
    name: body.name ?? 'Viajero',
    avatar: body.avatar ?? '🧭',
    bio: body.bio ?? '',
    work: body.work ?? '',
    interests: body.interests ?? '',
    qrToken: crypto.randomUUID(),
    xp: 0,
    title: 'Novato',
    unlockedSites: 0,
  }
  db.upsertUser(user)
  res.json(user)
})

// --- Sites ---
app.get('/api/sites', (_req, res) => {
  res.json(sites)
})

// --- Unlock ---
app.post('/api/unlock', (req, res) => {
  const { userId, siteId } = req.body as { userId: string; siteId: string }
  try {
    const r = db.unlock(userId, siteId)
    res.json(r)
  } catch (e) {
    res.status(404).json({ error: (e as Error).message })
  }
})

// --- Presence / nearby persons ---
app.get('/api/presence', (req, res) => {
  const lat = parseFloat(req.query.lat as string)
  const lng = parseFloat(req.query.lng as string)
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    res.json([])
    return
  }
  const token = req.query.token as string | undefined
  let selfId: string | undefined
  if (token) {
    const u = db.getUserByToken(token)
    if (u) {
      db.updatePresence(u, { lat, lng })
      selfId = u.id
    } else {
      console.log(`[presence] unknown token, not registering. total users=${db.userCount()}`)
    }
  }
  const nearby = db.nearbyPersons(lat, lng, 50, selfId)
  console.log(`[presence] lat=${lat.toFixed(4)} lng=${lng.toFixed(4)} self=${selfId ?? 'anon'} nearby=${nearby.length} total users=${db.userCount()}`)
  res.json(nearby)
})

// --- Connect (QR handshake) ---
app.post('/api/connect', (req, res) => {
  const { myToken, theirToken } = req.body as { myToken: string; theirToken: string }
  const me = db.getUserByToken(myToken)
  const them = db.getUserByToken(theirToken)
  if (!me || !them) {
    res.status(404).json({ error: 'usuario no encontrado' })
    return
  }
  const conn: Connection = {
    id: them.id,
    name: them.name,
    avatar: them.avatar,
    bio: them.bio,
    work: them.work,
    interests: them.interests,
    revealedAt: Date.now(),
  }
  db.addConnection(conn)
  res.json(conn)
})

// --- Ranking ---
app.get('/api/ranking', (_req, res) => {
  res.json(db.ranking())
})

// --- Missions & collectibles ---
app.get('/api/missions', (_req, res) => {
  res.json(db.listMissions())
})

app.post('/api/collect', (req, res) => {
  const { userId, missionId, collectibleId } = req.body as {
    userId: string
    missionId: string
    collectibleId: string
  }
  try {
    const r = db.collect(userId, missionId, collectibleId)
    res.json(r)
  } catch (e) {
    res.status(404).json({ error: (e as Error).message })
  }
})

// --- Mission photo (Gemini vision verification) ---
function stripDataUrl(b64: string): { mime: string; data: string } {
  const m = /^data:([\w/+-]+);base64,(.*)$/.exec(b64)
  if (m) return { mime: m[1], data: m[2] }
  return { mime: 'image/jpeg', data: b64 }
}

const DEFAULT_GEMINI_KEY = 'AIzaSyC68dn9dTQYzAw3uvhiEsfXfzGNrQtMnNc'
let _genai: GoogleGenerativeAI | null = null

function getGenAI(): GoogleGenerativeAI | null {
  if (_genai) return _genai
  const key = process.env.GEMINI_API_KEY || DEFAULT_GEMINI_KEY
  if (!key) return null
  _genai = new GoogleGenerativeAI(key)
  return _genai
}

async function verifyWithPrompt(
  imageData: string,
  mime: string,
  promptText: string,
): Promise<{ ok: boolean; label?: string; confidence?: number; reason?: string }> {
  const genai = getGenAI()
  if (!genai) {
    return { ok: false, reason: 'GEMINI_API_KEY no configurada en el servidor' }
  }
  const modelName = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  const model = genai.getGenerativeModel({ model: modelName })
  const prefix = `Eres un asistente evaluador de visión por computadora para CulturaGo (Cartagena, Colombia). Analiza la imagen y responde EXCLUSIVAMENTE un JSON válido (sin formato markdown ni texto adicional) con la estructura: {"ok": boolean, "label": string, "confidence": number entre 0 y 1, "reason": string}. En "reason" explica en 1 frase corta en español la razón de la aprobación o rechazo. `

  try {
    const result = await model.generateContent([
      { inlineData: { data: imageData, mimeType: mime } },
      { text: prefix + promptText },
    ])
    const text = result.response.text().trim()
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      console.warn('[Gemini raw response]', text)
      return { ok: false, reason: 'Respuesta de Gemini no estructurada' }
    }
    const parsed = JSON.parse(jsonMatch[0])
    console.log(`[Gemini Vision] ok=${parsed.ok} label="${parsed.label}" reason="${parsed.reason}"`)
    return {
      ok: !!parsed.ok,
      label: typeof parsed.label === 'string' ? parsed.label : undefined,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : undefined,
      reason: typeof parsed.reason === 'string' ? parsed.reason : undefined,
    }
  } catch (e) {
    console.error('[Gemini Vision Error]', (e as Error).message)
    return { ok: false, reason: 'Error IA: ' + (e as Error).message }
  }
}

app.post('/api/collect-photo', async (req, res) => {
  const { userId, missionId, image } = req.body as {
    userId: string
    missionId: string
    image: string
  }
  if (!userId || !missionId || !image) {
    res.status(400).json({ error: 'userId, missionId y image requeridos' })
    return
  }
  const mission = db.listMissions().find((m) => m.id === missionId)
  if (!mission) {
    res.status(404).json({ error: 'mission not found' })
    return
  }

  const { mime, data } = stripDataUrl(image)
  const verification = await verifyWithPrompt(
    data,
    mime,
    `Esta foto es para la misión cultural: "${mission.name}". Objeto solicitado: "${mission.requestedObject}".
Determina si en la imagen se observa claramente un(a) ${mission.requestedObject} (por ejemplo: taza de café, o frito como empanada/carimañola).
ok=true si el objeto está visible; ok=false si es otro objeto no relacionado o no se distingue.`,
  )

  if (!verification.ok) {
    res.json({
      ok: false,
      reason: verification.reason ?? `No se detectó "${mission.requestedObject}" en la foto. Intenta enfocarlo mejor.`,
      label: verification.label,
    })
    return
  }

  try {
    const r = db.recordPhoto(userId, missionId)
    res.json({
      ok: true,
      progress: r.progress,
      target: mission.target,
      completed: r.completed,
      xp: r.xp,
      title: (r as { title?: string }).title,
      label: verification.label,
      reason: verification.reason,
    })
  } catch (e) {
    res.status(404).json({ ok: false, error: (e as Error).message })
  }
})

app.post('/api/claim', (req, res) => {
  const { userId, missionId } = req.body as { userId: string; missionId: string }
  try {
    const r = db.claimMission(userId, missionId)
    res.json({ ok: true, ...r })
  } catch (e) {
    res.status(400).json({ ok: false, error: (e as Error).message })
  }
})

// --- Site photo (Gemini vision verification with location context) ---
app.post('/api/verify-site', async (req, res) => {
  const { userId, siteId, image, userLat, userLng } = req.body as {
    userId: string
    siteId: string
    image: string
    userLat?: number
    userLng?: number
  }
  if (!userId || !siteId || !image) {
    res.status(400).json({ ok: false, error: 'userId, siteId e image requeridos' })
    return
  }
  const site = db.listSites().find((s) => s.id === siteId)
  if (!site) {
    res.status(404).json({ ok: false, error: 'site not found' })
    return
  }

  const { mime, data } = stripDataUrl(image)
  const siteCoords = `lat ${site.location.lat.toFixed(5)}, lng ${site.location.lng.toFixed(5)}`
  const userCoords =
    typeof userLat === 'number' && typeof userLng === 'number'
      ? `lat ${userLat.toFixed(5)}, lng ${userLng.toFixed(5)}`
      : 'desconocidas'

  const verification = await verifyWithPrompt(
    data,
    mime,
    `Esta foto fue tomada para validar la visita al sitio histórico: "${site.name}" (${site.category}) en Cartagena, Colombia.
Coordenadas del sitio: ${siteCoords}.
Historia del sitio: ${site.story}.
¿La imagen muestra de manera verosímil y clara elementos arquitectónicos, monumentos, fachadas o el entorno de "${site.name}"?
ok=true si coincide con el sitio o su entorno; ok=false si muestra un lugar no relacionado, una pared en blanco, el piso o algo genérico.`,
  )

  if (!verification.ok) {
    res.json({
      ok: false,
      reason: verification.reason ?? `Gemini no pudo confirmar que la foto sea de "${site.name}".`,
      label: verification.label,
    })
    return
  }

  try {
    const r = db.unlock(userId, siteId)
    res.json({ ok: true, xp: r.xp, title: r.title, label: verification.label, reason: verification.reason })
  } catch (e) {
    res.status(404).json({ ok: false, error: (e as Error).message })
  }
})

const PORT = Number(process.env.PORT ?? 4000)
app.listen(PORT, () => {
  console.log(`CulturaGo API on http://localhost:${PORT}`)
  const genai = getGenAI()
  if (genai) {
    console.log(`[Gemini Vision] Activa con modelo ${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}. Todas las fotos serán verificadas por IA.`)
  } else {
    console.warn('[advertencia] GEMINI_API_KEY no encontrada. Las verificaciones de fotos fallarán.')
  }
})
