import { Plus, Search, ArchiveX, Pencil, Trash2 } from "lucide-react";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom"
import { employeeService } from "../services/employeeService";
import UserSummaryCard from "../components/card/User Management/UserSummaryCard";
import CreateEmployee from "../components/modals/BoothManagement/CreateEmployee";
import EditUserInfo from "../components/ui/User Management/EditUserInfo";

  function formatDate(dateString) {
    if (!dateString) return "—";
    return new Date(dateString).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
    }

    const workStatusBadges = {
    ON_DUTY: "bg-green-100 text-green-700 border border-green-200 py-1 px-2 rounded-2xl",
    OFF_DUTY: "bg-red-100 text-red-700 border border-red-200 py-1 px-2 rounded-2xl",
    };


export default function UserManagement() {

    const [error, setError] = useState("");
    const [employee, setEmployee] = useState([]);
    const [selectedRole, setSelectedRole] = useState("");
    const [selectedStatus, setSelectedStatus] = useState("");
    const [searchTerm, setSearchTerm] = useState("");
    const [currentPage, setCurrentPage] = useState(0);
    const [totalPages, setTotalPages] = useState(1); 

    const [summary, setSummary] = useState(null);

    const [createEmployee, setCreateEmployee] = useState(false);
    const [editEmployee, setEditEmployee] = useState(false);
    const [deleteEmployee, setDeleteEmployee] = useState(false);
    const [deleteNotification, setDeleteNotification] = useState(null);

      const summaryBreakdown = [
    { label: "TOTAL EMPLOYEES", count: summary?.totalEmployee, bgColor: "bg-black text-white", dotColor: "bg-violet-500", description: "Non-Archived accounts" },
    { label: "ONLINE", count: summary?.onlineEmployee, bgColor: "bg-white border border-gray-400", dotColor: "bg-emerald-500", description: "Employed: Sign in" },
    { label: "OFFLINE", count: summary?.offlineEmployee, bgColor: "bg-white border border-gray-400", dotColor: "bg-rose-500", description: "Employed: Signed out" },
    ];


    async function deleteEmployeeFunction() {
        try {
            const idToDelete = deleteEmployee.employeeId;

            await employeeService.deleteEmployee(deleteEmployee.employeeId);
            getSummary();
            loadEmployee();
            setDeleteEmployee(false);

            setDeleteNotification(idToDelete);

            setTimeout(() => {
                setDeleteNotification(null);
            }, 3000); 

        } catch(error) {
            setError(error.message || "Failed to archive")
        }
    }

    async function getSummary(){
        try{
            setSummary(await employeeService.getSummary());
        } catch(error) {
            setError(error.message || "Summary Failed to fetch");
        }
    }

    async function loadEmployee() {
        try {
            const roleParam = selectedRole ? selectedRole.toUpperCase() : null; 
            const workStatusParam = selectedStatus ? selectedStatus.toUpperCase() : null;
            const data = await employeeService.getAllEmployees(currentPage, 5, roleParam, workStatusParam, searchTerm);
            setEmployee(data.content || []);
            setTotalPages(data.totalPages || 1);
        } catch(error) {
            setError(error.message || "Employee Table Faied to fetch");
        }
    }

    useEffect(() => {
        getSummary();
    }, [])

    useEffect(() => {
        loadEmployee();
    }, [selectedRole, selectedStatus, searchTerm, currentPage])

    function loadEmployees() {
        loadEmployee();
        getSummary();
    }


    return(
        <>
            <div className="p-3 sm:p-5">
                {editEmployee && <EditUserInfo 
                onClose={() => setEditEmployee(false)}
                employee={editEmployee}
                loadEmployees={loadEmployees}
                />}

                {!editEmployee && (
                <div className="flex flex-col gap-4">

                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                        <div>
                            <h1 className="text-xl sm:text-2xl font-bold">User Management</h1>
                            <p className="text-slate-500 text-xs sm:text-sm">Manage employee accounts, monitor status, and archive departed employees.</p>
                        </div>
                        
                        <button 
                            type="button"
                            onClick={() => setCreateEmployee(true)}
                            className="flex items-center p-2.5 px-4 bg-black hover:bg-neutral-800 text-white rounded-lg gap-1.5 cursor-pointer w-full sm:w-auto shrink-0 justify-center transition shadow-sm"
                        >
                            <Plus className="h-4 w-4"/>
                            <span className="text-sm font-medium whitespace-nowrap">Create Employee</span>
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {summaryBreakdown.map((item) => (
                            <UserSummaryCard key={item.label}
                            label={item.label}
                            count={item.count}
                            bgColor={item.bgColor}
                            dotColor={item.dotColor}
                            description={item.description}/>
                        ))}
                    </div>

                    <div className="flex flex-col sm:flex-row justify-between gap-2.5">
                        
                        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center flex-1">
                            <div className="flex items-center gap-2 border p-2 rounded-lg border-gray-400 w-full sm:w-72 bg-white">
                                <Search className="h-5 w-5 text-slate-500 shrink-0"/>
                                <input
                                type="text"
                                placeholder="Search Employee ID or name"
                                value={searchTerm}
                                onChange={(e) => {
                                    setSearchTerm(e.target.value); 
                                    setCurrentPage(0);
                                }}
                                className="outline-none w-full text-sm bg-transparent"
                                />
                            </div>

                            <div className="flex gap-2 w-full sm:w-auto">
                                <select
                                    id="role"
                                    value={selectedRole}
                                    onChange={(e) => setSelectedRole(e.target.value)}
                                    className="flex-1 sm:flex-initial sm:w-36 border border-gray-400 rounded-lg p-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-black cursor-pointer shadow-sm"
                                >
                                    <option value="">All Roles</option>
                                    <option value="ADMIN">Admin</option>
                                    <option value="STAFF">Staff</option>
                                </select>

                                <select
                                    id="workStatus"
                                    value={selectedStatus}
                                    onChange={(e) => setSelectedStatus(e.target.value)}
                                    className="flex-1 sm:flex-initial sm:w-36 border border-gray-400 rounded-lg p-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-black cursor-pointer shadow-sm"
                                >
                                    <option value="">All Status</option>
                                    <option value="ON_DUTY">On-Duty</option>
                                    <option value="OFF_DUTY">Off-Duty</option>
                                </select>
                            </div>
                        </div>

                        <Link to="/archived-employee" className="flex items-center justify-center bg-red-500 hover:bg-red-600 text-white p-2.5 px-4 rounded-lg gap-2 shrink-0 w-full sm:w-auto transition shadow-sm">
                            <ArchiveX className="w-5 h-5 shrink-0"/>
                            <span className="text-sm font-medium whitespace-nowrap">Archived Employees</span>
                        </Link>
                    </div>

                    <div className="border rounded-xl border-gray-400 overflow-hidden bg-white">
                        <div className="p-4 flex justify-between items-center border-b border-gray-200">
                            <h2 className="font-semibold text-base sm:text-lg">Employee Directory</h2>
                            <p className="text-slate-500 text-xs">Employee Portal accounts only</p>
                        </div>
                        
                        {/* Desktop Table View */}
                        <div className="hidden lg:block overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="text-xs text-left border-b border-gray-300 bg-gray-100">
                                        <th className="p-3">EMPLOYEE ID</th>
                                        <th className="p-3">EMPLOYEE NAME</th>
                                        <th className="p-3">USERNAME</th>
                                        <th className="p-3">WORK STATUS</th>
                                        <th className="p-3">ROLE</th>
                                        <th className="p-3">WORK EMAIL</th>
                                        <th className="p-3">CONTACT</th>
                                        <th className="p-3">CREATION DATE</th>
                                        <th className="p-3 text-center">ACTION</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 text-xs sm:text-sm">
                                    {employee.length === 0 ? (
                                        <tr>
                                            <td colSpan="9" className="p-8 text-center text-slate-500">
                                                No employees found.
                                            </td>
                                        </tr>
                                    ) : (
                                        employee.map((emp) => (
                                            <tr key={emp.employeeId} className="hover:bg-gray-50 transition">
                                                <td className="p-3 font-semibold">{emp.employeeId}</td>
                                                <td className="p-3 font-medium">{emp.employeeName}</td>
                                                <td className="p-3 text-slate-500">@{emp.username}</td>
                                                <td className="p-3">
                                                    <span className={`text-xs inline-flex items-center justify-center gap-1.5 ${workStatusBadges[emp.workStatus]}`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full ${emp.workStatus === "ON_DUTY" ? "bg-green-600" : "bg-red-600"}`} />
                                                        {emp.workStatus === "ON_DUTY" ? "ON_DUTY" : "OFF_DUTY"}
                                                    </span>
                                                </td>
                                                <td className="p-3">
                                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                                        emp.employeeRole === "ADMIN" ? "bg-slate-900 text-white" : "bg-blue-100 text-blue-700"
                                                    }`}>
                                                        {emp.employeeRole}
                                                    </span>
                                                </td>
                                                <td className="p-3 text-slate-600">{emp.email}</td> 
                                                <td className="p-3 text-slate-600">{emp.contactNumber}</td>
                                                <td className="p-3 text-slate-500">{formatDate(emp.creationDate)}</td>
                                                <td className="p-3">
                                                    <div className="flex items-center justify-center gap-1.5">
                                                        <button 
                                                            type="button"
                                                            title="Edit Employee"
                                                            className="border border-gray-300 hover:bg-gray-100 rounded p-1.5 text-slate-700 transition cursor-pointer" 
                                                            onClick={() => setEditEmployee(emp)}
                                                        >
                                                            <Pencil className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button 
                                                            type="button"
                                                            title="Archive Employee"
                                                            className="border border-red-200 bg-red-50 hover:bg-red-100 text-red-500 rounded p-1.5 transition cursor-pointer" 
                                                            onClick={() => setDeleteEmployee(emp)}
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Phone Card View */}
                        <div className="flex flex-col lg:hidden divide-y divide-gray-200">
                            {employee.length === 0 ? (
                                <div className="p-8 text-center text-slate-500 text-sm">
                                    No employees found.
                                </div>
                            ) : (
                                employee.map((emp) => (
                                    <div key={emp.employeeId} className="p-4 flex flex-col gap-3 hover:bg-slate-50 transition">
                                        {/* Header: Avatar, Name, Username, Badges */}
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-sm shrink-0">
                                                    {emp.employeeName?.charAt(0) || "U"}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-900 text-sm">{emp.employeeName}</p>
                                                    <p className="text-xs text-slate-500">@{emp.username}</p>
                                                </div>
                                            </div>

                                            <div className="flex flex-col items-end gap-1">
                                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                                    emp.employeeRole === "ADMIN" ? "bg-slate-900 text-white" : "bg-blue-100 text-blue-700"
                                                }`}>
                                                    {emp.employeeRole}
                                                </span>
                                                <span className={`text-[10px] inline-flex items-center gap-1 ${workStatusBadges[emp.workStatus]}`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full ${emp.workStatus === "ON_DUTY" ? "bg-green-600" : "bg-red-600"}`} />
                                                    {emp.workStatus === "ON_DUTY" ? "On Duty" : "Off Duty"}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Info Fields */}
                                        <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-slate-600">
                                            <div>
                                                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Employee ID</span>
                                                <span className="font-semibold text-slate-800">{emp.employeeId}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Created</span>
                                                <span className="font-semibold text-slate-800">{formatDate(emp.creationDate)}</span>
                                            </div>
                                            <div className="col-span-2 truncate">
                                                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Email</span>
                                                <span className="font-semibold text-slate-800 truncate block">{emp.email}</span>
                                            </div>
                                            <div className="col-span-2">
                                                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Contact</span>
                                                <span className="font-semibold text-slate-800">{emp.contactNumber}</span>
                                            </div>
                                        </div>

                                        {/* Mobile Actions */}
                                        <div className="flex gap-2 pt-1">
                                            <button
                                                type="button"
                                                onClick={() => setEditEmployee(emp)}
                                                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 border border-gray-300 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 transition cursor-pointer"
                                            >
                                                <Pencil className="w-3.5 h-3.5" />
                                                <span>Edit</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDeleteEmployee(emp)}
                                                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-xs font-semibold transition cursor-pointer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                <span>Archive</span>
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Pagination */}
                        <div className="flex items-center justify-between p-3 border-t border-gray-200 text-xs sm:text-sm text-slate-500">
                            <p>
                                Page <span className="font-semibold text-slate-800">{currentPage + 1}</span> of{" "}
                                <span className="font-semibold text-slate-800">{totalPages}</span>
                            </p>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => setCurrentPage((prev) => Math.max(0, prev - 1))}
                                    disabled={currentPage === 0}
                                    className="px-3 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition font-medium text-slate-700 cursor-pointer">
                                    Previous
                                </button>
                                <button
                                    onClick={() => setCurrentPage((prev) => prev + 1)}
                                    disabled={currentPage >= totalPages - 1}
                                    className="px-3 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition font-medium text-slate-700 cursor-pointer">
                                    Next
                                </button>
                            </div>
                        </div>

                    </div>

                    {deleteNotification && (
                        <div>
                            <p className="text-red-500">Employee ID {deleteNotification} Deleted Succesfully</p>
                        </div>
                    )}
                </div>
                )}
            </div>

            {createEmployee && <CreateEmployee onClose={() => setCreateEmployee(false)} onLoadEmployees={loadEmployees}/>}
            {deleteEmployee && (
                <div className="fixed inset-0 z-50 bg-black/50 flex justify-center items-center p-4">
                    <div className="bg-white p-6 rounded-2xl w-full max-w-md shadow-2xl">
                        <Trash2 className="w-16 h-16 rounded-full bg-[red] text-white mx-auto p-2" />
                        <h1 className="text-xl sm:text-2xl font-bold text-center mt-4">Delete Employee</h1>
                        <div className="mt-2 text-center text-sm text-slate-500 mb-2">
                            <p>Are you sure you want to delete this employee?</p>
                            <p>This action cannot be undone and will remove all associated data.</p>
                        </div>

                        <div className="flex gap-6 border rounded-xl border-gray-400 p-4 bg-gray-100">
                            <div className="flex flex-col gap-2 text-slate-500 text-sm ">
                                <p>EMPLOYEE ID</p>
                                <p>EMPLOYEE NAME</p>
                                <p>EMPLOYEE ROLE</p>
                            </div>

                            <div className="flex flex-col gap-2 text-sm font-semibold">
                                <p>{deleteEmployee.employeeId}</p>
                                <p>{deleteEmployee.employeeName}</p>
                                <p>{deleteEmployee.employeeRole}</p>
                            </div>
                        </div>

                        <div className="flex gap-4 justify-center mt-4">
                            <button className="border p-2 border-gray-400 rounded-lg font-semibold cursor-pointer" onClick={() => setDeleteEmployee(false)}>Cancel</button>
                            <button className="bg-black text-white rounded-lg p-2 cursor-pointer" onClick={deleteEmployeeFunction}>Archive Employee</button>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}