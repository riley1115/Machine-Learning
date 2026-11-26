import { CalendarDays, ChevronRight } from "lucide-react";


function formatDate(dateString) {
  if (!dateString) return "—";
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function BoothActivityDate({ assign }) {
    return(
        <>
            <div className="p-4 border m-2 rounded-lg border-gray-400 flex justify-between hover:bg-gray-300">

                <div className="flex gap-2 items-center">
                    <CalendarDays className="h-8 w-8 bg-gray-200 p-2 rounded-lg"/>
                    <p className="font-semibold">{formatDate(assign.assignmentDate)}</p>
                </div>

                <div className="flex bg-black rounded-lg p-2 text-white items-center">
                    <span className="text-sm ">View details</span>
                    <ChevronRight className="w-5 h-5"/>
                </div>
            </div>
        </>
    )
}