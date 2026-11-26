


export default function PackageCard({ pack, isSelected, onSelect }) {
    return(
        <>
            <div 
                onClick={onSelect}
                className={`relative rounded-xl bg-[#0b1324] text-white flex flex-col justify-center items-center p-4 gap-2 cursor-pointer transition 
                    ${isSelected ? "border-2 border-emerald-300 ring-2 ring-emerald-300/30" : "border border-transparent" }`}>

                {isSelected && (
                    <span className="self-end bg-emerald-200 text-emerald-950 text-xs font-semibold px-3 py-0.5 rounded-full absolute top-5">
                        Selected ✓
                    </span>
                )}

                <p className="text-xl">{pack.packageName}</p>
                <p className="text-4xl font-semibold">₱{pack.packagePrice}.00</p>
                <p>{pack.photoStripsQuantity} photostrips</p>
                
                {!isSelected && (
                    <button
                        type="button"
                        onClick={onSelect}
                        className="bg-white text-black p-2 rounded-lg w-full mt-6 cursor-pointer hover:bg-gray-100 transition font-medium text-sm">
                        Select package
                    </button>
                )}
            </div>
        </>
    )
}