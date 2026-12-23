import { useId, type ReactNode } from "react";

/**
 * Illustrated stand-ins for product photography. Each scene shows exactly where the skin goes and can wear any design.
 * Upload real photos in admin and these step aside.
 */
export type SceneKind = "frunk" | "b-pillar" | "door-jamb" | "interior" | "exterior";
interface Props { kind: SceneKind; /** Image URL, or SVG content (studio). Empty = factory plastic. */ art?: string | ReactNode; title?: string; className?: string; fit?: "slice" | "meet"; glow?: boolean }

const SKIN: Record<SceneKind, string[]> = {
  // The frunk surround: outer frame minus the tub, with the latch left clear
  frunk: ["M318 372Q322 342 352 338Q600 312 848 338Q878 342 882 372L940 592Q946 628 910 634Q600 668 290 634Q254 628 260 592ZM392 402Q396 384 416 382Q600 366 784 382Q804 384 808 402L844 552Q848 574 824 577Q600 598 376 577Q352 574 356 552ZM556 606H644Q652 606 652 614V630Q652 638 644 638H556Q548 638 548 630V614Q548 606 556 606Z"],
  "b-pillar": ["M548 176L646 170L628 520L506 524ZM578 262Q578 252 588 252H606Q616 252 616 262V290Q616 300 606 300H588Q578 300 578 290Z"],
  "door-jamb": ["M566 96L668 100L676 548Q676 590 640 596L560 600ZM600 300H640V372H600ZM596 470A13 13 0 1 0 622 470A13 13 0 1 0 596 470Z", "M676 604L1200 654V712L668 652Z"],
  interior: ["M20 366Q240 336 446 330V378Q240 386 20 418Z","M808 330Q1000 336 1180 366V418Q1000 386 808 378Z"],
  exterior: ["M470 250H700Q724 250 730 274L748 430Q750 456 724 456H476Q450 456 452 430L446 274Q446 250 470 250Z"],
};
const BOX: Record<SceneKind, [number, number, number, number]> = { frunk: [240, 300, 720, 370], "b-pillar": [490, 160, 170, 374], "door-jamb": [540, 80, 670, 640], interior: [10, 320, 1180, 110], exterior: [440, 240, 320, 226] };

export function Scene({ kind, art, title, className, fit = "slice", glow }: Props) {
  const u = useId().replace(/[^a-zA-Z0-9]/g, ""), id = (s: string) => `${u}${s}`, url = (s: string) => `url(#${u}${s})`;
  const [x, y, w, h] = BOX[kind], skin = SKIN[kind].join("");
  return (
    <svg viewBox="0 0 1200 750" preserveAspectRatio={`xMidYMid ${fit}`} className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={id("room")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#15171a" /><stop offset="0.6" stopColor="#0b0c0d" /><stop offset="1" stopColor="#050505" /></linearGradient>
        <linearGradient id={id("paint")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5b6067" /><stop offset="0.18" stopColor="#2c3035" /><stop offset="0.7" stopColor="#14161a" /><stop offset="1" stopColor="#0a0b0d" /></linearGradient>
        <linearGradient id={id("side")} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#0c0d0f" /><stop offset="0.35" stopColor="#3a3f46" /><stop offset="0.65" stopColor="#22262b" /><stop offset="1" stopColor="#0c0d0f" /></linearGradient>
        <linearGradient id={id("glass")} x1="0" y1="0" x2="0.8" y2="1"><stop offset="0" stopColor="#39424c" /><stop offset="0.4" stopColor="#12161a" /><stop offset="1" stopColor="#07090b" /></linearGradient>
        <linearGradient id={id("sheen")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.34" /><stop offset="0.32" stopColor="#fff" stopOpacity="0.02" /><stop offset="0.62" stopColor="#000" stopOpacity="0.12" /><stop offset="1" stopColor="#000" stopOpacity="0.5" /></linearGradient>
        <radialGradient id={id("volt")}><stop offset="0" stopColor="#FFE500" stopOpacity="0.4" /><stop offset="1" stopColor="#FFE500" stopOpacity="0" /></radialGradient>
        <radialGradient id={id("lamp")}><stop offset="0" stopColor="#dfe9f5" stopOpacity="0.5" /><stop offset="1" stopColor="#dfe9f5" stopOpacity="0" /></radialGradient>
        <clipPath id={id("skin")}><path d={skin} clipRule="evenodd" /></clipPath>
      </defs>
      <rect width="1200" height="750" fill={url("room")} />

      {kind === "frunk" && <>
        <ellipse cx="600" cy="20" rx="720" ry="180" fill={url("lamp")} opacity="0.55" />
        {[250, 470, 730, 950].map((v) => <rect key={v} x={v - 70} y="22" width="140" height="7" rx="3" fill="#e9f0f7" opacity="0.75" />)}
        {glow && <><ellipse cx="130" cy="690" rx="420" ry="150" fill={url("volt")} /><ellipse cx="1080" cy="690" rx="420" ry="150" fill={url("volt")} /></>}
        {/* windshield + far fenders */}
        <path d="M352 300Q600 272 848 300L878 344H322Z" fill="#08090a" />
        {/* open hood, seen from below */}
        <path d="M262 62Q600 22 938 62Q966 66 960 96L882 300Q876 318 852 318Q600 292 348 318Q324 318 318 300L240 96Q234 66 262 62Z" fill={url("paint")} />
        <path d="M290 84Q600 48 910 84L842 284Q600 262 358 284Z" fill="#101215" />
        <path d="M340 108Q600 78 860 108L812 256Q600 238 388 256Z" fill="none" stroke="#2f3439" strokeWidth="10" strokeLinejoin="round" />
        <path d="M470 98L500 246M730 98L700 246M600 90V242" stroke="#24282d" strokeWidth="9" />
        <path d="M262 62Q600 22 938 62" fill="none" stroke="#aeb8c4" strokeWidth="2.5" opacity="0.8" />
        <path d="M352 318L330 366M848 318L870 366" stroke="#3b4148" strokeWidth="9" strokeLinecap="round" />
        {/* fenders and nose */}
        <path d="M300 340Q210 352 150 430Q92 516 84 640L90 750H1110L1116 640Q1108 516 1050 430Q990 352 900 340L960 600Q966 652 916 660Q600 696 284 660Q234 652 240 600Z" fill={url("paint")} />
        <path d="M300 340Q210 352 150 430Q92 516 84 640" fill="none" stroke="#c4ced9" strokeWidth="2.5" opacity="0.7" />
        <path d="M900 340Q990 352 1050 430Q1108 516 1116 640" fill="none" stroke="#c4ced9" strokeWidth="2.5" opacity="0.7" />
        <path d="M112 596Q150 556 232 604Q240 622 226 630Q160 634 112 624Z" fill="#0a0b0c" /><path d="M122 602Q156 572 220 608" fill="none" stroke="#f4f8ff" strokeWidth="6" strokeLinecap="round" />
        <path d="M1088 596Q1050 556 968 604Q960 622 974 630Q1040 634 1088 624Z" fill="#0a0b0c" /><path d="M1078 602Q1044 572 980 608" fill="none" stroke="#f4f8ff" strokeWidth="6" strokeLinecap="round" />
        <path d="M170 706Q600 748 1030 706" fill="none" stroke="#050505" strokeWidth="10" />
        {/* the tub */}
        <path d="M250 604L318 366Q322 338 352 334Q600 308 848 334Q878 338 882 366L950 604Q956 638 912 644Q600 678 288 644Q244 638 250 604Z" fill="#060607" />
        <path d="M392 402Q396 384 416 382Q600 366 784 382Q804 384 808 402L844 552Q848 574 824 577Q600 598 376 577Q352 574 356 552Z" fill="#0d0e10" />
        <path d="M420 424Q600 406 780 424L806 530Q600 552 394 530Z" fill="#17191c" /><path d="M420 424L394 530M780 424L806 530" stroke="#000" strokeWidth="3" />
      </>}

      {kind === "b-pillar" && <>
        <path d="M0 150Q420 70 760 92Q1010 108 1200 190V750H0Z" fill={url("paint")} />
        <path d="M0 150Q420 70 760 92Q1010 108 1200 190" fill="none" stroke="#cfd8e2" strokeWidth="3" opacity="0.8" />
        <path d="M0 196Q330 128 542 134L494 536L0 552Z" fill={url("glass")} />
        <path d="M660 128Q960 138 1200 232V516L640 532Z" fill={url("glass")} />
        <path d="M60 520L250 168M110 518L296 160" stroke="#fff" strokeWidth="16" opacity="0.05" /><path d="M820 512L900 172" stroke="#fff" strokeWidth="30" opacity="0.05" />
        <path d="M0 556L1200 520V540L0 578Z" fill="#050505" />
        <path d="M542 132L660 126L640 534L492 538Z" fill="#060607" />
        <path d="M500 566L488 750M642 560L668 750" stroke="#050607" strokeWidth="5" />
        <path d="M0 640Q600 580 1200 610" fill="none" stroke="#7b8691" strokeWidth="2" opacity="0.6" />
        <rect x="300" y="618" width="150" height="20" rx="9" fill="#0b0c0e" /><rect x="880" y="606" width="150" height="20" rx="9" fill="#0b0c0e" />
        <rect x="578" y="252" width="38" height="48" rx="10" fill="#000" /><circle cx="597" cy="276" r="11" fill="#15191d" stroke="#333b43" strokeWidth="2" /><circle cx="593" cy="272" r="3" fill="#8fa2b5" />
      </>}

      {kind === "door-jamb" && <>
        {/* open door on the left */}
        <path d="M20 60Q250 20 468 58L500 700L20 740Z" fill={url("side")} /><path d="M52 92Q250 62 440 92L452 340L52 360Z" fill={url("glass")} />
        <path d="M54 400L456 380L468 650L54 690Z" fill="#101215" /><rect x="90" y="450" width="330" height="58" rx="12" fill="#1c1f23" /><path d="M130 480H270" stroke="#4a5159" strokeWidth="8" strokeLinecap="round" /><path d="M90 560Q260 540 430 556L434 620Q260 612 92 636Z" fill="#08090a" />
        <path d="M468 58L500 700" stroke="#a9b4c0" strokeWidth="3" opacity="0.7" />
        {/* cabin */}
        <path d="M690 60Q940 60 1200 120V650L690 600Z" fill="#070809" />
        <path d="M850 210Q900 150 1000 168Q1050 178 1052 240L1070 440L1190 470V600L800 560Q790 500 850 470Z" fill="#1d2024" /><path d="M886 236Q940 200 1010 214L1030 440L880 462Z" fill="#26292e" /><path d="M900 300L1014 290M896 360L1020 348" stroke="#15171a" strokeWidth="4" />
        <path d="M548 40Q880 0 1200 70V130Q900 70 690 76L684 610L1200 660V750H520Z" fill={url("paint")} />
        <path d="M548 40Q880 0 1200 70" fill="none" stroke="#cfd8e2" strokeWidth="3" opacity="0.75" />
        <path d="M694 78L688 604" stroke="#050505" strokeWidth="12" />
        <path d="M600 300H640V372H600Z" fill="#050506" /><path d="M612 316H630V356H612" fill="none" stroke="#9ba5af" strokeWidth="6" /><circle cx="609" cy="470" r="9" fill="#6e7780" />
      </>}

      {kind === "interior" && <>
        <path d="M0 0H1200V300Q600 250 0 300Z" fill={url("glass")} /><path d="M0 300Q600 250 1200 300V750H0Z" fill="#101215" />
        <path d="M0 300Q600 250 1200 300V350Q600 306 0 350Z" fill="#1c1f23" />
        <rect x="462" y="258" width="330" height="206" rx="14" fill="#050607" stroke="#3b424a" strokeWidth="4" /><path d="M480 276H640V446H480Z" fill="#171d22" /><path d="M500 420L540 340L574 380L620 300" fill="none" stroke="#FFE500" strokeWidth="4" /><rect x="656" y="284" width="116" height="20" fill="#2a3037" /><rect x="656" y="316" width="84" height="14" fill="#20262b" />
        <circle cx="250" cy="500" r="150" fill="none" stroke="#24282d" strokeWidth="30" /><path d="M116 500H384M250 510V640" stroke="#24282d" strokeWidth="28" /><circle cx="250" cy="506" r="42" fill="#1a1d21" />
        <path d="M480 560H760L800 750H440Z" fill="#1a1d21" /><rect x="520" y="590" width="90" height="120" rx="18" fill="#08090a" /><rect x="636" y="590" width="90" height="120" rx="18" fill="#08090a" />
      </>}

      {kind === "exterior" && <>
        <path d="M0 130Q500 60 1200 150V750H0Z" fill={url("paint")} /><path d="M0 130Q500 60 1200 150" fill="none" stroke="#cfd8e2" strokeWidth="3" opacity="0.7" />
        <path d="M820 180Q1040 190 1200 250V330Q1020 262 820 262Z" fill="#7a0f16" /><path d="M832 200Q1040 206 1200 270" fill="none" stroke="#ff3b45" strokeWidth="6" />
        <path d="M0 600Q400 560 760 750H0Z" fill="#070809" /><path d="M0 600Q400 560 760 750" fill="none" stroke="#3b424a" strokeWidth="6" />
        <path d="M430 230H740L768 476H434Z" fill="#050607" /><path d="M430 520H700" stroke="#0a0b0c" strokeWidth="6" />
      </>}

      {/* the skin */}
      {art ? <g clipPath={url("skin")}>
        {typeof art === "string" ? <image href={art} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid slice" /> : <svg x={x} y={y} width={w} height={h} overflow="visible">{art}</svg>}
        <rect x={x} y={y} width={w} height={h} fill={url("sheen")} />
      </g> : <><path d={skin} fillRule="evenodd" fill="#1b1c1e" /><path d={skin} fillRule="evenodd" fill={url("sheen")} opacity="0.45" /></>}
      <path d={skin} fillRule="evenodd" fill="none" stroke={art ? "#fff" : "#3a3d40"} strokeOpacity={art ? 0.45 : 1} strokeWidth="1.6" />
    </svg>
  );
}
