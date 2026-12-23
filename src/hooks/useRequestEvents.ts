import { useEffect } from "react";

import { useSocket } from "@/contexts/SocketContext";
import { useLatestCallback } from "@/hooks/useLatestCallback";

const EVENTS = ["job:status_update", "payment_completed"];

/** Calls `onChange` when the live connection says that one of the customer's requests has changed. */
export function useRequestEvents(onChange: () => void): { live: boolean } {
  const { socket, isConnected } = useSocket();
  const changed = useLatestCallback(onChange);
  useEffect(() => {
    if (!socket) return undefined;
    EVENTS.forEach((event) => socket.on(event, changed));
    return () => EVENTS.forEach((event) => socket.off(event, changed));
  }, [socket, changed]);
  return { live: Boolean(isConnected) };
}
