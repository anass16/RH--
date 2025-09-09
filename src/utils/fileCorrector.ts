import { CorrectionReport } from '../types';

// --- Configuration for Header Mapping ---

const ATTENDANCE_HEADERS: { [key: string]: string[] } = {
  'Matricule.': ['matricule', 'matricule.', 'id', 'employee id'],
  'Nom.': ['nom', 'nom.', 'name', 'employee name', 'personnel'],
  'Temps.': ['temps', 'temps.', 'time', 'datetime', 'date'],
  'E/S.': ['e/s', 'e/s.', 'in/out', 'punch type', 'type'],
  'E/S calculée.': ['e/s calculée', 'e/s calculée.'],
  'Note.': ['note', 'note.', 'notes', 'remark', 'remarque'],
  'Opération.': ['opération', 'opération.', 'operation'],
};

const PAYROLL_HEADERS: { [key: string]: string[] } = {
  'Department': ['department', 'département', 'dept', 'service'],
  'Name': ['name', 'nom', 'employee name', 'personnel'],
  'Summary': ['summary', 'résumé', 'sommaire'],
  'Status': ['status', 'statut'],
};

const PERIOD_KEYS = {
    start: ['date de début', 'date début', 'start date'],
    end: ['date de fin', 'end date']
};

// --- Helper Functions ---

function excelSerialDateToJSDate(serial: number): Date | null {
    if (typeof serial !== 'number' || serial < 1) return null;
    const utc_days = Math.floor(serial - 25569);
    const date_utc = new Date(utc_days * 86400 * 1000);
    const timezoneOffset = date_utc.getTimezoneOffset() * 60000;
    return new Date(date_utc.getTime() + timezoneOffset);
}

function formatDate(date: Date | string | undefined): string | undefined {
    if (!date) return undefined;
    if (typeof date === 'string') return date;
    return date.toLocaleDateString('en-CA'); // YYYY-MM-DD format
}

function findHeaderMapping(header: string, availableHeaders: { [key: string]: string[] }): { mapped: string; confidence: number } | null {
  const lowerHeader = header.toLowerCase().trim();
  if (!lowerHeader) return null;

  for (const standardHeader in availableHeaders) {
    const synonyms = availableHeaders[standardHeader];
    if (synonyms.includes(lowerHeader)) {
      return { mapped: standardHeader, confidence: 1.0 };
    }
  }
  // Add fuzzy matching later if needed
  return null;
}

function isDataLike(row: any[]): boolean {
  let dataCellCount = 0;
  const nonEmptyCells = row.filter(c => String(c || '').trim() !== '');

  if (nonEmptyCells.length < 2) return false;

  nonEmptyCells.forEach(cell => {
    const sCell = String(cell || '').trim();
    const nCell = Number(cell);

    if (!isNaN(nCell) && nCell > 10000 && nCell < 60000) { // Likely Excel serial date
      dataCellCount++;
    } else if (!isNaN(Date.parse(sCell)) && (sCell.includes('/') || sCell.includes('-'))) { // Date string
      dataCellCount++;
    } else if (sCell.includes(' ') && sCell.split(' ').every(w => w[0] === w[0]?.toUpperCase())) { // Name-like
      dataCellCount++;
    }
  });

  return dataCellCount / nonEmptyCells.length > 0.3;
}

// --- Core Logic Functions ---

function findHeaderRowIndex(data: any[][]): number {
  let bestIndex = -1;
  let maxScore = 0;

  for (let i = 0; i < Math.min(data.length, 10); i++) {
    const row = data[i];
    let score = 0;
    const allKeywords = [...Object.values(ATTENDANCE_HEADERS).flat(), ...Object.values(PAYROLL_HEADERS).flat()];
    
    row.forEach(cell => {
      const sCell = String(cell || '').toLowerCase().trim();
      if (allKeywords.includes(sCell)) {
        score++;
      }
    });

    if (score > maxScore && score > 1) {
      maxScore = score;
      bestIndex = i;
    }
  }

  // If the first row looks like data, ignore any found header.
  if (data.length > 0 && isDataLike(data[0])) {
    return -1;
  }
  
  return bestIndex;
}

function detectPeriod(data: any[][], headerRowIndex: number): { start?: string; end?: string } {
    const period = { start: undefined, end: undefined };
    const scanLimit = headerRowIndex !== -1 ? headerRowIndex : Math.min(data.length, 5);

    for (let i = 0; i < scanLimit; i++) {
        const row = data[i];
        for (let j = 0; j < row.length; j++) {
            const cell = String(row[j] || '').toLowerCase().trim();
            const nextCell = row[j + 1];

            if (PERIOD_KEYS.start.includes(cell) && nextCell) {
                const dateVal = Number(nextCell);
                period.start = !isNaN(dateVal) && dateVal > 10000
                    ? formatDate(excelSerialDateToJSDate(dateVal))
                    : String(nextCell);
            }
            if (PERIOD_KEYS.end.includes(cell) && nextCell) {
                const dateVal = Number(nextCell);
                period.end = !isNaN(dateVal) && dateVal > 10000
                    ? formatDate(excelSerialDateToJSDate(dateVal))
                    : String(nextCell);
            }
        }
    }
    return period;
}

function detectFormat(originalHeaders: string[], period: { start?: string; end?: string }): 'attendance' | 'payroll' | 'unknown' {
    let attendanceScore = 0;
    let payrollScore = 0;

    originalHeaders.forEach(h => {
        if (findHeaderMapping(h, ATTENDANCE_HEADERS)) attendanceScore++;
        if (findHeaderMapping(h, PAYROLL_HEADERS)) payrollScore++;
    });

    if (period.start || period.end) payrollScore += 2;

    const requiredAttendance = ['Matricule.', 'Nom.', 'Temps.'];
    const requiredPayroll = ['Department', 'Name'];
    
    const hasRequiredAttendance = requiredAttendance.every(rh => originalHeaders.some(oh => findHeaderMapping(oh, ATTENDANCE_HEADERS)?.mapped === rh));
    const hasRequiredPayroll = requiredPayroll.every(rh => originalHeaders.some(oh => findHeaderMapping(oh, PAYROLL_HEADERS)?.mapped === rh));

    if (hasRequiredAttendance && attendanceScore > payrollScore) return 'attendance';
    if (hasRequiredPayroll || (period.start && payrollScore > 0)) return 'payroll';
    if (attendanceScore > payrollScore) return 'attendance';
    if (payrollScore > attendanceScore) return 'payroll';
    
    return 'unknown';
}

function inferHeadersFromData(row: any[]): { mappings: CorrectionReport['mappings'], format: 'attendance' | 'payroll' } {
    const mappings: CorrectionReport['mappings'] = [];
    let format: 'attendance' | 'payroll' = 'unknown';
    
    // Simple inference: find name-like and department-like columns
    const nameIndex = row.findIndex(c => String(c).trim().includes(' '));
    const deptIndex = row.findIndex((c, i) => i !== nameIndex && String(c).length > 2 && String(c) === String(c).toUpperCase());

    if (nameIndex !== -1) {
        mappings.push({ original_index: nameIndex, original_header: `Column ${nameIndex + 1}`, mapped_to: 'Name', confidence: 0.7 });
    }
    if (deptIndex !== -1) {
        mappings.push({ original_index: deptIndex, original_header: `Column ${deptIndex + 1}`, mapped_to: 'Department', confidence: 0.7 });
    }

    if (mappings.length > 0) format = 'payroll';
    
    return { mappings, format };
}

// --- Main Orchestrator ---

export function analyzeAndCorrectFile(rawData: any[][]): { report: CorrectionReport; standardizedData: any[][] } {
  const report: CorrectionReport = {
    detected_format: 'unknown',
    header_row_index: -1,
    mappings: [],
    dropped_rows: 0,
    warnings: [],
    period: {},
  };

  if (!rawData || rawData.length === 0) {
    report.warnings.push('File is empty.');
    return { report, standardizedData: [] };
  }

  const cleanedData = rawData.filter(row => row.some(cell => String(cell || '').trim() !== ''));
  report.dropped_rows = rawData.length - cleanedData.length;

  if (cleanedData.length === 0) {
    report.warnings.push('File contains no data after removing empty rows.');
    return { report, standardizedData: [] };
  }

  // 1. Detect Header and Period
  report.header_row_index = findHeaderRowIndex(cleanedData);
  report.period = detectPeriod(cleanedData, report.header_row_index);

  let originalHeaders: string[] = [];
  let dataRows: any[][];

  if (report.header_row_index !== -1) {
    originalHeaders = cleanedData[report.header_row_index].map(c => String(c || ''));
    dataRows = cleanedData.slice(report.header_row_index + 1);
  } else {
    report.warnings.push('No explicit header row found. Attempting to infer structure from data.');
    dataRows = cleanedData;
    // We'll create dummy headers later
  }

  // 2. Detect Format
  report.detected_format = detectFormat(originalHeaders, report.period);
  
  // 3. Map/Infer Headers
  let headerMap: { [key: string]: { originalIndex: number; confidence: number } } = {};
  
  if (report.header_row_index !== -1) {
    const schema = report.detected_format === 'attendance' ? ATTENDANCE_HEADERS : PAYROLL_HEADERS;
    originalHeaders.forEach((h, i) => {
      const mapping = findHeaderMapping(h, schema);
      if (mapping) {
        headerMap[mapping.mapped] = { originalIndex: i, confidence: mapping.confidence };
        report.mappings.push({ original_index: i, original_header: h, mapped_to: mapping.mapped, confidence: mapping.confidence });
      }
    });
  } else if (dataRows.length > 0) { // Infer from first data row
    const inference = inferHeadersFromData(dataRows[0]);
    if (report.detected_format === 'unknown') report.detected_format = inference.format;
    inference.mappings.forEach(m => {
        headerMap[m.mapped_to] = { originalIndex: m.original_index, confidence: m.confidence };
    });
    report.mappings = inference.mappings;
  }

  // 4. Standardize
  const requiredHeaders = report.detected_format === 'attendance' ? ['Matricule.', 'Nom.', 'Temps.'] : ['Department', 'Name'];
  const optionalHeaders = report.detected_format === 'attendance' ? Object.keys(ATTENDANCE_HEADERS).filter(h => !requiredHeaders.includes(h)) : ['Summary', 'Status'];

  let standardHeaders = [...requiredHeaders, ...optionalHeaders];
  
  // Add missing required headers
  requiredHeaders.forEach(rh => {
    if (!headerMap[rh]) {
      report.warnings.push(`Required column "${rh}" was not found. It has been added as an empty column.`);
      headerMap[rh] = { originalIndex: -1, confidence: 0 }; // Mark as created
    }
  });

  const unmappedIndices = originalHeaders
    .map((_, i) => i)
    .filter(i => !Object.values(headerMap).some(m => m.originalIndex === i));
  
  unmappedIndices.forEach(i => standardHeaders.push(originalHeaders[i] || `Unmapped Column ${i + 1}`));

  const standardizedBody: any[][] = [];
  const seenKeys = new Set<string>();

  dataRows.forEach(row => {
    const newRow = Array(standardHeaders.length).fill('');
    let key = '';

    standardHeaders.forEach((sh, i) => {
      const mapping = headerMap[sh];
      if (mapping && mapping.originalIndex !== -1) {
        newRow[i] = row[mapping.originalIndex];
      } else if (unmappedIndices.includes(i - (requiredHeaders.length + optionalHeaders.length))) {
        // This logic is tricky, let's simplify
      }
    });

    // A simpler way to build the row
    standardHeaders.forEach((sh, i) => {
        const mappingInfo = headerMap[sh];
        if (mappingInfo && mappingInfo.originalIndex !== -1) {
            newRow[i] = row[mappingInfo.originalIndex];
        }
    });
    // Add unmapped columns
    let unmappedTargetIndex = requiredHeaders.length + optionalHeaders.length;
    unmappedIndices.forEach(originalIndex => {
        newRow[unmappedTargetIndex++] = row[originalIndex];
    });


    // Deduplication
    if (report.detected_format === 'payroll') {
      const name = newRow[standardHeaders.indexOf('Name')];
      const dept = newRow[standardHeaders.indexOf('Department')];
      key = `${String(name).trim()}_${String(dept).trim()}`;
    } else if (report.detected_format === 'attendance') {
      const id = newRow[standardHeaders.indexOf('Matricule.')];
      const name = newRow[standardHeaders.indexOf('Nom.')];
      key = `${String(id).trim()}_${String(name).trim()}`;
    }

    if (key && seenKeys.has(key)) {
      report.dropped_rows++;
      return;
    }
    if (key) seenKeys.add(key);
    
    standardizedBody.push(newRow);
  });
  
  if (report.detected_format === 'unknown') {
    report.warnings.push("Could not confidently determine file format. Displaying best-effort interpretation.");
    return { report, standardizedData: cleanedData };
  }

  const standardizedData = [standardHeaders, ...standardizedBody];
  return { report, standardizedData };
}
