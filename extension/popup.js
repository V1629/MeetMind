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

    // Send message to background script
    chrome.runtime.sendMessage(
      {
        action: 'startRecording',
        tabId: tab.id,
        meetingTitle: meetingTitleText
      },
      (response) => {
        startBtn.disabled = false;
        startBtn.textContent = 'Start Recording';

        if (response && response.success) {
          updateUI();
        } else {
          showError(response?.error || 'Failed to start recording');
        }
      }
    );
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