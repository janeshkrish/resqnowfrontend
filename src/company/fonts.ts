const FONTS = "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..700&family=Noto+Sans+Devanagari:wght@400;500;600&family=Noto+Sans+Tamil:wght@400;500;600&display=swap";
const ID = "company-fonts";

/** The website's own lettering. Asked for only on the desktop website; the app keeps the fonts it carries with it. */
export function loadCompanyFonts() {
  if (document.getElementById(ID)) return;
  const link = Object.assign(document.createElement("link"), { id: ID, rel: "stylesheet", href: FONTS });
  document.head.append(link);
}
