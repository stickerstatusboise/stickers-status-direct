/**
 * Starter catalog. Vehicle years are real model years to be double-checked by the owner; every product, template,
 * measurement and price is a DEMO placeholder (is_demo) and can't be bought through a live checkout.
 */
import type { RawPiece } from "@/lib/art/geometry";

export const TESLA = [
  { slug: "model-y", name: "Model Y", intro: "The one you see everywhere. Make sure nobody mistakes yours.", gens: [["Original", 2020, 2025], ["Refreshed", 2026, 2026]], trims: ["Rear-Wheel Drive", "Long Range", "Performance"] },
  { slug: "model-3", name: "Model 3", intro: "Clean lines, plenty of black trim, and a frunk that deserves better than bare plastic.", gens: [["Original", 2017, 2023], ["Highland", 2024, 2026]], trims: ["Rear-Wheel Drive", "Long Range", "Performance"] },
  { slug: "model-s", name: "Model S", intro: "The flagship sedan, finished the way you would have ordered it.", gens: [["Original", 2012, 2020], ["Refreshed", 2021, 2026]], trims: ["All-Wheel Drive", "Plaid"] },
  { slug: "model-x", name: "Model X", intro: "Falcon wing doors put your door jambs on display. Give people something to look at.", gens: [["Original", 2016, 2020], ["Refreshed", 2021, 2026]], trims: ["All-Wheel Drive", "Plaid"] },
  { slug: "cybertruck", name: "Cybertruck", intro: "Flat panels, hard edges, and a powered frunk made for a graphic.", gens: [["", 2024, 2026]], trims: ["All-Wheel Drive", "Cyberbeast"] },
] as const;
export const FUTURE_MAKES = ["Rivian", "Lucid", "Ford", "Chevrolet", "Hyundai", "Kia", "Polestar", "Porsche", "BMW"];

export const LOCATIONS = [
  { slug: "frunk-skins", name: "Frunk skins", singular: "Frunk skin", tagline: "The trim around your front trunk", scene: "frunk", status: "active", description: "Pop the frunk on most EVs and you get a wide frame of plain plastic. A frunk skin covers that trim edge to edge, cut around the latch and hinges, and leaves the tub itself untouched." },
  { slug: "b-pillar-skins", name: "B-pillar skins", singular: "B-pillar skin", tagline: "Between the front and rear windows", scene: "b-pillar", status: "active", description: "The gloss panel between your side windows is one of the most visible spots on the car. Our kits are cut for each side, with clear openings so cameras and sensors stay uncovered." },
  { slug: "door-jamb-skins", name: "Door jamb skins", singular: "Door jamb skin", tagline: "The reveal when a door opens", scene: "door-jamb", status: "active", description: "Closed doors, nobody knows. Open one and it's the first thing people see. Buy a single door or a complete kit for the whole car." },
  { slug: "interior-skins", name: "Interior skins", singular: "Interior skin", tagline: "Dash, console and door trim", scene: "interior", status: "coming_soon", description: "Dash trim, center console and door panels are on our measuring list." },
  { slug: "exterior-accents", name: "More exterior accents", singular: "Exterior accent", tagline: "Charge port, rear trunk trim, door sills", scene: "exterior", status: "coming_soon", description: "Charge port doors, rear trunk trim and door sills are being measured next." },
] as const;

export const MATERIALS = [
  { name: "Gloss", finish: "Cast vinyl + gloss laminate", description: "Deepest color. Closest match to factory gloss trim.", priceDeltaCents: 0 },
  { name: "Matte", finish: "Cast vinyl + matte laminate", description: "No reflections. Hides fingerprints well.", priceDeltaCents: 0 },
];

/** [name, collection, pattern, featured, surcharge, tags, description, variants: [name, colors][]] */
export const DESIGNS: [string, string, string, boolean, number, string, string, [string, string[]][]][] = [
  ["Live Wire", "lightning", "lightning", true, 0, "electric bolt storm", "Branching bolts running the full height of the panel.", [["Electric", ["#080808", "#FFE500", "#FFFFFF"]], ["Ice", ["#060B16", "#3BA7FF", "#FFFFFF"]], ["Ultraviolet", ["#0C0614", "#A855F7", "#F5E9FF"]]]],
  ["Contour", "topographic", "topo", true, 0, "map lines outdoors", "Topographic lines with every fifth contour picked out in color.", [["Volt", ["#080808", "#3D3D3D", "#FFE500"]], ["Trail", ["#1E2A22", "#4F6B57", "#D9C9A3"]], ["Blueprint", ["#0B2545", "#2C5282", "#E2ECF7"]]]],
  ["Alpenglow", "mountains", "ridgeline", true, 0, "sunset peaks outdoors", "Layered ridgelines under a low sun.", [["Dusk", ["#F29F58", "#FFE9B8", "#AB4459", "#6B2C55", "#441752", "#1B1833"]], ["Midnight", ["#101826", "#E7ECF3", "#33465E", "#24344A", "#172335", "#0B131F"]], ["Evergreen", ["#DCE5D8", "#FFFFFF", "#8FA998", "#567A66", "#2F5241", "#152B21"]]]],
  ["Woodline", "camouflage", "camo", true, 0, "camo army outdoors", "Soft-edged camo at a scale that reads on small panels.", [["Forest", ["#3A4030", "#6B6B47", "#22251C", "#8E8A66"]], ["Blackout", ["#1B1B1B", "#2C2C2C", "#0C0C0C", "#3D3D3D"]], ["Desert", ["#C6AE86", "#A78A5E", "#E0CFAD", "#7C6442"]]]],
  ["Bitmap", "camouflage", "digital", false, 0, "digital pixel camo", "Hard-edged digital camo.", [["Volt", ["#0C0C0C", "#2A2A2A", "#8C8C8C", "#FFE500"]], ["Arctic", ["#E8EDF1", "#B6C2CC", "#7F8F9C", "#3F4C57"]]]],
  ["Old Glory", "american", "stars", true, 0, "usa flag stars stripes patriotic", "Stars, diagonal stripes and a little wear.", [["Classic", ["#14161C", "#B3202A", "#1B2A4A", "#F2EFE6"]], ["Subdued", ["#0E0E0E", "#3A3A3A", "#1E1E1E", "#9A9A9A"]]]],
  ["Lone Star", "states", "lonestar", false, 0, "texas state star", "Texas-inspired: one star, three blocks, no clutter.", [["Classic", ["#F2EFE6", "#1B2A4A", "#B3202A", "#F2EFE6"]], ["Blackout", ["#4A4A4A", "#0C0C0C", "#1F1F1F", "#D8D8D8"]]]],
  ["Gem State", "states", "gemstate", false, 0, "idaho gems state", "Idaho-inspired cut stones, from our home shop.", [["Star Garnet", ["#1A0A12", "#7A1838", "#B3305A", "#E58AA5"]], ["Opal", ["#0E1A24", "#1F6F8B", "#2FA4A9", "#8AD6CC"]]]],
  ["Weave", "carbon-fiber", "carbon", true, 0, "carbon fiber twill", "A printed 2×2 twill look.", [["Black", ["#0B0B0B", "#242424", "#6A6A6A"]], ["Volt", ["#0B0B0B", "#2B2808", "#FFE500"]], ["Blue", ["#060B14", "#12263F", "#3F7FBF"]]]],
  ["Hive", "geometric", "hex", false, 0, "hexagon honeycomb tech", "Tight hexagons with random cells lit up.", [["Volt", ["#080808", "#1C1C1C", "#2C2C2C", "#FFE500"]], ["Ember", ["#120606", "#2A0F0F", "#4A1A14", "#FF5A1F"]]]],
  ["Shard", "geometric", "facets", false, 0, "low poly triangles", "Low-poly facets from edge to edge.", [["Graphite", ["#101010", "#1E1E1E", "#2E2E2E", "#454545", "#FFE500"]], ["Lagoon", ["#06283D", "#1363DF", "#47B5FF", "#0B4C6F", "#DFF6FF"]]]],
  ["Back Alley", "graffiti", "graffiti", true, 500, "street art spray paint", "Sprayed lines, drips and stars.", [["Neon", ["#0A0A0A", "#FF2E88", "#00E0C6", "#FFE500", "#7B4DFF"]], ["Mono", ["#101010", "#F2F2F2", "#8A8A8A", "#4E4E4E"]]]],
  ["The Volties", "cartoon", "volties", true, 500, "cute characters battery plug fun", "Our own cartoon crew: a bolt, a battery and a plug.", [["Pool", ["#1FB5B0", "#0A0A0A", "#FFE500", "#FF6B5E", "#FFFFFF"]], ["Night Shift", ["#1A1430", "#0A0A0A", "#FFE500", "#7CE0C3", "#FF9EC4"]]]],
  ["Deep Field", "space", "galaxy", true, 0, "galaxy nebula stars", "Nebula clouds and a dense star field.", [["Violet", ["#07060F", "#6D28D9", "#DB2777", "#2563EB"]], ["Teal", ["#030B10", "#0E7490", "#0D9488", "#4338CA"]]]],
  ["Mainboard", "geometric", "circuit", false, 0, "circuit tech traces", "Circuit traces with a few live ones.", [["Volt", ["#0A0A0A", "#343434", "#FFE500"]], ["Classic", ["#062B1D", "#1C6B48", "#E8C15A"]]]],
  ["Pit Lane", "motorsport", "motorsport", true, 0, "racing stripes checkered", "Raked race stripes breaking into checks.", [["Volt", ["#0B0B0B", "#2A2A2A", "#FFE500", "#D9D9D9"]], ["Endurance", ["#F4F1EA", "#1D4E89", "#E4572E", "#11151C"]]]],
  ["Night Garden", "floral", "floral", false, 0, "flowers botanical", "Loose blooms on a dark ground.", [["Rose", ["#101418", "#3E6B57", "#E8657A", "#F4B6A6", "#FFE3C2"]], ["Bluebell", ["#F3EFE7", "#6B8F71", "#4A6FA5", "#A6B1E1", "#DCD6F7"]]]],
  ["Leopard", "animal-prints", "leopard", false, 0, "leopard cat print", "Hand-irregular rosettes, not a repeat tile.", [["Natural", ["#D9A65A", "#A66B2B", "#1C120A"]], ["Snow", ["#E9E9E6", "#B5B5B2", "#2A2A2A"]], ["Volt", ["#FFE500", "#C7B200", "#0A0A0A"]]]],
  ["Tiger", "animal-prints", "tiger", false, 0, "tiger stripes", "Stripes closing in from both sides.", [["Bengal", ["#E8781E", "#120C08", "#120C08"]], ["Ghost", ["#F0F0EE", "#1A1A1A", "#1A1A1A"]]]],
  ["Undertow", "abstract", "flow", false, 0, "waves flowing abstract", "Overlapping currents of flat color.", [["Reef", ["#0D1B2A", "#1B4965", "#5FA8D3", "#CAE9FF", "#FFE500"]], ["Clay", ["#2B1D16", "#7F4F3A", "#C98B6B", "#EBCFB2", "#3F5E5A"]]]],
  ["First Snow", "seasonal", "frost", false, 0, "christmas winter snowflake holiday", "Drawn snowflakes at every size.", [["Night", ["#123047", "#FFFFFF", "#8FC9E8"]], ["Red", ["#8E1B22", "#FFFFFF", "#F3C9C9"]]]],
  ["Ugly Sweater", "seasonal", "sweater", false, 0, "christmas knit holiday", "Every stitch of the office party classic.", [["Red", ["#8E1B22", "#FFFFFF", "#D9B65D"]], ["Volt", ["#0E0E0E", "#FFE500", "#8A8A8A"]]]],
  ["Pinline", "minimalist", "pinline", false, 0, "simple lines clean", "Fine diagonals with an occasional bright one.", [["Volt", ["#0A0A0A", "#262626", "#FFE500"]], ["Paper", ["#EFEDE8", "#D2CFC7", "#1A1A1A"]]]],
  ["Seventy-Six", "retro", "sunset", true, 0, "70s vintage stripes rainbow", "Fat seventies arcs.", [["Rust", ["#F6E7C1", "#E2711D", "#C1440E", "#7A1F1F", "#F2B134"]], ["Aqua", ["#F3EBD8", "#2A9D8F", "#1D6F72", "#E9C46A", "#E76F51"]]]],
];

export const COLLECTIONS: [string, string, string][] = [
  ["lightning", "Lightning", "Bolts, arcs and storms."],
  ["camouflage", "Camouflage", "Woodland, digital and blackout."],
  ["topographic", "Topographic maps", "Contour lines for people who get outside."],
  ["american", "American patriotism", "Stars and stripes."],
  ["states", "State-inspired", "Designs with a home town."],
  ["mountains", "Mountain landscapes", "Ridgelines at every hour."],
  ["carbon-fiber", "Carbon fiber", "The printed twill look."],
  ["geometric", "Geometric patterns", "Hexes, facets and circuits."],
  ["graffiti", "Graffiti", "Loud on purpose."],
  ["cartoon", "Original cartoons", "Characters drawn in-house."],
  ["space", "Space and galaxy", "Nebulae and star fields."],
  ["motorsport", "Motorsport", "Stripes, checks and rake."],
  ["floral", "Floral patterns", "Blooms, light and dark."],
  ["animal-prints", "Animal prints", "Leopard and tiger."],
  ["abstract", "Abstract art", "Color and movement."],
  ["seasonal", "Christmas and seasonal", "Here for a few weeks, then gone."],
  ["minimalist", "Minimalist patterns", "Quiet until you look twice."],
  ["retro", "Retro designs", "Borrowed from the seventies."],
];

const rr = (x: number, y: number, w: number, h: number, r: number) => `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
const dot = (x: number, y: number, r: number) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;

/** DEMO shapes only: believable outlines, not measurements of any real car. `k` varies the size per vehicle. */
export function demoTemplate(scene: "frunk" | "b-pillar" | "door-jamb", k: number): { widthMm: number; heightMm: number; pieces: RawPiece[] } {
  const s = (v: number) => Math.round(v * k * 10) / 10;
  if (scene === "frunk") {
    const W = s(1180), H = s(780), a = s(70), gap = 8, cw = s(250);
    const L = `M${s(30)} ${s(150)}Q${s(24)} ${s(60)} ${s(110)} ${s(46)}L${s(300)} ${s(20)}V${s(20) + a}L${s(190)} ${s(128)}Q${s(140)} ${s(134)} ${s(138)} ${s(190)}L${s(120)} ${s(560)}Q${s(120)} ${s(610)} ${s(170)} ${s(622)}L${s(300)} ${s(645)}V${s(760)}L${s(140)} ${s(735)}Q${s(20)} ${s(712)} ${s(16)} ${s(600)}Z`;
    const mirror = L.replace(/([MLQ])([\d.]+) ([\d.]+)(?: ([\d.]+) ([\d.]+))?/g, (_m, c, x1, y1, x2, y2) => `${c}${Math.round((W - x1) * 10) / 10} ${y1}${x2 ? ` ${Math.round((W - x2) * 10) / 10} ${y2}` : ""}`);
    return { widthMm: W, heightMm: H, pieces: [
      { key: "driver-rail", label: "Driver side rail", side: "left", cut: L, openings: [{ label: "Hinge bolt", d: dot(s(78), s(330), s(13)) }] },
      { key: "passenger-rail", label: "Passenger side rail", side: "right", cut: mirror, openings: [{ label: "Hinge bolt", d: dot(W - s(78), s(330), s(13)) }] },
      { key: "cowl", label: "Rear cowl panel", side: "center", cut: `M${s(300) + gap} ${s(20)}Q${W / 2} ${s(2)} ${W - s(300) - gap} ${s(20)}V${s(20) + a}Q${W / 2} ${s(72)} ${s(300) + gap} ${s(20) + a}Z`, openings: [] },
      { key: "latch", label: "Front latch panel", side: "center", cut: `M${s(300) + gap} ${s(645)}Q${W / 2} ${s(668)} ${W - s(300) - gap} ${s(645)}V${s(760)}Q${W / 2} ${s(778)} ${s(300) + gap} ${s(760)}Z`, openings: [{ label: "Latch", d: rr(W / 2 - cw / 4, s(684), cw / 2, s(48), 12) }] },
    ] };
  }
  if (scene === "b-pillar") {
    const h = s(470), w = s(118), W = w * 2 + 90, lean = s(26);
    const one = (x: number, m: 1 | -1) => { const p = (u: number) => Math.round((m === 1 ? x + u : x + w - u) * 10) / 10; return `M${p(lean)} 20L${p(w - 6)} 16Q${p(w)} 16 ${p(w)} 24L${p(w - lean * 0.6)} ${h - 8}Q${p(w - lean * 0.7)} ${h} ${p(w - lean)} ${h}L${p(8)} ${h}Q${p(0)} ${h} ${p(1)} ${h - 10}L${p(lean - 6)} 28Q${p(lean - 5)} 20 ${p(lean)} 20Z`; };
    const cam = (x: number) => rr(x + w / 2 - 17, s(150), 34, 40, 10);
    return { widthMm: W, heightMm: h + 20, pieces: [
      { key: "driver", label: "Driver side", side: "left", cut: one(20, 1), openings: [{ label: "Camera", d: cam(20) }] },
      { key: "passenger", label: "Passenger side", side: "right", cut: one(w + 70, -1), openings: [{ label: "Camera", d: cam(w + 70) }] },
    ] };
  }
  const h = s(620), w = s(150), step = w + 40;
  const names = [["front-driver", "Front driver door", "left"], ["front-passenger", "Front passenger door", "right"], ["rear-driver", "Rear driver door", "left"], ["rear-passenger", "Rear passenger door", "right"]] as const;
  return { widthMm: step * 4 + 40, heightMm: h + 40, pieces: names.map(([key, label, side], i) => {
    const x = 40 + i * step - (side === "right" ? 0 : 0);
    return { key, label, side, cut: `M${x + 14} 20H${x + w - 30}Q${x + w} 20 ${x + w} 54V${s(300)}L${x + w - 26} ${s(360)}V${h - 40}Q${x + w - 28} ${h} ${x + w - 70} ${h}H${x + 14}Q${x} ${h} ${x} ${h - 14}V34Q${x} 20 ${x + 14} 20Z`, openings: [{ label: "Striker", d: rr(x + 38, s(210), 44, 74, 10) }, { label: "Bolt", d: dot(x + 60, s(470), 11) }] };
  }) };
}
