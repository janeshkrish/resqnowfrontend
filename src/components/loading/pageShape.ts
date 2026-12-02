export type PageShape = "tracking" | "list" | "plain";

/** The shape of the page that is opening, worked out from its address. */
export function shapeForPath(path: string): PageShape {
  if (/^\/(request-service-tracking|service-tracking|payment|service-summary)\//.test(path)) return "tracking";
  if (/^\/(my-requests|notifications)(\/|$)/.test(path)) return "list";
  return "plain";
}
