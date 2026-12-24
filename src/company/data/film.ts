/** The product film on the home page: which screen of the real app shows when, how it comes in, and where a finger taps. */
export const SCREENS: Array<[at: number, screen: string, how: "fade" | "push" | "cut" | "lift"]> = [
  [0, "gethelp", "fade"], [1.7, "form1a", "push"], [3, "form1b", "cut"], [3.9, "form1c", "cut"], [4.7, "form1d", "lift"], [6.3, "form2", "push"], [8, "form3a", "push"],
  [10.9, "finding", "fade"], [14, "ride", "fade"], [20.4, "arrived", "fade"], [22, "working", "fade"], [23.8, "pay", "lift"], [26, "done", "lift"], [27.6, "done5", "cut"],
];
export const SHOTS = SCREENS.map(([at, , how]) => [at, how]);
export const TAPS: Array<[at: number, point: [x: number, y: number]]> = [
  [1.35, [287, 369]], [2.8, [73, 479]], [3.7, [83, 641]], [4.55, [220, 560]], [5.95, [195, 808]], [7.65, [195, 808]], [25.5, [195, 559]], [27.35, [311, 558]],
];
export const CHAPTERS = [
  { name: "Request", at: 0, line: "Vehicle, problem and place in one go", card: "Price first, always", note: "You see where it starts before you send" },
  { name: "Match", at: 10.9, line: "Your request goes out straight away", card: "The right person, close by", note: "Verified, and ready to come to you" },
  { name: "Track", at: 14, line: "See who is coming, and exactly where", card: "No calling to ask", note: "The time follows the traffic" },
  { name: "Resolve", at: 22, line: "Work first, then the bill", card: "Pay after the work is done", note: "Online or in cash, then rate it" },
];
export const CHAPTER_STARTS = CHAPTERS.map((chapter) => chapter.at);
export const FILM_SECONDS = 30;
