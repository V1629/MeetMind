/**
 * MeetMind Popup Script
 * Handles UI interactions in the extension popup
 */

const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const statusText = document.getElementById('statusText');
const statusDot = document.getElementById('statusDot');
const meetingTitle = document.getElementById('meetingTitle');
const errorDiv = document.getElementById('error');
// Capture state (popup performs tab capture because tabCapture is not available in service workers)
let mediaRecorder = null;
let recordingStream = null;
let audioChunks = [];
const SAMPLE_RATE = 16000;

// Convert WebM Blob -> WAV Blob using OfflineAudioContext (browser only)
async function convertWebmToWavBlob(webmBlob) {
  return new Promise((resolve, reject) => {
    const fileReader = new FileReader();

    fileReader.onload = async () => {
      try {
        const audioContext = new OfflineAudioContext(1, SAMPLE_RATE * 60, SAMPLE_RATE);
        const audioBuffer = await audioContext.decodeAudioData(fileReader.result);

        const audioData = audioBuffer.getChannelData(0);
        const wavBuffer = createWavFile(audioData, SAMPLE_RATE);
        const wavBlob = new Blob([wavBuffer], { type: 'audio/wav' });
        resolve(wavBlob);
      } catch (err) {
        reject(err);
      }
    };

    fileReader.onerror = reject;
    fileReader.readAsArrayBuffer(webmBlob);
  });
}

function createWavFile(audioData, sampleRate) {
  const buffer = new ArrayBuffer(44 + audioData.length * 2);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + audioData.length * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Audio format (1 = PCM)
  view.setUint16(22, 1, true); // channels
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, audioData.length * 2, true);

  let offset = 44;
  for (let i = 0; i < audioData.length; i++) {
    const s = Math.max(-1, Math.min(1, audioData[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    offset += 2;
  }

  return buffer;
}

function writeString(view, offset, string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

/**
 * Update UI based on recording state
 */
async function updateUI() {
  const state = await getRecordingState();

  if (state.isRecording) {
    statusText.textContent = 'Recording...';
    statusDot.classList.remove('inactive');
    meetingTitle.textContent = state.meetingTitle || 'Recording in progress';
    startBtn.style.display = 'none';
    stopBtn.style.display = 'block';
  } else {
    statusText.textContent = 'Not Recording';
    statusDot.classList.add('inactive');
    meetingTitle.textContent = 'No active meeting';
    startBtn.style.display = 'block';
    stopBtn.style.display = 'none';
  }
}

/**
 * Get recording state from background script
 */
function getRecordingState() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ action: 'getRecordingState' }, (response) => {
      resolve(response || {});
    });
  });
}

/**
 * Get current tab
 */
async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

/**
 * Extract meeting title from tab
 */
function extractMeetingTitle(tab) {
  const url = tab.url;
  const meetingCode = url.match(/\/([a-z]{3}-[a-z]{4}-[a-z]{3})/)?.[1];

  if (meetingCode) {
    return `Google Meet - ${meetingCode}`;
  }

  return `Google Meet - ${new Date().toLocaleString()}`;
}

/**
 * Show error message
 */
function showError(message) {
  errorDiv.textContent = message;
  errorDiv.style.display = 'block';
  setTimeout(() => {
    errorDiv.style.display = 'none';
  }, 5000);
}

/**
 * Start recording
 */
async function startRecording() {
  try {
    const tab = await getCurrentTab();

    // Check if on Google Meet
    if (!tab.url.includes('meet.google.com')) {
      showError('Please open a Google Meet tab first');
      return;
    }

    const meetingTitleText = extractMeetingTitle(tab);

    // Disable button
    startBtn.disabled = true;
    startBtn.textContent = 'Starting...';

    // Ask background to create the meeting record first
    chrome.runtime.sendMessage({ action: 'createMeeting', title: meetingTitleText }, async (response) => {
      if (!response || !response.success) {
        startBtn.disabled = false;
        startBtn.textContent = 'Start Recording';
        showError(response?.error || 'Failed to create meeting');
        return;
      }

      // Now capture the tab audio in the popup (document context)
      try {
        // chrome.tabCapture.capture is callback-based. Wrap in a Promise so we can await it.
        recordingStream = await new Promise((resolve, reject) => {
          try {
            chrome.tabCapture.capture({ audio: true, video: false }, (stream) => {
              if (chrome.runtime.lastError) {
                return reject(new Error(chrome.runtime.lastError.message));
              }
              if (!stream) return reject(new Error('Failed to capture tab audio'));
              resolve(stream);
            });
          } catch (err) {
            reject(err);
          }
        });

        mediaRecorder = new MediaRecorder(recordingStream, { mimeType: 'audio/webm', audioBitsPerSecond: 128000 });

        mediaRecorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunks.push(event.data);
          }
        };

        mediaRecorder.start();

        startBtn.disabled = false;
        startBtn.textContent = 'Start Recording';

        updateUI();
      } catch (err) {
        startBtn.disabled = false;
        startBtn.textContent = 'Start Recording';
        showError(err.message);
      }
    });
  } catch (error) {
    startBtn.disabled = false;
    startBtn.textContent = 'Start Recording';
    showError(error.message);
  }
}

/**
 * Stop recording
 */
async function stopRecording() {
  try {
    stopBtn.disabled = true;
    stopBtn.textContent = 'Stopping...';

    // Stop local media recorder and send full recording to background
    if (mediaRecorder) {
      // Wait until recorder fully stops and ondataavailable has been called
      await new Promise((resolve) => {
        mediaRecorder.onstop = resolve;
        if (mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        } else {
          resolve();
        }
      });

      mediaRecorder = null;
    }

    // Stop tracks
    if (recordingStream) {
      recordingStream.getTracks().forEach((t) => t.stop());
      recordingStream = null;
    }

    try {
      // Assemble full WebM blob from chunks
      const webmBlob = new Blob(audioChunks, { type: 'audio/webm' });

      // Convert to WAV in popup (browser-only) and send WAV ArrayBuffer to background
      const wavBlob = await convertWebmToWavBlob(webmBlob);
      const wavArrayBuffer = await wavBlob.arrayBuffer();

      // Send final WAV to background and wait for upload to complete
      const uploadResponse = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ action: 'uploadFinal', audio: wavArrayBuffer }, (res) => resolve(res));
      });

      if (!uploadResponse || !uploadResponse.success) {
        showError(uploadResponse?.error || 'Failed to upload final audio');
      }

      // Clear stored chunks
      audioChunks = [];
    } catch (err) {
      console.error('Error processing final audio:', err);
      showError(err.message || 'Failed to process final audio');
    }

    // Tell background to finalize meeting (generate summary)
    chrome.runtime.sendMessage({ action: 'stopRecording' }, (response) => {
      stopBtn.disabled = false;
      stopBtn.textContent = 'Stop Recording';

      if (response && response.success) {
        updateUI();
      } else {
        showError(response?.error || 'Failed to stop recording');
      }
    });
  } catch (error) {
    stopBtn.disabled = false;
    stopBtn.textContent = 'Stop Recording';
    showError(error.message);
  }
}

// Event listeners
startBtn.addEventListener('click', startRecording);
stopBtn.addEventListener('click', stopRecording);

// Initialize UI
updateUI();

// Update UI every 2 seconds
setInterval(updateUI, 2000);