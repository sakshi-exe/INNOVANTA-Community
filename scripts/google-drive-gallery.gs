/**
 * Google Apps Script — INNOVANTA Past Events Drive Gallery (Two-way: Read + Upload)
 *
 * Setup (2 minutes, 100% free):
 * 1. Folder in Google Drive: https://drive.google.com/drive/folders/1DzZn754A73R5aZJrsW-S9Ywfyv7LBRIj
 *    Set Share -> "Anyone with the link" (Viewer).
 * 2. Go to https://script.google.com -> paste this code.
 * 3. Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 */

const FOLDER_ID = '1DzZn754A73R5aZJrsW-S9Ywfyv7LBRIj';

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSubfolder(root, folderName) {
  var cleanName = String(folderName || '').trim();
  if (!cleanName) return root;
  var matches = root.getFoldersByName(cleanName);
  if (matches.hasNext()) return matches.next();
  return root.createFolder(cleanName);
}

function doGet() {
  var root = DriveApp.getFolderById(FOLDER_ID);
  var items = [];

  function collectImages(folder, folderLabel) {
    var files = folder.getFiles();
    while (files.hasNext()) {
      var file = files.next();
      var mime = (file.getMimeType() || '').toLowerCase();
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
  var subfolders = root.getFolders();
  while (subfolders.hasNext()) {
    var sub = subfolders.next();
    collectImages(sub, sub.getName());
  }

  items.sort(function (a, b) {
    return b.createdAt.localeCompare(a.createdAt);
  });

  return jsonResponse({ items: items });
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    var mimeType = String(body.mimeType || 'image/jpeg').trim();
    if (!mimeType.toLowerCase().startsWith('image/')) {
      return jsonResponse({ ok: false, error: 'Only image uploads are allowed.' });
    }
    var base64Data = String(body.data || '').trim();
    if (!base64Data) {
      return jsonResponse({ ok: false, error: 'Missing image data.' });
    }

    var fileName = String(body.name || ('event-photo-' + Date.now() + '.jpg')).trim();
    var folderName = String(body.folder || '').trim();
    var root = DriveApp.getFolderById(FOLDER_ID);
    var targetFolder = getOrCreateSubfolder(root, folderName);

    var bytes = Utilities.base64Decode(base64Data);
    var blob = Utilities.newBlob(bytes, mimeType, fileName);
    var file = targetFolder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    return jsonResponse({
      ok: true,
      id: file.getId(),
      name: file.getName(),
      url: 'https://lh3.googleusercontent.com/d/' + file.getId(),
      folder: folderName,
      createdAt: file.getDateCreated().toISOString(),
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
