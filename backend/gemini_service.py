"""
Gemini AI service for transcription and summarization
"""
import os
import google.generativeai as genai
from dotenv import load_dotenv
from typing import Optional
import time

# Load environment variables
load_dotenv()

# Configure Gemini
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    raise ValueError("GEMINI_API_KEY not found in environment variables")

genai.configure(api_key=GEMINI_API_KEY)


class GeminiService:
    """
    Service class for interacting with Gemini API.
    Handles audio transcription and text summarization.
    """

    def __init__(self):
        """Initialize Gemini models"""
        # Use Gemini 1.5 Flash for transcription (supports audio)
        self.transcription_model = genai.GenerativeModel('gemini-1.5-flash')
        # Use Gemini 1.5 Pro for summarization (better quality)
        self.summary_model = genai.GenerativeModel('gemini-1.5-pro')

    def transcribe_audio_chunk(self, audio_file_path: str) -> Optional[str]:
        """
        Transcribe an audio chunk using Gemini.

        Args:
            audio_file_path: Path to the WAV audio file

        Returns:
            Transcribed text or None if transcription fails
        """
        try:
            # Upload audio file to Gemini
            print(f"📤 Uploading audio file: {audio_file_path}")
            # NOTE: older/newer versions of google-generativeai may expose
            # different file upload helpers. Attempt to call the common
            # helper 'upload_file' if present, otherwise raise a helpful
            # error describing what to change.
            if hasattr(genai, 'upload_file'):
                audio_file = genai.upload_file(audio_file_path)
            else:
                # Provide a clear error explaining the mismatch and how to fix
                raise RuntimeError(
                    "google.generativeai client does not expose 'upload_file'. "
                    "This repository expects a client version that provides a file upload helper. "
                    "Possible fixes: install the matching 'google-generativeai' version, "
                    "or update this code to use the client's current file upload API (for example, "
                    "Files.create / genai.File.create or similar). Check your package docs for the correct call."
                )

            # Wait for file to be processed
            while audio_file.state.name == "PROCESSING":
                print("⏳ Processing audio...")
                time.sleep(2)
                audio_file = genai.get_file(audio_file.name)

            if audio_file.state.name == "FAILED":
                raise ValueError("Audio processing failed")

            # Generate transcription
            print("🎯 Generating transcription...")
            prompt = """
            Transcribe this audio clearly and accurately.
            Include all spoken words.
            Do not add any commentary or analysis.
            Just provide the transcription.
            """

            response = self.transcription_model.generate_content([prompt, audio_file])

            # Clean up uploaded file
            genai.delete_file(audio_file.name)
            print("✓ Transcription completed")

            return response.text.strip()

        except Exception as e:
            print(f"❌ Transcription error: {str(e)}")
            return None

    def generate_meeting_summary(self, full_transcript: str) -> Optional[str]:
        """
        Generate a comprehensive meeting summary using Gemini.

        Args:
            full_transcript: Complete meeting transcript

        Returns:
            Formatted summary with key points, decisions, and action items
        """
        try:
            print("📝 Generating meeting summary...")

            prompt = f"""
            You are an expert meeting assistant. Analyze the following meeting transcript and provide a comprehensive summary.

            Format your response as follows:

            ## Meeting Overview
            [Brief 2-3 sentence overview of the meeting]

            ## Key Discussion Points
            - [Point 1]
            - [Point 2]
            - [Point 3]
            [Add more as needed]

            ## Decisions Made
            - [Decision 1]
            - [Decision 2]
            [Add more as needed, or write "No explicit decisions recorded" if none]

            ## Action Items
            - [Action item 1 - Assigned to whom if mentioned]
            - [Action item 2 - Assigned to whom if mentioned]
            [Add more as needed, or write "No action items identified" if none]

            ## Important Notes
            - [Any other important information, deadlines, or follow-ups]

            TRANSCRIPT:
            {full_transcript}
            """

            response = self.summary_model.generate_content(prompt)
            print("✓ Summary generated successfully")

            return response.text.strip()

        except Exception as e:
            print(f"❌ Summary generation error: {str(e)}")
            return None


# Singleton instance
gemini_service = GeminiService()