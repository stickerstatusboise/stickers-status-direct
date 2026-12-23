declare module "clipper-lib" {
  type Pt = { X: number; Y: number };
  const lib: {
    Clipper: new () => { AddPaths(p: Pt[][], type: number, closed: boolean): void; Execute(op: number, out: Pt[][], a: number, b: number): boolean };
    ClipperOffset: new (miter: number, arc: number) => { AddPaths(p: Pt[][], join: number, end: number): void; Execute(out: Pt[][], delta: number): void };
    PolyType: { ptSubject: number; ptClip: number };
    ClipType: { ctDifference: number };
    PolyFillType: { pftNonZero: number };
    JoinType: { jtRound: number };
    EndType: { etClosedPolygon: number };
  };
  export default lib;
}
declare module "svg-to-pdfkit" {
  export default function SVGtoPDF(doc: unknown, svg: string, x: number, y: number, options?: Record<string, unknown>): void;
}
