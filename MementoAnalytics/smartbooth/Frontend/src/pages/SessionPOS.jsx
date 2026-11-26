import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { sessionService } from "../services/sessionService";
import { boothAssignmentService } from "../services/boothAssignmentService";
import PackageCard from "../components/card/Session/PackageCard";
import { Minus, Plus } from "lucide-react";
import DigitalReceipt from "../components/modals/SessionPOS/DigitalReceipt";

export default function SessionPOS() {
    
    const location = useLocation();
    const [booth, setBooth] = useState(location.state?.booth || null);
    const [error, setError] = useState(null);
    const [packages, setPackages] = useState([]);
    const [addOns, setAddOns] = useState([]);
    const [selectedPackage, setSelectedPackage] = useState(null);
    const [selectedPayment, setSelectedPayment] = useState("Cash");
    const [referenceNumber, setReferenceNumber] = useState("");
    const [amountPaid, setAmountPaid] = useState("");
    const [receiptData, setReceiptData] = useState(null);

    useEffect(() => {
    if (!booth) {
        boothAssignmentService.getMyAssignmentToday().then(setBooth);
    }
    }, [booth]);

    // State: e.g. { 1: 2, 2: 0 }
    const [addonQuantities, setAddonQuantities] = useState({});

    function updateAddonQty(addonId, change) {
        setAddonQuantities((prev) => {
            const current = prev[addonId] || 0;
            const next = Math.max(0, current + change); // Never go below 0
            return { ...prev, [addonId]: next };
        });
    }

    const selectedAddOns = addOns.filter(
        (add) => (addonQuantities[add.addonId] || 0) > 0
    );

    let addOnsTotal = 0;
    selectedAddOns.forEach((add) => {
        const qty = addonQuantities[add.addonId];
        addOnsTotal += add.addonPrice * qty;
    });
    
    // 2. Add the package price
    const total = (selectedPackage?.packagePrice || 0) + addOnsTotal;

    async function getPackages() {
        try{
            const data = await sessionService.getPackages();
            setPackages(data || [])
        } catch(error) {
            setError(error.message || "failed to fetch packages")
        }
    }

    useEffect(() => {
        getPackages();
    }, [])

    async function getAddOns() {
        try {
            const data = await sessionService.getAddOns();
            setAddOns(data || [])
        } catch(error) {
            setError(error.message || "Failed to fetch add ons");
        }
    }

    useEffect(() => {
        getAddOns();
    }, [])

    async function handleCompleteSession(e) {
    e.preventDefault();
    setError(null);

    if (!selectedPackage) {
        setError("Please select a photobooth package.");
        return;
    }
    if (!selectedPayment) {
        setError("Please select a payment method.");
        return;
    }
    if (selectedPayment !== "Cash" && !referenceNumber.trim()) {
        setError("Reference number is required for GCash / Maya.");
        return;
    }
    if (!amountPaid || Number(amountPaid) < total) {
        setError("Amount paid must be at least ₱" + total + ".00");
        return;
    }

    // This is the exact data we will send to Spring Boot in Step 2
    const payload = {
        boothId: booth?.boothId,
        packageId: selectedPackage.packageId,
        paymentMethod: selectedPayment.toUpperCase(), // "CASH", "GCASH", or "MAYA"
        referenceNumber: selectedPayment === "Cash" ? null : referenceNumber.trim(),
        amountPaid: Number(amountPaid),
        addOns: selectedAddOns.map((add) => ({
            addonId: add.addonId,
            quantity: addonQuantities[add.addonId],
        })),
    };

    try {
        const receipt = await sessionService.completeSession(payload);
        setReceiptData({
            ...receipt,
            addOns: selectedAddOns.map((add) => ({
                addonName: add.addonName,
                quantity: addonQuantities[add.addonId],
                subtotal: add.addonPrice * addonQuantities[add.addonId],
            })),
        });
        console.log("Saved Receipt:", receipt);

        // Reset the POS form for the next customer
        setSelectedPackage(null);
        setAddonQuantities({});
        setReferenceNumber("");
        setAmountPaid("");
    } catch (err) {
        setError(err.message || "Failed to complete session");
    }

    }
    
    return(
    <>
        <div className="p-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-bold">Welcome to {booth?.boothName}</h1>
                <p className="text-slate-500 bg-gray-200 rounded-lg w-fit p-1">{booth?.boothId} • Assigned Today</p>
            </div>

            <div className="flex flex-col lg:flex-row gap-4 w-full min-h-[380px]">
                <div className="flex flex-col gap-4 flex-2">
                    <div className="border p-4 rounded-xl border-gray-400 flex flex-col gap-4 bg-white">
                        <div>
                            <p className="font-semibold text-xl">Photobooth Packages</p>
                            <p className="text-slate-500">Select a package to start a session</p>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                            {packages.map((pack) => (
                                <PackageCard key={pack.packageId} 
                                pack={pack}
                                isSelected={selectedPackage?.packageId === pack.packageId}
                                onSelect={() => setSelectedPackage(pack)}/>
                            ))}
                        </div>
                    </div>

                    <div className="border border-gray-400 rounded-lg p-4 flex flex-col gap-4 bg-white">
                        <div className="">
                            <p className="text-xl font-semibold">Session Add-Ons</p>
                            <p className="text-slate-500">Optional extras for this session</p>
                        </div>
                        {addOns.map((add) => {
                            const qty = addonQuantities[add.addonId] || 0;
                            return (
                                 <div key={add.addonId} className="flex items-center justify-between border-b-1 border-gray-400 pb-2">
                                    <div>
                                        <p className="font-semibold">{add.addonName}</p>
                                        <p className="text-slate-500">₱{add.addonPrice}.00 each (2 copies)</p>
                                    </div>
                                    <div className="inline-flex items-center border border-gray-300 rounded-lg bg-white overflow-hidden">
                                        <button
                                            type="button"
                                            onClick={() => updateAddonQty(add.addonId, -1)}
                                            disabled={qty === 0}
                                            className="px-2.5 py-1.5 text-slate-600 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition">
                                            <Minus className="w-3.5 h-3.5" />
                                        </button>

                                        <span className="px-3 py-1 text-sm font-medium text-slate-900 min-w-[2rem] text-center select-none">
                                            {qty}
                                        </span>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                updateAddonQty(add.addonId, 1)
                                            }}
                                            className="px-2.5 py-1.5 text-slate-600 hover:bg-gray-100 cursor-pointer transition">
                                            <Plus className="w-3.5 h-3.5" />
                                        </button>
                         
                                    </div>
                                </div>
                                );
                            })}
                    </div>
                </div>

                <div className=" flex-1 border rounded-xl border-gray-400 p-6 bg-white">
                    <div className="flex flex-col gap-1">
                        <h1 className="bg-black p-2 rounded-xl text-white text-xl text-center">Order Summary</h1>
                        <div className="flex flex-col gap-2 mt-4 text-sm">
                            {selectedPackage ? (
                                <div className="flex justify-between">
                                    <p>{selectedPackage.packageName} ({selectedPackage.photoStripsQuantity} strips)</p>
                                    <p className="font-semibold">₱{selectedPackage.packagePrice}.00</p>
                                </div>
                            ) : (
                                <p className="text-slate-400 text-xs">No package selected yet</p>
                            )}
                        </div>

                        <div className="flex flex-col gap-2 mt-2 text-sm border-b-1 border-gray-400 pb-4">
                            {selectedAddOns.length > 0 ? (
                                selectedAddOns.map((add) => {
                                    const qty = addonQuantities[add.addonId];
                                    return (
                                        <div key={add.addonId} className="flex justify-between">
                                            <p>{add.addonName} (x{qty * 2})</p>
                                            <p className="font-semibold">
                                                ₱{((add.addonPrice) * qty)}.00
                                            </p>
                                        </div>
                                    );
                                })
                            ) : (
                                <p className="text-slate-400 text-xs">No add-ons added yet</p>
                            )}
                        </div>

                        <div className="flex items-center justify-between font-semibold text-xl">
                            <p className="">Total</p>
                            <p>₱{total}.00</p>
                        </div>

                        <div className="flex flex-col gap-2 pt-6">
                            <p className="font-semibold">Payment Method</p>
                            <div className="grid grid-cols-3 gap-2">

                                <button className={`${selectedPayment === "Cash" ? "bg-black text-white border-black" : "bg-white text-black border-gray-400 hover:bg-gray-100" } 
                                p-2 border rounded-xl font-semibold duration-300 transition-colors cursor-pointer`}
                                onClick={() => setSelectedPayment("Cash")}>
                                    Cash
                                </button>

                                <button className={`${selectedPayment === "GCash" ? "bg-[#007CFF] text-white border-[#007CFF]" : "bg-white text-black border-gray-400 hover:bg-gray-100"} 
                                p-2 border rounded-xl font-semibold duration-300 transition-colors cursor-pointer`}
                                onClick={() => setSelectedPayment("GCash")}>
                                    
                                    GCash</button>

                                <button className={`${selectedPayment === "Maya" ? "bg-[#50B16B] text-white border-[#50B16B]" : "bg-white text-black border-gray-400 hover:bg-gray-100" } 
                                p-2 border rounded-xl font-semibold duration-300 transition-colors cursor-pointer`}
                                onClick={() => setSelectedPayment("Maya")}>
                                    Maya</button>
                            </div>
                        </div>  

                        <form onSubmit={handleCompleteSession} className="flex flex-col gap-2 mt-2">
                            {error && (
                                <p className="text-red-600 bg-red-50 border border-red-200 p-2 rounded-lg text-xs font-semibold">
                                    {error}
                                </p>
                            )}
                            <div className={`${selectedPayment === "Cash" ? "hidden" : ""} `}>
                                <p>Reference Number</p> 
                                <input
                                type={selectedPayment === "GCash" ? "text" : "number"}
                                value={referenceNumber}
                                onChange={(e) => setReferenceNumber(e.target.value)}
                                placeholder="Reference Number"
                                className="w-full border p-2 rounded-xl border-gray-500"
                                />
                            </div>

                            <div>
                                <p>Amount Paid</p>
                                <input
                                type="number"
                                value={amountPaid}
                                onChange={(e) => setAmountPaid(e.target.value)}
                                placeholder="Enter amount paid"
                                className="w-full border p-2 rounded-xl border-gray-500"
                                />
                            </div>

                            <button className="p-2 bg-black rounded-xl text-white cursor-pointer" type="submit">
                            Complete Session & Issue Receipt</button>
                        </form> 
                    </div> 
                </div>
            </div>

            {receiptData && (<DigitalReceipt onClose={() => setReceiptData(false)} data={receiptData}/> )}
        </div>
    </>
    )
}