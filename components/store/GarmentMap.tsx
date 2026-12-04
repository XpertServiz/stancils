import { GARMENTS, placesFor, type ArtSize, type Garment } from "@/lib/cyber-art";

/** Flat drawings of each garment (front and back), matching the owner's placement maps. */
const TEE = "118,384 157,369 178,381 216,381 238,369 277,384 302,436 262,453 249,423 249,588 146,588 146,423 132,453 93,436";
const SHIRT = "121,386 157,369 178,381 216,381 238,369 274,386 299,540 267,548 249,447 249,588 146,588 146,447 128,548 96,540";
const HOODIE = "121,822 157,805 197,833 238,805 274,822 299,976 267,984 249,883 249,1024 146,1024 146,883 128,984 96,976";
const HOOD = "162,805 165,783 178,769 218,769 231,783 233,805 197,833";
const PANTS = "143,780 252,780 261,838 252,1029 207,1029 197,884 188,1029 143,1029 134,838";

function Drawing({ g, view }: { g: Garment; view: "front" | "back" }) {
  const body = "fill-[#eef0ea] stroke-[#83938b]";
  const part = "fill-[#dfe5df] stroke-[#83938b]";
  const seam = "fill-none stroke-[#a3b0a9]";
  if (g === "tshirt") return <polygon points={TEE} className={body} />;
  if (g === "shirt")
    return (
      <>
        <polygon points={SHIRT} className={body} />
        {view === "front" ? <path d="M157 369 175 414 197 397 220 414 238 369M197 397V588" className={seam} /> : <path d="M150 408H245" className={seam} />}
        <path d="M100 517 132 523M263 523 295 517" className={seam} />
      </>
    );
  if (g === "hoodie")
    return (
      <>
        <polygon points={HOODIE} className={body} />
        <polygon points={HOOD} className={part} />
        {view === "front" && <polygon points="168,953 227,953 238,990 157,990" className={part} />}
        <path d="M100 953 132 959M263 959 295 953" className={seam} />
      </>
    );
  return (
    <>
      <polygon points={PANTS} className={body} />
      <path d="M137 802H258M197 802V884" className={seam} />
      {view === "front" ? <path d="M164 802 143 822M231 802 252 822" className={seam} /> : <path d="M148 813H182V840L165 852 148 840ZM213 813H247V840L230 852 213 840Z" className={part} />}
    </>
  );
}

export function GarmentMap({ garment, size, selected, flagged, onToggle }: { garment: Garment; size: ArtSize | ""; selected: number[]; flagged: number[]; onToggle: (n: number) => void }) {
  const g = GARMENTS[garment];
  return (
    <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 sm:gap-4">
      {(["front", "back"] as const).map((view) => (
        <figure key={view} className="rounded-xl border border-line bg-white p-2">
          <svg viewBox={g.viewBox} className="h-auto w-full" role="group" aria-label={`${g.name}, ${view} view`} strokeWidth={1}>
            <Drawing g={garment} view={view} />
            {placesFor(garment, size).filter((p) => p.view === view).map((p) => {
              const on = selected.includes(p.n);
              const bad = flagged.includes(p.n);
              return (
                <g
                  key={p.n} role="checkbox" aria-checked={on} aria-label={`${p.n} ${p.label}`} tabIndex={0}
                  className="group cursor-pointer outline-none"
                  onClick={() => onToggle(p.n)}
                  onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); onToggle(p.n); } }}
                >
                  <circle cx={p.x} cy={p.y} r={13} className="fill-transparent stroke-transparent group-focus-visible:stroke-[#1d2b25]" />
                  <circle cx={p.x} cy={p.y} r={10.5} strokeWidth={2} className={`transition ${bad ? "fill-[#b3382c] stroke-[#b3382c]" : on ? "fill-[#c9a24b] stroke-[#10231c]" : "fill-[#1f4a3c] stroke-white group-hover:fill-[#2f6a56]"}`} />
                  <text x={p.x} y={p.y + 3.4} textAnchor="middle" className={`pointer-events-none select-none ${p.n > 99 ? "text-[7px]" : "text-[10px]"} font-bold ${on && !bad ? "fill-[#10231c]" : "fill-white"}`}>{p.n > 99 ? p.n - 100 : p.n}</text>
                </g>
              );
            })}
          </svg>
          <figcaption className="mt-1 text-center text-[11px] font-bold uppercase tracking-[.12em] text-ink3">{view}</figcaption>
        </figure>
      ))}
    </div>
  );
}
