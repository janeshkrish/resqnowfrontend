// Production builds drop console.log / console.debug (launch checklist #11).
// They printed login replies, payment replies, addresses and locations into the browser
// console. console.warn and console.error stay, for real problems.
export const productionLogStripping = Object.freeze({ pure: ["console.log", "console.debug"] });
