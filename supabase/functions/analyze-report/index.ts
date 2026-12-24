import { createClient } from 'npm:@supabase/supabase-js@2'
import { GoogleGenAI } from 'npm:@google/genai'

const BUCKET_NAME = 'report-photos'
const ALLOWED_URGENCY = new Set(['low', 'medium', 'high', 'critical'])
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const GEMINI_TIMEOUT_MS = 20_000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SAFE_FILENAME_RE = /^[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json'
    }
  })
}

/**
 * Strictly accepts only public object URLs pointing to this exact Supabase
 * project's `report-photos` bucket and extracts the single safe filename.
 * Never fetches arbitrary URLs.
 */
function extractReportPhotoPath(photoUrl: string, supabaseUrl: string): string | null {
  try {
    const expected = new URL(supabaseUrl)
    const parsed = new URL(photoUrl)

    if (parsed.protocol !== expected.protocol || parsed.origin !== expected.origin) {
      return null
    }
    if (parsed.search !== '' || parsed.hash !== '') {
      return null
    }

    const prefix = `/storage/v1/object/public/${BUCKET_NAME}/`
    if (!parsed.pathname.startsWith(prefix)) {
      return null
    }

    const rawSuffix = parsed.pathname.slice(prefix.length)
    if (!rawSuffix || rawSuffix.includes('%2f') || rawSuffix.includes('%2F') || rawSuffix.includes('%5c') || rawSuffix.includes('%5C')) {
      return null
    }

    const decoded = decodeURIComponent(rawSuffix)
    if (
      decoded.includes('/') ||
      decoded.includes('\\') ||
      decoded.includes('..') ||
      !SAFE_FILENAME_RE.test(decoded)
    ) {
      return null
    }

    return decoded
  } catch {
    return null
  }
}

function mimeFromFilename(filename: string, blobType: string): string | null {
  if (blobType && ALLOWED_MIME.has(blobType)) {
    return blobType
  }
  const lower = filename.toLowerCase()
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  return null
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

function validateAnalysis(raw: unknown): {
  urgency: 'low' | 'medium' | 'high' | 'critical'
  reason: string
  shows_water_problem: boolean
} | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Record<string, unknown>

  const urgency = typeof record.urgency === 'string' ? record.urgency.trim().toLowerCase() : ''
  if (!ALLOWED_URGENCY.has(urgency)) return null

  const rawReason = typeof record.reason === 'string' ? record.reason.replace(/\s+/g, ' ').trim() : ''
  if (rawReason.length < 3) return null
  const reason = rawReason.slice(0, 300)

  if (typeof record.shows_water_problem !== 'boolean') return null

  return {
    urgency: urgency as 'low' | 'medium' | 'high' | 'critical',
    reason,
    shows_water_problem: record.shows_water_problem
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Gemini analysis timed out.'))
    }, timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405)
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').trim()
  const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim()
  const geminiApiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim()
  const geminiModel = (Deno.env.get('GEMINI_MODEL') || '').trim() || 'gemini-flash-lite-latest'

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { status: 'awaiting_review', error: 'Supabase server credentials are missing.' },
      500
    )
  }

  if (!geminiApiKey) {
    return jsonResponse(
      { status: 'awaiting_review', error: 'GEMINI_API_KEY secret is not configured.' },
      503
    )
  }

  let reportId = ''
  try {
    const body = await req.json()
    reportId = typeof body?.reportId === 'string' ? body.reportId.trim() : ''
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400)
  }

  if (!UUID_RE.test(reportId)) {
    return jsonResponse({ error: 'Valid reportId UUID is required.' }, 400)
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  })

  const { data: report, error: fetchError } = await admin
    .from('reports')
    .select('id, type, description, photo_url, urgency')
    .eq('id', reportId)
    .maybeSingle()

  if (fetchError) {
    return jsonResponse(
      { status: 'awaiting_review', error: 'Could not load report record.' },
      500
    )
  }

  if (!report) {
    return jsonResponse({ error: 'Report not found.' }, 404)
  }

  // Prevent repeated calls from overwriting finalized urgency ratings
  if (report.urgency && report.urgency !== 'pending') {
    return jsonResponse({ status: 'already_rated', report })
  }

  if (!report.photo_url) {
    return jsonResponse(
      { status: 'awaiting_review', error: 'Report has no photo to analyze.' },
      400
    )
  }

  const objectPath = extractReportPhotoPath(report.photo_url, supabaseUrl)
  if (!objectPath) {
    return jsonResponse(
      {
        status: 'awaiting_review',
        error: 'Photo URL is not in the allowed report-photos bucket.'
      },
      400
    )
  }

  // Download directly from Supabase Storage bucket (never fetch arbitrary URLs)
  const { data: photoBlob, error: downloadError } = await admin.storage
    .from(BUCKET_NAME)
    .download(objectPath)

  if (downloadError || !photoBlob) {
    return jsonResponse(
      { status: 'awaiting_review', error: 'Could not read photo from report-photos bucket.' },
      502
    )
  }

  if (photoBlob.size > MAX_IMAGE_BYTES) {
    return jsonResponse(
      { status: 'awaiting_review', error: 'Photo exceeds 5 MB limit.' },
      400
    )
  }

  const mimeType = mimeFromFilename(objectPath, photoBlob.type)
  if (!mimeType) {
    return jsonResponse(
      { status: 'awaiting_review', error: 'Unsupported image format.' },
      400
    )
  }

  const base64Image = arrayBufferToBase64(await photoBlob.arrayBuffer())

  const ai = new GoogleGenAI({
    apiKey: geminiApiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  })

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: geminiModel,
        store: false,
        system_instruction:
          'You triage Karachi municipal water-issue photos. Assess public safety, flooding depth/spread, road blockage, contamination/sewage risk, and active pipe loss. Return concise, factual JSON only. If the photo does not clearly show a water problem, set shows_water_problem to false and rate urgency conservatively.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Image
          },
          {
            type: 'text',
            text: `Reported type: ${report.type}. Citizen description: ${report.description}. Rate urgency (low, medium, high, critical), provide one concise sentence explaining why, and state whether the photo actually shows a water problem.`
          }
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              urgency: {
                type: 'string',
                enum: ['low', 'medium', 'high', 'critical']
              },
              reason: {
                type: 'string',
                description: 'One concise sentence explaining the urgency rating.'
              },
              shows_water_problem: {
                type: 'boolean',
                description: 'True if the photo clearly depicts a water problem.'
              }
            },
            required: ['urgency', 'reason', 'shows_water_problem']
          }
        }
      }),
      GEMINI_TIMEOUT_MS
    )

    const rawText = interaction.output_text?.trim() || ''
    const parsed = validateAnalysis(JSON.parse(rawText))

    if (!parsed) {
      throw new Error('Model returned invalid urgency JSON.')
    }

    const { data: updated, error: updateError } = await admin
      .from('reports')
      .update({
        urgency: parsed.urgency,
        ai_reason: parsed.reason,
        ai_shows_water: parsed.shows_water_problem,
        updated_at: new Date().toISOString()
      })
      .eq('id', report.id)
      .select('*')
      .single()

    if (updateError) {
      throw new Error('Could not save urgency rating to database.')
    }

    return jsonResponse({ status: 'rated', report: updated })
  } catch (err) {
    // Leave report saved as awaiting review (urgency null) so UI never stalls
    const message = err instanceof Error ? err.message : 'Urgency analysis failed.'
    return jsonResponse({ status: 'awaiting_review', error: message }, 502)
  }
})
