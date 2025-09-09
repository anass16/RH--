import React from 'react';
import { X, Clock, Calendar, User } from 'lucide-react';
import { Employee } from '../types';

interface EmployeeDetailPanelProps {
  employee: Employee | null;
  isOpen: boolean;
  onClose: () => void;
}

const EmployeeDetailPanel: React.FC<EmployeeDetailPanelProps> = ({
  employee,
  isOpen,
  onClose
}) => {
  if (!isOpen || !employee) return null;

  const totalHours = employee.attendanceRecords.length * 8; // Assuming 8 hours per day

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div className="absolute inset-0 bg-black bg-opacity-50" onClick={onClose} />
      
      <div className="absolute right-0 top-0 h-full w-full max-w-2xl bg-white shadow-xl">
        <div className="flex h-full flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-green-600 px-6 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <User className="h-6 w-6 text-white" />
                <div>
                  <h2 className="text-lg font-medium text-white">{employee.name}</h2>
                  <p className="text-green-100">{employee.department}</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="rounded-md text-green-100 hover:text-white focus:outline-none focus:ring-2 focus:ring-white"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto px-6 py-6">
            <div className="space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-blue-50 p-4 rounded-lg">
                  <div className="flex items-center space-x-2">
                    <Calendar className="h-5 w-5 text-blue-600" />
                    <span className="text-sm font-medium text-blue-900">Days Worked</span>
                  </div>
                  <p className="text-2xl font-bold text-blue-900 mt-1">{employee.daysWorked}</p>
                </div>
                
                <div className="bg-red-50 p-4 rounded-lg">
                  <div className="flex items-center space-x-2">
                    <Calendar className="h-5 w-5 text-red-600" />
                    <span className="text-sm font-medium text-red-900">Days Off</span>
                  </div>
                  <p className="text-2xl font-bold text-red-900 mt-1">{employee.daysOff}</p>
                </div>
                
                <div className="bg-green-50 p-4 rounded-lg">
                  <div className="flex items-center space-x-2">
                    <Clock className="h-5 w-5 text-green-600" />
                    <span className="text-sm font-medium text-green-900">Total Hours</span>
                  </div>
                  <p className="text-2xl font-bold text-green-900 mt-1">{totalHours}h</p>
                </div>
                
                <div className="bg-gray-50 p-4 rounded-lg">
                  <div className="flex items-center space-x-2">
                    <User className="h-5 w-5 text-gray-600" />
                    <span className="text-sm font-medium text-gray-900">Status</span>
                  </div>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{employee.status}</p>
                </div>
              </div>

              {/* Period */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <h3 className="text-sm font-medium text-gray-900 mb-2">Period</h3>
                <p className="text-gray-700">{employee.period || 'Not specified'}</p>
              </div>

              {/* Attendance Records */}
              <div>
                <h3 className="text-lg font-medium text-gray-900 mb-4">Daily Attendance Records</h3>
                
                {employee.attendanceRecords.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <Clock className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                    <p>No attendance records found</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {employee.attendanceRecords.map((record, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-lg"
                      >
                        <div className="flex items-center space-x-3">
                          <div className={`w-3 h-3 rounded-full ${
                            record.punchType === 'IN' ? 'bg-green-500' : 'bg-red-500'
                          }`} />
                          <div>
                            <p className="text-sm font-medium text-gray-900">
                              {record.punchType === 'IN' ? 'Check In' : 'Check Out'}
                            </p>
                            <p className="text-xs text-gray-500">{record.punchDateTime}</p>
                          </div>
                        </div>
                        
                        {record.note && (
                          <div className="text-xs text-gray-500 max-w-32 truncate">
                            {record.note}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmployeeDetailPanel;
