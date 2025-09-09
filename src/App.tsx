import React, { useState, useEffect } from 'react';
import { Upload, Users, BarChart3, Database, Settings, UserPlus, Wrench } from 'lucide-react';
import FileUpload from './components/FileUpload';
import EmployeeTable from './components/EmployeeTable';
import EmployeeDetailPanel from './components/EmployeeDetailPanel';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import AddUserModal from './components/AddUserModal';
import FileCorrector from './components/FileCorrector';
import { Employee, AttendanceRecord, PayrollRecord, ImportHistory, UploadSummary } from './types';
import { ValidationResult } from './utils/fileValidation';
import { 
  normalizeAttendanceData, 
  normalizePayrollData, 
  mergeEmployeeData,
  generateEmployeeKey 
} from './utils/dataProcessor';
import {
  saveAttendanceRecords,
  savePayrollRecords,
  saveEmployees,
  getAttendanceRecords,
  getPayrollRecords,
  getEmployees,
  addImportRecord,
  getImportHistory
} from './utils/storage';

type ActiveView = 'upload' | 'employees' | 'analytics' | 'corrector';

function App() {
  const [activeView, setActiveView] = useState<ActiveView>('upload');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecord[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [isDetailPanelOpen, setIsDetailPanelOpen] = useState(false);
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [importHistory, setImportHistory] = useState<ImportHistory[]>([]);
  const [selectedDepartment, setSelectedDepartment] = useState<string>('');

  // Load data on component mount
  useEffect(() => {
    const loadedAttendance = getAttendanceRecords();
    const loadedPayroll = getPayrollRecords();
    const loadedEmployees = getEmployees();
    const loadedHistory = getImportHistory();

    setAttendanceRecords(loadedAttendance);
    setPayrollRecords(loadedPayroll);
    setEmployees(loadedEmployees);
    setImportHistory(loadedHistory);
  }, []);

  const handleFileProcessed = async (result: ValidationResult, file: File) => {
    if (!result.isValid || !result.data) {
      return;
    }

    const summary: UploadSummary = {
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: 0,
      errorMessages: []
    };

    try {
      let currentAttendance = getAttendanceRecords();
      let currentPayroll = getPayrollRecords();

      if (result.fileType === 'attendance') {
        const normalizedData = normalizeAttendanceData(result.data);
        
        normalizedData.forEach(newRecord => {
          const existingIndex = currentAttendance.findIndex(existing => 
            existing.employeeId === newRecord.employeeId &&
            existing.punchDateTime === newRecord.punchDateTime
          );
          
          if (existingIndex >= 0) {
            currentAttendance[existingIndex] = newRecord;
            summary.updated++;
          } else {
            currentAttendance.push(newRecord);
            summary.inserted++;
          }
        });

        setAttendanceRecords(currentAttendance);
        saveAttendanceRecords(currentAttendance);
        
      } else if (result.fileType === 'payroll') {
        const normalizedData = normalizePayrollData(result.data);
        
        normalizedData.forEach(newRecord => {
          const key = generateEmployeeKey(newRecord.name, newRecord.department);
          const existingIndex = currentPayroll.findIndex(existing => 
            generateEmployeeKey(existing.name, existing.department) === key &&
            existing.periodStart === newRecord.periodStart
          );
          
          if (existingIndex >= 0) {
            currentPayroll[existingIndex] = newRecord;
            summary.updated++;
          } else {
            currentPayroll.push(newRecord);
            summary.inserted++;
          }
        });

        setPayrollRecords(currentPayroll);
        savePayrollRecords(currentPayroll);
      }

      // Merge data and update employees state
      const mergedEmployees = mergeEmployeeData(currentAttendance, currentPayroll);
      setEmployees(mergedEmployees);
      saveEmployees(mergedEmployees);

      // Add to import history
      const importRecord: ImportHistory = {
        id: Date.now().toString(),
        fileName: file.name,
        fileType: result.fileType || 'unknown',
        uploadDate: new Date().toISOString(),
        summary
      };
      
      addImportRecord(importRecord);
      setImportHistory(getImportHistory());
      
    } catch (error) {
      summary.errors++;
      summary.errorMessages.push(error instanceof Error ? error.message : 'Unknown error');
    }
  };

  const handleEmployeeClick = (employee: Employee) => {
    setSelectedEmployee(employee);
    setIsDetailPanelOpen(true);
  };

  const handleAddUser = (newUserData: { name: string; department: string; status: string }) => {
    const key = generateEmployeeKey(newUserData.name, newUserData.department);
    
    // Avoid duplicate entries
    if (employees.some(emp => emp.id === key)) {
      alert('An employee with this name and department already exists.');
      return;
    }

    const newEmployee: Employee = {
      id: key,
      name: newUserData.name,
      department: newUserData.department,
      status: newUserData.status,
      daysWorked: 0,
      daysOff: 0,
      totalDays: 0,
      period: 'N/A',
      attendanceRecords: [],
    };

    const updatedEmployees = [...employees, newEmployee].sort((a, b) => a.name.localeCompare(b.name));
    setEmployees(updatedEmployees);
    saveEmployees(updatedEmployees);
    setIsAddUserModalOpen(false);
  };

  const handleRemoveUser = (employeeId: string) => {
    if (window.confirm('Are you sure you want to remove this employee? This action cannot be undone.')) {
      const updatedEmployees = employees.filter(emp => emp.id !== employeeId);
      setEmployees(updatedEmployees);
      saveEmployees(updatedEmployees);
    }
  };

  const handleExportEmployees = (employeesToExport: Employee[]) => {
    const csvContent = [
      ['Name', 'Department', 'Days Worked', 'Days Off', 'Total Days', 'Status', 'Period'],
      ...employeesToExport.map(emp => [
        emp.name,
        emp.department,
        emp.daysWorked.toString(),
        emp.daysOff.toString(),
        emp.totalDays.toString(),
        emp.status,
        emp.period
      ])
    ].map(row => row.join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `employees_export_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const departments = Array.from(new Set(employees.map(emp => emp.department))).filter(Boolean).sort();

  const systemStats = {
    totalEmployees: employees.length,
    filesProcessed: importHistory.length,
    pendingReviews: employees.filter(emp => emp.status === 'Pending').length
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-3">
              <Database className="h-8 w-8 text-green-600" />
              <h1 className="text-2xl font-bold text-gray-900">HR Attendance Dashboard</h1>
            </div>
            <div className="text-sm text-gray-500">
              {employees.length} employees • {importHistory.length} files processed
            </div>
          </div>
        </div>
      </header>

      {/* Navigation */}
      <nav className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex space-x-8">
            <button
              onClick={() => setActiveView('upload')}
              className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm ${
                activeView === 'upload'
                  ? 'border-green-500 text-green-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>Upload Attendance</span>
            </button>
            <button
              onClick={() => setActiveView('employees')}
              className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm ${
                activeView === 'employees'
                  ? 'border-green-500 text-green-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Employee Management</span>
            </button>
            <button
              onClick={() => setActiveView('analytics')}
              className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm ${
                activeView === 'analytics'
                  ? 'border-green-500 text-green-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Analytics Dashboard</span>
            </button>
            <button
              onClick={() => setActiveView('corrector')}
              className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm ${
                activeView === 'corrector'
                  ? 'border-green-500 text-green-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Wrench className="w-4 h-4" />
              <span>File Corrector</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeView === 'upload' && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center space-x-3 mb-6">
                <Upload className="h-6 w-6 text-green-600" />
                <h2 className="text-xl font-semibold text-gray-900">Upload Attendance Files</h2>
              </div>
              <FileUpload onFileProcessed={handleFileProcessed} />
            </div>

            {/* Import History */}
            {importHistory.length > 0 && (
              <div className="bg-white rounded-lg shadow">
                <div className="px-6 py-4 border-b border-gray-200">
                  <h3 className="text-lg font-medium text-gray-900">Import History</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          File Name
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Type
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Date
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Inserted
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Updated
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Errors
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {importHistory.map((record, index) => (
                        <tr key={record.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                            {record.fileName}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              record.fileType === 'attendance' 
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-purple-100 text-purple-800'
                            }`}>
                              {record.fileType}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {new Date(record.uploadDate).toLocaleDateString()}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-green-600">
                            {record.summary.inserted}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-blue-600">
                            {record.summary.updated}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600">
                            {record.summary.errors}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {activeView === 'employees' && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <Users className="h-6 w-6 text-green-600" />
                  <h2 className="text-xl font-semibold text-gray-900">Employee Management</h2>
                </div>
                <div className="flex items-center space-x-4">
                  <button
                    onClick={() => setActiveView('upload')}
                    className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    Upload Files
                  </button>
                   <button
                    onClick={() => setIsAddUserModalOpen(true)}
                    className="inline-flex items-center px-4 py-2 border border-transparent rounded-md text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                  >
                    <UserPlus className="w-4 h-4 mr-2" />
                    Add Employee
                  </button>
                </div>
              </div>
              <EmployeeTable
                employees={employees}
                onEmployeeClick={handleEmployeeClick}
                onExport={handleExportEmployees}
                onRemoveEmployee={handleRemoveUser}
              />
            </div>
          </div>
        )}

        {activeView === 'analytics' && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <BarChart3 className="h-6 w-6 text-green-600" />
                  <h2 className="text-xl font-semibold text-gray-900">Analytics Dashboard</h2>
                </div>
                
                {/* Filters */}
                {departments.length > 0 && (
                  <div className="flex items-center space-x-4">
                    <select
                      value={selectedDepartment}
                      onChange={(e) => setSelectedDepartment(e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    >
                      <option value="">All Departments</option>
                      {departments.map(dept => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              
              <AnalyticsDashboard
                employees={employees}
                selectedDepartment={selectedDepartment}
              />
            </div>
          </div>
        )}

        {activeView === 'corrector' && (
          <FileCorrector />
        )}

        {/* System Status */}
        <div className="mt-8 bg-white rounded-lg shadow p-6">
          <div className="flex items-center space-x-3 mb-4">
            <Settings className="h-5 w-5 text-gray-600" />
            <h3 className="text-lg font-medium text-gray-900">System Status</h3>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center">
              <p className="text-2xl font-semibold text-gray-900">{systemStats.totalEmployees}</p>
              <p className="text-sm text-gray-500">Total Employees</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-semibold text-gray-900">{systemStats.filesProcessed}</p>
              <p className="text-sm text-gray-500">Files Processed</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-semibold text-gray-900">{systemStats.pendingReviews}</p>
              <p className="text-sm text-gray-500">Pending Reviews</p>
            </div>
          </div>
        </div>
      </main>

      {/* Modals and Panels */}
      <EmployeeDetailPanel
        employee={selectedEmployee}
        isOpen={isDetailPanelOpen}
        onClose={() => {
          setIsDetailPanelOpen(false);
          setSelectedEmployee(null);
        }}
      />
      <AddUserModal
        isOpen={isAddUserModalOpen}
        onClose={() => setIsAddUserModalOpen(false)}
        onSave={handleAddUser}
        existingDepartments={departments}
      />
    </div>
  );
}

export default App;
