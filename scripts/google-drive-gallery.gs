/**
 * Google Apps Script — INNOVANTA Past Events Drive Gallery (Public Read + Admin-Verified Upload)
 *
 * Setup:
 * 1. Folder in Google Drive: https://drive.google.com/drive/folders/1DzZn754A73R5aZJrsW-S9Ywfyv7LBRIj
 *    Set Share -> "Anyone with the link" (Viewer).
 * 2. Go to https://script.google.com -> paste this code.
 * 3. Configure Project Settings -> Script Properties (REQUIRED for uploads; fails closed if missing):
 *    - SUPABASE_URL: https://<your-project-ref>.supabase.co
 *    - SUPABASE_ANON_KEY: <your-supabase-anon-key>
 * 4. Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone (GET lists public gallery; POST verifies Supabase admin JWT server-side)
 */

const FOLDER_ID = '1DzZn754A73R5aZJrsW-S9Ywfyv7LBRIj';
const ALLOWED_IMAGE_MIME_TYPES = {
  'image/jpeg': true,
  'image/png': true,
  'image/webp': true,
  'image/gif': true,
};
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSubfolder(root, folderName) {
  var cleanName = String(folderName || '').replace(/[\\/]+/g, ' ').trim();
  if (!cleanName || cleanName === '.' || cleanName === '..') return root;
  var matches = root.getFoldersByName(cleanName);
  if (matches.hasNext()) return matches.next();
  return root.createFolder(cleanName);
}

/**
 * Verifies a Supabase user JWT against Supabase Auth and public.is_admin().
 * Fails closed unless both identity and admin privilege are confirmed by Supabase.
 */
function verifyAdminSession(accessToken) {
  var token = String(accessToken || '').trim();
  if (!token || token.split('.').length !== 3) {
    return { ok: false, error: 'Unauthorized: admin sign-in is required.' };
  }

  var props = PropertiesService.getScriptProperties();
  var supabaseUrl = String(props.getProperty('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  var supabaseAnonKey = String(props.getProperty('SUPABASE_ANON_KEY') || '').trim();

  if (!supabaseUrl || supabaseUrl.indexOf('https://') !== 0 || !supabaseAnonKey) {
    return {
      ok: false,
      error: 'Upload authentication is not configured on the script server.',
    };
  }

  var authHeaders = {
    apikey: supabaseAnonKey,
    Authorization: 'Bearer ' + token,
  };

  var userRes = UrlFetchApp.fetch(supabaseUrl + '/auth/v1/user', {
    method: 'get',
    headers: authHeaders,
    muteHttpExceptions: true,
  });

  if (userRes.getResponseCode() !== 200) {
    return { ok: false, error: 'Unauthorized: invalid or expired admin session.' };
  }

  var userPayload = JSON.parse(userRes.getContentText() || '{}');
  if (!userPayload || !userPayload.id || !(userPayload.email_confirmed_at || userPayload.confirmed_at)) {
    return { ok: false, error: 'Unauthorized: verified admin account is required.' };
  }

  var adminRes = UrlFetchApp.fetch(supabaseUrl + '/rest/v1/rpc/is_admin', {
    method: 'post',
    contentType: 'application/json',
    payload: '{}',
    headers: authHeaders,
    muteHttpExceptions: true,
  });

  if (adminRes.getResponseCode() !== 200) {
    return { ok: false, error: 'Forbidden: unable to verify admin privileges.' };
  }

  var isAdminResult = JSON.parse(adminRes.getContentText() || 'false');
  if (isAdminResult !== true) {
    return { ok: false, error: 'Forbidden: only verified INNOVANTA admins may upload media.' };
  }

  return { ok: true, userId: userPayload.id };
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

    var authCheck = verifyAdminSession(body && body.accessToken);
    if (!authCheck.ok) {
      return jsonResponse({ ok: false, error: authCheck.error });
    }

    var mimeType = String(body.mimeType || 'image/jpeg').trim().toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES[mimeType]) {
      return jsonResponse({ ok: false, error: 'Only JPEG, PNG, WebP, or GIF image uploads are allowed.' });
    }
    var base64Data = String(body.data || '').trim();
    if (!base64Data) {
      return jsonResponse({ ok: false, error: 'Missing image data.' });
    }
    if (base64Data.length > Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 4) {
      return jsonResponse({ ok: false, error: 'Image exceeds the 8 MB maximum upload size.' });
    }

    var bytes = Utilities.base64Decode(base64Data);
    if (!bytes || bytes.length === 0) {
      return jsonResponse({ ok: false, error: 'Uploaded image payload is empty.' });
    }
    if (bytes.length > MAX_UPLOAD_BYTES) {
      return jsonResponse({ ok: false, error: 'Image exceeds the 8 MB maximum upload size.' });
    }

    var rawName = String(body.name || ('event-photo-' + Date.now() + '.jpg')).trim();
    var fileName = rawName.replace(/[\\/]+/g, '-').slice(0, 140) || ('event-photo-' + Date.now() + '.jpg');
    var folderName = String(body.folder || '').replace(/[\\/]+/g, ' ').trim();
    var root = DriveApp.getFolderById(FOLDER_ID);
    var targetFolder = getOrCreateSubfolder(root, folderName);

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
