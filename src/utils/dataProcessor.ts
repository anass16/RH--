import { Employee, UploadSummary } from '../types';
import { calculateNameSimilarity } from './stringSimilarity';

type UpsertResult = {
  employees: Employee[];
  summary: Omit<UploadSummary, 'errors' | 'errorMessages' | 'quarantined'>;
  conflicts: any[][];
};

/**
 * Merges a new value into an existing one, only if the new value is not empty.
 * @param existingValue The current value.
 * @param incomingValue The new value to potentially merge.
 * @returns The merged value.
 */
const mergeField = (existingValue: any, incomingValue: any): any => {
    const incomingTrimmed = typeof incomingValue === 'string' ? incomingValue.trim() : incomingValue;
    if (incomingTrimmed !== null && incomingTrimmed !== undefined && incomingTrimmed !== '') {
        return incomingTrimmed;
    }
    return existingValue;
};

export const upsertEmployeeData = (
  existingEmployees: Employee[],
  recordsFromFile: Record<string, any>[],
  period: { start?: string; end?: string }
): UpsertResult => {
  const summary: UpsertResult['summary'] = {
    inserted: 0, updated: 0, skipped: 0, fileDuplicates: 0,
  };
  const conflicts: any[][] = [['Matricule', 'Existing Name', 'Incoming Name', 'Reason']];
  const employeeMap = new Map<string, Employee>(
    existingEmployees.map(emp => [emp.matricule, JSON.parse(JSON.stringify(emp))]) // Deep copy
  );
  const now = new Date().toISOString();

  // 1. Intra-file deduplication: Merge rows with the same Matricule within the same file.
  const fileRecordMap = new Map<string, Record<string, any>>();
  recordsFromFile.forEach(record => {
    const matricule = record['Matricule.'];
    if (!matricule) return;

    const existingInFile = fileRecordMap.get(matricule);
    if (existingInFile) {
      summary.fileDuplicates++;
      
      // Merge fields: non-empty incoming value wins.
      const incomingFullName = `${record.FirstName || ''} ${record.LastName || ''}`.trim();
      const existingFullName = `${existingInFile.FirstName || ''} ${existingInFile.LastName || ''}`.trim();

      // Keep the longest name variant
      if (incomingFullName.length > existingFullName.length) {
        existingInFile.FirstName = record.FirstName;
        existingInFile.LastName = record.LastName;
      }
      
      existingInFile.Department = mergeField(existingInFile.Department, record.Department);
      
      // For status, prioritize 'Active'
      const mergedStatus = mergeField(existingInFile.Status, record.Status);
      existingInFile.Status = (mergedStatus === 'Active' || existingInFile.Status === 'Active') ? 'Active' : mergedStatus;

      // Merge summary data if needed (assuming it's additive, though last-one-wins is also fine for this stage)
      if(record.Summary) existingInFile.Summary = record.Summary;

    } else {
      fileRecordMap.set(matricule, record);
    }
  });

  // 2. Main UPSERT loop against the existing employee database.
  fileRecordMap.forEach((record, matricule) => {
    const existingEmployee = employeeMap.get(matricule);
    const incomingFirstName = String(record.FirstName || '');
    const incomingLastName = String(record.LastName || '');
    const incomingFullName = `${incomingFirstName} ${incomingLastName}`.trim();
    
    // 3. Conflict Check: If Matricule exists but names are wildly different, flag for review.
    if (existingEmployee && incomingFullName) {
      const existingFullName = `${existingEmployee.firstName} ${existingEmployee.lastName}`.trim();
      if (calculateNameSimilarity(existingFullName, incomingFullName) < 0.5) {
        conflicts.push([matricule, existingFullName, incomingFullName, 'Name similarity too low']);
        summary.skipped++;
        return; // Skip this record
      }
    }

    const summaryStr = String(record.Summary || '');
    let daysWorked = 0, daysOff = 0, totalDays = 0;
    if (summaryStr) {
      const parts = summaryStr.split(',').map(s => parseInt(s.replace(/[^\d]/g, ''), 10) || 0);
      if (parts.length >= 4) {
        [daysWorked, daysOff, , totalDays] = [parts[0], parts[1] + parts[2], parts[3]];
      } else if (parts.length > 0) {
        daysWorked = parts[0];
      }
    }
    totalDays = totalDays || (daysWorked + daysOff);

    if (existingEmployee) {
      // UPDATE existing employee
      summary.updated++;
      
      // Keep the longest name variant
      const existingFullName = `${existingEmployee.firstName} ${existingEmployee.lastName}`.trim();
      if (incomingFullName.length > existingFullName.length) {
        existingEmployee.firstName = incomingFirstName;
        existingEmployee.lastName = incomingLastName;
      }
      
      // Update fields only if the incoming value is not empty
      existingEmployee.department = mergeField(existingEmployee.department, record.Department);
      
      // Prioritize 'Active' status
      const mergedStatus = mergeField(existingEmployee.status, record.Status);
      existingEmployee.status = (mergedStatus === 'Active' || existingEmployee.status === 'Active') ? 'Active' : mergedStatus;
      
      // Sum numeric counters
      existingEmployee.daysWorked += daysWorked;
      existingEmployee.daysOff += daysOff;
      existingEmployee.totalDays += totalDays;
      
      if (period.start && period.end) {
        existingEmployee.period = `${period.start} - ${period.end}`;
      }
      existingEmployee.updatedAt = now;

    } else {
      // CREATE new employee
      summary.inserted++;
      const newEmployee: Employee = {
        matricule,
        firstName: incomingFirstName,
        lastName: incomingLastName,
        department: String(record.Department || 'N/A').trim(),
        status: String(record.Status || 'Active').trim(),
        daysWorked,
        daysOff,
        totalDays,
        period: period.start && period.end ? `${period.start} - ${period.end}` : 'N/á',
        attendanceRecords: [],
        createdAt: now,
        updatedAt: now,
      };
      employeeMap.set(matricule, newEmployee);
    }
  });

  return {
    employees: Array.from(employeeMap.values()).sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)),
    summary,
    conflicts,
  };
};
