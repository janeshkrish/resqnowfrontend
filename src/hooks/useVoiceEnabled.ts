import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { fetchVoiceStatus, VOICE_STATUS_KEY } from "@/lib/voice/api";
import { wakeEnabledForStatus } from "@/lib/voice/availability";
import { fetchLearning, LEARNING_KEY } from "@/lib/voice/learning";

/** Whether to show ResQNow-Thozhan to this customer (the server can switch it off or limit it to a few accounts). */
export function useVoiceStatus() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({ queryKey: [...VOICE_STATUS_KEY, user?.id], queryFn: fetchVoiceStatus, enabled: isAuthenticated, staleTime: 60_000, retry: 0 });
}

/** "Help Thozhan learn": on unless the customer turned it off; in the app, only after their yes. While it is unknown nothing is shared. */
export function useLearning(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({ queryKey: [...LEARNING_KEY, user?.id], queryFn: fetchLearning, enabled: enabled && Boolean(user?.id), staleTime: 60_000, retry: 0 });
}

export function useVoiceEnabled() {
  return useVoiceStatus().data?.enabled === true;
}

export function useWakeEnabled() {
  const { data } = useVoiceStatus();
  return wakeEnabledForStatus(data);
}
