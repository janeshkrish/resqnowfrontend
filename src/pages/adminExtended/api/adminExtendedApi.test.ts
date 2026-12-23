import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { describe, expect, it } from "vitest";

import { adminApi } from "./adminExtendedApi";

// The refund form repeats a refund only when the server did not answer the first time, so the two must not be mixed up.
const failWith = (response?: { status: number; data: unknown }) => adminApi.post("/finance/refund/1", {}, {
  adapter: async (config: InternalAxiosRequestConfig) => {
    if (!response) throw new AxiosError("timeout of 60000ms exceeded", "ECONNABORTED", config);
    throw new AxiosError(`Request failed with status code ${response.status}`, "ERR", config, null, { ...response, statusText: "", headers: {}, config } as AxiosResponse);
  },
}).then(() => null, (error: Error & { answered: boolean }) => ({ message: error.message, answered: error.answered }));

describe("an admin call that fails", () => {
  it("counts as answered when the server says why", async () => {
    expect(await failWith({ status: 409, data: { error: "Refund would exceed the technician wallet credit." } })).toEqual({ message: "Refund would exceed the technician wallet credit.", answered: true });
    expect(await failWith({ status: 502, data: { error: "Razorpay did not accept this refund.", code: "REFUND_REFUSED" } })).toMatchObject({ answered: true });
  });

  it("counts as not answered after a time-out or a gateway's own error page", async () => {
    expect(await failWith()).toMatchObject({ answered: false });
    expect(await failWith({ status: 502, data: "<html>Bad gateway</html>" })).toMatchObject({ answered: false });
  });
});
