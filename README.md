# Zitro.AI – Creator Studio | AI Video & Content Creation SaaS Platform

![Zitro.AI Creator Studio](public/home.png)

**Zitro.AI Creator Studio** is a dark-themed SaaS platform for AI-powered video editing, content creation, and media tools. Build viral clips, text stories, split-screen videos, auto-clipping, voice cloning, subtitles, and more—all in one creator dashboard.

---

## What is Zitro.AI Creator Studio?

Zitro.AI Creator Studio (Creator Studio Clone) is an **AI video creation platform** and **content creator dashboard** that combines:

- **AI video tools** – Auto-clipping, video ranking, split-screen, text-to-story
- **Voice & audio** – Voice cloning, TTS, vocal remover, speech enhancer, audio balancer
- **Video editing** – In-browser editor with FFmpeg, background removal, quick subtitles
- **Video downloader** – Instagram, TikTok, YouTube, Reddit
- **Utilities** – MP3 converter, video compressor, transcriber
- **AI video generation** – Veo3 integration

Built with **React 19**, **TypeScript**, **Vite**, **Tailwind CSS**, **Supabase**, and **Square** for auth and subscriptions. Ideal for creators, agencies, and anyone shipping short-form and social content.

---

## Features

| Category | Tools |
|----------|--------|
| **Video creation** | Edit video, split-screen, auto-clipping, text story, story video, Veo3 video |
| **AI & ranking** | Video ranking, auto-clipping, clip reasoning |
| **Voice & audio** | Voice clone, TTS, vocal remover, MP3 converter, audio balancer, speech enhancer |
| **Subtitles & script** | Quick subtitles, video transcriber |
| **Download** | Instagram, TikTok, YouTube, Reddit video downloader |
| **Media** | Background remover, video compressor |

- **i18n** – English and French
- **Responsive** – Mobile and desktop
- **Dark theme** – Default dark UI
- **Subscriptions** – Square + Lemon Squeezy; credit-based usage

---

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, Lucide React
- **Backend:** Node.js, Express
- **Auth & DB:** Supabase (auth, RLS, storage)
- **Payments:** Square, Lemon Squeezy
- **Media:** FFmpeg (WASM), @imgly/background-removal, Apify
- **i18n:** i18next, react-i18next

---

## Quick start

**Requirements:** Node.js ≥ 20, npm ≥ 10

```bash
# Clone the repository
git clone https://github.com/KuchikiRenji/creator-studio-clone.git
cd creator-studio-clone

# Install dependencies
npm install

# Development
npm run dev

# Production build
npm run build
npm run start
```

- **Dev:** `npm run dev` (Vite dev server)
- **Preview:** `npm run preview` (preview production build)
- **Start:** `npm run start` (runs `server.js`)

Configure environment variables for Supabase, Square, and any AI/API keys as required by the app.

---

## Project structure (high level)

- `src/` – React app: components, hooks, services, constants, i18n
- `server/` – Express server, Apify/FFmpeg helpers
- `supabase/` – Migrations and Supabase config
- `public/` – Static assets and FFmpeg WASM

---

## Author & contact

| | |
|--|--|
| **Name** | KuchikiRenji |
| **Email** | [KuchikiRenji@outlook.com](mailto:KuchikiRenji@outlook.com) |
| **GitHub** | [github.com/KuchikiRenji](https://github.com/KuchikiRenji) |
| **Discord** | `kuchiki_renji` |

---

## License

Private project. All rights reserved.

---

## Keywords (for discovery)

AI video editor · creator studio · content creation platform · video ranking · auto clipping · split screen video · voice cloning · subtitle generator · video downloader · SaaS · React · TypeScript · Supabase · Square
