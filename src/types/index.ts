export interface AttendanceRecord {
  employeeId: string;
  employeeName: string;
  department?: string;
  punchDateTime: string;
  punchType: 'IN' | 'OUT';
  note?: string;
  operation?: string;
}

export interface PayrollRecord {
  name: string;
  department: string;
  daysWorked: number;
  daysOff: number;
  totalDays: number;
  status: string;
  periodStart: string;
  periodEnd: string;
}

export interface Employee {
  id: string;
  name: string;
  department: string;
  daysWorked: number;
  daysOff: number;
  totalDays: number;
  status: string;
  period: string;
  attendanceRecords: AttendanceRecord[];
}

export interface UploadSummary {
  inserted: number;
  updated: number;
  skipped: number;
  errors: number;
  errorMessages: string[];
}

export interface ImportHistory {
  id: string;
  fileName: string;
  fileType: string;
  uploadDate: string;
  summary: UploadSummary;
}

export interface Analytics {
  totalEmployees: number;
  attendanceRate: number;
  avgLateMinutes: number;
  totalAbsences: number;
  departmentPerformance: Array<{
    department: string;
    employees: number;
    daysWorked: number;
    absences: number;
    attendanceRate: number;
  }>;
}

export interface CorrectionReport {
  detected_format: 'attendance' | 'payroll' | 'unknown';
  header_row_index: number;
  mappings: {
    original_index: number;
    original_header: string;
    mapped_to: string;
    confidence: number;
  }[];
  dropped_rows: number;
  warnings: string[];
  period?: { start?: string; end?: string };
}
