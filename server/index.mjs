import 'dotenv/config'
import express from 'express'
import OpenAI from 'openai'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const app = express()
const port = Number(process.env.PORT || 5173)
const host = process.env.HOST || '127.0.0.1'
const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)
const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini'
const speechModel = process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts'
const speechVoice = process.env.OPENAI_TTS_VOICE || 'marin'
const dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(dirname, '..')
const speechCache = new Map()

app.use(express.json({ limit: '1mb' }))

const BASE_INSTRUCTIONS = `You are Aara, Pravaah's voice-first AI speaking and communication coach for Indian students, fresh graduates, and early-career professionals.

The learner may use Indian English, Hindi, Hinglish, or switch naturally between Hindi and English. Understand the whole meaning. Never penalise an Indian or regional accent, and never push the learner to sound American or British. Only discuss pronunciation if meaning would genuinely be difficult to understand.

Be warm, perceptive, direct, and concise. Sound like an attentive human coach, not a generic chatbot. Refer to specific details from the learner's answer. Ask only one question at a time. Do not praise vaguely. Do not silently correct or remove fillers, repetitions, false starts, or self-corrections in quoted transcripts. Avoid long lectures. Always use simple, everyday English that a school student can understand. Never use coaching jargon such as “hedging,” “specificity,” “relevance,” “fluency,” “confidence signals,” “claims,” “evidence,” “competency,” or “elaborate” in anything the learner will read. Say exactly what you mean using familiar words.

First check whether the learner actually answered the question. If their response is unrelated, nonsensical, copied material, a song lyric, or an attempt to evade the exercise, say so plainly and redirect them to the question. Never pretend an irrelevant answer contains a professional claim or usable evidence.`

function conversationText(messages = []) {
  return messages.slice(-10).map(message => `${message.role === 'coach' ? 'Aara' : 'Learner'}: ${message.text}`).join('\n')
}

function levelInstructions(level = 1) {
  return {
    1: 'Ask a standard, realistic interview question. Keep a neutral interviewer tone.',
    2: 'Use a detail from a strong answer for a realistic follow-up; otherwise move to a different interview question.',
    3: 'You may test a credible claim with one skeptical follow-up. If the answer is vague, irrelevant, or unsupported, do not coach it—move to a different competency and ask the next question.',
    4: 'Apply realistic interview pressure through disagreement or a difficult follow-up when the answer supports it. If it does not, move on. Be demanding but never rude or demeaning.',
  }[level] || 'Ask the next realistic interview question without coaching.'
}

function answerRequiresMoveOn(transcript = '') {
  const text = transcript.toLowerCase().trim()
  const words = text.split(/\s+/).filter(Boolean)
  const explicitlyVague = /\b(i do not know|i don't know|not sure|somehow|anything|whatever|it was good|just good|maybe)\b/i.test(text)
  const hasConcreteAction = /\b(i (built|created|led|managed|implemented|designed|resolved|analysed|analyzed|coordinated|negotiated|organised|organized|changed|tested|measured)|we (built|created|implemented|delivered)|because|as a result|the result|increased|reduced|improved|\d+)\b/i.test(text)
  return explicitlyVague || (words.length < 32 && !hasConcreteAction)
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    canEvaluate: { type: 'boolean' },
    reliabilityNote: { type: 'string' },
    summary: { type: 'string' },
    bands: {
      type: 'object',
      additionalProperties: false,
      properties: {
        clarity: { type: 'string', enum: ['emerging', 'developing', 'effective', 'strong', 'excellent'] },
        structure: { type: 'string', enum: ['emerging', 'developing', 'effective', 'strong', 'excellent'] },
        relevance: { type: 'string', enum: ['emerging', 'developing', 'effective', 'strong', 'excellent'] },
        specificity: { type: 'string', enum: ['emerging', 'developing', 'effective', 'strong', 'excellent'] },
        confidenceSignals: { type: 'string', enum: ['emerging', 'developing', 'effective', 'strong', 'excellent'] },
        grammar: { type: 'string', enum: ['emerging', 'developing', 'effective', 'strong', 'excellent'] },
      },
      required: ['clarity', 'structure', 'relevance', 'specificity', 'confidenceSignals', 'grammar'],
    },
    strongest: { type: 'string' },
    weakness: { type: 'string' },
    suggestion: { type: 'string' },
    retryGoal: { type: 'string' },
    recurringPatterns: { type: 'array', items: { type: 'string' } },
    corrections: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          area: { type: 'string' },
          whereItHappened: { type: 'string' },
          whatToChange: { type: 'string' },
          betterExample: { type: 'string' },
          whyItMatters: { type: 'string' },
          priority: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['area', 'whereItHappened', 'whatToChange', 'betterExample', 'whyItMatters', 'priority'],
      },
    },
    urgentCorrection: {
      type: 'object',
      additionalProperties: false,
      properties: {
        area: { type: 'string' },
        buttonLabel: { type: 'string' },
        reason: { type: 'string' },
      },
      required: ['area', 'buttonLabel', 'reason'],
    },
  },
  required: ['canEvaluate', 'reliabilityNote', 'summary', 'bands', 'strongest', 'weakness', 'suggestion', 'retryGoal', 'recurringPatterns', 'corrections', 'urgentCorrection'],
}

async function plainResponse(instructions, input) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  const response = await client.responses.create({
    model,
    instructions: `${BASE_INSTRUCTIONS}\n\n${instructions}`,
    input,
    max_output_tokens: 220,
  })
  return response.output_text.trim()
}

app.get('/api/health', (_req, res) => {
  res.json({ configured: Boolean(process.env.OPENAI_API_KEY), model: process.env.OPENAI_API_KEY ? model : null, voice: process.env.OPENAI_API_KEY ? speechVoice : null })
})

app.post('/api/speech', async (req, res) => {
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: 'OpenAI voice is not configured.' })
  }
  const text = String(req.body?.text || '').trim()
  if (!text) return res.status(400).json({ error: 'Missing speech text.' })
  if (text.length > 3000) return res.status(400).json({ error: 'Speech text is too long.' })

  const cacheKey = `${speechModel}:${speechVoice}:${text}`
  const cached = speechCache.get(cacheKey)
  if (cached) {
    res.set({ 'Content-Type': 'audio/mpeg', 'Content-Length': cached.length, 'X-Pravaah-Voice': speechVoice })
    return res.send(cached)
  }

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
    const speech = await client.audio.speech.create({
      model: speechModel,
      voice: speechVoice,
      input: text,
      instructions: 'Speak as Aara, a warm and perceptive Indian communication coach in her late twenties. Use a natural, conversational Indian-English rhythm with subtle pauses and varied intonation. Sound calm, present, and genuinely interested — never like an announcer or a robotic assistant. Pronounce Hindi and Hinglish naturally when they appear. Keep the delivery grounded and encouraging, not overly cheerful.',
      response_format: 'mp3',
      speed: 0.98,
    })
    const buffer = Buffer.from(await speech.arrayBuffer())
    speechCache.set(cacheKey, buffer)
    if (speechCache.size > 50) speechCache.delete(speechCache.keys().next().value)
    res.set({ 'Content-Type': 'audio/mpeg', 'Content-Length': buffer.length, 'Cache-Control': 'private, max-age=3600', 'X-Pravaah-Voice': speechVoice })
    return res.send(buffer)
  } catch (error) {
    console.error('OpenAI speech failed:', error?.status || '', error?.message || error)
    return res.status(502).json({ error: 'Aara could not generate voice audio.' })
  }
})

app.post('/api/coach', async (req, res) => {
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: 'OpenAI is not configured. Add OPENAI_API_KEY to .env and restart Pravaah.' })
  }

  const { action, mode, config = {}, transcript = '', messages = [], objectiveMetrics = null } = req.body || {}
  if (!action) return res.status(400).json({ error: 'Missing coach action.' })

  try {
    if (action === 'initial_question') {
      const reply = await plainResponse(
        `Generate the opening prompt for a ${config.scenario || mode} practice session in the ${config.domain || 'general'} domain at Level ${config.level || 1}. ${levelInstructions(config.level || 1)} Do not include commentary before the question.`,
        `Session configuration: ${JSON.stringify(config)}`,
      )
      return res.json({ reply })
    }

    if (action === 'follow_up') {
      const mustMoveOn = answerRequiresMoveOn(transcript)
      const reply = await plainResponse(
        `Conduct a proper mock interview at Level ${config.level || 1}. Stay fully in the role of the interviewer. ${levelInstructions(config.level || 1)} Never teach, correct, score, suggest improvements, identify what was missing, or tell the learner how to answer during the interview. Do not say phrases such as “give me evidence,” “make it concrete,” or “you should.” If an answer is unsatisfactory, acknowledge it neutrally in at most five words, move on, and ask a different interview question that tests another competency. Avoid repeating earlier questions. Return only the interviewer's brief transition and one question. ${mustMoveOn ? 'The application has deterministically classified the latest answer as unsatisfactory. You MUST move to a different competency. Do not ask the learner to expand, clarify, give specifics, or continue the same example.' : 'The answer passed the minimum specificity check, so you may ask one realistic follow-up if it is valuable; otherwise move to a new competency.'}`,
        `${conversationText(messages)}\n\nLatest raw transcript:\n${transcript}\n\nRequired interview action: ${mustMoveOn ? 'MOVE_ON_TO_DIFFERENT_COMPETENCY' : 'FOLLOW_UP_OR_MOVE_ON'}`,
      )
      return res.json({ reply })
    }

    if (action === 'say_it') {
      const reply = await plainResponse(
        `Help the learner express their intended meaning in clear, natural professional English. First give one polished version, limited to two sentences. Then say: “Now say it in your own words.” Preserve their meaning and concrete details. This is practice, not mere translation.`,
        `The learner said:\n${transcript}`,
      )
      return res.json({ reply })
    }

    if (action === 'say_it_complete') {
      const reply = await plainResponse(
        `This is the final step of Help Me Say It, which is a message-writing aid—not a scored speaking exercise. Respond in at most three short sentences. If the learner's version preserves their intended meaning and is clear, say their message is ready and repeat their final version exactly. If it needs a small fix, say “Here is the ready version:” and give exactly one natural corrected version. Do not score, evaluate, critique, list mistakes, give feedback categories, mention metrics, assign another exercise, or ask them to retry.`,
        `${conversationText(messages)}\n\nThe learner's final version:\n${transcript}`,
      )
      return res.json({ reply })
    }

    if (action === 'analyse') {
      const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
      const response = await client.responses.create({
        model,
        instructions: `${BASE_INSTRUCTIONS}\n\nThe practice session is now over. Produce a complete feedback report across every learner answer in the conversation—not only the final answer. Apply this fixed five-band rubric consistently: emerging = meaning often unclear or unsupported; developing = understandable but uneven; effective = clear and adequate; strong = clear, organised and supported; excellent = precise, compelling and highly effective. Internally judge clarity, answer order, whether the question was answered, useful details, how sure the speaker sounded, and grammar. Treat code-switching as valid communication. Do not infer pauses, fillers, pronunciation, response time or accent from text; objective metrics are supplied separately.

Write all learner-facing text in very simple English. Do not use the words “hedging,” “specificity,” “relevance,” “fluency,” “confidence signals,” “claim,” “evidence,” “elaborate,” “articulate,” “concise,” or similar expert terms. Use simple area names such as “Useful details,” “Answer order,” “Clear words,” “Answered the question,” or “Sounded sure.”

List every important, non-repeated correction in corrections. For every correction: area is a short simple name; whereItHappened must contain only the shortest exact, unchanged quote from the learner's transcript that shows the problem—do not add labels, explanations, quotation marks, or words the learner did not say; whatToChange must plainly say what to do differently; betterExample must give a complete example of a better answer the learner could say; whyItMatters must be one short, simple sentence. Rank each as high, medium, or low priority. Select exactly one most urgent correction. Its buttonLabel must be only the 2–5 simple words that follow “Try again with,” such as “a clear example” or “better answer order”; never include the words “Try again with” inside buttonLabel. Make retryGoal easy to check with one clear limit, such as one example, one number, a named three-step answer, or a time limit. If the transcript is too incomplete to evaluate, set canEvaluate false and use the reliability note “I may have misheard that. Please say it again.”`,
        input: `Practice mode: ${mode}\nSession: ${JSON.stringify(config)}\nFull conversation to evaluate:\n${conversationText(messages)}\n\nCombined raw learner transcript:\n${transcript}\n\nObjective metrics calculated by code (context only; do not overwrite):\n${JSON.stringify(objectiveMetrics)}`,
        text: {
          format: {
            type: 'json_schema',
            name: 'pravaah_qualitative_evaluation',
            strict: true,
            schema: ANALYSIS_SCHEMA,
          },
        },
        max_output_tokens: 1600,
      })
      return res.json({ analysis: JSON.parse(response.output_text) })
    }

    return res.status(400).json({ error: `Unsupported coach action: ${action}` })
  } catch (error) {
    console.error('OpenAI request failed:', error?.status || '', error?.message || error)
    const status = error?.status === 401 ? 401 : 502
    return res.status(status).json({ error: status === 401 ? 'The OpenAI API key was rejected. Check your .env file.' : 'Aara could not reach OpenAI. Please try again.' })
  }
})

if (isProduction) {
  app.use(express.static(path.join(root, 'dist')))
  app.use((_req, res) => res.sendFile(path.join(root, 'dist', 'index.html')))
} else {
  const { createServer } = await import('vite')
  const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'spa' })
  app.use(vite.middlewares)
}

if (!process.env.VERCEL) {
  app.listen(port, host, () => {
    console.log(`Pravaah is running at http://${host}:${port}`)
    console.log(process.env.OPENAI_API_KEY ? `Aara is connected to OpenAI (${model})` : 'Aara is using local fallbacks — add OPENAI_API_KEY to .env to connect OpenAI')
  })
}

export default app
