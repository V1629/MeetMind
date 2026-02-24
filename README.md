# 🎙️ MeetMind - AI Meeting Transcriber & Summarizer

A complete production-ready system for real-time meeting transcription and AI-powered summarization using Google Meet, Gemini AI, and modern web technologies.

## 📋 Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup Instructions](#setup-instructions)
- [Usage](#usage)
- [API Documentation](#api-documentation)
- [Troubleshooting](#troubleshooting)
- [License](#license)

## 🎯 Overview

MeetMind captures Google Meet audio in real-time through a Chrome extension, transcribes it using Google's Gemini AI, and generates comprehensive meeting summaries with key points, decisions, and action items.

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    GOOGLE MEET TAB                          │
│                  (meet.google.com)                          │
└──────────────┬──────────────────────────────────────────────┘
               │ Audio Stream
               ▼
┌─────────────────────────────────────────────────────────────┐
│              CHROME EXTENSION (Manifest V3)                 │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ Content.js  │  │ Background.js │  │   Popup.js   │      │
│  └─────────────┘  └──────────────┘  └──────────────┘      │
│         │                │                    │             │
│         │    1-min WAV chunks (60s)          │             │
└─────────┼────────────────┼────────────────────┼─────────────┘
          │                │                    │
          │                ▼                    │
          │    ┌─────────────────────┐         │
          │    │   FASTAPI BACKEND   │         │
          │    │   (localhost:8000)  │         │
          │    │                     │         │
          │    │  ┌──────────────┐  │         │
          │    │  │ Gemini API   │  │         │
          │    │  │ Transcription│  │         │
          │    │  └──────────────┘  │         │
          │    │                     │         │
          │    │  ┌──────────────┐  │         │
          │    │  │   SQLite DB  │  │         │
          │    │  └──────────────┘  │         │
          │    └─────────────────────┘         │
          │                │                    │
          │                ▼                    │
          │    ┌─────────────────────┐         │
          └───►│  NEXT.JS FRONTEND   │◄────────┘
               │  (localhost:3000)   │
               │                     │
               │  - Meeting List     │
               │  - Transcripts      │
               │  - AI Summaries     │
               └─────────────────────┘
```

## ✨ Features

### Real-Time Processing
- ✅ Live audio capture from Google Meet
- ✅ Automatic 1-minute audio chunking
- ✅ Progressive transcript building
- ✅ Background processing

### AI-Powered
- ✅ High-accuracy transcription via Gemini 1.5
- ✅ Intelligent meeting summarization
- ✅ Key points extraction
- ✅ Decision tracking
- ✅ Action items identification

### User Interface
- ✅ Clean, modern design
- ✅ Meeting history dashboard
- ✅ Side-by-side transcript and summary view
- ✅ Real-time updates
- ✅ Mobile-responsive

## 🛠️ Tech Stack

### Backend
- **FastAPI** - Modern Python web framework
- **SQLAlchemy** - ORM for database operations
- **SQLite** - Lightweight database
- **Google Gemini AI** - Transcription and summarization
- **Uvicorn** - ASGI server

### Frontend
- **Next.js 14** - React framework with App Router
- **TypeScript** - Type-safe JavaScript
- **Tailwind CSS** - Utility-first CSS framework
- **Axios** - HTTP client

### Extension
- **Chrome Extension Manifest V3**
- **chrome.tabCapture API** - Audio capture
- **MediaRecorder API** - Audio recording
- **Web Audio API** - WAV conversion

## 📁 Project Structure

```
meetmind/
├── backend/
│   ├── main.py                 # FastAPI application
│   ├── database.py             # Database configuration
│   ├── models.py               # SQLAlchemy models & schemas
│   ├── gemini_service.py       # Gemini AI integration
│   ├── requirements.txt        # Python dependencies
│   └── .env.example            # Environment variables template
│
├── frontend/
│   ├── app/
│   │   ├── layout.tsx          # Root layout
│   │   ├── page.tsx            # Homepage (meeting list)
│   │   ├── globals.css         # Global styles
│   │   ├── api/
│   │   │   └── meetingsApi.ts  # API service
│   │   └── meeting/
│   │       └── [id]/
│   │           └── page.tsx    # Meeting detail page
│   ├── package.json            # Node dependencies
│   ├── next.config.js          # Next.js configuration
│   ├── tailwind.config.js      # Tailwind configuration
│   ├── tsconfig.json           # TypeScript configuration
│   └── .env.local.example      # Environment variables template
│
├── extension/
│   ├── manifest.json           # Extension manifest
│   ├── background.js           # Service worker (audio handling)
│   ├── content.js              # Content script (Meet detection)
│   ├── popup.html              # Extension popup UI
│   ├── popup.js                # Popup functionality
│   └── icons/                  # Extension icons
│
└── README.md                   # This file
```

## 📋 Prerequisites

### Required Software
- **Python 3.8+** - [Download](https://www.python.org/downloads/)
- **Node.js 18+** - [Download](https://nodejs.org/)
- **Google Chrome** - [Download](https://www.google.com/chrome/)

### Required API Keys
- **Gemini API Key** from Google AI Studio

## 🚀 Setup Instructions

### 1. Get Gemini API Key

1. Visit [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Sign in with your Google account
3. Click **"Get API Key"**
4. Click **"Create API key in new project"**
5. Copy the generated API key

### 2. Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# On Windows:
venv\Scripts\activate
# On macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Create .env file
cp .env.example .env

# Edit .env and add your Gemini API key
# GEMINI_API_KEY=your_api_key_here
```

**Start the backend server:**

```bash
python main.py
```

The backend will start at `http://localhost:8000`

You should see:
```
✓ Database initialized successfully
🚀 MeetMind API started successfully
INFO:     Uvicorn running on http://0.0.0.0:8000
```

### 3. Frontend Setup

Open a new terminal:

```bash
# Navigate to frontend directory
cd frontend

# Install dependencies
npm install

# Create environment file
cp .env.local.example .env.local

# Start development server
npm run dev
```

The frontend will start at `http://localhost:3000`

### 4. Chrome Extension Setup

1. Open Chrome and go to `chrome://extensions/`
2. Enable **"Developer mode"** (toggle in top-right corner)
3. Click **"Load unpacked"**
4. Select the `extension` folder from the project
5. The MeetMind extension should now appear in your extensions

**Creating Icons (Optional):**
- The extension needs three icon files (16x16, 48x48, 128x128 pixels)
- See `extension/icons/ICONS_README.md` for instructions
- Extension will work without icons, but Chrome will show a placeholder

## 📖 Usage

### Step 1: Start a Google Meet

1. Go to [meet.google.com](https://meet.google.com)
2. Start or join a meeting

### Step 2: Start Recording

1. Click the MeetMind extension icon in Chrome
2. Click **"Start Recording"**
3. The extension will:
   - Capture the audio
   - Create a meeting record
   - Send audio chunks every 60 seconds
   - Transcribe in real-time

### Step 3: Monitor Progress

1. Open `http://localhost:3000` in another tab
2. See your meeting appear in the list
3. Click on it to view:
   - Live transcript (updates as chunks are processed)
   - Processing status

### Step 4: End Meeting

1. Click the extension icon
2. Click **"Stop Recording"**
3. The system will:
   - Process final audio chunk
   - Generate AI summary
   - Update the meeting record

### Step 5: View Results

1. Refresh the meeting detail page
2. See the complete:
   - Full transcript
   - AI-generated summary with:
     - Meeting overview
     - Key discussion points
     - Decisions made
     - Action items
     - Important notes

## 🔌 API Documentation

### Base URL
```
http://localhost:8000
```

### Endpoints

#### `GET /`
Health check endpoint

**Response:**
```json
{
  "status": "ok",
  "service": "MeetMind API",
  "version": "1.0.0"
}
```

#### `POST /api/meetings`
Create a new meeting

**Request Body:**
```json
{
  "title": "Team Standup - Jan 15"
}
```

**Response:**
```json
{
  "id": "uuid",
  "title": "Team Standup - Jan 15",
  "created_at": "2024-01-15T10:30:00",
  "transcript": "",
  "summary": ""
}
```

#### `GET /api/meetings`
Get all meetings

**Response:**
```json
[
  {
    "id": "uuid",
    "title": "Team Standup - Jan 15",
    "created_at": "2024-01-15T10:30:00",
    "summary_preview": "Discussion about..."
  }
]
```

#### `GET /api/meetings/{meeting_id}`
Get specific meeting

**Response:**
```json
{
  "id": "uuid",
  "title": "Team Standup - Jan 15",
  "created_at": "2024-01-15T10:30:00",
  "transcript": "Full transcript...",
  "summary": "## Meeting Overview\n..."
}
```

#### `POST /api/transcribe-chunk`
Transcribe audio chunk

**Form Data:**
- `meeting_id`: Meeting UUID
- `audio`: WAV audio file

**Response:**
```json
{
  "status": "success",
  "meeting_id": "uuid",
  "transcript_length": 1245,
  "chunk_transcribed": true
}
```

#### `POST /api/finalize-meeting`
Generate meeting summary

**Request Body:**
```json
{
  "meeting_id": "uuid"
}
```

**Response:**
```json
{
  "status": "success",
  "meeting_id": "uuid",
  "summary_generated": true
}
```

#### `DELETE /api/meetings/{meeting_id}`
Delete a meeting

**Response:**
```json
{
  "status": "success",
  "message": "Meeting deleted"
}
```

## 🐛 Troubleshooting

### Backend Issues

**Error: "GEMINI_API_KEY not found"**
- Make sure `.env` file exists in `backend/` directory
- Check that `GEMINI_API_KEY` is set correctly
- Restart the backend server

**Error: "Failed to capture tab audio"**
- Make sure you're on a `meet.google.com` tab
- Check Chrome permissions for the extension
- Try refreshing the Google Meet page

**Error: "Audio processing failed"**
- Check backend logs for details
- Verify Gemini API key is valid
- Check internet connection

### Frontend Issues

**Error: "Failed to load meetings"**
- Make sure backend is running at `http://localhost:8000`
- Check browser console for CORS errors
- Verify `.env.local` has correct `NEXT_PUBLIC_API_URL`

**Blank page or components not loading**
- Clear browser cache
- Run `npm install` again
- Check for console errors

### Extension Issues

**Extension not appearing**
- Make sure Developer Mode is enabled in `chrome://extensions/`
- Check that extension is loaded and enabled
- Look for errors in extension details

**Recording not starting**
- Reload the Google Meet page
- Check extension popup for error messages
- Verify backend is running

**Audio not being transcribed**
- Check backend logs for transcription errors
- Verify audio chunks are being received
- Check Gemini API quota/limits

### General Tips

1. **Check all three components are running:**
   - Backend: `http://localhost:8000`
   - Frontend: `http://localhost:3000`
   - Extension: Loaded in Chrome

2. **View logs:**
   - Backend: Terminal running `python main.py`
   - Frontend: Terminal running `npm run dev`
   - Extension: Chrome DevTools → Extensions → Service Worker

3. **Clear data:**
   - Delete `backend/meetmind.db` to reset database
   - Clear browser cache
   - Reload extension

## 🎯 Production Deployment Tips

### Backend
- Use PostgreSQL instead of SQLite
- Add authentication/authorization
- Implement rate limiting
- Add logging and monitoring
- Use environment-based configuration
- Deploy to cloud (AWS, GCP, Heroku)

### Frontend
- Build for production: `npm run build`
- Deploy to Vercel, Netlify, or similar
- Add error tracking (Sentry)
- Implement analytics

### Extension
- Create production build
- Submit to Chrome Web Store
- Add usage analytics
- Implement error tracking

## 📄 License

This project is open source and available under the MIT License.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📧 Support

For issues, questions, or feedback:
- Open an issue on GitHub
- Check the troubleshooting section
- Review the API documentation

---

**Built with ❤️ using FastAPI, Next.js, and Gemini AI**