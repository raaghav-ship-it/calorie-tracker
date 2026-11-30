/**
 * SnapCal — Google Apps Script Backend
 *
 * Bridges the mobile PWA <-> Gemini Vision API <-> Google Sheets.
 *
 * Required Script Properties (Project Settings -> Script properties):
 *   GEMINI_API_KEY         Your free Google AI Studio API key
 *   APP_PIN                Personal PIN (shared with your PWA Settings)
 *
 * Optional Script Properties:
 *   GEMINI_MODEL           Default: "gemini-3.5-flash-lite"
 *   GEMINI_FALLBACK_MODEL  Default: "gemini-3.8-flash"
 */

var DEFAULT_PRIMARY_MODEL = 'gemini-3.5-flash-lite';
var DEFAULT_FALLBACK_MODEL = 'gemini-3.8-flash';

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var props = PropertiesService.getScriptProperties();
    var auth = verifyPin_(params.pin, props);
    if (!auth.ok) return jsonOut_(auth);

    var action = String(params.action || 'health');
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tz = ss.getSpreadsheetTimeZone() || 'Asia/Kolkata';

    if (action === 'health') {
      return jsonOut_({
        ok: true,
        sheetUrl: ss.getUrl(),
        sheetName: ss.getName(),
        timezone: tz,
        geminiConfigured: Boolean(props.getProperty('GEMINI_API_KEY')),
        primaryModel: props.getProperty('GEMINI_MODEL') || DEFAULT_PRIMARY_MODEL,
        fallbackModel: props.getProperty('GEMINI_FALLBACK_MODEL') || DEFAULT_FALLBACK_MODEL
      });
    }

    if (action === 'bootstrap') {
      var targetDate = params.date ? String(params.date).trim() : todayIso_(tz);
      return jsonOut_({
        ok: true,
        date: targetDate,
        sheetUrl: ss.getUrl(),
        primaryModel: props.getProperty('GEMINI_MODEL') || DEFAULT_PRIMARY_MODEL,
        targets: readTargets_(ss),
        meals: readMealsForDate_(ss, targetDate, tz),
        dailySeries: readDailySeries_(ss, tz, 14),
        weights: readWeights_(ss, tz),
        sallyLogs: readSallyLogs_(ss, tz)
      });
    }

    return jsonOut_({ ok: false, error: 'Unknown GET action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    var props = PropertiesService.getScriptProperties();
    var auth = verifyPin_(body.pin, props);
    if (!auth.ok) return jsonOut_(auth);

    var action = String(body.action || '');
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tz = ss.getSpreadsheetTimeZone() || 'Asia/Kolkata';

    if (action === 'analyzeMeal') {
      var result = callGeminiAnalyze_(body, props);
      return jsonOut_(result);
    }

    if (action === 'saveMeal') {
      var saved = saveMealRow_(ss, body, tz);
      var weights = null;
      if (body.optionalWeightKg !== undefined && body.optionalWeightKg !== null && String(body.optionalWeightKg).trim() !== '') {
        var wVal = Number(body.optionalWeightKg);
        if (!isFinite(wVal) || wVal < 20 || wVal > 350) {
          return jsonOut_({ ok: false, error: 'Optional weight must be between 20 and 350 kg.' });
        }
        weights = upsertWeightRow_(ss, saved.date, wVal, body.weightNote || 'Logged with meal', tz);
      }
      return jsonOut_({
        ok: true,
        id: saved.id,
        meal: saved,
        weights: weights,
        dailySeries: readDailySeries_(ss, tz, 14)
      });
    }

    if (action === 'deleteMeal') {
      var deleted = deleteMealRow_(ss, body.id);
      return jsonOut_({
        ok: deleted,
        error: deleted ? undefined : 'Meal ID not found.',
        dailySeries: readDailySeries_(ss, tz, 14)
      });
    }

    if (action === 'logWeight') {
      var dateStr = body.date ? String(body.date).trim() : todayIso_(tz);
      var kg = Number(body.weightKg);
      if (!isFinite(kg) || kg < 20 || kg > 350) {
        return jsonOut_({ ok: false, error: 'Weight must be between 20 and 350 kg.' });
      }
      var updatedWeights = upsertWeightRow_(ss, dateStr, kg, body.note || '', tz);
      return jsonOut_({ ok: true, weights: updatedWeights });
    }

    if (action === 'deleteWeight') {
      var wDate = String(body.date || '').trim();
      var afterWeights = deleteWeightRow_(ss, wDate, tz);
      return jsonOut_({ ok: true, weights: afterWeights });
    }

    if (action === 'updateTargets') {
      var nextTargets = writeTargets_(ss, body.targets || {});
      return jsonOut_({ ok: true, targets: nextTargets });
    }

    if (action === 'logSally') {
      var sallySec = Number(body.durationSec);
      if (!isFinite(sallySec) || sallySec <= 0 || sallySec > 3600) {
        return jsonOut_({ ok: false, error: 'Invalid duration.' });
      }
      var sallyLogs = appendSallyRow_(ss, body, tz);
      return jsonOut_({ ok: true, sallyLogs: sallyLogs });
    }

    if (action === 'deleteSally') {
      var afterSally = deleteSallyRow_(ss, body.id, tz);
      return jsonOut_({ ok: true, sallyLogs: afterSally });
    }

    return jsonOut_({ ok: false, error: 'Unknown POST action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

// ============================================================================
// AUTH & RESPONSE HELPERS
// ============================================================================

function verifyPin_(providedPin, props) {
  var expectedPin = props.getProperty('APP_PIN');
  if (!expectedPin || String(expectedPin).trim() === '') {
    return { ok: false, error: 'Server setup incomplete: set APP_PIN in Apps Script Properties.' };
  }
  if (String(providedPin || '').trim() !== String(expectedPin).trim()) {
    return { ok: false, error: 'Unauthorized: invalid PIN.' };
  }
  return { ok: true };
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function todayIso_(tz) {
  return Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
}

function formatDateCell_(val, tz) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  return String(val).trim().slice(0, 10);
}

function formatTimeCell_(val, tz) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, 'HH:mm');
  }
  return String(val).trim();
}

function round1_(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

// ============================================================================
// GEMINI VISION + TEXT ANALYZER (Isolated for easy model swapping)
// ============================================================================

function buildThinkingConfig_(model, scanMode) {
  var m = String(model || '').toLowerCase();
  if (m.indexOf('gemini-2.5') === 0) {
    return { thinkingBudget: scanMode === 'detailed' ? 256 : 0 };
  }
  if (m.indexOf('flash-lite') !== -1) {
    return { thinkingLevel: scanMode === 'detailed' ? 'low' : 'minimal' };
  }
  // gemini-3.8-flash and gemini-4-hydrogen reject 'minimal' with HTTP 400; 'low' is their fastest level
  return { thinkingLevel: 'low' };
}

function buildGeminiRequestBody_(parts, model, scanMode, includeSpeedFlags) {
  var genConfig = {
    temperature: 0.2,
    maxOutputTokens: 1024,
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        suggestedMealType: { type: 'STRING', enum: ['Breakfast', 'Lunch', 'Snacks', 'Dinner'] },
        assumptions: { type: 'STRING' },
        items: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              calories: { type: 'NUMBER' },
              protein_g: { type: 'NUMBER' },
              carbs_g: { type: 'NUMBER' },
              fat_g: { type: 'NUMBER' },
              fiber_g: { type: 'NUMBER' },
              confidence: { type: 'STRING', enum: ['High', 'Med', 'Low'] }
            },
            required: ['name', 'calories', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g', 'confidence']
          }
        }
      },
      required: ['title', 'suggestedMealType', 'assumptions', 'items']
    }
  };

  if (includeSpeedFlags) {
    genConfig.mediaResolution = 'MEDIA_RESOLUTION_MEDIUM';
    genConfig.thinkingConfig = buildThinkingConfig_(model, scanMode);
  }

  return {
    contents: [{ role: 'user', parts: parts }],
    generationConfig: genConfig
  };
}

function callGeminiAnalyze_(payload, props) {
  var apiKey = props.getProperty('GEMINI_API_KEY');
  if (!apiKey || String(apiKey).trim() === '') {
    return { ok: false, error: 'GEMINI_API_KEY is not set in Apps Script Properties.' };
  }

  var hasImage = Boolean(payload.imageBase64);
  var userNote = String(payload.note || '').trim();
  if (!hasImage && !userNote) {
    return { ok: false, error: 'Provide a meal photo or a short food description.' };
  }

  var scanMode = payload.scanMode === 'detailed' ? 'detailed' : 'fast';
  var primary = String(props.getProperty('GEMINI_MODEL') || DEFAULT_PRIMARY_MODEL).trim();
  var fallback = String(props.getProperty('GEMINI_FALLBACK_MODEL') || DEFAULT_FALLBACK_MODEL).trim();
  var order = scanMode === 'fast'
    ? ['gemini-3.5-flash-lite', primary, fallback, 'gemini-flash-latest']
    : [primary, fallback, 'gemini-3.5-flash-lite', 'gemini-flash-latest'];

  var candidates = [];
  order.forEach(function (m) {
    if (m && candidates.indexOf(m) === -1) candidates.push(m);
  });

  var mealHint = payload.mealType ? ('Expected meal slot: ' + payload.mealType + '.') : '';
  var systemPrompt = [
    'You are an accurate, concise nutritionist specializing in Indian meals (banana-leaf thalis, curries, dosas, rotis) and everyday global foods.',
    'Analyze the photo and/or user note to return a realistic itemized JSON nutrition breakdown.',
    'Guidelines:',
    '1. Keep item names short with household units (e.g., "Rice (1.5 cups)", "Chicken Curry (1 katori)", "Phulka (2 pcs)").',
    '2. Return at most 8-10 main items: group tiny condiments, pickles, papad, or garnishes into one combined item.',
    '3. Respect cooking details in the note (e.g., "1 tsp ghee", "less oil", "no sugar") when estimating fat and calories.',
    '4. Keep calories consistent with macros (~4*P + 4*C + 9*F) and keep assumptions under 15 words.',
    '5. Rate confidence per item as "High", "Med", or "Low".',
    mealHint
  ].join('\n');

  var parts = [{ text: systemPrompt }];
  if (userNote) {
    parts.push({ text: 'User note / description: ' + userNote });
  } else {
    parts.push({ text: 'Identify the main items on the plate and estimate portions concisely.' });
  }
  if (hasImage) {
    parts.push({
      inline_data: {
        mime_type: String(payload.mimeType || 'image/jpeg'),
        data: String(payload.imageBase64)
      }
    });
  }

  var lastError = 'Gemini request failed.';
  for (var i = 0; i < candidates.length; i++) {
    var model = candidates[i];
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);

    var t0 = Date.now();
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(buildGeminiRequestBody_(parts, model, scanMode, true)),
      muteHttpExceptions: true
    });

    var code = res.getResponseCode();
    var text = res.getContentText();

    // Defensive retry without speed flags if a specific model/alias rejects thinkingConfig or mediaResolution
    if (code === 400 && /thinking|mediaResolution/i.test(text)) {
      res = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(buildGeminiRequestBody_(parts, model, scanMode, false)),
        muteHttpExceptions: true
      });
      code = res.getResponseCode();
      text = res.getContentText();
    }

    if (code >= 200 && code < 300) {
      var aiMs = Date.now() - t0;
      var parsed = JSON.parse(text);
      var rawJson = parsed &&
        parsed.candidates &&
        parsed.candidates[0] &&
        parsed.candidates[0].content &&
        parsed.candidates[0].content.parts &&
        parsed.candidates[0].content.parts[0] &&
        parsed.candidates[0].content.parts[0].text;

      if (!rawJson) {
        lastError = 'Gemini returned an empty response.';
        continue;
      }

      var analysis = JSON.parse(rawJson);
      return { ok: true, modelUsed: model, scanMode: scanMode, aiMs: aiMs, analysis: analysis };
    }

    lastError = 'Gemini HTTP ' + code + ' (' + model + '): ' + text.slice(0, 260);
    // Retry on quota/availability/not-found errors
    if (code !== 404 && code !== 429 && code !== 500 && code !== 503) {
      break;
    }
  }

  return { ok: false, error: lastError };
}

// ============================================================================
// GOOGLE SHEETS CRUD
// ============================================================================

function readTargets_(ss) {
  var defaults = { calories: 2000, protein: 130, carbs: 220, fat: 65, goalWeight: 72, fiber: 30 };
  var sheet = ss.getSheetByName('Targets');
  if (!sheet || sheet.getLastRow() < 2) return defaults;

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  rows.forEach(function (r) {
    var key = String(r[0] || '').trim();
    var val = Number(r[1]);
    if (!isFinite(val) || val <= 0) return;
    if (key === 'Daily_Calories') defaults.calories = val;
    if (key === 'Protein_Target') defaults.protein = val;
    if (key === 'Carbs_Target') defaults.carbs = val;
    if (key === 'Fat_Target') defaults.fat = val;
    if (key === 'Goal_Weight') defaults.goalWeight = val;
    if (key === 'Fiber_Target') defaults.fiber = val;
  });
  return defaults;
}

function writeTargets_(ss, t) {
  var sheet = ss.getSheetByName('Targets');
  if (!sheet) throw new Error('Targets sheet missing.');

  var current = readTargets_(ss);
  var next = {
    calories: Number(t.calories) || current.calories,
    protein: Number(t.protein) || current.protein,
    carbs: Number(t.carbs) || current.carbs,
    fat: Number(t.fat) || current.fat,
    goalWeight: Number(t.goalWeight) || current.goalWeight,
    fiber: Number(t.fiber) || current.fiber
  };

  sheet.getRange('B2:B7').setValues([
    [next.calories],
    [next.protein],
    [next.carbs],
    [next.fat],
    [next.goalWeight],
    [next.fiber]
  ]);
  return next;
}

function readMealsForDate_(ss, targetDate, tz) {
  var sheet = ss.getSheetByName('Meals');
  if (!sheet || sheet.getLastRow() < 2) return [];

  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 12).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var d = formatDateCell_(row[1], tz);
    if (d !== targetDate) continue;
    out.push({
      id: String(row[0] || ''),
      date: d,
      time: formatTimeCell_(row[2], tz),
      mealType: String(row[3] || 'Dinner'),
      title: String(row[4] || ''),
      foodItems: String(row[5] || ''),
      calories: Math.round(Number(row[6]) || 0),
      protein: round1_(row[7]),
      carbs: round1_(row[8]),
      fat: round1_(row[9]),
      fiber: round1_(row[10]),
      notes: String(row[11] || '')
    });
  }
  return out;
}

function readDailySeries_(ss, tz, limitDays) {
  var sheet = ss.getSheetByName('Meals');
  if (!sheet || sheet.getLastRow() < 2) return [];

  var values = sheet.getRange(2, 2, sheet.getLastRow() - 1, 10).getValues();
  var byDate = {};
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var d = formatDateCell_(row[0], tz);
    if (!d) continue;
    if (!byDate[d]) {
      byDate[d] = { date: d, calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, count: 0 };
    }
    byDate[d].calories += Math.round(Number(row[5]) || 0);
    byDate[d].protein = round1_(byDate[d].protein + (Number(row[6]) || 0));
    byDate[d].carbs = round1_(byDate[d].carbs + (Number(row[7]) || 0));
    byDate[d].fat = round1_(byDate[d].fat + (Number(row[8]) || 0));
    byDate[d].fiber = round1_(byDate[d].fiber + (Number(row[9]) || 0));
    byDate[d].count += 1;
  }

  var keys = Object.keys(byDate).sort();
  if (limitDays && keys.length > limitDays) {
    keys = keys.slice(keys.length - limitDays);
  }
  return keys.map(function (k) { return byDate[k]; });
}

function saveMealRow_(ss, body, tz) {
  var sheet = ss.getSheetByName('Meals');
  if (!sheet) throw new Error('Meals sheet missing.');

  var now = new Date();
  var id = String(body.id || ('meal_' + now.getTime()));
  var date = body.date ? String(body.date).trim() : Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var time = body.time ? String(body.time).trim() : Utilities.formatDate(now, tz, 'HH:mm');
  var mealType = String(body.mealType || 'Dinner');
  var title = String(body.title || 'Logged Meal');
  var foodItems = String(body.foodItems || '');
  var calories = Math.round(Number(body.calories) || 0);
  var protein = round1_(body.protein);
  var carbs = round1_(body.carbs);
  var fat = round1_(body.fat);
  var fiber = round1_(body.fiber);
  var notes = String(body.notes || '');

  sheet.appendRow([id, date, time, mealType, title, foodItems, calories, protein, carbs, fat, fiber, notes]);
  var lastRow = sheet.getLastRow();
  sheet.getRange(lastRow, 2).setNumberFormat('yyyy-mm-dd');
  sheet.getRange(lastRow, 3).setNumberFormat('@');

  return {
    id: id,
    date: date,
    time: time,
    mealType: mealType,
    title: title,
    foodItems: foodItems,
    calories: calories,
    protein: protein,
    carbs: carbs,
    fat: fat,
    fiber: fiber,
    notes: notes
  };
}

function deleteMealRow_(ss, id) {
  if (!id) return false;
  var sheet = ss.getSheetByName('Meals');
  if (!sheet || sheet.getLastRow() < 2) return false;

  var ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      sheet.deleteRow(i + 2);
      return true;
    }
  }
  return false;
}

function readWeights_(ss, tz) {
  var sheet = ss.getSheetByName('Weight_Log');
  if (!sheet || sheet.getLastRow() < 2) return [];

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var d = formatDateCell_(rows[i][0], tz);
    var w = Number(rows[i][1]);
    if (!d || !isFinite(w) || w <= 0) continue;
    out.push({
      date: d,
      weightKg: round1_(w),
      goalKg: Number(rows[i][2]) || null,
      note: String(rows[i][3] || '')
    });
  }
  out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  return out;
}

function upsertWeightRow_(ss, dateStr, weightKg, note, tz) {
  var sheet = ss.getSheetByName('Weight_Log');
  if (!sheet) throw new Error('Weight_Log sheet missing.');

  var cleanWeight = round1_(weightKg);
  var cleanNote = String(note || '').trim();
  var lastRow = sheet.getLastRow();
  var foundRow = -1;

  if (lastRow >= 2) {
    var dates = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < dates.length; i++) {
      if (formatDateCell_(dates[i][0], tz) === dateStr) {
        foundRow = i + 2;
        break;
      }
    }
  }

  if (foundRow > 0) {
    sheet.getRange(foundRow, 2).setValue(cleanWeight);
    sheet.getRange(foundRow, 4).setValue(cleanNote);
  } else {
    sheet.appendRow([dateStr, cleanWeight, '=Targets!$B$6', cleanNote]);
    var newRow = sheet.getLastRow();
    sheet.getRange(newRow, 1).setNumberFormat('yyyy-mm-dd');
  }

  // Keep rows sorted chronologically so the Sheet chart plots smoothly
  var totalRows = sheet.getLastRow();
  if (totalRows >= 3) {
    sheet.getRange(2, 1, totalRows - 1, 4).sort({ column: 1, ascending: true });
  }

  return readWeights_(ss, tz);
}

function deleteWeightRow_(ss, dateStr, tz) {
  var sheet = ss.getSheetByName('Weight_Log');
  if (!sheet || sheet.getLastRow() < 2) return [];

  var dates = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < dates.length; i++) {
    if (formatDateCell_(dates[i][0], tz) === dateStr) {
      sheet.deleteRow(i + 2);
      break;
    }
  }
  return readWeights_(ss, tz);
}

// ============================================================================
// BRING SALLY UP CHALLENGE LOGS
// ============================================================================

function ensureSallySheet_(ss) {
  var sheet = ss.getSheetByName('Sally_Challenge');
  if (!sheet) {
    sheet = ss.insertSheet('Sally_Challenge');
    sheet.appendRow(['Date', 'Duration_Sec', 'Duration_Fmt', 'Time', 'Exercise', 'Completed', 'ID']);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readSallyLogs_(ss, tz) {
  var sheet = ss.getSheetByName('Sally_Challenge');
  if (!sheet || sheet.getLastRow() < 2) return [];

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var d = formatDateCell_(rows[i][0], tz);
    var sec = Number(rows[i][1]);
    if (!d || !isFinite(sec) || sec <= 0) continue;
    out.push({
      date: d,
      durationSec: round1_(sec),
      durationFmt: String(rows[i][2] || ''),
      time: formatTimeCell_(rows[i][3], tz),
      exercise: String(rows[i][4] || 'Push-ups'),
      completed: String(rows[i][5] || '') === 'Yes',
      id: String(rows[i][6] || ('sally_' + i))
    });
  }
  return out;
}

function appendSallyRow_(ss, body, tz) {
  var sheet = ensureSallySheet_(ss);
  var now = new Date();
  var dateStr = body.date ? String(body.date).trim() : Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var timeStr = body.time ? String(body.time).trim() : Utilities.formatDate(now, tz, 'HH:mm');
  var sec = round1_(Number(body.durationSec));
  var fmt = String(body.durationFmt || '');
  var exercise = String(body.exercise || 'Push-ups');
  var completed = sec >= 205 ? 'Yes' : 'No';
  var id = String(body.id || ('sally_' + now.getTime()));

  sheet.appendRow([dateStr, sec, fmt, timeStr, exercise, completed, id]);
  var lastRow = sheet.getLastRow();
  sheet.getRange(lastRow, 1).setNumberFormat('yyyy-mm-dd');
  sheet.getRange(lastRow, 4).setNumberFormat('@');
  return readSallyLogs_(ss, tz);
}

function deleteSallyRow_(ss, id, tz) {
  if (!id) return readSallyLogs_(ss, tz);
  var sheet = ss.getSheetByName('Sally_Challenge');
  if (!sheet || sheet.getLastRow() < 2) return [];

  var ids = sheet.getRange(2, 7, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      sheet.deleteRow(i + 2);
      break;
    }
  }
  return readSallyLogs_(ss, tz);
}
