# PingUp v2

A mobile-first social media web app built with React, Vite, Tailwind CSS, TanStack Query, and Supabase.

## Setup

1. Create a free Supabase project and enable the `pg_cron` extension.
2. Run [supabase/schema.sql](supabase/schema.sql) in the Supabase SQL editor (including all `-- v2 additions` blocks).
3. Copy `.env.example` to `.env` and fill in your Supabase project URL and **anon** key (never use the service-role key):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Install and run locally:
   ```bash
   npm install
   npm run dev
   ```

## Supabase Dashboard Settings

- **Authentication → Providers → Email**: Enable **Confirm email** so email verification is required.
- **Authentication → Providers → Google**: Enable Google OAuth and add your client ID/secret.
- **Authentication → URL Configuration**: Add your local URL (`http://localhost:5173`) and your deployed Vercel domain (`https://your-app.vercel.app`) to **Redirect URLs**.

## Deploy to Vercel

1. Push the repository to GitHub and import it in Vercel.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Environment Variables.
3. `vercel.json` is included so all SPA routes rewrite to `index.html`.

## Free-Tier Tips & Limitations

- **Project pausing**: Supabase free-tier projects pause after 7 days of inactivity; unpause from the dashboard if requests fail after idle time.
- **Storage limit**: Free tier includes 1 GB of storage. Images are compressed to WebP client-side before upload.
- **Stories cleanup**: `pg_cron` (`purge-stories`) deletes expired rows from `stories` every 30 minutes, but does not delete the corresponding files from Supabase Storage. Manually deleting your own story from the story viewer removes both the database row and the storage object.

## What I'd Build Next

- Push notifications via Web Push / service worker
- Hashtag search and trending topics page
- Automated Edge Function to purge expired story files from Storage
