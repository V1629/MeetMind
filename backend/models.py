"""
Database models and Pydantic schemas
"""
import uuid
from datetime import datetime
from sqlalchemy import Column, String, Text, DateTime
from pydantic import BaseModel
from typing import Optional
from database import Base


# SQLAlchemy Model
class Meeting(Base):
    """
    Meeting database model.
    Stores meeting metadata, transcript, and summary.
    """
    __tablename__ = "meetings"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    title = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    transcript = Column(Text, default="")
    summary = Column(Text, default="")

    def __repr__(self):
        return f"<Meeting(id={self.id}, title={self.title})>"


# Pydantic Schemas for API
class MeetingCreate(BaseModel):
    """Schema for creating a new meeting"""
    title: str


class MeetingResponse(BaseModel):
    """Schema for meeting response"""
    id: str
    title: str
    created_at: datetime
    transcript: str
    summary: str

    class Config:
        from_attributes = True


class MeetingListItem(BaseModel):
    """Schema for meeting list item (summary view)"""
    id: str
    title: str
    created_at: datetime
    summary_preview: str

    class Config:
        from_attributes = True


class TranscriptChunkRequest(BaseModel):
    """Schema for transcript chunk request"""
    meeting_id: str


class FinalizeMeetingRequest(BaseModel):
    """Schema for finalizing a meeting"""
    meeting_id: str