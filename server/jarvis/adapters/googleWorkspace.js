/**
 * JARVIS Cross-Platform Adapter — Google Calendar, Google Drive, Google Docs
 *
 * Explicitly excludes Gmail. Enforces explicit OAuth authorization before
 * any external API call.
 */

const googleService = require("../../integrations/google/service");

async function getGoogleStatus(uid) {
  const status = await googleService.getIntegrationStatus(uid).catch(() => ({ connected: false, scopes: [] }));
  const scopes = new Set(status.scopes || []);
  return {
    connected: Boolean(status.connected),
    hasCalendarRead:
      Boolean(status.connected) &&
      (scopes.has("https://www.googleapis.com/auth/calendar.readonly") ||
        scopes.has("https://www.googleapis.com/auth/calendar.events")),
    hasCalendarWrite:
      Boolean(status.connected) && scopes.has("https://www.googleapis.com/auth/calendar.events"),
    hasDriveRead:
      Boolean(status.connected) &&
      (scopes.has("https://www.googleapis.com/auth/drive.readonly") ||
        scopes.has("https://www.googleapis.com/auth/drive.file")),
    hasDocsRead:
      Boolean(status.connected) &&
      (scopes.has("https://www.googleapis.com/auth/documents.readonly") ||
        scopes.has("https://www.googleapis.com/auth/drive.readonly")),
  };
}

module.exports = {
  getGoogleStatus,
  listCalendarEvents: googleService.listCalendarEvents,
  createCalendarEvent: googleService.createCalendarEvent,
  searchDriveFiles: googleService.searchDriveFiles,
  readGoogleDoc: googleService.readGoogleDoc,
};
