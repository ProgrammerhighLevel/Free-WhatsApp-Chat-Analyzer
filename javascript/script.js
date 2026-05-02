const $ = (selector) => document.querySelector(selector);

const input = $("#fileInput");
const uploadButton = $("#uploadButton");
const dropZone = $("#dropZone");
const uploadText = $("#uploadText");
const demoButton = $("#demoButton");
const resetButton = $("#resetButton");
const clearFiltersButton = $("#clearFiltersButton");
const dashboard = $("#dashboard");
const chatTitle = $("#chatTitle");
const chatInfo = $("#chatInfo");
const metricGrid = $("#metricGrid");
const personFilter = $("#personFilter");
const fromDate = $("#fromDate");
const toDate = $("#toDate");
const searchInput = $("#searchInput");
const dailyMetricSelect = $("#dailyMetricSelect");
const chatMessages = $("#chatMessages");
const chatPreviewInfo = $("#chatPreviewInfo");
const tabs = $("#tabs");
const tabContent = $("#tabContent");
const exportJsonButton = $("#exportJsonButton");
const exportCsvButton = $("#exportCsvButton");
const tooltip = $("#globalTooltip");
const toast = $("#toast");

let allMessages = [];
let filteredMessages = [];
let currentStats = null;
let activeTab = "topWords";
let chatFileName = "WhatsApp-Chat";
let primaryPerson = null;
let resizeObservers = [];

const MS_MINUTE = 60 * 1000;
const MS_HOUR = 60 * MS_MINUTE;
const MS_DAY = 24 * MS_HOUR;
const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const FULL_WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MONTH_NAMES = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const CHART_COLORS = ["#25d366", "#53d6ff", "#ffd166", "#ff7ab6", "#a78bfa", "#ff6b6b"];
const STOPWORDS = new Set([
  "aber", "alle", "allem", "allen", "aller", "alles", "als", "also", "am", "an", "auch", "auf", "aus", "bei", "bin", "bis", "bist", "da", "dabei", "damit", "dann", "das", "dass", "dein", "deine", "deinem", "deinen", "deiner", "dem", "den", "der", "des", "dich", "die", "dies", "diese", "dieser", "dir", "doch", "du", "ein", "eine", "einem", "einen", "einer", "einfach", "er", "es", "euch", "für", "ganz", "gar", "hab", "habe", "haben", "hat", "hatte", "hätte", "hier", "ich", "ihm", "ihn", "im", "immer", "in", "ist", "ja", "jede", "jeder", "jedes", "jetzt", "kann", "kein", "keine", "keinen", "können", "machen", "mal", "man", "mehr", "mein", "meine", "meinem", "meinen", "meiner", "mich", "mir", "mit", "muss", "musst", "nach", "ne", "nee", "nicht", "nichts", "noch", "nur", "oder", "ohne", "schon", "sehr", "sein", "seine", "sich", "sie", "sind", "so", "über", "um", "und", "uns", "viel", "von", "vor", "war", "wäre", "was", "weil", "wenn", "wer", "wie", "wieder", "wir", "wird", "wo", "zu", "zum", "zur",
  "a", "about", "after", "all", "also", "am", "an", "and", "are", "as", "at", "be", "because", "but", "by", "can", "did", "do", "does", "for", "from", "get", "go", "had", "has", "have", "he", "her", "here", "him", "his", "how", "i", "if", "in", "is", "it", "just", "like", "me", "my", "no", "not", "of", "on", "or", "our", "she", "so", "that", "the", "their", "them", "then", "there", "they", "this", "to", "up", "was", "we", "what", "when", "where", "who", "why", "with", "you", "your"
]);

uploadButton.addEventListener("click", () => input.click());
input.addEventListener("change", (event) => handleFile(event.target.files[0]));
demoButton.addEventListener("click", () => loadText(generateDemoChat(), "Demo-Chat.txt"));
resetButton.addEventListener("click", resetDashboard);
clearFiltersButton.addEventListener("click", resetFilters);
[dailyMetricSelect, personFilter, fromDate, toDate, searchInput].forEach((element) => element.addEventListener("input", applyFiltersAndRender));

["dragenter", "dragover"].forEach((type) => {
  dropZone.addEventListener(type, (event) => {
    event.preventDefault();
    dropZone.classList.add("is-dragover");
  });
});
["dragleave", "drop"].forEach((type) => {
  dropZone.addEventListener(type, (event) => {
    event.preventDefault();
    dropZone.classList.remove("is-dragover");
  });
});
dropZone.addEventListener("drop", (event) => handleFile(event.dataTransfer.files?.[0]));

tabs.addEventListener("click", (event) => {
  const button = event.target.closest(".tab");
  if (!button) return;
  activeTab = button.dataset.tab;
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab === button));
  renderActiveTab();
});

exportJsonButton.addEventListener("click", () => {
  if (!currentStats) return;
  downloadTextFile("whatsapp-analyse-ultra.json", JSON.stringify({ fileName: chatFileName, generatedAt: new Date().toISOString(), stats: currentStats, messages: filteredMessages }, null, 2));
});

exportCsvButton.addEventListener("click", () => {
  if (!filteredMessages.length) return;
  const header = ["date", "time", "name", "message", "words", "unique_words", "characters", "hour", "weekday", "month", "links", "emojis", "is_media", "is_deleted"];
  const rows = filteredMessages.map((msg) => [
    msg.dateKey, formatTime(msg.date), msg.name, msg.text, msg.wordCount, msg.uniqueWordCount, msg.charCount,
    msg.hour, FULL_WEEKDAYS[msg.weekday], msg.monthKey, msg.linkCount, msg.emojiCount, msg.media, msg.deleted
  ].map(csvEscape).join(","));
  downloadTextFile("whatsapp-nachrichten-ultra.csv", [header.join(","), ...rows].join("\n"));
});

function handleFile(file) {
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".txt")) {
    showToast("Bitte eine WhatsApp-.txt-Datei hochladen");
    return;
  }

  const reader = new FileReader();
  reader.onload = (event) => loadText(event.target.result, file.name);
  reader.onerror = () => showToast("Datei konnte nicht gelesen werden");
  reader.readAsText(file, "UTF-8");
}

function loadText(text, fileName = "WhatsApp-Chat.txt") {
  chatFileName = fileName;
  const parsed = parseWhatsAppText(text);

  if (!parsed.length) {
    dashboard.classList.add("is-hidden");
    showToast("Keine WhatsApp-Nachrichten erkannt");
    return;
  }

  allMessages = enrichMessages(parsed).sort((a, b) => a.timestamp - b.timestamp);
  primaryPerson = allMessages[0]?.name || null;
  setupFilters();
  dashboard.classList.remove("is-hidden");
  uploadText.textContent = `${formatNumber(allMessages.length)} Nachrichten geladen`;
  applyFiltersAndRender();
  showToast("Analyse erstellt 🚀");
  dashboard.scrollIntoView({ behavior: "smooth", block: "start" });
}

function parseWhatsAppText(text) {
  const cleanText = text.replace(/\u200e|\u200f|\ufeff/g, "");
  const lines = cleanText.split(/\r?\n/);
  const messages = [];
  let current = null;

  const regexes = [
    /^\s*\[?(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*(?:-|–|—)?\s*([^:]+?):\s*([\s\S]*)$/u,
    /^\s*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?)\s+-\s+([^:]+?):\s*([\s\S]*)$/u
  ];

  for (const line of lines) {
    const match = regexes.map((regex) => line.match(regex)).find(Boolean);
    if (match) {
      if (current) messages.push(current);
      current = {
        rawDate: match[1],
        rawTime: match[2],
        date: parseDateTime(match[1], match[2]),
        name: match[3].trim(),
        text: (match[4] || "").trim()
      };
      continue;
    }

    if (current && line.trim()) current.text += "\n" + line.trim();
  }

  if (current) messages.push(current);
  return messages.filter((msg) => msg.date instanceof Date && !Number.isNaN(msg.date.getTime()) && msg.name && msg.text !== null);
}

function parseDateTime(datePart, timePart) {
  const parts = datePart.split(/[./-]/).map(Number);
  const time = timePart.split(":").map(Number);
  let [day, month, year] = parts;

  // WhatsApp in Deutschland ist normalerweise TT.MM.JJ. Falls es eindeutig US ist, wird gedreht.
  if (day <= 12 && month > 12) [day, month] = [month, day];
  if (year < 100) year += year >= 70 ? 1900 : 2000;

  const [hour = 0, minute = 0, second = 0] = time;
  return new Date(year, month - 1, day, hour, minute, second);
}

function enrichMessages(messages) {
  return messages.map((message, index) => {
    const words = extractWords(message.text);
    const cloudWords = extractCloudWords(message.text);
    const emojis = extractEmojis(message.text);
    const links = extractLinks(message.text);
    const date = message.date;
    return {
      id: index + 1,
      ...message,
      timestamp: date.getTime(),
      dateKey: formatDateKey(date),
      monthKey: formatMonthKey(date),
      quarterKey: formatQuarterKey(date),
      hour: date.getHours(),
      quarter: date.getHours() * 4 + Math.floor(date.getMinutes() / 15),
      weekday: date.getDay(),
      words,
      cloudWords,
      wordCount: words.length,
      uniqueWordCount: new Set(words).size,
      charCount: message.text.length,
      avgWordLength: average(words.map((word) => word.length)),
      emojis,
      emojiCount: emojis.length,
      links,
      linkCount: links.length,
      media: isMediaMessage(message.text),
      deleted: isDeletedMessage(message.text),
      questionCount: (message.text.match(/\?/g) || []).length,
      exclamationCount: (message.text.match(/!/g) || []).length,
      laughCount: countLaughs(message.text)
    };
  });
}

function setupFilters() {
  const people = unique(allMessages.map((msg) => msg.name));
  personFilter.innerHTML = `<option value="all">Alle Personen</option>${people.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("")}`;
  const first = allMessages[0].dateKey;
  const last = allMessages.at(-1).dateKey;
  fromDate.min = first;
  fromDate.max = last;
  fromDate.value = first;
  toDate.min = first;
  toDate.max = last;
  toDate.value = last;
  searchInput.value = "";
  dailyMetricSelect.value = "messages";
}

function resetFilters() {
  if (!allMessages.length) return;
  personFilter.value = "all";
  fromDate.value = allMessages[0].dateKey;
  toDate.value = allMessages.at(-1).dateKey;
  searchInput.value = "";
  applyFiltersAndRender();
}

function resetDashboard() {
  allMessages = [];
  filteredMessages = [];
  currentStats = null;
  chatFileName = "WhatsApp-Chat";
  input.value = "";
  uploadText.textContent = "oder .txt-Datei hier reinziehen";
  dashboard.classList.add("is-hidden");
  clearChartObservers();
  hideTooltip();
  showToast("Zurückgesetzt");
}

function applyFiltersAndRender() {
  if (!allMessages.length) return;
  const selectedPerson = personFilter.value;
  const start = fromDate.value ? new Date(`${fromDate.value}T00:00:00`).getTime() : -Infinity;
  const end = toDate.value ? new Date(`${toDate.value}T23:59:59`).getTime() : Infinity;
  const query = searchInput.value.trim().toLowerCase();

  filteredMessages = allMessages.filter((msg) => {
    const personMatch = selectedPerson === "all" || msg.name === selectedPerson;
    const dateMatch = msg.timestamp >= start && msg.timestamp <= end;
    const searchMatch = !query || msg.text.toLowerCase().includes(query) || msg.name.toLowerCase().includes(query);
    return personMatch && dateMatch && searchMatch;
  });

  currentStats = calculateStats(filteredMessages, allMessages);
  renderDashboard();
}

function calculateStats(messages, universe) {
  const stats = {
    totalMessages: messages.length,
    totalUniverseMessages: universe.length,
    people: unique(messages.map((msg) => msg.name)),
    firstDate: messages[0]?.date || null,
    lastDate: messages.at(-1)?.date || null,
    daysSpan: messages.length ? Math.max(1, Math.floor((startOfDay(messages.at(-1).date) - startOfDay(messages[0].date)) / MS_DAY) + 1) : 0,
    activeDays: 0,
    totalWords: 0,
    totalCharacters: 0,
    totalUniqueWords: 0,
    lexicalDiversity: 0,
    avgWordsPerMessage: 0,
    avgCharsPerMessage: 0,
    avgWordLength: 0,
    mediaMessages: 0,
    deletedMessages: 0,
    linkMessages: 0,
    emojiMessages: 0,
    totalEmojis: 0,
    totalQuestions: 0,
    totalExclamations: 0,
    totalLaughs: 0,
    daily: [],
    hourly: [],
    months: [],
    weekdays: [],
    quarterHours: [],
    heatmap: [],
    lengthBuckets: [],
    cumulative: [],
    peopleStats: [],
    wordCounts: [],
    phraseCounts: [],
    emojiCounts: [],
    links: [],
    responseTimes: [],
    responseByPerson: [],
    topDays: [],
    longestMessages: [],
    extra: {}
  };

  if (!messages.length) return stats;

  const dayMap = new Map();
  const hourMap = makeNumberMap(24);
  const monthMap = new Map();
  const weekdayMap = makeNumberMap(7);
  const quarterMap = makeNumberMap(96);
  const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
  const peopleMap = new Map();
  const wordMap = new Map();
  const phraseMap = new Map();
  const emojiMap = new Map();
  const linkMap = new Map();
  const globalWords = [];

  for (const msg of messages) {
    stats.totalWords += msg.wordCount;
    stats.totalCharacters += msg.charCount;
    stats.mediaMessages += msg.media ? 1 : 0;
    stats.deletedMessages += msg.deleted ? 1 : 0;
    stats.linkMessages += msg.linkCount ? 1 : 0;
    stats.emojiMessages += msg.emojiCount ? 1 : 0;
    stats.totalEmojis += msg.emojiCount;
    stats.totalQuestions += msg.questionCount;
    stats.totalExclamations += msg.exclamationCount;
    stats.totalLaughs += msg.laughCount;
    globalWords.push(...msg.words);

    addToDay(dayMap, msg);
    hourMap.set(msg.hour, hourMap.get(msg.hour) + 1);
    addToMonth(monthMap, msg);
    weekdayMap.set(msg.weekday, weekdayMap.get(msg.weekday) + 1);
    quarterMap.set(msg.quarter, quarterMap.get(msg.quarter) + 1);
    heatmap[msg.weekday][msg.hour] += 1;
    addToPerson(peopleMap, msg);
    msg.cloudWords.forEach((word) => incrementMap(wordMap, word));
    getPhrases(msg.cloudWords).forEach((phrase) => incrementMap(phraseMap, phrase));
    msg.emojis.forEach((emoji) => incrementMap(emojiMap, emoji));
    msg.links.forEach((link) => incrementMap(linkMap, link));
  }

  stats.totalUniqueWords = new Set(globalWords).size;
  stats.lexicalDiversity = safePercent(stats.totalUniqueWords, stats.totalWords);
  stats.avgWordsPerMessage = average(messages.map((msg) => msg.wordCount));
  stats.avgCharsPerMessage = average(messages.map((msg) => msg.charCount));
  stats.avgWordLength = average(globalWords.map((word) => word.length));

  stats.daily = buildDailySeries(dayMap, messages[0].date, messages.at(-1).date);
  stats.activeDays = stats.daily.filter((day) => day.messages > 0).length;

  stats.hourly = [...hourMap.entries()].map(([hour, value]) => ({ label: `${String(hour).padStart(2, "0")}:00`, hour, value }));
  stats.months = mapValuesSorted(monthMap, ([monthKey, value]) => ({ monthKey, label: value.label, value: value.messages, words: value.words }));
  stats.weekdays = [...weekdayMap.entries()].map(([day, value]) => ({ label: WEEKDAYS[day], full: FULL_WEEKDAYS[day], value }));
  stats.quarterHours = [...quarterMap.entries()].map(([quarter, value]) => ({ label: quarterLabel(quarter), value, quarter }));
  stats.heatmap = heatmap;
  stats.lengthBuckets = buildLengthBuckets(messages);
  stats.cumulative = buildCumulative(stats.daily);

  stats.peopleStats = [...peopleMap.values()]
    .map((person) => finalizePersonStats(person, stats.totalMessages))
    .sort((a, b) => b.messages - a.messages);

  stats.wordCounts = mapToSortedArray(wordMap, 120);
  stats.phraseCounts = mapToSortedArray(phraseMap, 80);
  stats.emojiCounts = mapToSortedArray(emojiMap, 80);
  stats.links = mapToSortedArray(linkMap, 80);
  stats.responseTimes = calculateResponseTimes(messages);
  stats.responseByPerson = aggregateResponseTimes(stats.responseTimes);
  stats.topDays = [...stats.daily].sort((a, b) => b.messages - a.messages).slice(0, 30);
  stats.longestMessages = [...messages].sort((a, b) => b.charCount - a.charCount).slice(0, 30);
  stats.extra = calculateExtraStats(messages, stats);
  return stats;
}

function addToDay(map, msg) {
  if (!map.has(msg.dateKey)) {
    map.set(msg.dateKey, { date: startOfDay(msg.date), messages: 0, words: 0, characters: 0, wordsSet: new Set(), people: new Map() });
  }
  const day = map.get(msg.dateKey);
  day.messages += 1;
  day.words += msg.wordCount;
  day.characters += msg.charCount;
  msg.words.forEach((word) => day.wordsSet.add(word));
  incrementMap(day.people, msg.name);
}

function addToMonth(map, msg) {
  if (!map.has(msg.monthKey)) {
    map.set(msg.monthKey, { label: `${MONTH_NAMES[msg.date.getMonth()]} ${msg.date.getFullYear()}`, messages: 0, words: 0 });
  }
  const month = map.get(msg.monthKey);
  month.messages += 1;
  month.words += msg.wordCount;
}

function addToPerson(map, msg) {
  if (!map.has(msg.name)) {
    map.set(msg.name, {
      name: msg.name,
      messages: 0,
      words: 0,
      chars: 0,
      unique: new Set(),
      media: 0,
      deleted: 0,
      links: 0,
      emojis: 0,
      questions: 0,
      exclamations: 0,
      laughs: 0,
      longestMessage: null,
      firstMessage: msg.date,
      lastMessage: msg.date
    });
  }
  const person = map.get(msg.name);
  person.messages += 1;
  person.words += msg.wordCount;
  person.chars += msg.charCount;
  msg.words.forEach((word) => person.unique.add(word));
  person.media += msg.media ? 1 : 0;
  person.deleted += msg.deleted ? 1 : 0;
  person.links += msg.linkCount;
  person.emojis += msg.emojiCount;
  person.questions += msg.questionCount;
  person.exclamations += msg.exclamationCount;
  person.laughs += msg.laughCount;
  person.firstMessage = person.firstMessage < msg.date ? person.firstMessage : msg.date;
  person.lastMessage = person.lastMessage > msg.date ? person.lastMessage : msg.date;
  if (!person.longestMessage || msg.charCount > person.longestMessage.charCount) person.longestMessage = msg;
}

function buildDailySeries(dayMap, firstDate, lastDate) {
  const days = [];
  let cursor = startOfDay(firstDate);
  const end = startOfDay(lastDate).getTime();

  while (cursor.getTime() <= end) {
    const dateKey = formatDateKey(cursor);
    const value = dayMap.get(dateKey);
    days.push({
      dateKey,
      label: formatShortDate(cursor),
      date: new Date(cursor),
      messages: value?.messages || 0,
      words: value?.words || 0,
      characters: value?.characters || 0,
      uniqueWords: value?.wordsSet?.size || 0,
      people: value ? Object.fromEntries(value.people) : {},
      topPerson: value ? (getTopFromMap(value.people)?.key || "-") : "-"
    });
    cursor = new Date(cursor.getTime() + MS_DAY);
  }

  return days;
}

function finalizePersonStats(person, totalMessages) {
  return {
    name: person.name,
    messages: person.messages,
    share: safePercent(person.messages, totalMessages),
    words: person.words,
    chars: person.chars,
    uniqueWords: person.unique.size,
    avgWords: safeDivide(person.words, person.messages),
    avgChars: safeDivide(person.chars, person.messages),
    media: person.media,
    deleted: person.deleted,
    links: person.links,
    emojis: person.emojis,
    questions: person.questions,
    exclamations: person.exclamations,
    laughs: person.laughs,
    longestMessage: person.longestMessage,
    firstMessage: person.firstMessage,
    lastMessage: person.lastMessage
  };
}

function calculateResponseTimes(messages) {
  const responseTimes = [];
  for (let i = 1; i < messages.length; i += 1) {
    const previous = messages[i - 1];
    const current = messages[i];
    const gap = current.timestamp - previous.timestamp;
    if (current.name !== previous.name && gap > 0 && gap <= 7 * MS_DAY) {
      responseTimes.push({
        responder: current.name,
        after: previous.name,
        ms: gap,
        minutes: gap / MS_MINUTE,
        date: current.date,
        preview: current.text.slice(0, 90)
      });
    }
  }
  return responseTimes.sort((a, b) => a.ms - b.ms);
}

function aggregateResponseTimes(responseTimes) {
  const map = new Map();
  for (const item of responseTimes) {
    if (!map.has(item.responder)) map.set(item.responder, []);
    map.get(item.responder).push(item.ms);
  }
  return [...map.entries()].map(([name, values]) => ({
    name,
    count: values.length,
    avg: average(values),
    median: median(values),
    fastest: Math.min(...values),
    slowest: Math.max(...values)
  })).sort((a, b) => a.avg - b.avg);
}

function calculateExtraStats(messages, stats) {
  const gaps = [];
  let longestGap = null;
  let longestMonologue = { name: "-", count: 0, start: null, end: null };
  let currentMono = null;

  for (let i = 0; i < messages.length; i += 1) {
    const msg = messages[i];
    if (i > 0) {
      const prev = messages[i - 1];
      const gap = msg.timestamp - prev.timestamp;
      gaps.push(gap);
      if (!longestGap || gap > longestGap.ms) longestGap = { ms: gap, from: prev.date, to: msg.date };
    }

    if (!currentMono || currentMono.name !== msg.name) {
      if (currentMono && currentMono.count > longestMonologue.count) longestMonologue = currentMono;
      currentMono = { name: msg.name, count: 1, start: msg.date, end: msg.date };
    } else {
      currentMono.count += 1;
      currentMono.end = msg.date;
    }
  }
  if (currentMono && currentMono.count > longestMonologue.count) longestMonologue = currentMono;

  const sessions = buildSessions(messages, 30 * MS_MINUTE);
  const peak10 = peakWindow(messages, 10 * MS_MINUTE);
  const peakHourWindow = peakWindow(messages, MS_HOUR);
  const streak = longestActiveDayStreak(stats.daily.map((d) => d.date));
  const byFirstSender = firstLastSenderByDay(messages, "first");
  const byLastSender = firstLastSenderByDay(messages, "last");
  const vocabularyOverlap = getVocabularyOverlap(stats.peopleStats, messages);
  const busiestHour = maxObject(stats.hourly, "value");
  const busiestMonth = maxObject(stats.months, "value");
  const busiestWeekday = maxObject(stats.weekdays, "value");

  return {
    messagesPerDay: safeDivide(stats.totalMessages, stats.daysSpan),
    messagesPerActiveDay: safeDivide(stats.totalMessages, stats.activeDays),
    wordsPerDay: safeDivide(stats.totalWords, stats.daysSpan),
    activeDayRate: safePercent(stats.activeDays, stats.daysSpan),
    medianGap: median(gaps),
    avgGap: average(gaps),
    longestGap,
    longestMonologue,
    sessions,
    peak10,
    peakHourWindow,
    streak,
    firstSenderByDay: byFirstSender,
    lastSenderByDay: byLastSender,
    vocabularyOverlap,
    busiestHour,
    busiestMonth,
    busiestWeekday
  };
}

function buildSessions(messages, maxGap) {
  if (!messages.length) return { count: 0, longest: null, avgMessages: 0, avgDuration: 0 };
  const sessions = [];
  let session = { start: messages[0].date, end: messages[0].date, messages: 1, people: new Set([messages[0].name]) };
  for (let i = 1; i < messages.length; i += 1) {
    const gap = messages[i].timestamp - messages[i - 1].timestamp;
    if (gap > maxGap) {
      sessions.push(session);
      session = { start: messages[i].date, end: messages[i].date, messages: 1, people: new Set([messages[i].name]) };
    } else {
      session.end = messages[i].date;
      session.messages += 1;
      session.people.add(messages[i].name);
    }
  }
  sessions.push(session);
  const finalized = sessions.map((s) => ({ ...s, people: [...s.people], duration: s.end - s.start }));
  const longest = [...finalized].sort((a, b) => b.messages - a.messages)[0];
  return {
    count: finalized.length,
    longest,
    avgMessages: average(finalized.map((s) => s.messages)),
    avgDuration: average(finalized.map((s) => s.duration)),
    top: finalized.sort((a, b) => b.messages - a.messages).slice(0, 10)
  };
}

function peakWindow(messages, windowMs) {
  let left = 0;
  let best = { count: 0, start: null, end: null };
  for (let right = 0; right < messages.length; right += 1) {
    while (messages[right].timestamp - messages[left].timestamp > windowMs) left += 1;
    const count = right - left + 1;
    if (count > best.count) {
      best = { count, start: messages[left].date, end: messages[right].date };
    }
  }
  return best;
}

function longestActiveDayStreak(dates) {
  const sorted = dates.map((date) => startOfDay(date).getTime()).sort((a, b) => a - b);
  if (!sorted.length) return { days: 0, start: null, end: null };
  let best = { days: 1, start: sorted[0], end: sorted[0] };
  let current = { days: 1, start: sorted[0], end: sorted[0] };
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] - sorted[i - 1] === MS_DAY) {
      current.days += 1;
      current.end = sorted[i];
    } else {
      if (current.days > best.days) best = { ...current };
      current = { days: 1, start: sorted[i], end: sorted[i] };
    }
  }
  if (current.days > best.days) best = { ...current };
  return { days: best.days, start: new Date(best.start), end: new Date(best.end) };
}

function firstLastSenderByDay(messages, mode) {
  const byDay = new Map();
  for (const msg of messages) {
    if (!byDay.has(msg.dateKey)) byDay.set(msg.dateKey, []);
    byDay.get(msg.dateKey).push(msg);
  }
  const counts = new Map();
  for (const list of byDay.values()) {
    const selected = mode === "first" ? list[0] : list.at(-1);
    incrementMap(counts, selected.name);
  }
  return mapToSortedArray(counts, 20);
}

function getVocabularyOverlap(peopleStats, messages) {
  if (peopleStats.length !== 2) return null;
  const [a, b] = peopleStats;
  const wordsA = new Set(messages.filter((msg) => msg.name === a.name).flatMap((msg) => msg.words));
  const wordsB = new Set(messages.filter((msg) => msg.name === b.name).flatMap((msg) => msg.words));
  const intersection = [...wordsA].filter((word) => wordsB.has(word));
  const union = new Set([...wordsA, ...wordsB]);
  return { people: [a.name, b.name], shared: intersection.length, union: union.size, jaccard: safePercent(intersection.length, union.size) };
}

function renderDashboard() {
  chatTitle.textContent = chatFileName;
  chatInfo.textContent = currentStats.totalMessages
    ? `${formatNumber(currentStats.totalMessages)} von ${formatNumber(currentStats.totalUniverseMessages)} Nachrichten im aktuellen Filter · ${currentStats.people.length} Person(en) · ${formatDate(currentStats.firstDate)} bis ${formatDate(currentStats.lastDate)}`
    : "Keine Nachrichten im Filter.";

  renderMetricGrid();
  renderCharts();
  renderPersonStats();
  renderWordCloud();
  renderActiveTab();
  renderChatPreview();
}

function renderMetricGrid() {
  const s = currentStats;
  const metrics = [
    { label: "Nachrichten", value: formatNumber(s.totalMessages), sub: `${formatDecimal(s.extra.messagesPerActiveDay)} pro aktivem Tag`, color: "#25d366" },
    { label: "Wörter", value: formatNumber(s.totalWords), sub: `${formatDecimal(s.avgWordsPerMessage)} pro Nachricht`, color: "#53d6ff" },
    { label: "Unique Wörter", value: formatNumber(s.totalUniqueWords), sub: `${formatDecimal(s.lexicalDiversity)}% lexikalische Vielfalt`, color: "#ffd166" },
    { label: "Aktive Tage", value: formatNumber(s.activeDays), sub: `${formatDecimal(s.extra.activeDayRate)}% der Zeitspanne`, color: "#ff7ab6" },
    { label: "Antwortzeit Ø", value: formatDuration(s.responseTimes.length ? average(s.responseTimes.map((r) => r.ms)) : 0), sub: `Median ${formatDuration(s.responseTimes.length ? median(s.responseTimes.map((r) => r.ms)) : 0)}`, color: "#a78bfa" },
    { label: "Peak 10 Min", value: formatNumber(s.extra.peak10?.count || 0), sub: s.extra.peak10?.start ? `${formatDateTime(s.extra.peak10.start)} – ${formatTime(s.extra.peak10.end)}` : "-", color: "#ff6b6b" },
    { label: "Emojis", value: formatNumber(s.totalEmojis), sub: `${formatNumber(s.emojiMessages)} Nachrichten mit Emoji`, color: "#25d366" },
    { label: "Links / Medien", value: `${formatNumber(s.linkMessages)} / ${formatNumber(s.mediaMessages)}`, sub: `${formatNumber(s.deletedMessages)} gelöschte Nachrichten`, color: "#53d6ff" },
    { label: "Sessions", value: formatNumber(s.extra.sessions?.count || 0), sub: `${formatDecimal(s.extra.sessions?.avgMessages || 0)} Nachrichten pro Session`, color: "#ffd166" },
    { label: "Längste Serie", value: `${formatNumber(s.extra.streak?.days || 0)} Tage`, sub: s.extra.streak?.start ? `${formatShortDate(s.extra.streak.start)} – ${formatShortDate(s.extra.streak.end)}` : "-", color: "#ff7ab6" },
    { label: "Fragen / Ausrufe", value: `${formatNumber(s.totalQuestions)} / ${formatNumber(s.totalExclamations)}`, sub: `${formatNumber(s.totalLaughs)} Lach-Marker`, color: "#a78bfa" },
    { label: "Zeichen Ø", value: formatDecimal(s.avgCharsPerMessage), sub: `Wortlänge Ø ${formatDecimal(s.avgWordLength)} Buchstaben`, color: "#ff6b6b" }
  ];

  metricGrid.innerHTML = metrics.map((metric) => `
    <article class="metric-card" style="--accent:${metric.color}">
      <div class="metric-label">${escapeHtml(metric.label)}</div>
      <div class="metric-value">${escapeHtml(metric.value)}</div>
      <div class="metric-sub">${escapeHtml(metric.sub)}</div>
    </article>
  `).join("");
}

function renderCharts() {
  clearChartObservers();
  const s = currentStats;
  renderDailyChart(s);
  renderBarChart("#hourChart", s.hourly, { valueKey: "value", labelKey: "label", color: "#25d366", tooltipTitle: "Uhrzeit" });
  renderBarChart("#monthChart", s.months, { valueKey: "value", labelKey: "label", color: "#53d6ff", tooltipTitle: "Monat" });
  renderBarChart("#weekdayChart", s.weekdays, { valueKey: "value", labelKey: "full", color: "#ffd166", tooltipTitle: "Wochentag" });
  renderBarChart("#quarterHourChart", s.quarterHours, { valueKey: "value", labelKey: "label", color: "#ff7ab6", tooltipTitle: "15-Minuten-Slot", sparseLabels: 8 });
  renderHeatmap(s);
  renderBarChart("#lengthChart", s.lengthBuckets, { valueKey: "value", labelKey: "label", color: "#a78bfa", tooltipTitle: "Nachrichtenlänge" });
  renderLineChart("#cumulativeChart", s.cumulative, {
    valueKey: "value",
    labelKey: "label",
    color: "#53d6ff",
    area: true,
    tooltipFormatter: (point) => `<strong>${escapeHtml(point.dateKey)}</strong><br>${formatNumber(point.value)} Nachrichten bis hier`
  });
}

function renderDailyChart(stats) {
  const metric = dailyMetricSelect.value;
  const labelMap = { messages: "Nachrichten", words: "Wörter", characters: "Zeichen", uniqueWords: "Unique Wörter" };
  const data = stats.daily.map((day) => ({ ...day, value: day[metric] || 0 }));
  renderLineChart("#dailyChart", data, {
    valueKey: "value",
    labelKey: "label",
    color: "#25d366",
    area: true,
    smooth: false,
    tooltipFormatter: (point) => `
      <strong>${escapeHtml(formatDate(point.date))}</strong><br>
      ${escapeHtml(labelMap[metric])}: <b>${formatNumber(point.value)}</b><br>
      Nachrichten: ${formatNumber(point.messages)}<br>
      Wörter: ${formatNumber(point.words)}<br>
      Unique Wörter: ${formatNumber(point.uniqueWords)}<br>
      Aktivste Person: ${escapeHtml(point.topPerson)}
    `
  });
}

function renderLineChart(containerSelector, data, options) {
  const container = $(containerSelector);
  container.innerHTML = "";
  if (!data.length) return renderEmpty(container, "Keine Daten für dieses Diagramm.");

  const canvas = document.createElement("canvas");
  canvas.className = "interactive-canvas";
  canvas.tabIndex = 0;
  container.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  const state = {
    hitPoints: [],
    activeIndex: null,
    plot: null
  };

  const draw = () => {
    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const width = rect.width;
    const height = rect.height;
    state.hitPoints = [];
    ctx.clearRect(0, 0, width, height);

    const pad = { top: 24, right: 22, bottom: 42, left: 58 };
    const plotW = Math.max(1, width - pad.left - pad.right);
    const plotH = Math.max(1, height - pad.top - pad.bottom);
    state.plot = { left: pad.left, right: pad.left + plotW, top: pad.top, bottom: pad.top + plotH };

    const values = data.map((d) => Number(d[options.valueKey]) || 0);
    const max = niceMax(Math.max(...values, 1));

    drawGrid(ctx, pad, plotW, plotH, max);

    const points = data.map((item, index) => {
      const x = pad.left + (data.length === 1 ? plotW / 2 : (index / (data.length - 1)) * plotW);
      const y = pad.top + plotH - (values[index] / max) * plotH;

      const point = {
        x,
        y,
        item,
        value: values[index],
        index,
        plotTop: pad.top,
        plotBottom: pad.top + plotH
      };

      state.hitPoints.push(point);
      return point;
    });

    if (options.area && points.length) {
      ctx.beginPath();
      ctx.moveTo(points[0].x, pad.top + plotH);
      ctx.lineTo(points[0].x, points[0].y);

      if (options.smooth && points.length >= 3) {
        for (let i = 1; i < points.length; i += 1) {
          const previous = points[i - 1];
          const current = points[i];
          const midX = (previous.x + current.x) / 2;
          const midY = (previous.y + current.y) / 2;
          ctx.quadraticCurveTo(previous.x, previous.y, midX, midY);
        }
        ctx.lineTo(points.at(-1).x, points.at(-1).y);
      } else {
        for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
      }

      ctx.lineTo(points.at(-1).x, pad.top + plotH);
      ctx.closePath();

      const gradient = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
      gradient.addColorStop(0, hexToRgba(options.color, 0.32));
      gradient.addColorStop(1, hexToRgba(options.color, 0.02));
      ctx.fillStyle = gradient;
      ctx.fill();
    }

    ctx.beginPath();
    drawSmoothPath(ctx, points, options.smooth);
    ctx.strokeStyle = options.color;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();

    const activePoint = state.activeIndex === null ? null : points[state.activeIndex];

    for (const point of points) {
      const isActive = activePoint && point.index === activePoint.index;
      if (points.length > 45 && point !== points[0] && point !== points.at(-1) && !isActive) continue;

      ctx.beginPath();
      ctx.arc(point.x, point.y, isActive ? 6.5 : 4, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? "#ffffff" : "#07120f";
      ctx.fill();
      ctx.lineWidth = isActive ? 3 : 2;
      ctx.strokeStyle = options.color;
      ctx.stroke();
    }

    if (activePoint) drawLineHover(ctx, activePoint);
    drawXAxisLabels(ctx, data, pad, plotW, plotH, options.labelKey);
  };

  const activateFromClientX = (clientX) => {
    if (!state.hitPoints.length) return;

    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const plot = state.plot;

    if (plot && (x < plot.left - 18 || x > plot.right + 18)) {
      state.activeIndex = null;
      hideTooltip();
      draw();
      return;
    }

    const nearest = state.hitPoints.reduce((best, point) => {
      const distance = Math.abs(point.x - x);
      const bestDistance = Math.abs(best.x - x);
      return distance < bestDistance ? point : best;
    }, state.hitPoints[0]);

    state.activeIndex = nearest.index;
    draw();

    const freshPoint = state.hitPoints[state.activeIndex] || nearest;
    const freshRect = canvas.getBoundingClientRect();
    const html = options.tooltipFormatter
      ? options.tooltipFormatter(freshPoint.item)
      : `<strong>${escapeHtml(freshPoint.item[options.labelKey])}</strong><br>${formatNumber(freshPoint.value)}`;

    showTooltip(freshRect.left + freshPoint.x, freshRect.top + freshPoint.y, html);
  };

  canvas.addEventListener("pointermove", (event) => {
    event.preventDefault();
    activateFromClientX(event.clientX);
  });

  canvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    activateFromClientX(event.clientX);
  });

  canvas.addEventListener("pointerleave", () => {
    state.activeIndex = null;
    hideTooltip();
    draw();
  });

  canvas.addEventListener("keydown", (event) => {
    if (!state.hitPoints.length) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

    event.preventDefault();

    if (state.activeIndex === null) state.activeIndex = 0;
    else state.activeIndex += event.key === "ArrowRight" ? 1 : -1;

    state.activeIndex = Math.max(0, Math.min(state.hitPoints.length - 1, state.activeIndex));
    draw();

    const point = state.hitPoints[state.activeIndex];
    const rect = canvas.getBoundingClientRect();
    const html = options.tooltipFormatter
      ? options.tooltipFormatter(point.item)
      : `<strong>${escapeHtml(point.item[options.labelKey])}</strong><br>${formatNumber(point.value)}`;

    showTooltip(rect.left + point.x, rect.top + point.y, html);
  });

  observeChart(container, draw);
  draw();
}

function drawSmoothPath(ctx, points, smooth = false) {
  if (!points.length) return;

  // WICHTIG:
  // Diese Version zeichnet immer direkt durch jeden echten Datenpunkt.
  // Vorher wurde eine Glättung über Zwischenpunkte gezeichnet. Dadurch sahen
  // Hoch- und Tiefpunkte optisch verschoben aus, obwohl die Hover-Werte korrekt waren.
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i].x, points[i].y);
  }
}

function drawLineHover(ctx, point) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(point.x, point.plotTop);
  ctx.lineTo(point.x, point.plotBottom);
  ctx.strokeStyle = "rgba(255,255,255,0.34)";
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 5]);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(point.x, point.y, 8, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();
}

function renderBarChart(containerSelector, data, options) {
  const container = $(containerSelector);
  container.innerHTML = "";
  if (!data.length) return renderEmpty(container, "Keine Daten für dieses Diagramm.");

  const canvas = document.createElement("canvas");
  container.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  const hitBars = [];

  const draw = () => {
    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const width = rect.width;
    const height = rect.height;
    hitBars.length = 0;
    ctx.clearRect(0, 0, width, height);

    const pad = { top: 24, right: 18, bottom: 44, left: 54 };
    const plotW = Math.max(1, width - pad.left - pad.right);
    const plotH = Math.max(1, height - pad.top - pad.bottom);
    const values = data.map((d) => Number(d[options.valueKey]) || 0);
    const max = niceMax(Math.max(...values, 1));
    drawGrid(ctx, pad, plotW, plotH, max);

    const slot = plotW / data.length;
    const barW = Math.max(3, slot * (data.length > 48 ? 0.82 : 0.62));
    data.forEach((item, index) => {
      const value = values[index];
      const h = (value / max) * plotH;
      const x = pad.left + index * slot + (slot - barW) / 2;
      const y = pad.top + plotH - h;
      const gradient = ctx.createLinearGradient(0, y, 0, pad.top + plotH);
      gradient.addColorStop(0, options.color);
      gradient.addColorStop(1, hexToRgba(options.color, 0.3));
      roundRect(ctx, x, y, barW, h, Math.min(8, barW / 2));
      ctx.fillStyle = gradient;
      ctx.fill();
      hitBars.push({ x, y, width: barW, height: h, item, value });
    });

    ctx.fillStyle = "rgba(244,255,249,0.62)";
    ctx.font = "11px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    const step = options.sparseLabels || Math.ceil(data.length / Math.max(4, Math.floor(plotW / 56)));
    data.forEach((item, index) => {
      if (index % step !== 0 && index !== data.length - 1) return;
      const slotCenter = pad.left + index * slot + slot / 2;
      const text = String(item[options.labelKey] ?? item.label ?? "");
      ctx.fillText(text.length > 10 ? text.slice(0, 9) + "…" : text, slotCenter, pad.top + plotH + 27);
    });
  };

  canvas.addEventListener("mousemove", (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const bar = hitBars.find((b) => x >= b.x - 2 && x <= b.x + b.width + 2 && y >= b.y - 6 && y <= b.y + b.height + 12);
    if (!bar) return hideTooltip();
    const label = bar.item[options.labelKey] ?? bar.item.label;
    showTooltip(event.clientX, event.clientY, `<strong>${escapeHtml(options.tooltipTitle)}: ${escapeHtml(label)}</strong><br>${formatNumber(bar.value)} Nachrichten`);
  });
  canvas.addEventListener("mouseleave", hideTooltip);

  observeChart(container, draw);
  draw();
}

function renderHeatmap(stats) {
  const container = $("#heatmap");
  const max = Math.max(...stats.heatmap.flat(), 1);
  let html = `<div class="heatmap-grid"><div></div>`;
  for (let hour = 0; hour < 24; hour += 1) html += `<div class="heatmap-hour">${hour}</div>`;
  for (let day = 1; day <= 7; day += 1) {
    const dayIndex = day % 7;
    html += `<div class="heatmap-label">${WEEKDAYS[dayIndex]}</div>`;
    for (let hour = 0; hour < 24; hour += 1) {
      const value = stats.heatmap[dayIndex][hour];
      const alpha = value === 0 ? 0.055 : 0.12 + (value / max) * 0.78;
      html += `<div class="heatmap-cell" title="${FULL_WEEKDAYS[dayIndex]}, ${hour}:00 Uhr: ${value} Nachrichten" style="background:rgba(37,211,102,${alpha})"></div>`;
    }
  }
  html += `</div>`;
  container.innerHTML = html;
}

function renderPersonStats() {
  const container = $("#personStats");
  if (!currentStats.peopleStats.length) return container.innerHTML = `<p class="muted">Keine Personendaten im Filter.</p>`;
  container.innerHTML = currentStats.peopleStats.map((person, index) => `
    <article class="person-card">
      <div class="person-top">
        <div class="person-name">${escapeHtml(person.name)}</div>
        <div class="person-share">${formatDecimal(person.share)}%</div>
      </div>
      <div class="bar-track"><div class="bar-fill" style="--w:${Math.min(100, person.share)}%; background:linear-gradient(90deg, ${CHART_COLORS[index % CHART_COLORS.length]}, #53d6ff)"></div></div>
      <div class="person-mini-grid">
        <div class="person-mini"><span>Nachrichten</span><strong>${formatNumber(person.messages)}</strong></div>
        <div class="person-mini"><span>Wörter</span><strong>${formatNumber(person.words)}</strong></div>
        <div class="person-mini"><span>Unique</span><strong>${formatNumber(person.uniqueWords)}</strong></div>
        <div class="person-mini"><span>Ø Wörter</span><strong>${formatDecimal(person.avgWords)}</strong></div>
        <div class="person-mini"><span>Emojis</span><strong>${formatNumber(person.emojis)}</strong></div>
        <div class="person-mini"><span>Links</span><strong>${formatNumber(person.links)}</strong></div>
      </div>
    </article>
  `).join("");
}

function renderWordCloud() {
  const container = $("#wordCloud");
  const words = currentStats.wordCounts.slice(0, 95);
  if (!words.length) return container.innerHTML = `<p class="muted">Keine Wörter gefunden.</p>`;
  const max = Math.max(...words.map((w) => w.value), 1);
  const min = Math.min(...words.map((w) => w.value));
  container.innerHTML = words.map((word) => {
    const size = 14 + ((word.value - min) / Math.max(1, max - min)) * 44;
    const hash = hashString(word.key);
    const rotation = [-8, -4, 0, 0, 3, 6, 9][hash % 7];
    const hue = (hash % 180) + 115;
    return `<span class="cloud-word" title="${escapeHtml(word.key)}: ${word.value}" style="--s:${size}px;--r:${rotation}deg;--h:${hue}">${escapeHtml(word.key)}</span>`;
  }).join("");
}

function renderActiveTab() {
  if (!currentStats) return;
  const s = currentStats;
  const renderers = {
    topWords: () => renderTopWords(s),
    phrases: () => renderPhrases(s),
    responseTimes: () => renderResponseTimes(s),
    topDays: () => renderTopDays(s),
    longestMessages: () => renderLongestMessages(s),
    emojiStats: () => renderEmojiStats(s),
    extraStats: () => renderExtraStats(s)
  };
  tabContent.innerHTML = renderers[activeTab]?.() || "";
}

function renderTopWords(s) {
  return renderTable(["#", "Wort", "Anzahl", "Anteil an allen Wörtern"], s.wordCounts.slice(0, 60).map((item, index) => [index + 1, item.key, formatNumber(item.value), `${formatDecimal(safePercent(item.value, s.totalWords))}%`]));
}

function renderPhrases(s) {
  return renderTable(["#", "2er-Phrase", "Anzahl"], s.phraseCounts.slice(0, 60).map((item, index) => [index + 1, item.key, formatNumber(item.value)]));
}

function renderResponseTimes(s) {
  const summary = s.responseByPerson.length
    ? renderTable(["Person", "Antworten", "Ø Antwortzeit", "Median", "Schnellste", "Langsamste"], s.responseByPerson.map((p) => [p.name, formatNumber(p.count), formatDuration(p.avg), formatDuration(p.median), formatDuration(p.fastest), formatDuration(p.slowest)]))
    : `<p class="muted">Keine wechselnden Antworten gefunden.</p>`;
  const fastest = s.responseTimes.slice(0, 20);
  const fastestTable = fastest.length
    ? renderTable(["#", "Antwort von", "Nach", "Datum", "Text"], fastest.map((r, i) => [i + 1, r.responder, formatDuration(r.ms), formatDateTime(r.date), r.preview]))
    : "";
  return `<p class="table-note">Oben Durchschnitt pro Person, unten die schnellsten Antworten im Chat.</p>${summary}<br>${fastestTable}`;
}

function renderTopDays(s) {
  return renderTable(["#", "Datum", "Nachrichten", "Wörter", "Unique Wörter", "Aktivste Person"], s.topDays.map((day, index) => [index + 1, formatDate(day.date), formatNumber(day.messages), formatNumber(day.words), formatNumber(day.uniqueWords), day.topPerson]));
}

function renderLongestMessages(s) {
  return renderTable(["#", "Person", "Datum", "Zeichen", "Wörter", "Nachricht"], s.longestMessages.map((msg, index) => [index + 1, msg.name, formatDateTime(msg.date), formatNumber(msg.charCount), formatNumber(msg.wordCount), msg.text.slice(0, 240) + (msg.text.length > 240 ? "…" : "")]));
}

function renderEmojiStats(s) {
  const emojiTable = s.emojiCounts.length ? renderTable(["#", "Emoji", "Anzahl"], s.emojiCounts.slice(0, 60).map((item, index) => [index + 1, item.key, formatNumber(item.value)])) : `<p class="muted">Keine Emojis gefunden.</p>`;
  const linkTable = s.links.length ? renderTable(["#", "Link", "Anzahl"], s.links.slice(0, 30).map((item, index) => [index + 1, item.key, formatNumber(item.value)])) : `<p class="muted">Keine Links gefunden.</p>`;
  return `<p class="table-note">Emoji- und Link-Auswertung.</p>${emojiTable}<br>${linkTable}`;
}

function renderExtraStats(s) {
  const e = s.extra;
  const boxes = [
    ["Nachrichten pro Kalendertag", formatDecimal(e.messagesPerDay)],
    ["Wörter pro Kalendertag", formatDecimal(e.wordsPerDay)],
    ["Ø Abstand zwischen Nachrichten", formatDuration(e.avgGap)],
    ["Median-Abstand", formatDuration(e.medianGap)],
    ["Längste Funkstille", e.longestGap ? `${formatDuration(e.longestGap.ms)} (${formatDate(e.longestGap.from)} → ${formatDate(e.longestGap.to)})` : "-"],
    ["Längster Monolog", `${escapeHtml(e.longestMonologue.name)} · ${formatNumber(e.longestMonologue.count)} Nachrichten`],
    ["Peak 1 Stunde", e.peakHourWindow?.start ? `${formatNumber(e.peakHourWindow.count)} Nachrichten · ${formatDateTime(e.peakHourWindow.start)} – ${formatTime(e.peakHourWindow.end)}` : "-"],
    ["Aktivste Uhrzeit", e.busiestHour ? `${e.busiestHour.label} · ${formatNumber(e.busiestHour.value)} Nachrichten` : "-"],
    ["Aktivster Monat", e.busiestMonth ? `${e.busiestMonth.label} · ${formatNumber(e.busiestMonth.value)} Nachrichten` : "-"],
    ["Aktivster Wochentag", e.busiestWeekday ? `${e.busiestWeekday.full} · ${formatNumber(e.busiestWeekday.value)} Nachrichten` : "-"],
    ["Längste Session", e.sessions?.longest ? `${formatNumber(e.sessions.longest.messages)} Nachrichten · ${formatDuration(e.sessions.longest.duration)}` : "-"],
    ["Wortschatz-Overlap", e.vocabularyOverlap ? `${formatNumber(e.vocabularyOverlap.shared)} gemeinsame Wörter · Jaccard ${formatDecimal(e.vocabularyOverlap.jaccard)}%` : "nur bei genau 2 Personen"],
  ];
  return `<div class="stat-list">${boxes.map(([label, value]) => `<div class="stat-box"><span>${label}</span><strong>${value}</strong></div>`).join("")}</div><br>${renderTable(["Person", "hat Tage eröffnet"], e.firstSenderByDay.map((x) => [x.key, formatNumber(x.value)]))}`;
}

function renderChatPreview() {
  const preview = filteredMessages.slice(-260);
  chatPreviewInfo.textContent = preview.length ? `Letzte ${formatNumber(preview.length)} Nachrichten im Filter` : "Keine Nachrichten";
  if (!preview.length) {
    chatMessages.innerHTML = `<div class="chart-empty">Keine Nachrichten im aktuellen Filter.</div>`;
    return;
  }
  chatMessages.innerHTML = preview.map((msg) => {
    const own = msg.name === primaryPerson ? "own" : "other";
    return `<div class="message-row ${own}"><div class="message-bubble"><div class="message-name">${escapeHtml(msg.name)}</div><div class="message-text">${escapeHtml(msg.text)}</div><div class="message-time">${escapeHtml(formatDateTime(msg.date))}</div></div></div>`;
  }).join("");
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function renderTable(headers, rows) {
  if (!rows.length) return `<p class="muted">Keine Daten vorhanden.</p>`;
  return `<table class="data-table"><thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(String(cell ?? ""))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

function renderEmpty(container, text) {
  container.innerHTML = `<div class="chart-empty">${escapeHtml(text)}</div>`;
}

function drawGrid(ctx, pad, plotW, plotH, max) {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.085)";
  ctx.fillStyle = "rgba(244,255,249,0.56)";
  ctx.font = "11px Inter, system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const lines = 4;
  for (let i = 0; i <= lines; i += 1) {
    const y = pad.top + (plotH / lines) * i;
    const value = max - (max / lines) * i;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();
    ctx.fillText(shortNumber(value), pad.left - 9, y);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath();
  ctx.moveTo(pad.left, pad.top + plotH);
  ctx.lineTo(pad.left + plotW, pad.top + plotH);
  ctx.stroke();
  ctx.restore();
}

function drawXAxisLabels(ctx, data, pad, plotW, plotH, labelKey) {
  ctx.save();
  ctx.fillStyle = "rgba(244,255,249,0.62)";
  ctx.font = "11px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  const step = Math.max(1, Math.ceil(data.length / Math.max(4, Math.floor(plotW / 70))));
  data.forEach((item, index) => {
    if (index % step !== 0 && index !== data.length - 1) return;
    const x = pad.left + (data.length === 1 ? plotW / 2 : (index / (data.length - 1)) * plotW);
    const label = String(item[labelKey] ?? "");
    ctx.fillText(label.length > 12 ? label.slice(0, 11) + "…" : label, x, pad.top + plotH + 27);
  });
  ctx.restore();
}

function roundRect(ctx, x, y, width, height, radius) {
  const h = Math.max(0, height);
  const r = Math.min(radius, width / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + h, r);
  ctx.arcTo(x + width, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function observeChart(container, draw) {
  const observer = new ResizeObserver(() => window.requestAnimationFrame(draw));
  observer.observe(container);
  resizeObservers.push(observer);
}

function clearChartObservers() {
  resizeObservers.forEach((observer) => observer.disconnect());
  resizeObservers = [];
}

function showTooltip(clientX, clientY, html) {
  tooltip.innerHTML = html;
  tooltip.style.display = "block";
  const pad = 14;
  const rect = tooltip.getBoundingClientRect();
  let left = clientX + 16;
  let top = clientY + 16;
  if (left + rect.width + pad > window.innerWidth) left = clientX - rect.width - 16;
  if (top + rect.height + pad > window.innerHeight) top = clientY - rect.height - 16;
  tooltip.style.left = `${Math.max(pad, left)}px`;
  tooltip.style.top = `${Math.max(pad, top)}px`;
}
function hideTooltip() { tooltip.style.display = "none"; }

function extractWords(text) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’´-][\p{L}\p{N}]+)?/gu) || [])
    .filter((word) => word.length > 0 && !/^\d+$/.test(word));
}
function extractCloudWords(text) {
  return extractWords(text).filter((word) => word.length >= 3 && !STOPWORDS.has(word));
}
function getPhrases(words) {
  const phrases = [];
  for (let i = 0; i < words.length - 1; i += 1) {
    const a = words[i];
    const b = words[i + 1];
    if (!STOPWORDS.has(a) && !STOPWORDS.has(b)) phrases.push(`${a} ${b}`);
  }
  return phrases;
}
function extractEmojis(text) {
  try {
    return text.match(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]/gu) || [];
  } catch {
    return text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g) || [];
  }
}
function extractLinks(text) { return text.match(/https?:\/\/[^\s]+|www\.[^\s]+/gi) || []; }
function isMediaMessage(text) { return /<medien ausgeschlossen>|<media omitted>|bild weggelassen|video weggelassen|audio weggelassen|sticker weggelassen|omitted/i.test(text); }
function isDeletedMessage(text) { return /diese nachricht wurde gelöscht|this message was deleted|du hast diese nachricht gelöscht|you deleted this message/i.test(text); }
function countLaughs(text) { return (text.match(/\b(?:ha){2,}\b|😂|🤣|😭|lol|lmao|xd/gi) || []).length; }

function buildLengthBuckets(messages) {
  const buckets = [
    { label: "0-5", min: 0, max: 5, value: 0 },
    { label: "6-15", min: 6, max: 15, value: 0 },
    { label: "16-30", min: 16, max: 30, value: 0 },
    { label: "31-60", min: 31, max: 60, value: 0 },
    { label: "61-120", min: 61, max: 120, value: 0 },
    { label: "121-250", min: 121, max: 250, value: 0 },
    { label: "250+", min: 251, max: Infinity, value: 0 }
  ];
  for (const msg of messages) {
    const bucket = buckets.find((b) => msg.charCount >= b.min && msg.charCount <= b.max);
    if (bucket) bucket.value += 1;
  }
  return buckets;
}

function buildCumulative(daily) {
  let sum = 0;
  return daily.map((day) => {
    sum += day.messages;
    return { dateKey: day.dateKey, label: day.label, value: sum };
  });
}

function generateDemoChat() {
  const names = ["Amr", "Gelato"];
  const texts = [
    "bro ich hab heute richtig gelernt", "wirklich? wie lange", "2h mathe und bisschen geschichte", "stark hahah",
    "ich check die aufgabe nicht", "schick mal screenshot", "warte ich erklärs", "danke du rettest", "😂😂", "okay jetzt hab ichs",
    "wann lernen wir morgen", "15 uhr passt", "ne ich kann erst 16:30", "ok deal", "ich schicke dir link https://example.com",
    "<Medien ausgeschlossen>", "das war die lösung", "krank", "ich glaub ich schreib 2", "safe du kannst das"
  ];
  const lines = [];
  const start = new Date(2026, 3, 1, 13, 10, 0);
  let time = start.getTime();
  for (let i = 0; i < 620; i += 1) {
    time += (Math.random() < 0.08 ? randomInt(7, 26) * MS_HOUR : randomInt(1, 80) * MS_MINUTE);
    const date = new Date(time);
    const name = names[(i + (Math.random() < 0.47 ? 0 : 1)) % 2];
    const text = texts[randomInt(0, texts.length - 1)] + (Math.random() < 0.12 ? " !!!" : "") + (Math.random() < 0.14 ? " haha" : "");
    lines.push(`[${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${String(date.getFullYear()).slice(2)}, ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}] ${name}: ${text}`);
  }
  return lines.join("\n");
}

function makeNumberMap(count) { return new Map(Array.from({ length: count }, (_, index) => [index, 0])); }
function incrementMap(map, key, amount = 1) { map.set(key, (map.get(key) || 0) + amount); }
function mapValuesSorted(map, mapper) { return [...map.entries()].sort(([a], [b]) => String(a).localeCompare(String(b))).map(mapper); }
function mapToSortedArray(map, limit = Infinity) { return [...map.entries()].map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value || String(a.key).localeCompare(String(b.key))).slice(0, limit); }
function getTopFromMap(map) { return mapToSortedArray(map, 1)[0] || null; }
function unique(array) { return [...new Set(array)]; }
function average(values) { const nums = values.filter((v) => Number.isFinite(v)); return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0; }
function median(values) { const nums = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b); if (!nums.length) return 0; const mid = Math.floor(nums.length / 2); return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2; }
function safeDivide(a, b) { return b ? a / b : 0; }
function safePercent(a, b) { return b ? (a / b) * 100 : 0; }
function maxObject(array, key) { return array.length ? [...array].sort((a, b) => (b[key] || 0) - (a[key] || 0))[0] : null; }
function startOfDay(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
function niceMax(value) { const exponent = Math.floor(Math.log10(value || 1)); const base = Math.pow(10, exponent); const fraction = value / base; const nice = fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10; return nice * base; }
function hexToRgba(hex, alpha) { const bigint = parseInt(hex.replace("#", ""), 16); const r = (bigint >> 16) & 255; const g = (bigint >> 8) & 255; const b = bigint & 255; return `rgba(${r}, ${g}, ${b}, ${alpha})`; }
function hashString(str) { let hash = 0; for (let i = 0; i < str.length; i += 1) hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0; return Math.abs(hash); }
function randomInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function pad2(value) { return String(value).padStart(2, "0"); }

function formatNumber(value) { return Math.round(Number(value) || 0).toLocaleString("de-DE"); }
function formatDecimal(value, digits = 1) { return (Number(value) || 0).toLocaleString("de-DE", { maximumFractionDigits: digits }); }
function shortNumber(value) { const n = Number(value) || 0; if (n >= 1000000) return `${formatDecimal(n / 1000000)}M`; if (n >= 1000) return `${formatDecimal(n / 1000)}k`; return formatNumber(n); }
function formatDateKey(date) { return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`; }
function formatMonthKey(date) { return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`; }
function formatQuarterKey(date) { return `${formatDateKey(date)} ${quarterLabel(date.getHours() * 4 + Math.floor(date.getMinutes() / 15))}`; }
function quarterLabel(quarter) { const hour = Math.floor(quarter / 4); const minute = (quarter % 4) * 15; return `${pad2(hour)}:${pad2(minute)}`; }
function formatShortDate(date) { if (!date) return "-"; return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.`; }
function formatDate(date) { if (!date) return "-"; return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()}`; }
function formatTime(date) { if (!date) return "-"; return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`; }
function formatDateTime(date) { if (!date) return "-"; return `${formatDate(date)}, ${formatTime(date)}`; }
function formatDuration(ms) {
  const n = Number(ms) || 0;
  if (n <= 0) return "-";
  if (n < MS_MINUTE) return `${Math.round(n / 1000)} s`;
  if (n < MS_HOUR) return `${formatDecimal(n / MS_MINUTE)} min`;
  if (n < MS_DAY) return `${formatDecimal(n / MS_HOUR)} h`;
  return `${formatDecimal(n / MS_DAY)} d`;
}
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
function csvEscape(value) {
  const string = String(value ?? "").replace(/"/g, '""');
  return /[",\n]/.test(string) ? `"${string}"` : string;
}
function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2100);
}
