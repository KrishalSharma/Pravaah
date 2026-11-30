# Pravaah

A voice-first AI speaking and communication coach. Wispr Flow provides the raw transcript; OpenAI powers contextual coaching and qualitative analysis.

**Live prototype:** [pravaah-sable.vercel.app](https://pravaah-sable.vercel.app)

## Examiner quick start — Docker Compose

No `.env` file or secret key is required:

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The mapped port shows Pravaah itself, and `/api/health` reports that optional AI services are not configured. Stop it with `docker compose down`.

The Compose setup builds the Vite frontend, starts the production Express server on `0.0.0.0:3000`, and includes a health check. If optional environment variables exist, Compose passes them through; otherwise every value has a safe blank or local default.

## Local quick start — no secret keys required

Pravaah starts in local demo mode without an `.env` file or any API credentials:

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). In no-key mode, the interface, practice flows, deterministic objective metrics, local scoring, and local history remain available. OpenAI coaching, neural voice, Supabase authentication, and cloud history are optional enhancements.

No real secret keys are included in this repository. `.env` files are ignored by Git, and `.env.example` contains blank credential fields only.

## Optional: connect OpenAI

1. In Terminal, open the project:

   ```bash
   cd Pravaah
   ```

2. Create your private environment file only if you want AI coaching and neural voice:

   ```bash
   cp .env.example .env
   ```

3. Open `.env` in a text editor and add your OpenAI API key:

   ```text
   OPENAI_API_KEY=
   OPENAI_MODEL=gpt-4.1-mini
   OPENAI_TTS_MODEL=gpt-4o-mini-tts
   OPENAI_TTS_VOICE=marin
   PORT=5173
   ```

   Never add the key to `src/`, commit it to Git, or expose it through a `VITE_` variable. The browser calls Pravaah's local server; only the server communicates with OpenAI.

4. Start Pravaah:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:5173](http://localhost:5173). A live practice session will show **OpenAI connected** beside Aara when setup is successful.

Restart `npm run dev` after changing `.env`.

## Optional: permanent user history with Supabase

Pravaah stores the complete user history in Supabase: practice sessions, every coach and learner message, raw transcripts, retries, objective metrics, and full feedback reports. Row Level Security ensures an authenticated user can only access their own rows.

1. Create a Supabase project.
2. Open **SQL Editor** and run the files in `supabase/migrations/` in filename order. The second migration removes unsafe browser-import rows created by early prototype builds.
3. In Google Cloud, configure the OAuth consent screen and create an OAuth Client ID for a **Web application**. Add `http://127.0.0.1:5173` as an authorized JavaScript origin and add the Supabase callback URL shown on the Supabase Google provider page as an authorized redirect URI.
4. In Supabase, open **Authentication → Sign In / Providers → Google**, enable it, enter the Google Client ID and Client Secret, and save.
5. In **Authentication → URL Configuration**, set the Site URL to the local or deployed Pravaah URL and add the same URLs to the redirect allow list.
6. Copy the Project URL and publishable key from **Project Settings → API** into `.env`:

   ```text
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

The publishable key is intentionally available to the browser. Do not use a Supabase service-role key in a `VITE_` variable. Database access is protected by the migration's per-user RLS policies.

## Aara's voice

Coach messages use OpenAI text-to-speech with the `marin` voice and custom delivery instructions for a warm, natural Indian-English conversational rhythm. The browser's robotic system voice is used only if neural voice generation is temporarily unavailable. The voice is AI-generated.

## Deploy to Vercel

The Vite frontend and Express API are ready for Vercel. The catch-all API function is at `api/[...path].mjs` and keeps the OpenAI key server-side.

1. Import the repository into Vercel or run `vercel` from the project directory.
2. Add these Environment Variables for Production and Preview:

   ```text
   OPENAI_API_KEY
   OPENAI_MODEL
   OPENAI_TTS_MODEL
   OPENAI_TTS_VOICE
   VITE_SUPABASE_URL
   VITE_SUPABASE_PUBLISHABLE_KEY
   ```

3. Deploy, then add the final Vercel URL to Supabase **Authentication → URL Configuration**.
4. Redeploy after changing environment variables.

## Local production build

```bash
npm run build
npm start
```

The production server serves the built web app and the private `/api/coach` endpoint from the same origin.
