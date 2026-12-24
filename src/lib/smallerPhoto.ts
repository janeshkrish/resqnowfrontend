// Phone photos are 3 to 15 MB. They are made smaller here, before they are sent.

/** The server takes nothing larger. Check it after smallerPhoto, not before. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const PHOTO_SIDE = 1600;
/** For papers and shop photos that the office has to read. */
export const PAPER_SIDE = 2200;

const PHOTO_TYPES = /^image\/(jpeg|png|webp)$/;
const SMALL_ENOUGH = 400 * 1024;
const JPEG_QUALITY = 0.82;
const TIME_LIMIT_MS = 8_000;

type Picture = { source: CanvasImageSource; width: number; height: number; free: () => void };

// Browsers without this draw a photo as the camera stored it, often sideways.
const turnsPhotos = () => typeof CSS !== "undefined" && Boolean(CSS.supports?.("image-orientation", "from-image"));

async function openAsBitmap(file: Blob): Promise<Picture> {
  let knowsOption = false;
  const bitmap = await createImageBitmap(file, {
    // A browser that doesn't know this option never reads it.
    get imageOrientation() { knowsOption = true; return "from-image" as const; },
  });
  if (!knowsOption) {
    bitmap.close();
    throw new Error("The photo could be sideways");
  }
  return { source: bitmap, width: bitmap.width, height: bitmap.height, free: () => bitmap.close() };
}

async function openAsImage(file: Blob): Promise<Picture> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  const free = () => { URL.revokeObjectURL(url); image.removeAttribute("src"); };
  try {
    await new Promise<unknown>((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("The photo didn't open"));
      image.src = url;
    });
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, free };
  } catch (error) {
    free();
    throw error;
  }
}

async function open(file: Blob): Promise<Picture> {
  if (!turnsPhotos()) throw new Error("The photo could be sideways");
  if (typeof createImageBitmap === "function") {
    try { return await openAsBitmap(file); } catch { /* Older browsers can still open it below. */ }
  }
  return openAsImage(file);
}

/** The photo as a smaller JPEG, or null when it is fine as it is. */
async function redraw(file: Blob, longestSide: number, tooLate: () => boolean): Promise<Blob | null> {
  const picture = await open(file);
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, longestSide / Math.max(picture.width, picture.height));
    if (tooLate() || (scale === 1 && file.size <= SMALL_ENOUGH)) return null;
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(picture.source, 0, 0, canvas.width, canvas.height);
    picture.free();
    // A phone short of memory can draw nothing and report no error, so look at the middle row first.
    const row = context.getImageData(0, canvas.height >> 1, canvas.width, 1).data;
    if (!row.some((value, index) => index % 4 === 3 && value > 0)) throw new Error("Nothing was drawn");
    if (file.type !== "image/jpeg") {
      // JPEG has no transparency: see-through parts would turn black.
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
    return jpeg?.type === "image/jpeg" && jpeg.size > 0 && jpeg.size < file.size ? jpeg : null;
  } finally {
    picture.free();
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function shrink<T extends Blob>(file: T, longestSide: number): Promise<T | File> {
  let late = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<null>((resolve) => {
    timer = setTimeout(() => { late = true; resolve(null); }, TIME_LIMIT_MS);
  });
  try {
    const jpeg = await Promise.race([redraw(file, longestSide, () => late), timeUp]);
    if (!jpeg) return file;
    const name = "name" in file ? String(file.name) : "";
    // The server compares the type with the first bytes, so the name and type change with them.
    return new File([jpeg], `${name.replace(/\.[^.]*$/, "") || "photo"}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  } finally {
    clearTimeout(timer);
  }
}

let lastTurn: Promise<unknown> = Promise.resolve();

/**
 * A smaller, upright copy of a JPEG, PNG or WEBP photo, without its hidden GPS position.
 * Any other file, and any photo that can't be made smaller, comes back as it was. Never throws.
 */
export function smallerPhoto<T extends Blob>(file: T, longestSide = PHOTO_SIDE): Promise<T | File> {
  if (!PHOTO_TYPES.test(file.type)) return Promise.resolve(file);
  // One at a time: an open 12-megapixel photo takes about 50 MB of memory.
  const turn = lastTurn.then(() => shrink(file, longestSide));
  lastTurn = turn.then(() => undefined);
  return turn;
}
