"""
MeetMind FastAPI Backend
Main application file with API endpoints
"""
import os
import shutil
from datetime import datetime
from typing import List
from fastapi import FastAPI, File, UploadFile, Depends, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from dotenv import load_dotenv

from database import get_db, init_db
from models import (
    Meeting,
    MeetingCreate,
    MeetingResponse,
    MeetingListItem,
    FinalizeMeetingRequest
)
from gemini_service import gemini_service

# Load environment variables
load_dotenv()

# Initialize FastAPI app
app = FastAPI(
    title="MeetMind API",
    description="AI-powered meeting transcription and summarization",
    version="1.0.0"
)

# Configure CORS
# Default to allow all origins during local development so the
# extension (chrome-extension://...) and frontend can reach the API.
# In production, set the CORS_ORIGINS env var to a comma-separated list
# of allowed origins (e.g. https://yourdomain.com).
CORS_ORIGINS = os.getenv("CORS_ORIGINS", "*")
if CORS_ORIGINS == "*":
    allow_origins = ["*"]
else:
    allow_origins = [o.strip() for o in CORS_ORIGINS.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create temp directory for audio chunks
TEMP_DIR = "temp_audio"
os.makedirs(TEMP_DIR, exist_ok=True)


@app.on_event("startup")
async def startup_event():
    """Initialize database on startup"""
    init_db()
    print("🚀 MeetMind API started successfully")


@app.get("/")
async def root():
    """Health check endpoint"""
    return {
        "status": "ok",
        "service": "MeetMind API",
        "version": "1.0.0"
    }


@app.post("/api/meetings", response_model=MeetingResponse)
async def create_meeting(
    meeting: MeetingCreate,
    db: Session = Depends(get_db)
):
    """
    Create a new meeting record.
    Called when a meeting starts.
    """
    try:
        new_meeting = Meeting(
            title=meeting.title,
            created_at=datetime.utcnow(),
            transcript="",
            summary=""
        )
        db.add(new_meeting)
        db.commit()
        db.refresh(new_meeting)

        print(f"✓ Created meeting: {new_meeting.id} - {new_meeting.title}")
        return new_meeting

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to create meeting: {str(e)}")


@app.get("/api/meetings", response_model=List[MeetingListItem])
async def get_meetings(db: Session = Depends(get_db)):
    """
    Get all meetings (for homepage list).
    Returns meetings sorted by creation date (newest first).
    """
    try:
        meetings = db.query(Meeting).order_by(Meeting.created_at.desc()).all()

        # Convert to list items with summary preview
        meeting_list = []
        for meeting in meetings:
            summary_preview = meeting.summary[:150] + "..." if len(meeting.summary) > 150 else meeting.summary
            if not summary_preview:
                summary_preview = "Processing..."

            meeting_list.append(MeetingListItem(
                id=meeting.id,
                title=meeting.title,
                created_at=meeting.created_at,
                summary_preview=summary_preview
            ))

        return meeting_list

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch meetings: {str(e)}")


@app.get("/api/meetings/{meeting_id}", response_model=MeetingResponse)
async def get_meeting(meeting_id: str, db: Session = Depends(get_db)):
    """
    Get a specific meeting by ID.
    Returns full transcript and summary.
    """
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()

    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    return meeting


@app.post("/api/transcribe-chunk")
async def transcribe_chunk(
    meeting_id: str = Form(...),
    audio: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Transcribe an audio chunk and append to meeting transcript.
    
    Receives:
    - meeting_id: UUID of the meeting
    - audio: WAV audio file chunk
    
    Process:
    1. Save audio chunk temporarily
    2. Send to Gemini for transcription
    3. Append transcript to meeting record
    4. Clean up temporary file
    """
    try:
        # Get meeting
        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if not meeting:
            raise HTTPException(status_code=404, detail="Meeting not found")

        # Save audio chunk temporarily
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
        temp_file_path = os.path.join(TEMP_DIR, f"{meeting_id}_{timestamp}.wav")

        with open(temp_file_path, "wb") as buffer:
            shutil.copyfileobj(audio.file, buffer)

        print(f"📁 Saved audio chunk: {temp_file_path}")

        # Transcribe using Gemini
        transcript_chunk = gemini_service.transcribe_audio_chunk(temp_file_path)

        if transcript_chunk:
            # Append to existing transcript with timestamp
            if meeting.transcript:
                meeting.transcript += f"\n\n{transcript_chunk}"
            else:
                meeting.transcript = transcript_chunk

            db.commit()
            print(f"✓ Appended transcript to meeting {meeting_id}")

        # Clean up temp file
        if os.path.exists(temp_file_path):
            os.remove(temp_file_path)

        return {
            "status": "success",
            "meeting_id": meeting_id,
            "transcript_length": len(meeting.transcript),
            "chunk_transcribed": transcript_chunk is not None
        }

    except Exception as e:
        db.rollback()
        print(f"❌ Error transcribing chunk: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(e)}")


@app.post("/api/finalize-meeting")
async def finalize_meeting(
    request: FinalizeMeetingRequest,
    db: Session = Depends(get_db)
):
    """
    Finalize a meeting by generating the summary.
    Called when the meeting ends.
    
    Process:
    1. Get complete transcript
    2. Generate summary using Gemini
    3. Update meeting record with summary
    """
    try:
        meeting = db.query(Meeting).filter(Meeting.id == request.meeting_id).first()

        if not meeting:
            raise HTTPException(status_code=404, detail="Meeting not found")

        if not meeting.transcript:
            raise HTTPException(status_code=400, detail="No transcript available to summarize")

        # Generate summary
        print(f"🔄 Finalizing meeting: {meeting.id}")
        summary = gemini_service.generate_meeting_summary(meeting.transcript)

        if summary:
            meeting.summary = summary
            db.commit()
            print(f"✓ Meeting finalized: {meeting.id}")

            return {
                "status": "success",
                "meeting_id": meeting.id,
                "summary_generated": True
            }
        else:
            raise HTTPException(status_code=500, detail="Failed to generate summary")

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"❌ Error finalizing meeting: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Finalization failed: {str(e)}")


@app.delete("/api/meetings/{meeting_id}")
async def delete_meeting(meeting_id: str, db: Session = Depends(get_db)):
    """
    Delete a meeting by ID.
    """
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()

    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    db.delete(meeting)
    db.commit()

    return {"status": "success", "message": "Meeting deleted"}


if __name__ == "__main__":
    import uvicorn
    
    HOST = os.getenv("HOST", "0.0.0.0")
    PORT = int(os.getenv("PORT", 8000))
    
    uvicorn.run(
        "main:app",
        host=HOST,
        port=PORT,
        reload=True
    )