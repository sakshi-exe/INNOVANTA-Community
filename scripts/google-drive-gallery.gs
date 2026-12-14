/**
 * Google Apps Script — INNOVANTA Past Events Drive Gallery
 *
 * Setup (2 minutes, 100% free):
 * 1. Create a folder in Google Drive (e.g. "INNOVANTA Past Events") and set
 *    Share -> "Anyone with the link" (Viewer).
 *    Optional: Create subfolders inside it named after each event (e.g. "Kickoff Meetup").
 * 2. Copy the Folder ID from the URL: https://drive.google.com/drive/folders/<FOLDER_ID>
 * 3. Go to https://script.google.com -> New project -> paste this code -> set FOLDER_ID below.
 * 4. Click Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the Web App URL and add it to `.env.local` (and Vercel Env Vars) as:
 *    VITE_DRIVE_GALLERY_URL=https://script.google.com/macros/s/.../exec
 */

const FOLDER_ID = '1DzZn754A73R5aZJrsW-S9Ywfyv7LBRIj';

function doGet() {
  const root = DriveApp.getFolderById(FOLDER_ID);
  const items = [];

  function collectImages(folder, folderLabel) {
    const files = folder.getFiles();
    while (files.hasNext()) {
      const file = files.next();
      const mime = (file.getMimeType() || '').toLowerCase();
      if (!mime.startsWith('image/')) continue;
      items.push({
        id: file.getId(),
        name: file.getName(),
        url: 'https://lh3.googleusercontent.com/d/' + file.getId(),
        folder: folderLabel || '',
        createdAt: file.getDateCreated().toISOString(),
      });
    }
  }

  // Collect images placed directly in the root folder
  collectImages(root, '');

  // Also collect images inside per-event subfolders
  const subfolders = root.getFolders();
  while (subfolders.hasNext()) {
    const sub = subfolders.next();
    collectImages(sub, sub.getName());
  }

  items.sort(function (a, b) {
    return b.createdAt.localeCompare(a.createdAt);
  });

  return ContentService
    .createTextOutput(JSON.stringify({ items: items }))
    .setMimeType(ContentService.MimeType.JSON);
}
