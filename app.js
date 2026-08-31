const STORAGE_KEY = "masseuse-daily-v2";
const ROWS_PER_PERSON = 9;
const SHEET_DATE = "07-31";
const DEFAULT_NAMES_WEEKDAY = ["May", "Casey", "Rose", "Tina", "Vicky", "Sophia"];
const DEFAULT_NAMES_WEEKEND = ["Jenny", "Vicky", "Vicky", "May", "Lilian", "Ruby", "Casey", "Rose", "Tina"];

const PACKAGE_EARN = { 30: 20, 60: 30, 90: 45, 120: 60 };
const ZHI_EARN = { 30: 30, 60: 50, 90: 70 };
const FM_EARN = { 60: 25, 90: 40 };
const BODY_FACIAL_EARN = { 120: 55 };
const RATE_0_TO_30 = 20 / 30;
const RATE_30_TO_60 = 25 / 30;
const RATE_AFTER_60 = 0.5;

function toDateKey(month, day) {
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function todayKey() {
  const d = new Date();
  return toDateKey(d.getMonth() + 1, d.getDate());
}

const state = {
  currentDate: SHEET_DATE,
  rangeFrom: SHEET_DATE,
  rangeTo: todayKey(),
  calendarOpen: true,
  calYear: null,
  calMonth: null,
  days: {},
};

function parseDayInput(text) {
  const raw = String(text ?? "").trim();
  const match = raw.match(/^(\d{1,2})[/\-. ]+(\d{1,2})(?:[/\-.](\d{2,4}))?$/);
  if (!match) return normalizeDateKey(raw);
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return toDateKey(month, day);
}

function normalizeDateKey(key) {
  const iso = String(key ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[2]}-${iso[3]}`;
  return parseDayInput(String(key).replace(/^(\d{2})-(\d{2})$/, "$1/$2")) || parseDayInput(key);
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function emptyRow() {
  return { price: "", earn: "", tips: "" };
}

function emptyPerson(name = "", rowCount = ROWS_PER_PERSON) {
  const count = Math.max(ROWS_PER_PERSON, Number(rowCount) || ROWS_PER_PERSON);
  return {
    id: uid(),
    name,
    rows: Array.from({ length: count }, emptyRow),
  };
}

function groupStartIndex(personIndex) {
  return Math.floor(personIndex / 3) * 3;
}

function padRows(person, count) {
  while (person.rows.length < count) person.rows.push(emptyRow());
}

function defaultNamesForDate(date) {
  const cal = calendarDateFromKey(date);
  const weekday = cal ? cal.getDay() : 1;
  const weekend = weekday === 0 || weekday === 5 || weekday === 6;
  return weekend ? DEFAULT_NAMES_WEEKEND : DEFAULT_NAMES_WEEKDAY;
}

function emptyDay(date = state.currentDate) {
  return { people: defaultNamesForDate(date).map((name) => emptyPerson(name)) };
}

function dayHasRecord(day) {
  return (day?.people ?? []).some((person) =>
    (person.rows ?? []).some(
      (row) =>
        String(row.price || "").trim() ||
        String(row.earn || "").trim() ||
        String(row.tips || "").trim()
    )
  );
}

function personFromSheet(name, services) {
  const person = emptyPerson(name);
  services.forEach((service, index) => {
    person.rows[index] = {
      price: String(service.price ?? ""),
      earn: String(service.earn ?? ""),
      tips: String(service.tips ?? ""),
    };
  });
  return person;
}

function sheetDayFromGoogle() {
  return {
    people: [
      personFromSheet("Jenny", [
        { price: "90", earn: "45", tips: "40" },
        { price: "60", earn: "30", tips: "14" },
        { price: "90", earn: "45", tips: "0" },
        { price: "60", earn: "30", tips: "15" },
        { price: "60", earn: "30", tips: "0" },
        { price: "60", earn: "30", tips: "15" },
      ]),
      personFromSheet("Vicky", [
        { price: "60", earn: "30", tips: "25" },
        { price: "90", earn: "45", tips: "0" },
        { price: "90", earn: "45", tips: "18" },
        { price: "60", earn: "30", tips: "10" },
        { price: "60", earn: "30", tips: "0" },
        { price: "60", earn: "30", tips: "15" },
      ]),
      personFromSheet("Vicky", [
        { price: "60", earn: "30", tips: "0" },
        { price: "60", earn: "30", tips: "15" },
        { price: "60", earn: "30", tips: "0" },
        { price: "90", earn: "45", tips: "0" },
        { price: "60", earn: "30", tips: "10" },
      ]),
      personFromSheet("May", [
        { price: "60", earn: "30", tips: "20" },
        { price: "60", earn: "30", tips: "14" },
        { price: "60", earn: "30", tips: "15" },
        { price: "90", earn: "45", tips: "20" },
        { price: "30指+30身", earn: "50", tips: "35" },
        { price: "60", earn: "30", tips: "20" },
      ]),
      personFromSheet("Lilian", [
        { price: "90", earn: "45", tips: "18" },
        { price: "60", earn: "30", tips: "15" },
        { price: "90", earn: "45", tips: "0" },
        { price: "90小套", earn: "47", tips: "15" },
        { price: "60", earn: "105", tips: "20" },
      ]),
      personFromSheet("Ruby", [
        { price: "60", earn: "30", tips: "12" },
        { price: "60", earn: "30", tips: "10" },
        { price: "80分鐘", earn: "40", tips: "25" },
        { price: "90", earn: "45", tips: "0" },
        { price: "60", earn: "60", tips: "17.5" },
      ]),
      personFromSheet("Casey", [
        { price: "90", earn: "45", tips: "0" },
        { price: "60指", earn: "50", tips: "30" },
        { price: "60", earn: "30", tips: "30" },
        { price: "90", earn: "45", tips: "30" },
        { price: "60", earn: "30", tips: "10" },
      ]),
      personFromSheet("Rose", [
        { price: "60", earn: "30", tips: "0" },
        { price: "90", earn: "45", tips: "15" },
        { price: "90", earn: "45", tips: "25" },
        { price: "60", earn: "30", tips: "15" },
        { price: "60", earn: "30", tips: "14" },
      ]),
      personFromSheet("Tina", [
        { price: "30", earn: "20", tips: "5" },
        { price: "60", earn: "30", tips: "15" },
        { price: "30", earn: "15", tips: "5" },
        { price: "60", earn: "30", tips: "0" },
        { price: "60", earn: "30", tips: "10" },
        { price: "60", earn: "30", tips: "0" },
        { price: "90头", earn: "50", tips: "30" },
      ]),
    ],
  };
}

function ensureDay(date) {
  if (!state.days[date]) state.days[date] = emptyDay(date);
  return state.days[date];
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.days) {
      state.days = parsed.days;
      state.currentDate = parsed.currentDate && parsed.days[parsed.currentDate]
        ? parsed.currentDate
        : Object.keys(parsed.days).sort().at(-1) || todayKey();
    }
    if (parsed.rangeFrom) state.rangeFrom = normalizeDateKey(parsed.rangeFrom) || parsed.rangeFrom;
    if (parsed.rangeTo) state.rangeTo = normalizeDateKey(parsed.rangeTo) || parsed.rangeTo;
  } catch {
    /* start fresh */
  }
}

let csvSaveTimer = null;

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  scheduleCsvSave(state.currentDate);
}

function scheduleCsvSave(date) {
  clearTimeout(csvSaveTimer);
  csvSaveTimer = setTimeout(() => saveCsvLocal(date), 400);
}

function redirectIfSignedOut(response) {
  if (response && response.status === 401) {
    window.location.href = "/login";
    return true;
  }
  return false;
}

async function saveCsvLocal(date) {
  if (!date || !state.days[date]) return false;
  try {
    const response = await fetch("/api/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, csv: dayToCsv(date), day: state.days[date] }),
    });
    if (redirectIfSignedOut(response)) return false;
    return response.ok;
  } catch {
    /* file:// or server not running — browser storage still keeps the data */
    return false;
  }
}

function setSaveStatus(text) {
  const status = document.getElementById("save-status");
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || "";
}

async function hardSave() {
  const problems = [];
  for (const date of Object.keys(state.days).sort()) {
    const labels = duplicateNameLabels(state.days[date]);
    if (labels.length) problems.push(`${formatDisplayDate(date)}: ${labels.join(", ")}`);
  }
  if (problems.length) {
    showDuplicateNameError(ensureDay(state.currentDate));
    setSaveStatus("Fix duplicate names");
    window.alert(`Duplicate names:\n${problems.join("\n")}`);
    return;
  }
  const button = document.getElementById("save-day");
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  clearTimeout(csvSaveTimer);
  csvSaveTimer = null;
  if (button) button.disabled = true;
  setSaveStatus("Saving…");
  const dates = Object.keys(state.days);
  let fileOk = true;
  for (const date of dates) {
    if (!(await saveCsvLocal(date))) fileOk = false;
  }
  if (button) button.disabled = false;
  setSaveStatus(fileOk ? "Saved to files" : "Saved in this browser only");
  window.setTimeout(() => setSaveStatus(""), 2000);
}

async function saveAllCsvLocal() {
  for (const date of Object.keys(state.days)) {
    await saveCsvLocal(date);
  }
}

async function deleteCsvLocal(date) {
  try {
    await fetch(`/api/save/${date}`, { method: "DELETE" });
  } catch {
    /* ignore */
  }
}

function earnFromDuration(minutes) {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) return null;
  if (Object.hasOwn(PACKAGE_EARN, minutes)) return PACKAGE_EARN[minutes];
  if (minutes < 30) return minutes * RATE_0_TO_30;
  if (minutes < 60) return minutes * RATE_30_TO_60;
  return PACKAGE_EARN[60] + Math.floor((minutes - 60) * RATE_AFTER_60);
}

function parsePart(part) {
  const text = part.trim();
  if (!text) return null;

  const hasXiaotao = text.includes("小套");
  const hasZhi = text.includes("指");
  const hasDataoM = /大套\s*M\b/i.test(text);
  const hasDataoF = /大套\s*F\b/i.test(text) && !/F\s*\+?\s*M/i.test(text);
  const hasDatao = text.includes("大套");
  const hasBian = /bian/i.test(text);
  const hasTou = text.includes("头");
  const hasJiao = text.includes("脚");
  const hasShou = text.includes("手");
  const hasCupping = /cupping/i.test(text);
  const hasFM = /F\s*\+?\s*M/i.test(text);
  const hasBodyFacial = /M\s*\+\s*F|F\s*\+\s*M/i.test(text);
  const numMatch = text.match(/(\d+(?:\.\d+)?)/);
  const num = numMatch ? Number(numMatch[1]) : null;

  let base = null;
  if (hasDataoM) {
    base = 60;
  } else if (hasDataoF) {
    base = 20;
  } else if (hasDatao) {
    base = 80;
  } else if (hasZhi) {
    if (num != null && Object.hasOwn(ZHI_EARN, num)) base = ZHI_EARN[num];
    else return null;
  } else if (hasBodyFacial && num != null && Object.hasOwn(BODY_FACIAL_EARN, num)) {
    base = BODY_FACIAL_EARN[num];
  } else if (hasFM || hasBodyFacial) {
    if (num != null && Object.hasOwn(FM_EARN, num)) base = FM_EARN[num];
    else return null;
  } else if (num != null) {
    base = earnFromDuration(num);
    if (base == null) return null;
  } else if (hasXiaotao || hasBian || hasTou || hasCupping || hasJiao || hasShou) {
    base = 0;
  } else {
    return null;
  }

  let bonus = 0;
  if (hasXiaotao) bonus += 2;
  if (hasJiao) bonus += 2;
  if (hasShou) bonus += 2;
  if (hasBian) bonus += 5;
  if (hasTou && num !== 30) bonus += 5;
  if (hasCupping) bonus += 10;
  return base + bonus;
}

function splitPriceParts(raw) {
  const token = "\0FM\0";
  return raw
    .replace(/F\s*\+\s*M/gi, token)
    .replace(/M\s*\+\s*F/gi, token)
    .split("+")
    .map((part) => part.replaceAll(token, "M+F").trim())
    .filter(Boolean);
}

function actualEarnFromPrice(priceText) {
  const raw = String(priceText ?? "").trim();
  if (!raw) return null;
  const parts = splitPriceParts(raw);
  if (!parts.length) return null;
  let sum = 0;
  for (const part of parts) {
    const value = parsePart(part);
    if (value == null) return null;
    sum += value;
  }
  return sum;
}

function toNumber(value) {
  const n = Number(String(value).trim());
  return Number.isFinite(n) ? n : 0;
}

function formatNumber(n) {
  if (!Number.isFinite(n)) return "";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

function formatMoney(n) {
  if (!Number.isFinite(n)) n = 0;
  const rounded = Math.round(n * 100) / 100;
  return `$${rounded.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function personTotal(person) {
  return person.rows.reduce((sum, row) => sum + toNumber(row.earn) + toNumber(row.tips), 0);
}

function personEarnSum(person) {
  return person.rows.reduce((sum, row) => sum + toNumber(row.earn), 0);
}

function personTipsSum(person) {
  return person.rows.reduce((sum, row) => sum + toNumber(row.tips), 0);
}

function datesInRange(fromKey, toKey) {
  const from = calendarDateFromKey(fromKey);
  const to = calendarDateFromKey(toKey);
  if (!from || !to) return [];
  const start = from <= to ? from : to;
  const end = from <= to ? to : from;
  return Object.keys(state.days)
    .filter((key) => {
      const date = calendarDateFromKey(key);
      return date && date >= start && date <= end;
    })
    .sort((a, b) => calendarDateFromKey(a) - calendarDateFromKey(b));
}

function daysInclusive(fromKey, toKey) {
  const from = calendarDateFromKey(fromKey);
  const to = calendarDateFromKey(toKey);
  if (!from || !to) return 0;
  const start = from <= to ? from : to;
  const end = from <= to ? to : from;
  const ms =
    Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) -
    Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  return Math.round(ms / 86400000) + 1;
}

function displayName(name) {
  const raw = String(name || "").trim();
  if (!raw) return "";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function nameKey(name) {
  return String(name || "").trim().toLowerCase();
}

function duplicateNameKeys(day) {
  const counts = new Map();
  for (const person of day?.people ?? []) {
    const key = nameKey(person.name);
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([key]) => key));
}

function duplicateNameLabels(day) {
  const keys = duplicateNameKeys(day);
  const seen = new Set();
  const labels = [];
  for (const person of day?.people ?? []) {
    const key = nameKey(person.name);
    if (!keys.has(key) || seen.has(key)) continue;
    seen.add(key);
    labels.push(displayName(person.name));
  }
  return labels;
}

function showDuplicateNameError(day) {
  const box = document.getElementById("name-error");
  const keys = duplicateNameKeys(day);
  const labels = duplicateNameLabels(day);
  document.querySelectorAll(".person-name").forEach((input) => {
    input.classList.toggle("duplicate", keys.has(nameKey(input.value)));
  });
  if (!box) return labels.length > 0;
  if (!labels.length) {
    box.hidden = true;
    box.textContent = "";
    return false;
  }
  box.hidden = false;
  box.textContent = `Error: duplicate name ${labels.join(", ")}. Each person on this day must have a unique name.`;
  return true;
}

function peopleGroupedByName(day) {
  const groups = new Map();
  for (const person of day?.people ?? []) {
    const name = String(person.name || "").trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(person);
  }
  return groups;
}

function rangeTotals() {
  const dates = datesInRange(state.rangeFrom, state.rangeTo);
  const maxCount = new Map();
  const labels = new Map();
  for (const date of dates) {
    const groups = peopleGroupedByName(state.days[date]);
    for (const [key, list] of groups) {
      maxCount.set(key, Math.max(maxCount.get(key) || 0, list.length));
      if (!labels.has(key)) labels.set(key, displayName(list[0].name));
    }
  }
  const rows = [];
  for (const [key, count] of maxCount) {
    const baseName = labels.get(key);
    for (let index = 0; index < count; index += 1) {
      const daily = dates.map((date) => {
        const person = (peopleGroupedByName(state.days[date]).get(key) || [])[index];
        if (!person) return { total: 0, earn: 0, tips: 0 };
        return {
          total: personTotal(person),
          earn: personEarnSum(person),
          tips: personTipsSum(person),
        };
      });
      rows.push({
        name: count > 1 && index > 0 ? `${baseName} (${index + 1})` : baseName,
        sortKey: key,
        index,
        daily,
        earn: daily.reduce((sum, item) => sum + item.earn, 0),
        tips: daily.reduce((sum, item) => sum + item.tips, 0),
        total: daily.reduce((sum, item) => sum + item.total, 0),
      });
    }
  }
  rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey) || a.index - b.index);
  return { dates, rows };
}

function formatDisplayDate(key) {
  const normalized = normalizeDateKey(key) || key;
  const parts = String(normalized).split("-");
  const month = Number(parts.length === 3 ? parts[1] : parts[0]);
  const day = Number(parts.length === 3 ? parts[2] : parts[1]);
  return `${month}/${day}`;
}

function calendarDateFromKey(key) {
  const normalized = normalizeDateKey(key) || key;
  const parts = String(normalized).split("-").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  let year;
  let month;
  let day;
  if (parts.length === 3) {
    [year, month, day] = parts;
  } else {
    [month, day] = parts;
    const now = new Date();
    year = now.getFullYear();
    const candidate = new Date(year, month - 1, day);
    if (candidate.getTime() - now.getTime() > 1000 * 60 * 60 * 24 * 150) year -= 1;
  }
  const date = new Date(year, month - 1, day);
  if (date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

function weekdayLabel(key) {
  const date = calendarDateFromKey(key);
  if (!date) return "";
  return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][date.getDay()];
}

function formatSheetDate(key) {
  const weekday = weekdayLabel(key);
  const display = formatDisplayDate(key);
  return weekday ? `${display} ${weekday}` : display;
}

function migrateState() {
  const next = {};
  for (const [key, day] of Object.entries(state.days)) {
    const nextKey = normalizeDateKey(key) || key;
    if (!next[nextKey]) next[nextKey] = day;
  }
  state.days = next;
  state.currentDate = normalizeDateKey(state.currentDate) || state.currentDate;
  for (const day of Object.values(state.days)) {
    for (const person of day.people ?? []) {
      for (const row of person.rows ?? []) {
        const price = String(row.price).replaceAll(" ", "");
        if (price === "30指+30身" && String(row.earn) === "75") row.earn = "50";
        if (price === "30头" && String(row.earn) === "25") row.earn = "20";
        const nextCalc = actualEarnFromPrice(row.price);
        const minutes = Number(String(row.price).match(/(\d+(?:\.\d+)?)/)?.[1]);
        if (nextCalc != null && minutes > 60 && minutes < 90) {
          const extra = minutes - 60;
          const bonus = nextCalc - (PACKAGE_EARN[60] + Math.floor(extra * RATE_AFTER_60));
          const oldDollarPerMin = PACKAGE_EARN[60] + extra + bonus;
          if (
            String(row.earn) === formatNumber(minutes) ||
            String(row.earn) === formatNumber(minutes + bonus) ||
            String(row.earn) === formatNumber(oldDollarPerMin)
          ) {
            row.earn = formatNumber(nextCalc);
          }
        }
      }
    }
  }
}

function csvCell(value) {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

function dayToCsv(date) {
  const day = ensureDay(date);
  const people = day.people;
  const lines = [];
  lines.push(["", formatSheetDate(date)].map(csvCell).join(","));

  for (let group = 0; group < people.length; group += 3) {
    const block = people.slice(group, group + 3);
    while (block.length < 3) block.push(null);

    const nameRow = [];
    for (let i = 0; i < 3; i += 1) {
      nameRow.push("", "", block[i] ? block[i].name : "", "", "");
    }
    nameRow.pop();
    lines.push(nameRow.map(csvCell).join(","));

    const headerRow = [];
    for (let i = 0; i < 3; i += 1) {
      headerRow.push("#", "price", "actual earn", "tips", "");
    }
    headerRow.pop();
    lines.push(headerRow.map(csvCell).join(","));

    const rowCount = Math.max(
      ROWS_PER_PERSON,
      ...block.map((person) => (person && person.rows ? person.rows.length : 0))
    );
    for (let r = 0; r < rowCount; r += 1) {
      const row = [];
      for (let i = 0; i < 3; i += 1) {
        const person = block[i];
        const service = person && person.rows[r] ? person.rows[r] : emptyRow();
        row.push(r + 1, service.price, service.earn, service.tips, "");
      }
      row.pop();
      lines.push(row.map(csvCell).join(","));
    }

    lines.push(["", "", "", "", "", "", "", "", "", "", "", "", ""].join(","));

    const totalRow = [];
    for (let i = 0; i < 3; i += 1) {
      const person = block[i];
      totalRow.push("", "總共", person ? formatNumber(personTotal(person)) : "", "", "");
    }
    totalRow.pop();
    lines.push(totalRow.map(csvCell).join(","));
    lines.push("");
    lines.push("");
  }

  return `\uFEFF${lines.join("\n")}`;
}

function parseCsvLine(line) {
  const cells = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

function dayFromCsv(csv) {
  const lines = String(csv ?? "").replace(/^\uFEFF/, "").replaceAll("\r", "").split("\n");
  const people = [];
  let index = 1;
  while (index < lines.length) {
    const cells = parseCsvLine(lines[index] || "");
    const isNameRow = !cells[0] && cells[1] !== "總共" && (cells[2] || cells[7] || cells[12]);
    if (!isNameRow) {
      index += 1;
      continue;
    }
    const names = [cells[2], cells[7], cells[12]].map((name) => String(name ?? "").trim());
    index += 2;
    const block = names.map((name) => {
      const person = emptyPerson(name);
      person.rows = [];
      return person;
    });
    while (index < lines.length) {
      const rowCells = parseCsvLine(lines[index] || "");
      if (!/^\d+$/.test(String(rowCells[0] ?? "").trim())) break;
      for (let personIndex = 0; personIndex < 3; personIndex += 1) {
        const base = personIndex * 5;
        block[personIndex].rows.push({
          price: String(rowCells[base + 1] ?? "").trim(),
          earn: String(rowCells[base + 2] ?? "").trim(),
          tips: String(rowCells[base + 3] ?? "").trim(),
        });
      }
      index += 1;
    }
    for (const person of block) {
      while (person.rows.length < ROWS_PER_PERSON) person.rows.push(emptyRow());
    }
    for (const person of block) {
      const hasName = Boolean(person.name);
      const hasData = person.rows.some((row) => row.price || row.earn || row.tips);
      if (hasName || hasData) people.push(person);
    }
  }
  return { people };
}

function hydrateDay(day) {
  const people = (day && day.people) || [];
  return {
    people: people.map((person) => {
      const next = emptyPerson(person.name || "");
      const rows = Array.isArray(person.rows) ? person.rows : [];
      const count = Math.max(ROWS_PER_PERSON, rows.length);
      next.rows = Array.from({ length: count }, (_, index) => ({
        price: String(rows[index]?.price ?? ""),
        earn: String(rows[index]?.earn ?? ""),
        tips: String(rows[index]?.tips ?? ""),
      }));
      return next;
    }),
  };
}

function applySavedDays(days) {
  if (!days || typeof days !== "object") return;
  for (const [date, day] of Object.entries(days)) {
    if (!day) continue;
    const parsed = Array.isArray(day.people) ? day : day.day;
    if (parsed && Array.isArray(parsed.people)) state.days[date] = hydrateDay(parsed);
  }
}

function loadSavedRecords() {
  if (window.SAVED_RECORDS) applySavedDays(window.SAVED_RECORDS);
}

async function loadRecordsFromServer() {
  const urls = ["/records/manifest.json", "/api/records"];
  for (const url of urls) {
    try {
      const response = await fetch(`${url}?t=${Date.now()}`);
      if (redirectIfSignedOut(response)) return;
      if (!response.ok) continue;
      const payload = await response.json();
      const days = payload.days || payload;
      applySavedDays(days);
      if (Object.keys(state.days).length) return;
    } catch {
      /* try next source */
    }
  }
  for (const date of ["07-31", "08-01"]) {
    try {
      const response = await fetch(`/records/${date}.csv?t=${Date.now()}`);
      if (!response.ok) continue;
      state.days[date] = hydrateDay(dayFromCsv(await response.text()));
    } catch {
      /* ignore */
    }
  }
}

function downloadCsv(filename, csv) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function syncCalendarToDate(key) {
  const date = calendarDateFromKey(key);
  if (!date) return;
  state.calYear = date.getFullYear();
  state.calMonth = date.getMonth() + 1;
}

function ensureCalendarMonth() {
  if (state.calYear && state.calMonth) return;
  syncCalendarToDate(state.currentDate);
  if (state.calYear && state.calMonth) return;
  const now = new Date();
  state.calYear = now.getFullYear();
  state.calMonth = now.getMonth() + 1;
}

function shiftCalendarMonth(delta) {
  ensureCalendarMonth();
  let month = state.calMonth + delta;
  let year = state.calYear;
  while (month < 1) {
    month += 12;
    year -= 1;
  }
  while (month > 12) {
    month -= 12;
    year += 1;
  }
  state.calYear = year;
  state.calMonth = month;
  renderCalendar();
}

function renderCalendar() {
  const root = document.getElementById("calendar");
  const toggle = document.getElementById("calendar-toggle");
  if (!root || !toggle) return;
  ensureCalendarMonth();
  toggle.textContent = state.calendarOpen ? "Hide calendar" : "Calendar";
  root.hidden = !state.calendarOpen;
  if (!state.calendarOpen) {
    root.innerHTML = "";
    return;
  }

  const year = state.calYear;
  const month = state.calMonth;
  const startWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const now = new Date();
  const todayKeyValue =
    year === now.getFullYear() && month === now.getMonth() + 1 ? todayKey() : "";

  root.innerHTML = "";
  const head = document.createElement("div");
  head.className = "cal-head";
  head.innerHTML = `
    <button type="button" class="btn small cal-nav" id="cal-prev" aria-label="Previous month">‹</button>
    <div class="cal-title">${year}年${month}月</div>
    <button type="button" class="btn small cal-nav" id="cal-next" aria-label="Next month">›</button>
  `;
  root.appendChild(head);
  head.querySelector("#cal-prev").addEventListener("click", () => shiftCalendarMonth(-1));
  head.querySelector("#cal-next").addEventListener("click", () => shiftCalendarMonth(1));

  const weekdays = document.createElement("div");
  weekdays.className = "cal-weekdays";
  for (const label of ["日", "一", "二", "三", "四", "五", "六"]) {
    const span = document.createElement("span");
    span.textContent = label;
    weekdays.appendChild(span);
  }
  root.appendChild(weekdays);

  const days = document.createElement("div");
  days.className = "cal-days";
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;
  for (let i = 0; i < totalCells; i += 1) {
    const dayNum = i - startWeekday + 1;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-day";
    if (dayNum < 1 || dayNum > daysInMonth) {
      btn.classList.add("empty");
      btn.disabled = true;
    } else {
      const key = toDateKey(month, dayNum);
      btn.textContent = String(dayNum);
      if (dayHasRecord(state.days[key])) btn.classList.add("has-sheet");
      if (key === state.currentDate) btn.classList.add("selected");
      if (key === todayKeyValue) btn.classList.add("today");
      btn.addEventListener("click", () => {
        state.currentDate = key;
        ensureDay(key);
        save();
        render();
      });
    }
    days.appendChild(btn);
  }
  root.appendChild(days);
}

function createPersonCard(person, personIndex, duplicateKeys) {
  const card = document.createElement("article");
  card.className = "person";
  const nameClass = duplicateKeys.has(nameKey(person.name)) ? "person-name duplicate" : "person-name";
  card.innerHTML = `
    <div class="person-head">
      <input class="${nameClass}" data-person="${personIndex}" placeholder="Name" value="${escapeAttr(person.name)}" />
      <button type="button" class="btn small" data-add-row="${personIndex}">+ row</button>
      <button type="button" class="btn small danger" data-remove="${personIndex}">Delete</button>
    </div>
    <table class="sheet">
      <colgroup>
        <col class="num" />
        <col />
        <col />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th>#</th>
          <th>price</th>
          <th>actual earn</th>
          <th>tips</th>
        </tr>
      </thead>
      <tbody></tbody>
      <tfoot>
        <tr class="total-row">
          <th></th>
          <th>總共</th>
          <th class="total-value">${formatNumber(personTotal(person))}</th>
          <th></th>
        </tr>
      </tfoot>
    </table>
  `;
  const tbody = card.querySelector("tbody");
  person.rows.forEach((row, rowIndex) => {
    const calc = actualEarnFromPrice(row.price);
    const tr = document.createElement("tr");
    const earnClass = earnInputClass(row, calc);
    tr.innerHTML = `
      <td><input class="readonly-num" value="${rowIndex + 1}" readonly tabindex="-1" /></td>
      <td><input data-field="price" data-person="${personIndex}" data-row="${rowIndex}" value="${escapeAttr(row.price)}" /></td>
      <td><input class="${earnClass}" data-field="earn" data-person="${personIndex}" data-row="${rowIndex}" value="${escapeAttr(row.earn)}" placeholder="${calc == null && row.price.trim() ? "type" : ""}" /></td>
      <td><input data-field="tips" data-person="${personIndex}" data-row="${rowIndex}" value="${escapeAttr(row.tips)}" /></td>
    `;
    tbody.appendChild(tr);
  });
  return card;
}

function createAddPersonTile() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "add-person-tile";
  button.innerHTML = `<span class="enter-icon">↵</span><span>Add</span>`;
  button.addEventListener("click", () => addPersonBlock());
  return button;
}

function renderPeople() {
  const day = ensureDay(state.currentDate);
  const grid = document.getElementById("people-grid");
  const emptyHint = document.getElementById("empty-hint");
  const weekday = weekdayLabel(state.currentDate);
  document.getElementById("sheet-date").innerHTML = weekday
    ? `${escapeAttr(formatDisplayDate(state.currentDate))} <span class="weekday">${escapeAttr(weekday)}</span>`
    : escapeAttr(formatDisplayDate(state.currentDate));
  grid.innerHTML = "";
  emptyHint.hidden = true;

  const duplicateKeys = duplicateNameKeys(day);
  day.people.forEach((person, personIndex) => {
    grid.appendChild(createPersonCard(person, personIndex, duplicateKeys));
  });
  const addTile = createAddPersonTile();
  const lastRowCount = day.people.length % 3;
  addTile.classList.add(lastRowCount === 0 && day.people.length > 0 ? "below" : "beside");
  grid.appendChild(addTile);
  showDuplicateNameError(day);
}

function earnInputClass(row, calc) {
  if (calc != null && String(row.earn) === String(calc)) return "auto";
  if (row.price.trim() && calc == null && String(row.earn).trim() === "") return "manual-needed";
  return "";
}

function escapeAttr(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
}

function applyPrice(personIndex, rowIndex, nextPrice) {
  const person = ensureDay(state.currentDate).people[personIndex];
  const row = person.rows[rowIndex];
  const previousPrice = row.price;
  const previousCalc = actualEarnFromPrice(previousPrice);
  row.price = nextPrice;
  const nextCalc = actualEarnFromPrice(nextPrice);
  if (nextCalc != null) {
    row.earn = formatNumber(nextCalc);
  } else if (previousCalc != null && String(row.earn) === String(previousCalc)) {
    row.earn = "";
  }
}

function onGridInput(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const day = ensureDay(state.currentDate);
  if (input.classList.contains("person-name")) {
    const index = Number(input.dataset.person);
    day.people[index].name = input.value;
    save();
    showDuplicateNameError(day);
    renderRangeTotals();
    return;
  }
  const field = input.dataset.field;
  if (!field) return;
  const personIndex = Number(input.dataset.person);
  const rowIndex = Number(input.dataset.row);
  if (field === "price") {
    applyPrice(personIndex, rowIndex, input.value);
    const row = day.people[personIndex].rows[rowIndex];
    const earnInput = input.closest("tr").querySelector('[data-field="earn"]');
    const calc = actualEarnFromPrice(row.price);
    earnInput.value = row.earn;
    earnInput.className = earnInputClass(row, calc);
    earnInput.placeholder = calc == null && row.price.trim() ? "type" : "";
  } else {
    day.people[personIndex].rows[rowIndex][field] = input.value;
  }
  input.closest("article").querySelector(".total-value").textContent =
    formatNumber(personTotal(day.people[personIndex]));
  save();
  renderRangeTotals();
}

function focusSheetInput(selector) {
  const el = document.querySelector(selector);
  if (!(el instanceof HTMLInputElement)) return false;
  el.focus();
  el.select();
  return true;
}

function addRowToGroup(personIndex, focusField = "price") {
  const day = ensureDay(state.currentDate);
  const start = groupStartIndex(personIndex);
  const end = Math.min(start + 3, day.people.length);
  const nextCount = Math.max(...day.people.slice(start, end).map((person) => person.rows.length)) + 1;
  for (let i = start; i < end; i += 1) {
    padRows(day.people[i], nextCount);
  }
  save();
  render();
  const lastRow = nextCount - 1;
  focusSheetInput(`[data-field="${focusField}"][data-person="${personIndex}"][data-row="${lastRow}"]`);
}

function onGridClick(event) {
  const addRow = event.target.closest("[data-add-row]");
  if (addRow) {
    addRowToGroup(Number(addRow.dataset.addRow));
    return;
  }
  const button = event.target.closest("[data-remove]");
  if (!button) return;
  const index = Number(button.dataset.remove);
  const day = ensureDay(state.currentDate);
  day.people.splice(index, 1);
  save();
  render();
}

function onGridKeydown(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;

  if ((event.key === "ArrowUp" || event.key === "ArrowDown") && input.dataset.field) {
    event.preventDefault();
    const field = input.dataset.field;
    const personIndex = Number(input.dataset.person);
    const rowIndex = Number(input.dataset.row);
    if (event.key === "ArrowUp") {
      if (rowIndex > 0) {
        focusSheetInput(`[data-field="${field}"][data-person="${personIndex}"][data-row="${rowIndex - 1}"]`);
      } else {
        focusSheetInput(`.person-name[data-person="${personIndex}"]`);
      }
      return;
    }
    if (!focusSheetInput(`[data-field="${field}"][data-person="${personIndex}"][data-row="${rowIndex + 1}"]`)) {
      return;
    }
    return;
  }

  if (event.key === "ArrowDown" && input.classList.contains("person-name")) {
    event.preventDefault();
    focusSheetInput(`[data-field="price"][data-person="${input.dataset.person}"][data-row="0"]`);
    return;
  }

  if (event.key === "ArrowUp" && input.classList.contains("person-name")) {
    event.preventDefault();
    const prev = Number(input.dataset.person) - 1;
    if (prev < 0) return;
    const prevPerson = ensureDay(state.currentDate).people[prev];
    const lastRow = (prevPerson?.rows.length || 1) - 1;
    focusSheetInput(`[data-field="price"][data-person="${prev}"][data-row="${lastRow}"]`);
    return;
  }

  if (event.key === "Tab" && input.classList.contains("person-name")) {
    const names = [...document.querySelectorAll(".person-name")];
    const index = names.indexOf(input);
    if (index < 0) return;
    const next = event.shiftKey ? names[index - 1] : names[index + 1];
    if (!next) return;
    event.preventDefault();
    next.focus();
    next.select();
    return;
  }

  if (event.key === "Tab" && !event.shiftKey && input.dataset.field === "price") {
    event.preventDefault();
    const firstTip = document.querySelector(
      `[data-field="tips"][data-person="${input.dataset.person}"][data-row="0"]`
    );
    if (firstTip) {
      firstTip.focus();
      firstTip.select();
    }
    return;
  }

  if (event.key === "Tab" && !event.shiftKey && input.dataset.field === "tips") {
    const nextPerson = Number(input.dataset.person) + 1;
    const nextPrice = document.querySelector(
      `[data-field="price"][data-person="${nextPerson}"][data-row="0"]`
    );
    if (!nextPrice) return;
    event.preventDefault();
    nextPrice.focus();
    nextPrice.select();
    return;
  }
  if (event.key === "Enter" && (input.dataset.field === "price" || input.dataset.field === "tips")) {
    event.preventDefault();
    const personIndex = input.dataset.person;
    const field = input.dataset.field;
    const nextRow = Number(input.dataset.row) + 1;
    const next = document.querySelector(
      `[data-field="${field}"][data-person="${personIndex}"][data-row="${nextRow}"]`
    );
    if (next) {
      next.focus();
      next.select();
    } else {
      addRowToGroup(Number(personIndex), field);
    }
  }
}

function addPersonBlock() {
  const day = ensureDay(state.currentDate);
  const groupStart = groupStartIndex(day.people.length);
  const neighbor = day.people[groupStart];
  const rowCount = neighbor ? neighbor.rows.length : ROWS_PER_PERSON;
  day.people.push(emptyPerson("", rowCount));
  save();
  render();
  const names = document.querySelectorAll(".person-name");
  const last = names[names.length - 1];
  if (last) {
    last.focus();
    last.select();
  }
}

function isServiceInput(target) {
  return target instanceof HTMLInputElement && ["price", "earn", "tips"].includes(target.dataset.field);
}

function isPlusShortcut(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.code === "NumpadAdd") return true;
  if (event.key === "+") return true;
  return event.shiftKey && event.code === "Equal";
}

function applyRangeFromInputs() {
  const fromInput = document.getElementById("range-from");
  const toInput = document.getElementById("range-to");
  const from = parseDayInput(fromInput.value);
  const to = parseDayInput(toInput.value);
  fromInput.classList.toggle("invalid", !from);
  toInput.classList.toggle("invalid", !to);
  if (!from || !to) return;
  state.rangeFrom = from;
  state.rangeTo = to;
  save();
  renderRangeTotals();
}

function renderRangeTotals() {
  const fromInput = document.getElementById("range-from");
  const toInput = document.getElementById("range-to");
  const body = document.getElementById("range-totals-body");
  if (!fromInput || !toInput || !body) return;
  if (document.activeElement !== fromInput) {
    fromInput.value = formatDisplayDate(state.rangeFrom);
    fromInput.classList.remove("invalid");
  }
  if (document.activeElement !== toInput) {
    toInput.value = formatDisplayDate(state.rangeTo);
    toInput.classList.remove("invalid");
  }
  const { dates, rows } = rangeTotals();
  const count = document.getElementById("range-day-count");
  if (count) {
    const days = daysInclusive(state.rangeFrom, state.rangeTo);
    count.textContent = `${days} day${days === 1 ? "" : "s"}`;
  }
  body.innerHTML = "";
  if (!rows.length) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td colspan="4" class="empty-range">No masseuse totals in this date range.</td>`;
    body.appendChild(tr);
  } else {
    for (const row of rows) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${escapeAttr(row.name)}</td>
        <td>${formatMoney(row.earn)}</td>
        <td>${formatMoney(row.tips)}</td>
        <td class="range-total">${formatMoney(row.total)}</td>
      `;
      body.appendChild(tr);
    }
  }
  document.getElementById("range-sum-earn").textContent = formatMoney(
    rows.reduce((sum, row) => sum + row.earn, 0)
  );
  document.getElementById("range-sum-tips").textContent = formatMoney(
    rows.reduce((sum, row) => sum + row.tips, 0)
  );
  document.getElementById("range-sum-total").textContent = formatMoney(
    rows.reduce((sum, row) => sum + row.total, 0)
  );
  renderDailyEarnings(dates, rows);
}

function renderDailyEarnings(dates, rows) {
  const head = document.getElementById("daily-head");
  const body = document.getElementById("daily-body");
  if (!head || !body) return;
  head.innerHTML = "";
  body.innerHTML = "";
  const header = document.createElement("tr");
  header.innerHTML = `<th>Masseuse</th>${dates
    .map((date) => `<th>${escapeAttr(formatDisplayDate(date))}</th>`)
    .join("")}`;
  head.appendChild(header);
  if (!dates.length || !rows.length) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td colspan="${Math.max(dates.length + 1, 2)}" class="empty-range">No daily earnings in this date range.</td>`;
    body.appendChild(tr);
    return;
  }
  for (const row of rows) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${escapeAttr(row.name)}</td>${row.daily
      .map((item) => `<td>${formatMoney(item.total)}</td>`)
      .join("")}`;
    body.appendChild(tr);
  }
}

function render() {
  ensureDay(state.currentDate);
  renderCalendar();
  renderPeople();
  renderRangeTotals();
}

function bind() {
  const grid = document.getElementById("people-grid");
  grid.addEventListener("input", onGridInput);
  grid.addEventListener("click", onGridClick);
  grid.addEventListener("keydown", onGridKeydown);

  document.getElementById("save-day").addEventListener("click", () => {
    hardSave();
  });
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      hardSave();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!isPlusShortcut(event)) return;
    if (isServiceInput(event.target)) return;
    event.preventDefault();
    addPersonBlock();
  });

  document.getElementById("calendar-toggle").addEventListener("click", () => {
    state.calendarOpen = !state.calendarOpen;
    renderCalendar();
  });

  document.getElementById("delete-day").addEventListener("click", () => {
    const date = state.currentDate;
    if (!confirm(`Delete ${formatSheetDate(date)}?`)) return;
    delete state.days[date];
    deleteCsvLocal(date);
    const dates = Object.keys(state.days).sort();
    state.currentDate = dates.at(-1) || todayKey();
    ensureDay(state.currentDate);
    syncCalendarToDate(state.currentDate);
    save();
    render();
  });

  document.getElementById("range-apply").addEventListener("click", applyRangeFromInputs);
  for (const id of ["range-from", "range-to"]) {
    const input = document.getElementById(id);
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      applyRangeFromInputs();
    });
    input.addEventListener("input", () => input.classList.remove("invalid"));
  }

  document.getElementById("export-day").addEventListener("click", () => {
    downloadCsv(`masseuse-${state.currentDate}.csv`, dayToCsv(state.currentDate));
  });

  document.getElementById("export-all").addEventListener("click", () => {
    const dates = Object.keys(state.days).sort();
    dates.forEach((date, index) => {
      window.setTimeout(() => {
        downloadCsv(`masseuse-${date}.csv`, dayToCsv(date));
      }, index * 250);
    });
  });

  bindInstall();
  registerServiceWorker();
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

function setInstallVisible(show) {
  const button = document.getElementById("install-app");
  if (!button) return;
  button.hidden = !show || isStandalone();
}

function bindInstall() {
  const button = document.getElementById("install-app");
  if (!button) return;
  let deferredPrompt = null;
  setInstallVisible(false);

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    setInstallVisible(true);
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    setInstallVisible(false);
  });

  button.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    setInstallVisible(false);
  });
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

load();
migrateState();
loadSavedRecords();
migrateState();
bind();
render();
start();

async function start() {
  await loadRecordsFromServer();
  loadSavedRecords();
  migrateState();
  if (!state.days[state.currentDate]) {
    state.currentDate = Object.keys(state.days).sort().at(-1) || todayKey();
  }
  if (!state.days[state.currentDate]) {
    state.days[state.currentDate] = emptyDay(state.currentDate);
  }
  if (!state.rangeFrom) state.rangeFrom = SHEET_DATE;
  if (!state.rangeTo) state.rangeTo = todayKey();
  state.calendarOpen = true;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  render();
}
