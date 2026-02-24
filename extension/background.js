/**
 * MeetMind Background Service Worker
 * Handles audio capture, chunking, and sending to backend
 */

const BACKEND_URL = 'http://localhost:8000';
const CHUNK_DURATION_MS = 60000; // 1 minute chunks
const SAMPLE_RATE = 16000; // 16kHz for better quality and smaller size

// Recording state
let mediaRecorder = null;
let audioChunks = [];
let recordingStream = null;
let currentMeetingId = null;
let chunkInterval = null;

/**
 * Start recording audio from a tab
 */
async function startRecording(tabId, meetingTitle) {
  try {
    console.log('🎙️ Starting recording for tab:', tabId);

    // Create a new meeting
    const meeting = await createMeeting(meetingTitle);
    currentMeetingId = meeting.id;

    // Capture tab audio
    recordingStream = await chrome.tabCapture.capture({
      audio: true,
      video: false
    });

    if (!recordingStream) {
      throw new Error('Failed to capture tab audio');
    }

    // Create MediaRecorder
    mediaRecorder = new MediaRecorder(recordingStream, {
      mimeType: 'audio/webm',
      audioBitsPerSecond: 128000
    });

    audioChunks = [];

    // Handle data available
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };

    // Handle recording stop
    mediaRecorder.onstop = async () => {
      console.log('🛑 Recording stopped');
      if (audioChunks.length > 0) {
        await processAudioChunk();
      }
      await finalizeMeeting();
    };

    // Start recording
    mediaRecorder.start();

    // Set up chunk interval (record in 1-minute chunks)
    chunkInterval = setInterval(async () => {
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
        await processAudioChunk();
        audioChunks = [];
        mediaRecorder.start();
      }
    }, CHUNK_DURATION_MS);

    // Store recording state
    await chrome.storage.local.set({
      isRecording: true,
      meetingId: currentMeetingId,
      meetingTitle: meetingTitle
    });

    console.log('✅ Recording started successfully');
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

    // Clear interval
    if (chunkInterval) {
      clearInterval(chunkInterval);
      chunkInterval = null;
    }

    // Stop media recorder
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    }

    // Stop all tracks in the stream
    if (recordingStream) {
      recordingStream.getTracks().forEach(track => track.stop());
      recordingStream = null;
    }

    // Update storage
    await chrome.storage.local.set({ isRecording: false });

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
async function processAudioChunk() {
  if (audioChunks.length === 0) {
    console.log('⚠️ No audio chunks to process');
    return;
  }

  try {
    console.log(`📦 Processing ${audioChunks.length} audio chunks`);

    // Create blob from chunks
    const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });

    // Convert to WAV
    const wavBlob = await convertToWav(audioBlob);

    // Send to backend
    await sendAudioToBackend(wavBlob);

  } catch (error) {
    console.error('❌ Error processing audio chunk:', error);
  }
}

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
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const result = await response.json();
    console.log('✅ Audio chunk sent successfully:', result);

  } catch (error) {
    console.error('❌ Error sending audio to backend:', error);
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
      throw new Error(`HTTP error! status: ${response.status}`);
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
      throw new Error(`HTTP error! status: ${response.status}`);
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

console.log('🎯 MeetMind background service worker loaded');