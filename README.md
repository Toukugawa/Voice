# Kestrel Voice

**Discord voice channel live transcription, Asian-to-English translation, searchable speaker database, and local audio pipeline console tuned for ASUS ROG Strix G15 Advantage Edition (G513QY — Ryzen 9 5900HX + Radeon RX 6800M 12 GB).**

---

## Features

- **Live Multilingual Transcription to English**: Real-time speech-to-text translating 19 Asian and global languages (Japanese, Korean, Mandarin Simplified/Traditional, Cantonese, Vietnamese, Thai, Indonesian, Tagalog/Filipino, Malay, Burmese, Khmer, Lao, Hindi, Bengali, Tamil, Urdu, Mongolian, and English) into English.
- **Searchable Local SQLite Database with Speaker Identification**: Persistent local WAL SQLite database (`data/kestrel.db`) storing original native script, English translation, Discord user ID / handle attribution, latency metrics, CSV export, and per-speaker Applio RVC `.pth` model mapping.
- **Dual Whisper Architecture**:
  - **100% Offline Local Server**: First-class integration with [`drajb/whisper-local`](https://github.com/drajb/whisper-local) (`whisper-local --serve --serve-port 7777`) exposing a local OpenAI-compatible endpoint (`http://127.0.0.1:7777/v1/audio/transcriptions`) with zero cloud audio upload.
  - **OpenAI Whisper Cloud API**: Optional server-side proxy calling `https://api.openai.com/v1/audio/translations` (`model=whisper-1`) to free ~1.7–3.2 GB of RX 6800M VRAM during heavier titles.
- **G513QY GPU/VRAM & 1440p 180Hz Esports Tuner**:
  - Dedicated 12 GB GDDR6 VRAM allocation model for **AMD Radeon RX 6800M (Navi 22 / `gfx1031`)** and 16-thread CPU affinity mask generator (`0xC000` / `0xF000`) for **AMD Ryzen 9 5900HX**.
  - Trade-off controls prioritizing GPU batch utilization (larger chunk windows & beam search) over raw latency while protecting **2560×1440 @ 180Hz** frame pacing in Valorant, CS2, Overwatch 2, Apex Legends, and League of Legends.
  - Supports both **Windows 11 DirectML** and **Linux ROCm 6.x** (`HSA_OVERRIDE_GFX_VERSION=10.3.0`).
- **Local [`IAHispano/Applio`](https://github.com/IAHispano/Applio) RVC v2 & Lightweight Pre-Translation Pipeline**:
  - Strictly localhost-bound (`127.0.0.1:6969`) Applio voice conversion configuration (RMVPE / FCPE / Crepe-Tiny, index rate, pitch shift, chunk window).
  - Optional pre-processing translation stage (`NLLB-200-distilled-600M` / `M2M100-418M` / `MarianMT` INT8 on RX 6800M or 5900HX CPU) to translate user audio input before Applio RVC inference.
- **One-Click Local Companion Bundle Export**: Generates `discord_voice_listener.py`, `whisper_local_config.yaml`, `g513qy_tuning.json`, `applio_local_config.json`, and `run_g513qy.bat` directly from your saved hardware profile.

---

## Quick Start (Development)

### Prerequisites
- Node.js 22+
- Python 3.10+ (for local Discord voice receive bot, `drajb/whisper-local`, and `IAHispano/Applio`)

### 1. Install & Run Kestrel Voice Console
```bash
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:3000`.

### 2. Environment Variables (`.env`)
Keep all API keys and bot tokens strictly in server-side `.env` (never commit `.env` to Git):
```env
# Optional: Enables OpenAI Whisper Cloud API (/v1/audio/translations)
OPENAI_API_KEY=""

# Optional: Built-in browser mic transcription & pre-translation voice preview
GEMINI_API_KEY=""

# Required for the local Python Discord voice receive bot
DISCORD_BOT_TOKEN=""
```

### 3. Set Up Offline `drajb/whisper-local` Server
```bash
git clone https://github.com/drajb/whisper-local.git
cd whisper-local
pip install -e .
whisper-local --serve --serve-port 7777
```
This starts a local OpenAI-compatible server at `http://127.0.0.1:7777/v1/audio/transcriptions`.

### 4. Set Up Local `IAHispano/Applio` (RX 6800M)
```bash
git clone https://github.com/IAHispano/Applio.git
```
- **Windows 11 (DirectML)**: Run Applio's AMD/DirectML installer for native RDNA 2 acceleration.
- **Linux (ROCm 6.x)**: Export `HSA_OVERRIDE_GFX_VERSION=10.3.0` for Navi 22 (`gfx1031`).

### 5. Set Up Local Discord Voice Receive Bot
```bash
pip install discord.py discord-ext-voice-recv httpx faster-whisper ctranslate2
```
Export your tuned `discord_voice_listener.py`, `whisper_local_config.yaml`, `applio_local_config.json`, and `run_g513qy.bat` from the **Whisper Setup Guide** tab in the app, then run `run_g513qy.bat` (Windows) or `discord_voice_listener.py` and type `!join` in Discord.

---

## Building the Windows `.exe`

### Option A: Build Locally on Windows 11 (Recommended on G513QY)
Requires Node.js 22 on Windows x64:
```powershell
npm install
npm run build:exe
```
This builds the React production bundle, compiles the Express backend into a single bundle, and packages a standalone portable Windows folder at:
```text
release/KestrelVoice-win-x64/
  ├── KestrelVoice.exe
  ├── dist/
  ├── node_modules/better-sqlite3/
  └── .env.example
```
Double-click `KestrelVoice.exe` to start the local server on `http://127.0.0.1:3000`.

### Option B: Automatic Build via GitHub Actions
Push this repository to GitHub and either:
1. Run the **Build Windows EXE** workflow manually from the **Actions** tab, or
2. Push a release tag:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
GitHub Actions (`windows-latest`) compiles the native Windows x64 `better-sqlite3` bindings, builds `KestrelVoice.exe`, and publishes `KestrelVoice-G513QY-win-x64.zip` as a workflow artifact and GitHub Release asset.

---

## Running Unit Tests

```bash
npm test
```

## License

Apache-2.0
