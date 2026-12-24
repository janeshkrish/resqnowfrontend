import shapes from "./shapes.json";

type Point = [number, number];
/** The real logo's outlines, the streets the ride follows, and the lines light runs along. */
export const mark = shapes.mark as { L: Array<{ d: string; side: number; order: number }>; body: string; blade: string };
export const street = shapes.fine as unknown as { track: Point[]; fleet: Point[][]; size: Record<string, Point>; tn: { w: number; h: number; d: string; c: Record<string, Point> } };
export const flow = shapes.flow as unknown as Record<"top" | "foot" | "road", Point[][]>;
export const ridePath = shapes.ride as unknown as Point[];
export const siteCode = shapes.qr;
export const line = (points: Point[]) => "M" + points.map((point) => point.join(" ")).join("L");
