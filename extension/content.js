/**
 * MeetMind Content Script
 * Runs on Google Meet pages to detect meeting context
 */

console.log('🎯 MeetMind content script loaded on Google Meet page');

/**
 * Extract meeting title from Google Meet page
 */
function getMeetingTitle() {
  // Try to get meeting title from various possible locations
  const titleElement = document.querySelector('[data-meeting-title]') ||
                      document.querySelector('h1') ||
                      document.querySelector('[role="heading"]');

  if (titleElement) {
    return titleElement.textContent.trim();
  }

  // Fallback to URL-based title
  const url = window.location.href;
  const meetingCode = url.match(/\/([a-z]{3}-[a-z]{4}-[a-z]{3})/)?.[1];

  return meetingCode ? `Google Meet - ${meetingCode}` : `Google Meet - ${new Date().toLocaleString()}`;
}

/**
 * Check if user is in an active meeting
 */
function isInActiveMeeting() {
  // Check for video elements or meeting UI
  const videoElements = document.querySelectorAll('video');
  const meetingUI = document.querySelector('[data-meeting-ui]') ||
                   document.querySelector('[jsname]');

  return videoElements.length > 0 || meetingUI !== null;
}

/**
 * Send meeting info to background script
 */
function sendMeetingInfo() {
  if (isInActiveMeeting()) {
    const meetingTitle = getMeetingTitle();

    chrome.runtime.sendMessage({
      action: 'meetingDetected',
      title: meetingTitle,
      url: window.location.href
    });

    console.log('📧 Meeting info sent to background:', meetingTitle);
  }
}

// Detect meeting on page load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', sendMeetingInfo);
} else {
  sendMeetingInfo();
}

// Monitor for meeting changes
const observer = new MutationObserver(() => {
  sendMeetingInfo();
});

observer.observe(document.body, {
  childList: true,
  subtree: true
});

console.log('✅ MeetMind content script initialized');