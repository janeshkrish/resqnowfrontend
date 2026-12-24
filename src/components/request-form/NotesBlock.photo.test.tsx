import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, expect, it, vi } from "vitest";

import { apiFetch } from "@/lib/api";
import { smallerPhoto } from "@/lib/smallerPhoto";
import { NotesBlock } from "./ConfirmStep";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/smallerPhoto", async (original) => ({ ...(await original<object>()), smallerPhoto: vi.fn() }));

const MB = 1024 * 1024;
const file = (size: number, name: string, type: string) => new File([new Uint8Array(size)], name, { type });
const onAttachments = vi.fn();
const onBusy = vi.fn();

const choose = (photo: File) => {
  const { container } = render(<NotesBlock note="" onNote={vi.fn()} attachments={[]} onAttachments={onAttachments} onBusy={onBusy} />);
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [photo] } });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(apiFetch).mockResolvedValue({ ok: true, json: async () => ({ url: "/api/upload/files/1-tyre.jpg" }) } as Response);
});

it("accepts a 14 MB photo that becomes small, and says Uploading from the start", async () => {
  let ready: (value: File) => void = () => {};
  vi.mocked(smallerPhoto).mockReturnValue(new Promise((resolve) => { ready = resolve; }));
  choose(file(14 * MB, "tyre.png", "image/png"));
  expect(screen.getByText("Uploading…")).toBeInTheDocument();
  expect(onBusy).toHaveBeenLastCalledWith(true);
  expect(apiFetch).not.toHaveBeenCalled();

  const small = file(600 * 1024, "tyre.jpg", "image/jpeg");
  ready(small);
  await waitFor(() => expect(onAttachments).toHaveBeenCalledWith([{ type: "photo", url: "/api/upload/files/1-tyre.jpg", name: "tyre.jpg" }]));
  const sent = (vi.mocked(apiFetch).mock.calls[0][1]!.body as FormData).get("file") as File;
  expect([sent.name, sent.type, sent.size]).toEqual(["tyre.jpg", "image/jpeg", small.size]);
  expect(toast.error).not.toHaveBeenCalled();
  await waitFor(() => expect(onBusy).toHaveBeenLastCalledWith(false));
});

it("refuses a photo that is still over 10 MB, and says so", async () => {
  vi.mocked(smallerPhoto).mockImplementation(async (photo) => photo);
  choose(file(11 * MB, "tyre.jpg", "image/jpeg"));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("That photo is over 10 MB"));
  expect(apiFetch).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByText("Uploading…")).toBeNull());
});
