import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PAPER_SIDE, smallerPhoto } from "./smallerPhoto";

const KB = 1024;
const MB = 1024 * KB;
const photo = (size: number, type = "image/jpeg", name = "IMG_2041.jpg") => new File([new Uint8Array(size)], name, { type });

// jsdom can't open or draw pictures. These stand-ins say how large the photo is and what comes out.
let opened: { width: number; height: number; close: ReturnType<typeof vi.fn> };
let output: Blob | null;
let drawnAlpha: number;
let canvases: HTMLCanvasElement[];
let drawn: { width: number; height: number }[];
let context: Record<string, unknown> & { fillRect: ReturnType<typeof vi.fn> };
const openBitmap = vi.fn();
const makeUrl = vi.fn(() => "blob:photo");
const dropUrl = vi.fn();

beforeEach(() => {
  opened = { width: 4000, height: 3000, close: vi.fn() };
  output = new Blob([new Uint8Array(600 * KB)], { type: "image/jpeg" });
  drawnAlpha = 255;
  canvases = [];
  drawn = [];
  openBitmap.mockReset().mockImplementation(async (_file: Blob, options?: ImageBitmapOptions) => {
    void options?.imageOrientation;
    return opened;
  });
  makeUrl.mockClear();
  dropUrl.mockClear();
  vi.stubGlobal("CSS", { supports: () => true });
  vi.stubGlobal("createImageBitmap", openBitmap);
  vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: makeUrl, revokeObjectURL: dropUrl }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    canvases.push(this);
    context = {
      drawImage: () => drawn.push({ width: this.width, height: this.height }),
      // One row: see-through on the left, the photo on the right.
      getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, 0, 90, 90, 90, drawnAlpha]) }),
      fillRect: vi.fn(),
    };
    return context as unknown as CanvasRenderingContext2D;
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(output));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("smallerPhoto", () => {
  it("makes a camera photo smaller, and frees the memory", async () => {
    const sent = await smallerPhoto(photo(14 * MB));
    expect(drawn).toEqual([{ width: 1600, height: 1200 }]);
    expect(sent).toBeInstanceOf(File);
    expect([sent.size, sent.type, sent.name]).toEqual([600 * KB, "image/jpeg", "IMG_2041.jpg"]);
    expect(opened.close).toHaveBeenCalled();
    expect([canvases[0].width, canvases[0].height]).toEqual([0, 0]);
  });

  it("keeps papers larger, and an upright photo upright", async () => {
    Object.assign(opened, { width: 3000, height: 4000 });
    await smallerPhoto(photo(5 * MB), PAPER_SIDE);
    expect(drawn).toEqual([{ width: 1650, height: 2200 }]);
  });

  it("asks for the photo the right way up", async () => {
    await smallerPhoto(photo(5 * MB));
    expect(openBitmap.mock.calls[0][1].imageOrientation).toBe("from-image");
  });

  it.each([
    ["application/pdf", "licence.pdf"],
    ["application/msword", "resume.doc"],
    ["audio/webm", "voice-note.webm"],
    ["image/gif", "moving.gif"],
    ["image/heic", "IMG_1.heic"],
  ])("never touches %s", async (type, name) => {
    const file = photo(5 * MB, type, name);
    expect(await smallerPhoto(file)).toBe(file);
    expect(openBitmap).not.toHaveBeenCalled();
  });

  it("leaves a photo that is already small", async () => {
    Object.assign(opened, { width: 1280, height: 960 });
    const file = photo(300 * KB);
    expect(await smallerPhoto(file)).toBe(file);
    expect(drawn).toEqual([]);
  });

  it("makes a light file smaller when its sides are too long", async () => {
    output = new Blob([new Uint8Array(200 * KB)], { type: "image/jpeg" });
    expect((await smallerPhoto(photo(390 * KB))).size).toBe(200 * KB);
  });

  it("makes a heavy file lighter without making it larger", async () => {
    Object.assign(opened, { width: 1200, height: 900 });
    await smallerPhoto(photo(3 * MB));
    expect(drawn).toEqual([{ width: 1200, height: 900 }]);
  });

  it("sends the original when the new one is not smaller", async () => {
    const file = photo(600 * KB);
    expect(await smallerPhoto(file)).toBe(file);
  });

  it.each([
    ["image/png", "shop.front.PNG", "shop.front.jpg"],
    ["image/webp", "photo", "photo.jpg"],
    ["image/webp", ".webp", "photo.jpg"],
  ])("turns %s %s into a JPEG on white, named %s", async (type, name, newName) => {
    const sent = await smallerPhoto(photo(5 * MB, type, name));
    expect([(sent as File).name, sent.type]).toEqual([newName, "image/jpeg"]);
    expect(context.globalCompositeOperation).toBe("destination-over");
    expect(context.fillStyle).toBe("#fff");
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 1600, 1200);
  });

  it("names a photo that has no name", async () => {
    const sent = await smallerPhoto(new Blob([new Uint8Array(5 * MB)], { type: "image/jpeg" }));
    expect((sent as File).name).toBe("photo.jpg");
  });

  describe("when something goes wrong, the original is sent", () => {
    it.each<[string, () => void]>([
      ["there is no canvas", () => { vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null); }],
      ["nothing comes out", () => { output = null; }],
      ["another type comes out", () => { output = new Blob([new Uint8Array(KB)], { type: "image/png" }); }],
      ["the phone drew nothing", () => { drawnAlpha = 0; }],
      ["the browser can't turn photos", () => { vi.stubGlobal("CSS", { supports: () => false }); }],
      ["the browser is very old", () => { vi.stubGlobal("CSS", undefined); }],
    ])("%s", async (_what, breakIt) => {
      breakIt();
      const file = photo(5 * MB);
      expect(await smallerPhoto(file)).toBe(file);
    });

    it.each(["image/png", "image/webp"])("the phone drew nothing of a %s: no blank white picture", async (type) => {
      drawnAlpha = 0;
      const file = photo(5 * MB, type);
      expect(await smallerPhoto(file)).toBe(file);
    });

    it("it takes longer than 8 seconds, and the late photo is freed", async () => {
      vi.useFakeTimers();
      let finish: (value: unknown) => void = () => {};
      openBitmap.mockImplementation((_file: Blob, options: ImageBitmapOptions) => {
        void options.imageOrientation;
        return new Promise((resolve) => { finish = resolve; });
      });
      const file = photo(5 * MB);
      const result = smallerPhoto(file);
      await vi.advanceTimersByTimeAsync(8_000);
      expect(await result).toBe(file);
      finish(opened);
      await vi.advanceTimersByTimeAsync(0);
      expect(opened.close).toHaveBeenCalled();
      expect(drawn).toEqual([]);
    });
  });

  describe("without a usable createImageBitmap", () => {
    // An <img> that loads, or fails, as soon as it is given an address.
    const imageThat = (event: "onload" | "onerror") => vi.stubGlobal("Image", class {
      naturalWidth = 3000;
      naturalHeight = 4000;
      onload = () => {};
      onerror = () => {};
      removeAttribute() {}
      set src(_url: string) { queueMicrotask(() => this[event]()); }
    });

    it.each<[string, () => void]>([
      ["missing", () => { vi.stubGlobal("createImageBitmap", undefined); }],
      ["refuses the option", () => { openBitmap.mockRejectedValue(new TypeError("from-image is not a valid value")); }],
      ["ignores the option", () => { openBitmap.mockImplementation(async () => opened); }],
    ])("%s: an image element opens the photo", async (_what, breakIt) => {
      breakIt();
      imageThat("onload");
      expect((await smallerPhoto(photo(5 * MB))).size).toBe(600 * KB);
      expect(drawn).toEqual([{ width: 1200, height: 1600 }]);
      expect(dropUrl).toHaveBeenCalledWith("blob:photo");
    });

    it("sends the original when the photo doesn't open at all", async () => {
      openBitmap.mockRejectedValue(new DOMException("broken", "InvalidStateError"));
      imageThat("onerror");
      const file = photo(5 * MB);
      expect(await smallerPhoto(file)).toBe(file);
      expect(dropUrl).toHaveBeenCalledWith("blob:photo");
    });
  });

  it("opens one photo at a time, also after one that failed", async () => {
    let open = 0;
    let most = 0;
    openBitmap.mockImplementation(async (file: Blob, options: ImageBitmapOptions) => {
      void options.imageOrientation;
      most = Math.max(most, ++open);
      await new Promise((resolve) => setTimeout(resolve, 5));
      open -= 1;
      if (file.size === 5 * MB) throw new Error("broken");
      return opened;
    });
    makeUrl.mockImplementationOnce(() => { throw new Error("no memory"); });
    const files = [photo(4 * MB), photo(5 * MB), photo(6 * MB)];
    const sent = await Promise.all(files.map((file) => smallerPhoto(file)));
    expect(most).toBe(1);
    expect(sent.map((file) => file.size)).toEqual([600 * KB, 5 * MB, 600 * KB]);
  });
});
