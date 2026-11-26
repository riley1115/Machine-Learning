import { Plus, X } from "lucide-react"
import { useState, useEffect } from "react"
import { boothAssignmentService } from "../../../services/boothAssignmentService"
import BoothActivityDate from "../../card/Booth Management/BoothActivityDate";
import AssignAttendant from "./AssignAttendant";

export default function BoothActivity({ onClose, activity }) {

    const id = activity?.boothId;

    const [error, setError] = useState(false);
    const [boothAssignment, setBoothAssignment] = useState([])
    const [assignAttendant, setAssignAttendant] = useState(false);

    function assigningModals() {
        setAssignAttendant(true);
       
    }

    async function boothAssignmentRecords() {
        try {
            const data = await boothAssignmentService.getBoothAssignmentRecords(0, 10, id);
            setBoothAssignment(data.content || [])
        } catch(error) {
            setError(error.message || "Failed to fetch")
        }
    }

    useEffect(() => {
        boothAssignmentRecords();
    }, [])

    function onLoadRecords() {
        boothAssignmentRecords();
    }


    return(
        <>
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center">
                <div className="bg-white max-w-xl w-full rounded-xl">

                    <div className="flex justify-between items-center p-4 border-b-1 border-gray-400">
                        <div>
                        <h1 className="font-bold text-xl">Booth Activity</h1>
                        <p className="text-slate-500 text-xs">Select a date to view the booth's read-only daily details</p>
                        </div>
                        <X className="border border-gray-400 p-1 text-slate-700 rounded cursor-pointer" onClick={onClose}/>
                    </div>
                    
                    <div className="p-4 m-2 border rounded-lg border-gray-400 flex justify-between bg-gray-200">
                        <div>
                            <p className="font-semibold text-sm">{activity.boothName}</p>
                            <div className="flex gap-2 text-slate-500 text-xs font-semibold ">
                                <p>{activity.boothLocation}</p>
                                <p>{activity.boothType}</p>
                            </div>
                        </div>
                        <div>
                            <p className="text-slate-500 text-xs font-semibold">Booth Number</p>
                            <p className="font-semibold text-sm">{activity.boothId}</p>
                        </div>
                    </div>

                    <div className="flex justify-between p-4 items-center">
                        <p className="text-slate-500 font-semibold">Records</p>
                    
                        <div className="flex p-1 border border-gray-400 rounded-lg items-center cursor-pointer" onClick={() => assigningModals()}>
                            <Plus className="h-4 w-4"/>
                            <span className="">Add Operation</span>
                        </div>
                    </div>

                    <div className="">
                        { boothAssignment.length === 0 ? (
                            <p className="text-slate-500 text-center">No operation records yet. Click '+ Add Operation' to assign an attendant.</p>
                        ): (
                        boothAssignment.map((assignment) => (
                            <BoothActivityDate 
                            key={assignment.assignmentId}
                            assign={assignment}/>
                        ))
                        )}
                    </div>

                    <div className="p-4 border-t-1 border-gray-400 mt-4 flex justify-between items-center">
                        <p className="text-xs text-slate-500">Illustrative Activity dates; not live records</p>
                        <button className="bg-black text-white p-2 px-4 rounded-lg cursor-pointer" onClick={onClose}>Close</button>
                    </div>

                </div>

            </div>

            {assignAttendant && (
                <AssignAttendant 
                    booth={activity}
                    onClose={() => setAssignAttendant(false)}
                    onAssigned={onLoadRecords}
                />
)}
        </>
    )
}