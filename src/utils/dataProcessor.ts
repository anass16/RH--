import { AttendanceRecord, PayrollRecord, Employee } from '../types';

export const normalizeAttendanceData = (rawData: any[][]): AttendanceRecord[] => {
  const headers = rawData[0].map(h => String(h || '').trim());
  const dataRows = rawData.slice(1);

  const headerMap: { [key: string]: number } = {};
  headers.forEach((header, index) => {
    headerMap[header] = index;
  });

  return dataRows
    .map(row => {
      const employeeId = String(row[headerMap['Matricule.']] || '').trim();
      const employeeName = String(row[headerMap['Nom.']] || '').trim();
      const punchDateTime = String(row[headerMap['Temps.']] || '').trim();

      if (!employeeName || !punchDateTime) return null;

      return {
        employeeId,
        employeeName,
        department: String(row[headerMap['Department']] || row[headerMap['Département']] || '').trim(),
        punchDateTime,
        punchType: (String(row[headerMap['E/S.']] || '').toUpperCase() === 'E' ? 'IN' : 'OUT') as 'IN' | 'OUT',
        note: String(row[headerMap['Note.']] || '').trim(),
        operation: String(row[headerMap['Opération.']] || row[headerMap['Operation']] || '').trim()
      };
    })
    .filter((record): record is AttendanceRecord => record !== null);
};

export const normalizePayrollData = (rawData: any[][]): PayrollRecord[] => {
  let periodStart = '';
  let periodEnd = '';
  let headerRowIndex = -1;
  let headers: string[] = [];

  // 1. Find Period Dates and Header Row
  const headerKeywords = ['department', 'name', 'summary', 'status', 'département', 'nom', 'résumé', 'statut'];
  for (let i = 0; i < Math.min(rawData.length, 10); i++) {
    const row = rawData[i];
    const rowString = row.join(' ').toLowerCase();

    // Find period dates
    for (let j = 0; j < row.length; j++) {
        const cell = String(row[j] || '').toLowerCase();
        if (cell.includes('date de début') && row[j + 1]) {
            periodStart = String(row[j + 1]).trim();
        }
        if (cell.includes('date de fin') && row[j + 1]) {
            periodEnd = String(row[j + 1]).trim();
        }
    }

    // Find header row
    if (headerRowIndex === -1) {
      const lowerCaseRow = row.map(cell => String(cell || '').toLowerCase().trim());
      const foundKeywords = headerKeywords.filter(kw => lowerCaseRow.some(cell => cell === kw));
      if (foundKeywords.length >= 2) {
        headerRowIndex = i;
        headers = row.map(h => String(h || '').trim());
      }
    }
  }

  if (headerRowIndex === -1) {
    return []; // Could not find a valid header row
  }

  // 2. Create Header Map
  const headerMap: { [key: string]: number } = {};
  headers.forEach((header, index) => {
    const h = header.toLowerCase();
    if (h.includes('department') || h.includes('département')) headerMap['department'] = index;
    if (h.includes('name') || h.includes('nom')) headerMap['name'] = index;
    if (h.includes('summary') || h.includes('résumé')) headerMap['summary'] = index;
    if (h.includes('status') || h.includes('statut')) headerMap['status'] = index;
  });

  // 3. Process Data Rows
  const dataRows = rawData.slice(headerRowIndex + 1);
  
  return dataRows
    .map(row => {
      const name = String(row[headerMap['name']] || '').trim();
      const department = String(row[headerMap['department']] || '').trim();

      if (!name || !department) return null;

      const summary = String(row[headerMap['summary']] || '');
      let daysWorked = 0;
      let daysOff = 0;
      let totalDays = 0;
      
      if (summary) {
        const summaryParts = summary.split(',').map(s => parseInt(s.replace(/[^\d]/g, ''), 10) || 0);
        if (summaryParts.length >= 4) {
          daysWorked = summaryParts[0];
          daysOff = summaryParts[1] + summaryParts[2]; // jfr + jcg
          totalDays = summaryParts[3];
        } else if (summaryParts.length > 0) {
          daysWorked = summaryParts[0];
        }
      }
      
      const status = String(row[headerMap['status']] || 'Active').trim();
      
      return {
        name,
        department,
        daysWorked,
        daysOff,
        totalDays: totalDays || (daysWorked + daysOff),
        status,
        periodStart,
        periodEnd
      };
    })
    .filter((record): record is PayrollRecord => record !== null);
};

export const normalizeEmployeeName = (name: string): string => {
  return name.toLowerCase().replace(/\s+/g, ' ').trim();
};

export const generateEmployeeKey = (name: string, department: string): string => {
  return `${normalizeEmployeeName(name)}_${department.toLowerCase().trim()}`;
};

export const mergeEmployeeData = (
  attendanceRecords: AttendanceRecord[],
  payrollRecords: PayrollRecord[]
): Employee[] => {
  const employeeMap = new Map<string, Employee>();

  // Process payroll records first
  payrollRecords.forEach(payroll => {
    const key = generateEmployeeKey(payroll.name, payroll.department);
    employeeMap.set(key, {
      id: key,
      name: payroll.name,
      department: payroll.department,
      daysWorked: payroll.daysWorked,
      daysOff: payroll.daysOff,
      totalDays: payroll.totalDays,
      status: payroll.status,
      period: payroll.periodStart && payroll.periodEnd 
        ? `${payroll.periodStart} - ${payroll.periodEnd}` 
        : 'Not specified',
      attendanceRecords: []
    });
  });

  // Add attendance records
  attendanceRecords.forEach(attendance => {
    // Try multiple ways to match employees
    const possibleKeys = [
      generateEmployeeKey(attendance.employeeName, attendance.department || ''),
      attendance.employeeId
    ].filter(Boolean);
    
    let employee: Employee | undefined;
    for (const key of possibleKeys) {
      if (employeeMap.has(key)) {
        employee = employeeMap.get(key);
        break;
      }
    }
    
    // Try fuzzy matching if exact match fails
    if (!employee && attendance.employeeName) {
      const normalizedName = normalizeEmployeeName(attendance.employeeName);
      for (const emp of employeeMap.values()) {
        if (normalizeEmployeeName(emp.name) === normalizedName) {
          employee = emp;
          break;
        }
      }
    }
    
    if (employee) {
      employee.attendanceRecords.push(attendance);
    } else {
      // Create new employee if not found from attendance data
      const newKey = attendance.employeeId || generateEmployeeKey(attendance.employeeName, attendance.department || 'Unknown');
      if (!employeeMap.has(newKey)) {
        employee = {
          id: newKey,
          name: attendance.employeeName,
          department: attendance.department || 'Unknown',
          daysWorked: 0,
          daysOff: 0,
          totalDays: 0,
          status: 'Active', // Default status
          period: 'Not specified',
          attendanceRecords: [attendance]
        };
        employeeMap.set(newKey, employee);
      } else {
        employeeMap.get(newKey)!.attendanceRecords.push(attendance);
      }
    }
  });

  return Array.from(employeeMap.values()).sort((a, b) => a.name.localeCompare(b.name));
};
