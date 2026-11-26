import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { boothAssignmentService } from "../../../services/boothAssignmentService";
import { Link } from "react-router-dom";

export default function SessionEnter() { 
    const [boothToday, setBoothToday] = useState(null);
    const [error, setError] = useState(null);

    async function getBoothToday() {
        try {
            setError(null);
            setBoothToday(await boothAssignmentService.getMyAssignmentToday());
        } catch (error) {
            setError(error.message || "Error");
        }
    }

    useEffect(() => {
        getBoothToday();
    }, []);

    return (
        <div className="p-4 sm:p-6 h-full flex flex-col gap-4">
            {/* Header */}
            <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Your assigned booth</h1>
                <p className="text-slate-500 text-xs sm:text-sm">
                    Enter to your assigned photobooth to open its POS.
                </p>
            </div>

            {error && (
                <div className="p-3 bg-rose-50 text-rose-600 text-sm rounded-xl border border-rose-200">
                    {error}
                </div>
            )}

            {!boothToday ? (
                <div className="flex-1 w-full min-h-[380px] bg-white border border-gray-300 rounded-2xl p-6 flex flex-col items-center justify-center text-center">
                    <p className="font-semibold text-slate-800 text-lg">No booth assigned for today</p>
                    <p className="text-slate-500 text-sm mt-1">
                        Please contact your administrator to be assigned to a booth.
                    </p>
                </div>
            ) : (
                <div className="flex-1 w-full min-h-[380px] bg-[#0b1324] text-white rounded-2xl p-6 sm:p-10 flex flex-col justify-between shadow-lg">
                    
                    {/* Top Badge */}
                    <div>
                        <span className="inline-block bg-white/10 text-slate-300 text-[11px] font-semibold tracking-wider px-3 py-1.5 rounded-md uppercase">
                            ASSIGNED BRANCH
                        </span>
                    </div>

                    {/* Middle Content */}
                    <div className="my-auto py-6">
                        <h2 className="text-3xl sm:text-5xl font-bold tracking-tight">
                            {boothToday.boothName}
                        </h2>
                        <p className="text-slate-400 text-sm sm:text-base mt-2">
                            {boothToday.boothLocation} · {boothToday.boothType}
                        </p>
                    </div>

                    {/* Bottom Action Button */}
                    <div>
                        <Link to="/pos" 
                            state={{booth: boothToday}}
                            className="inline-flex items-center gap-2 bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm px-5 py-2.5 rounded-lg transition cursor-pointer shadow-sm"
                        >
                            <span>Open POS</span>
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>

                </div>
            )}
        </div>
    );
}