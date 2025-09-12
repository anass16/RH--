import { CorrectionReport } from '../types';

const SHARED_HEADERS: { [key: string]: string[] } = {
  'Matricule.': ['matricule', 'matricule.', 'id', 'code'],
  'Name': ['name', 'nom', 'nom.', 'full name', 'names', 'personnel'], // Kept for splitting
  'FirstName': ['first name', 'firstname', 'prénom', 'prenom'],
  'LastName': ['last name', 'lastname', 'nom de famille'],
  'Department': ['department', 'departement', 'département', 'service', 'dept'],
  'Summary': ['summary', 'résumé', 'synthèse', 'synthese'],
  'Status': ['status', 'statut'],
};

const ATTENDANCE_HEADERS: { [key: string]: string[] } = {
  ...SHARED_HEADERS,
  'Temps.': ['temps', 'temps.', 'time', 'datetime', 'date'],
  'E/S.': ['e/s', 'e/s.', 'in/out', 'punch type', 'type'],
  'E/S calculée.': ['e/s calculée', 'e/s calculée.'],
  'Note.': ['note', 'note.', 'notes', 'remark', 'remarque'],
  'Opération.': ['opération', 'opération.', 'operation'],
};

const PERIOD_KEYS = {
    start: ['date de début', 'date début', 'start date'],
    end: ['date de fin', 'end date']
};

const normalizeMatricule = (v: any): string => {
    if (v === null || v === undefined) return '';
    // Preserve leading zeros by ensuring it's treated as a string, then trim.
    return String(v).trim().replace(/\u200B|\u200E|\u200F/g, "");
};

function excelSerialDateToJSDate(serial: number): Date | null {
    if (typeof serial !== 'number' || serial < 1) return null;
    const utc_days = Math.floor(serial - 25569);
    const date_utc = new Date(utc_days * 86400 * 1000);
    const timezoneOffset = date_utc.getTimezoneOffset() * 60000;
    return new Date(date_utc.getTime() + timezoneOffset);
}

function formatDate(date: Date | string | undefined): string {
    if (!date) return '';
    if (typeof date === 'string') return date;
    return date.toLocaleDateString('en-CA'); // YYYY-MM-DD format
}

function findHeaderMapping(header: string, availableHeaders: { [key: string]: string[] }): { mapped: string; confidence: number } | null {
  const lowerHeader = String(header || '').toLowerCase().trim().replace(/\s+/g, ' ');
  if (!lowerHeader) return null;

  for (const standardHeader in availableHeaders) {
    const synonyms = availableHeaders[standardHeader];
    if (synonyms.includes(lowerHeader)) {
      return { mapped: standardHeader, confidence: 1.0 };
    }
  }
  return null;
}

function findHeaderRowIndex(data: any[][]): number {
  let bestIndex = -1;
  let maxScore = 0;

  const allKeywords = [...Object.values(ATTENDANCE_HEADERS).flat()];
  
  for (let i = 0; i < Math.min(data.length, 10); i++) {
    const row = data[i];
    if (!Array.isArray(row)) continue;

    let score = 0;
    row.forEach(cell => {
      const sCell = String(cell || '').toLowerCase().trim();
      if (allKeywords.includes(sCell)) score++;
    });

    const hasMatricule = row.some(c => findHeaderMapping(String(c), { 'Matricule.': SHARED_HEADERS['Matricule.'] }));
    const hasName = row.some(c => findHeaderMapping(String(c), { 'Name': SHARED_HEADERS['Name'] }));

    if (score > maxScore && hasMatricule) {
      maxScore = score;
      bestIndex = i;
    }
  }
  return bestIndex;
}

function detectPeriod(data: any[][], headerRowIndex: number): { start?: string; end?: string } {
    const period = { start: undefined, end: undefined };
    const scanLimit = headerRowIndex !== -1 ? headerRowIndex : Math.min(data.length, 5);

    for (let i = 0; i < scanLimit; i++) {
        const row = data[i];
        if (!Array.isArray(row)) continue;
        for (let j = 0; j < row.length; j++) {
            const cell = String(row[j] || '').toLowerCase().trim();
            const nextCell = row[j + 1];

            if (PERIOD_KEYS.start.includes(cell) && nextCell) {
                const dateVal = Number(nextCell);
                period.start = formatDate(!isNaN(dateVal) && dateVal > 10000 ? excelSerialDateToJSDate(dateVal) : String(nextCell));
            }
            if (PERIOD_KEYS.end.includes(cell) && nextCell) {
                const dateVal = Number(nextCell);
                period.end = formatDate(!isNaN(dateVal) && dateVal > 10000 ? excelSerialDateToJSDate(dateVal) : String(nextCell));
            }
        }
    }
    return period;
}

function detectFormat(mappedHeaders: string[], period: { start?: string; end?: string }): CorrectionReport['detected_format'] {
    const has = (key: string) => mappedHeaders.includes(key);

    if (has('Matricule.') && has('Temps.')) return 'attendance';
    if (has('Matricule.') && has('Department') && (period.start || period.end)) return 'payroll';
    if (has('Matricule.') && has('Department')) return 'personnel';
    return 'unknown';
}

export function analyzeAndCorrectFile(rawData: any[][]): { 
  report: CorrectionReport; 
  standardizedRecords: Record<string, any>[]; 
  quarantinedRows: any[][];
} {
  const report: CorrectionReport = {
    detected_format: 'unknown', header_row_index: -1, mappings: [],
    dropped_rows: 0, warnings: [], period: {},
  };
  
  if (!Array.isArray(rawData) || rawData.length === 0) {
    report.warnings.push('File is empty or not a valid array.');
    return { report, standardizedRecords: [], quarantinedRows: [] };
  }

  const cleanedData = rawData.filter(row => Array.isArray(row) && row.some(cell => String(cell || '').trim() !== ''));
  report.dropped_rows = rawData.length - cleanedData.length;

  if (cleanedData.length === 0) {
    report.warnings.push('File contains no data after removing empty rows.');
    return { report, standardizedRecords: [], quarantinedRows: [] };
  }

  report.header_row_index = findHeaderRowIndex(cleanedData);
  report.period = detectPeriod(cleanedData, report.header_row_index);

  if (report.header_row_index === -1) {
    report.warnings.push('Could not find a valid header row containing a "Matricule" column. All rows quarantined.');
    return { report, standardizedRecords: [], quarantinedRows: cleanedData };
  }

  const originalHeaders = cleanedData[report.header_row_index].map(c => String(c || ''));
  const dataRows = cleanedData.slice(report.header_row_index + 1);
  
  const schema = ATTENDANCE_HEADERS;
  const indexToStandardHeader: { [key: number]: string } = {};
  const mappedStandardHeaders: string[] = [];

  originalHeaders.forEach((h, i) => {
      const mapping = findHeaderMapping(h, schema);
      if (mapping) {
        if (!mappedStandardHeaders.includes(mapping.mapped)) {
          indexToStandardHeader[i] = mapping.mapped;
          mappedStandardHeaders.push(mapping.mapped);
        }
        report.mappings.push({ original_index: i, original_header: h, mapped_to: mapping.mapped, confidence: mapping.confidence });
      }
  });

  report.detected_format = detectFormat(mappedStandardHeaders, report.period);

  if (!mappedStandardHeaders.includes('Matricule.')) {
    report.warnings.push('File format is missing a required "Matricule" column. All data rows quarantined.');
    return { report, standardizedRecords: [], quarantinedRows: [originalHeaders, ...dataRows] };
  }
  
  const matriculeOriginalIndex = Object.entries(indexToStandardHeader).find(([,v]) => v === 'Matricule.')?.[0];
  if (matriculeOriginalIndex === undefined) {
      report.warnings.push('Internal error: Could not find Matricule index after mapping. All rows quarantined.');
      return { report, standardizedRecords: [], quarantinedRows: [originalHeaders, ...dataRows] };
  }

  const standardizedRecords: Record<string, any>[] = [];
  const quarantinedRows: any[][] = [];

  const nameMapped = mappedStandardHeaders.includes('Name');
  const firstNameMapped = mappedStandardHeaders.includes('FirstName');
  const lastNameMapped = mappedStandardHeaders.includes('LastName');

  dataRows.forEach(row => {
    const matricule = normalizeMatricule(row[parseInt(matriculeOriginalIndex)]);
    if (!matricule) {
      quarantinedRows.push(row);
    } else {
      const record: Record<string, any> = {};
      
      Object.entries(indexToStandardHeader).forEach(([index, standardHeader]) => {
        const val = row[parseInt(index)];
        record[standardHeader] = (standardHeader === 'Matricule.') ? matricule : val;
      });

      if (!firstNameMapped && !lastNameMapped && nameMapped) {
        const fullName = String(record['Name'] || '').trim();
        const parts = fullName.split(/\s+/);
        record['LastName'] = parts.pop() || '';
        record['FirstName'] = parts.join(' ');
      }
      
      delete record['Name'];

      standardizedRecords.push(record);
    }
  });

  if (quarantinedRows.length > 0) {
    report.warnings.push(`${quarantinedRows.length} rows were quarantined due to missing Matricule.`);
  }

  return { report, standardizedRecords, quarantinedRows };
}
