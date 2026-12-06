function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    requireToken(data.token);
    var action = data.action || 'upload';

    if (action === 'upload') {
      var folder = DriveApp.getFolderById(getRequiredProperty('DRIVE_FOLDER_ID'));
      var contentType = data.mimeType || 'application/octet-stream';
      var bytes = Utilities.base64Decode(data.fileBase64);
      var blob = Utilities.newBlob(bytes, contentType, data.fileName);
      var file = folder.createFile(blob);
      
      return responseJSON({
        success: true,
        id: file.getId(),
        name: file.getName(),
        mimeType: file.getMimeType(),
        size: file.getSize()
      });
    }

    if (action === 'delete') {
      var file = DriveApp.getFileById(data.driveId);
      file.setTrashed(true);
      return responseJSON({ success: true });
    }

    return responseJSON({ success: false, error: 'Action tidak dikenal' }, 400);
  } catch (err) {
    return responseJSON({ success: false, error: err.toString() }, 500);
  }
}

function doGet(e) {
  try {
    requireToken(e.parameter.token);
    var driveId = e.parameter.driveId;
    var action = e.parameter.action || 'download';

    if (action === 'download' && driveId) {
      var file = DriveApp.getFileById(driveId);
      var blob = file.getBlob();
      var base64 = Utilities.base64Encode(blob.getBytes());

      return responseJSON({
        success: true,
        name: file.getName(),
        mimeType: file.getMimeType(),
        size: file.getSize(),
        fileBase64: base64
      });
    }

    return responseJSON({ success: false, error: 'Parameter tidak lengkap' }, 400);
  } catch (err) {
    return responseJSON({ success: false, error: err.toString() }, 500);
  }
}

function getRequiredProperty(name) {
  var value = PropertiesService.getScriptProperties().getProperty(name);
  if (!value) throw new Error('Script property belum dikonfigurasi: ' + name);
  return value;
}

function requireToken(token) {
  var expected = getRequiredProperty('WEB_APP_TOKEN');
  if (!token || token !== expected) throw new Error('Unauthorized');
}

function responseJSON(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
