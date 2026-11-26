import { X, FileVideoCamera, Key } from "lucide-react";
import { employeeService } from "../../../services/employeeService";
import { boothAssignmentService } from "../../../services/boothAssignmentService";
import { useEffect, useState } from "react";

const statusBadges = {
    ONLINE: "bg-emerald-100 text-emerald-700 border border-emerald-200 py-1 px-2 rounded-2xl",
    OFFLINE: "bg-rose-100 text-rose-700 border border-rose-200 py-1 px-2 rounded-2xl",
    MAINTENANCE: "bg-amber-100 text-amber-700 border border-amber-200 py-1 px-2 rounded-2xl",
}

export default function AssignAttendant({ onClose, booth, onAssigned }) {

    // Get today's date in "YYYY-MM-DD" format
    const today = new Date().toLocaleDateString("en-CA");
    // Default to today so the field is pre-filled
    const [assignmentDate, setAssignmentDate] = useState(today)

    const [submitting, setSubmitting] = useState(false);

    const [employee, setEmployees] = useState([])
    const [error, setError] = useState(false);
    const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
    
    async function getAllEmployee() {
        try {
            const data = await employeeService.getAllEmployees(0, 50);
            setEmployees(data.content || []);
        } catch(error) {
            setError(error.message || "Failed to fetch employees");
        }
    }

    useEffect(() => {
        getAllEmployee();
    }, [])

    async function handleConfirmAssignment() {
        if(!selectedEmployeeId) {
            setError("Please select an employee.");
            return;
        }

        if(!assignmentDate) {
            setError("Please select an assignment date");
            return;
        }

        try {
            setSubmitting(true);
            setError(null);

            await boothAssignmentService.assignBooth(booth.boothId, {
                employeeId: Number(selectedEmployeeId),
                assignmentDate: assignmentDate
            });

            if (onAssigned) onAssigned();          
            onClose();
        } catch(error) {
            setError(error.message || "Failed to assign attendant")
        } finally{
            setSubmitting(false);
        }
    }


    return (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl relative">
                
                {/* Header */}
                <div className="flex justify-between items-center pb-4 border-b border-gray-200">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">Assign Attendant to Booth</h1>
                        <p className="text-xs text-slate-500">Assign an employee to operate and manage a photobooth station.</p>
                    </div>
                    <div onClick={onClose} 
                        className="p-1 rounded-lg hover:bg-gray-100 text-gray-500 transition cursor-pointer">
                        <X className="w-5 h-5" />
                    </div>
                </div>

                {/* Modal Body */}
                <div className="py-6 flex flex-col gap-2">
                    {error && (
                        <div className="p-3 bg-rose-50 text-rose-600 text-xs font-semibold rounded-lg border border-rose-200">
                            {error}
                        </div>
                    )}
                    <p className="font-semibold text-lg ">Photobooth</p>
                    <div className="flex items-center justify-between gap-2 border rounded-lg border-gray-400 p-2">
                        <div className="flex items-center gap-2">
                            <FileVideoCamera className="h-10 w-10 p-2 bg-gray-200 rounded-lg"/>
                            <div>
                                <p className="font-semibold">{booth?.boothName}</p>
                                <div className="flex gap-2">
                                    <p className="text-slate-500">{booth?.boothLocation} <span className="font-bold">•</span></p>
                                    <p className="text-slate-500">ID: {booth?.boothId}</p>
                                </div>
                            </div>
                        </div>

                        <div>
                            <p className={`text-xs ${statusBadges[booth.boothStatus]}`}>
                                        {booth.boothStatus === "" ? "Unknown" : booth.boothStatus}
                            </p>
                        </div>
                        
                    </div>

                    <p className="font-semibold text-lg">Assign Employee / Attendant</p>
                    <div>
                        <select
                        value={selectedEmployeeId}
                        onChange={(e) => setSelectedEmployeeId(e.target.value )}
                        className="w-full border border-gray-400 rounded-lg p-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer disabled:bg-gray-100"
                        >

                                <option value="">-- Select an Attendant --</option>
                                
                            {employee.map((emp) => (
                                <option key={emp.employeeId} value={emp.employeeId}>
                                    <span className="font-bold">{emp.employeeName}</span> • ID: {emp.employeeId} ({emp.employeeRole})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="font-semibold text-sm text-slate-700">Assignment Date</label>
                        <input
                        type="date"
                        min={today}
                        value={assignmentDate}
                        onChange={(e) => setAssignmentDate(e.target.value)}
                        className="w-full border border-gray-400 rounded-lg p-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                        required
                        />
                    </div>

                </div>

                {/* Footer */}
                <div className="flex justify-end gap-2 pt-4 border-t border-gray-200">
                    <button 
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 cursor-pointer">Cancel
                    </button>
                    <button 
                        type="button"
                        onClick={handleConfirmAssignment}
                        disabled={submitting}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 cursor-pointer"
                    >
                        Confirm Assignment
                    </button>
                </div>

            </div>
        </div>
    );
}