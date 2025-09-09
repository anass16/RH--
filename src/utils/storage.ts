import { AttendanceRecord, PayrollRecord, Employee, ImportHistory } from '../types';

const STORAGE_KEYS = {
  ATTENDANCE: 'hr_attendance_records',
  PAYROLL: 'hr_payroll_records',
  EMPLOYEES: 'hr_employees',
  IMPORT_HISTORY: 'hr_import_history'
};

export const saveAttendanceRecords = (records: AttendanceRecord[]): void => {
  localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(records));
};

export const getAttendanceRecords = (): AttendanceRecord[] => {
  const data = localStorage.getItem(STORAGE_KEYS.ATTENDANCE);
  return data ? JSON.parse(data) : [];
};

export const savePayrollRecords = (records: PayrollRecord[]): void => {
  localStorage.setItem(STORAGE_KEYS.PAYROLL, JSON.stringify(records));
};

export const getPayrollRecords = (): PayrollRecord[] => {
  const data = localStorage.getItem(STORAGE_KEYS.PAYROLL);
  return data ? JSON.parse(data) : [];
};

export const saveEmployees = (employees: Employee[]): void => {
  localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(employees));
};

export const getEmployees = (): Employee[] => {
  const data = localStorage.getItem(STORAGE_KEYS.EMPLOYEES);
  return data ? JSON.parse(data) : [];
};

export const saveImportHistory = (history: ImportHistory[]): void => {
  localStorage.setItem(STORAGE_KEYS.IMPORT_HISTORY, JSON.stringify(history));
};

export const getImportHistory = (): ImportHistory[] => {
  const data = localStorage.getItem(STORAGE_KEYS.IMPORT_HISTORY);
  return data ? JSON.parse(data) : [];
};

export const addImportRecord = (record: ImportHistory): void => {
  const history = getImportHistory();
  history.unshift(record);
  // Keep only last 10 records
  if (history.length > 10) {
    history.splice(10);
  }
  saveImportHistory(history);
};

export const clearAllData = (): void => {
  Object.values(STORAGE_KEYS).forEach(key => {
    localStorage.removeItem(key);
  });
};
