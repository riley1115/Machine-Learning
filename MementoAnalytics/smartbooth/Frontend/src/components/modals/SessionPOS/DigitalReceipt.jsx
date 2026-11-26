import { CircleCheck, Printer } from "lucide-react";

function formatTime(dateString) {
  if (!dateString) return "—";
  return new Date(dateString).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDate(dateString) {
  if (!dateString) return "—";
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}


export default function DigitalReceipt( {data, onClose} ) {
    return(
        <>
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center">
                <div className="bg-white rounded-xl shadow-xl">
                    <div className="p-4 flex flex-col gap-2">
                        <div className="flex flex-col items-center gap-2 border-b border-dotted border-gray-400 pb-2">
                        
                            <div className="flex flex-col items-center">
                                <CircleCheck className="h-10 w-10 text-emerald-700"/>
                                <p className="text-xs sm:text-sm font-semibold text-emerald-600">Session Complete</p>
                            </div>

                            <div>
                                <p className="text-xl sm:text-2xl font-bold text-slate-900">Official Receipt</p>
                                <p className="text-xs sm:text-sm text-slate-500">Memento Studios Photobooth</p>
                            </div>

                            <div>
                                <p className="text-xs font-mono font-medium bg-slate-100 text-slate-700 px-3 py-1 rounded-full">{data?.receiptNumber}</p>
                                <p className="text-xs text-slate-400">{formatDate(data?.receiptTimestamp)} • {formatTime(data?.receiptTimestamp)}</p>
                            </div>

                        </div>

                        <div className="flex gap-4 border-b border-dotted border-gray-400 pb-2 justify-between">
                            <div>
                                <p className="text-sm text-slate-500">Booth</p>
                                <p className="text-sm text-slate-500">Attendant</p>
                                <p className="text-sm text-slate-500">Payment Method</p>
                                <p className="text-sm text-slate-500">Reference No.</p>
                            </div>

                            <div>
                                <p className="text-sm">{data?.boothName}</p>
                                <p className="text-sm">{data?.attendantName}</p>
                                <p className="text-sm">{data?.paymentMethod}</p>
                                <p className="text-sm ">{data?.paymentMethod === "CASH" ? "-" : data?.referenceNumber}</p>
                            </div>
                        </div>

                        <div>
                            <div className="flex items-center justify-between">
                                <p className="text-sm text-slate-800">{data?.packageName} ({data?.photoStripsQuantity} photostrips)</p>
                                <p className="font-semibold text-slate-900">₱{data?.packagePrice}.00</p>
                            </div>
                    
                        {data?.addOns?.map((add, index) => (
                            <div key={index} className="flex justify-between text-sm ">
                                <p className="text-slate-800">{add.addonName} (x{add.quantity * 2})</p>
                                <p className="font-semibold text-slate-900">₱{add.subtotal}.00</p>
                            </div>
                        ))}

                        </div>
                        
                        <div className="border-t border-dotted border-gray-400 pt-2">
                            <div className=" flex justify-between">
                                <p className="text-base sm:text-lg font-bold text-slate-900">Total Amount</p>
                                <p className="text-base sm:text-lg font-bold text-slate-900">₱{data?.totalAmount}.00</p>
                            </div>

                            <div className="flex items-center justify-between">
                                <p className="text-sm text-slate-500">Amount Paid</p>
                                <p className="font-medium text-slate-900">₱{data?.amountPaid}.00</p>
                            </div>

                            <div className="flex items-center justify-between">
                                <p className="text-sm text-slate-500">Change</p>
                                <p className="font-bold text-emerald-600">₱{data?.changeAmount}.00</p>
                            </div>

                        </div>
                    </div>

                    <div className="grid grid-cols-2 p-4 border-t-1 border-gray-400 gap-2">
                        <button className="p-2 rounded-xl border border-gray-400 flex items-center justify-center gap-2 cursor-pointer">
                            <Printer className="w-5 h-5"/>
                            <span className="font-semibold">Print Receipt</span>
                            </button>
                        <button className="p-2 rounded-xl bg-black text-white cursor-pointer"
                        onClick={onClose}>Done / New Session</button>

                    </div>
                </div>
            </div>
        </>
    )
}