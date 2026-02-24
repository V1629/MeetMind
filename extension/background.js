/**
 * MeetMind Background Service Worker
 * Handles audio capture, chunking, and sending to backend
 */

const BACKEND_URL = 'http://localhost:8000';
const CHUNK_DURATION_MS = 60000; // 1 minute chunks
const SAMPLE_RATE = 16000; // 16kHz for better quality and smaller size

// Recording state (background handles meeting lifecycle and uploads)
let currentMeetingId = null;
// Track whether any uploaded chunk produced a transcript
let meetingHasTranscript = false;

/**
 * Start recording audio from a tab
 */
async function startRecording(tabId, meetingTitle) {
  try {
    console.log('🎙️ startRecording requested for tab:', tabId);

    // Create a new meeting record and store the meeting id.
    // The popup will perform the actual tab capture and send audio chunks
    // to the background via the 'uploadChunk' message.
    const meeting = await createMeeting(meetingTitle);
    currentMeetingId = meeting.id;

  // reset transcript flag for new meeting
  meetingHasTranscript = false;

    // Persist recording state so popup/other pages can read it
    await chrome.storage.local.set({
      isRecording: true,
      meetingId: currentMeetingId,
      meetingTitle: meetingTitle
    });

    console.log('✅ Meeting created, ready for popup to capture audio:', currentMeetingId);
    return { success: true, meetingId: currentMeetingId };

  } catch (error) {
    console.error('❌ Error starting recording:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Stop recording
 */
async function stopRecording() {
  try {
    console.log('⏹️ Stopping recording...');
    // Update storage state
    await chrome.storage.local.set({ isRecording: false });

    // Finalize meeting (generate summary) only if we have any transcript
    if (meetingHasTranscript) {
      await finalizeMeeting();
    } else {
      console.log('ℹ️ No transcript available for meeting, skipping finalization');
    }

    // Reset meeting state
    currentMeetingId = null;
    meetingHasTranscript = false;

    console.log('✅ Recording stopped successfully');
    return { success: true };

  } catch (error) {
    console.error('❌ Error stopping recording:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Process and send audio chunk to backend
 */
// Note: audio capture now happens in the popup; incoming webm blobs are
// handled by handleIncomingAudioBlob(webmBlob) which converts and uploads.

/**
 * Convert WebM audio to WAV format
 */
async function convertToWav(webmBlob) {
  return new Promise((resolve, reject) => {
    const fileReader = new FileReader();

    fileReader.onload = async () => {
      try {
        const audioContext = new OfflineAudioContext(1, SAMPLE_RATE * 60, SAMPLE_RATE);
        const audioBuffer = await audioContext.decodeAudioData(fileReader.result);

        // Get audio data
        const audioData = audioBuffer.getChannelData(0);

        // Create WAV file
        const wavBuffer = createWavFile(audioData, SAMPLE_RATE);
        const wavBlob = new Blob([wavBuffer], { type: 'audio/wav' });

        resolve(wavBlob);
      } catch (error) {
        reject(error);
      }
    };

    fileReader.onerror = reject;
    fileReader.readAsArrayBuffer(webmBlob);
  });
}

/**
 * Create WAV file buffer from audio data
 */
function createWavFile(audioData, sampleRate) {
  const buffer = new ArrayBuffer(44 + audioData.length * 2);
  const view = new DataView(buffer);

  // WAV header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + audioData.length * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM format
  view.setUint16(20, 1, true); // Audio format (1 = PCM)
  view.setUint16(22, 1, true); // Number of channels
  view.setUint32(24, sampleRate, true); // Sample rate
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeString(view, 36, 'data');
  view.setUint32(40, audioData.length * 2, true);

  // Audio data
  let offset = 44;
  for (let i = 0; i < audioData.length; i++) {
    const sample = Math.max(-1, Math.min(1, audioData[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
    offset += 2;
  }

  return buffer;
}

/**
 * Write string to DataView
 */
function writeString(view, offset, string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

/**
 * Send audio chunk to backend
 */
async function sendAudioToBackend(audioBlob) {
  try {
    const formData = new FormData();
    formData.append('meeting_id', currentMeetingId);
    formData.append('audio', audioBlob, 'chunk.wav');

    const response = await fetch(`${BACKEND_URL}/api/transcribe-chunk`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      // Try to extract response body for better error messages
      let text = null;
      try {
        text = await response.text();
      } catch (e) {
        /* ignore */
      }
      throw new Error(`HTTP ${response.status}: ${text || response.statusText}`);
    }

    const result = await response.json();
    console.log('✅ Audio chunk sent successfully:', result);

    // If the backend reported the chunk was transcribed, note it so we
    // don't attempt to finalize an empty meeting.
    try {
      if (result && result.chunk_transcribed) {
        meetingHasTranscript = true;
      }
    } catch (e) {
      // ignore
    }

    return result;

  } catch (error) {
    console.error('❌ Error sending audio to backend:', error);
    throw error;
  }
}

/**
 * Accept an incoming audio blob from popup (webm) and handle conversion/upload
 */
async function handleIncomingAudioBlob(webmBlob) {
  try {
    // Convert to WAV in the background script (existing utility functions)
    const wavBlob = await convertToWav(webmBlob);
    await sendAudioToBackend(wavBlob);
  } catch (error) {
    console.error('❌ Error handling incoming audio blob:', error);
  }
}

/**
 * Create a new meeting
 */
async function createMeeting(title) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/meetings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ title })
    });

    if (!response.ok) {
      let text = null;
      try {
        text = await response.text();
      } catch (e) {
        /* ignore */
      }
      throw new Error(`HTTP ${response.status}: ${text || response.statusText}`);
    }

    const meeting = await response.json();
    console.log('✅ Meeting created:', meeting);
    return meeting;

  } catch (error) {
    console.error('❌ Error creating meeting:', error);
    throw error;
  }
}

/**
 * Finalize meeting and generate summary
 */
async function finalizeMeeting() {
  if (!currentMeetingId) return;

  try {
    const response = await fetch(`${BACKEND_URL}/api/finalize-meeting`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ meeting_id: currentMeetingId })
    });

    if (!response.ok) {
      let text = null;
      try {
        text = await response.text();
      } catch (e) {
        /* ignore */
      }
      throw new Error(`HTTP ${response.status}: ${text || response.statusText}`);
    }

    const result = await response.json();
    console.log('✅ Meeting finalized:', result);

  } catch (error) {
    console.error('❌ Error finalizing meeting:', error);
  }
}

/**
 * Message listener
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'startRecording') {
    startRecording(request.tabId, request.meetingTitle)
      .then(sendResponse)
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Keep channel open for async response
  }

  if (request.action === 'meetingDetected') {
    try {
      const title = request.title || '';
      const url = request.url || '';
      console.log('📨 Meeting detected from content script:', title, url);

      // Persist meeting info so popup can show it immediately
      chrome.storage.local.set({ meetingTitle: title, meetingUrl: url }, () => {
        sendResponse({ success: true });
      });
    } catch (err) {
      console.error('❌ Error handling meetingDetected:', err);
      sendResponse({ success: false, error: err.message });
    }

    return true;
  }

  if (request.action === 'stopRecording') {
    stopRecording()
      .then(sendResponse)
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'getRecordingState') {
    chrome.storage.local.get(['isRecording', 'meetingId', 'meetingTitle'], (data) => {
      sendResponse(data);
    });
    return true;
  }
});

// New message handlers: createMeeting (alias), uploadChunk
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'createMeeting') {
    createMeeting(request.title)
      .then((meeting) => {
        currentMeetingId = meeting.id;
        chrome.storage.local.set({ isRecording: true, meetingId: currentMeetingId, meetingTitle: request.title });
        sendResponse({ success: true, meeting });
      })
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (request.action === 'uploadChunk') {
    // Expect request.audio to be binary data (ArrayBuffer, TypedArray) or a Blob.
    const audio = request.audio;
    if (!audio) {
      sendResponse({ success: false, error: 'No audio provided' });
      return false;
    }


    // The popup converts WebM -> WAV and sends a WAV ArrayBuffer. Wrap it
    // into a Blob of type audio/wav and upload directly.
    let audioBlob = null;
    try {
      audioBlob = new Blob([audio], { type: 'audio/wav' });
    } catch (e) {
      sendResponse({ success: false, error: 'Invalid audio format' });
      return false;
    }

    // Upload the WAV blob to backend
    sendAudioToBackend(audioBlob)
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ success: false, error: err.message }));

    return true;
  }

  if (request.action === 'uploadFinal') {
    // Expect a WAV ArrayBuffer from popup
    const audio = request.audio;
    if (!audio) {
      sendResponse({ success: false, error: 'No audio provided' });
      return false;
    }

    let wavBlob = null;
    try {
      wavBlob = new Blob([audio], { type: 'audio/wav' });
    } catch (e) {
      sendResponse({ success: false, error: 'Invalid audio format' });
      return false;
    }

    // Upload the WAV blob to backend
    sendAudioToBackend(wavBlob)
      .then((result) => sendResponse({ success: true, result }))
      .catch((err) => sendResponse({ success: false, error: err.message }));

    return true;
  }
});

console.log('🎯 MeetMind background service worker loaded');