import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useTheme } from "@/components/item-providers/ThemeProvider";
import { useAuth } from "@/contexts/AuthContext";
import { useLearning, useWakeEnabled } from "@/hooks/useVoiceEnabled";
import { apiFetch } from "@/lib/api";
import { LEARNING_KEY, type LearningStatus } from "@/lib/voice/learning";
import { onWakeWordChange, setWakeWord, wakeWordOn } from "@/lib/voice/wake";

export type ThemeMode = "light" | "dark" | "system";

type UserSettings = {
  appearance: { theme: ThemeMode; force_dark_mode: boolean };
  // trip_alerts is the phone alerts switch (checklist #18); push_alerts is only for older app versions.
  notifications: { service_updates_email: boolean; marketing_email: boolean; push_alerts: boolean; trip_alerts: boolean };
  navigation: { mobile_bottom_nav_enabled: boolean; auto_hide_bottom_nav: boolean };
  privacy: { email_visibility: string };
};

const DEFAULT_USER_SETTINGS: UserSettings = {
  appearance: { theme: "system", force_dark_mode: false },
  notifications: { service_updates_email: true, marketing_email: true, push_alerts: true, trip_alerts: true },
  navigation: { mobile_bottom_nav_enabled: true, auto_hide_bottom_nav: true },
  privacy: { email_visibility: "verified_only" },
};

type DeepPartial<T> = T extends object ? { [P in keyof T]?: DeepPartial<T[P]> } : T;

const mergeUserSettings = (base: UserSettings, patch?: DeepPartial<UserSettings> | null): UserSettings => ({
  appearance: { ...base.appearance, ...(patch?.appearance || {}) },
  notifications: { ...base.notifications, ...(patch?.notifications || {}) },
  navigation: { ...base.navigation, ...(patch?.navigation || {}) },
  privacy: { ...base.privacy, ...(patch?.privacy || {}) },
});

// Signing in only returns a name and an email; the account's own record has the phone, the plan and the rest.
type Profile = NonNullable<ReturnType<typeof useAuth>["user"]>;
const ACCOUNT_KEY = ["account", "me"] as const;
const fetchAccount = async (): Promise<Partial<Profile>> => {
  const res = await apiFetch("/api/auth/me");
  if (!res.ok) throw new Error("Failed to load account");
  return res.json();
};

/** The account's own record, its settings, and the two voice choices. Shared by the phone page and the desktop page. */
export function useAccountSettings() {
  const { user: session, updateProfile } = useAuth();
  const queryClient = useQueryClient();
  const { theme, setTheme } = useTheme();

  const wakeAvailable = useWakeEnabled();
  const [heyOn, setHeyOn] = useState(wakeWordOn);
  const [heyBusy, setHeyBusy] = useState(false);
  const [micRefused, setMicRefused] = useState(false);
  useEffect(() => onWakeWordChange(setHeyOn), []);

  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const fetchSettings = useCallback(async () => {
    if (!session?.id) {
      setSettingsLoading(false);
      return;
    }
    try {
      setSettingsLoading(true);
      const res = await apiFetch("/api/users/me/settings");
      if (!res.ok) throw new Error("Failed to load settings");
      const data = await res.json();
      const normalized = mergeUserSettings(DEFAULT_USER_SETTINGS, data);
      setSettings(normalized);
      setTheme(normalized.appearance.theme);
    } catch (error) {
      console.error("Failed to fetch settings", error);
      toast.error("Failed to load settings. Using defaults.");
      setSettings(DEFAULT_USER_SETTINGS);
    } finally {
      setSettingsLoading(false);
    }
  }, [setTheme, session?.id]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateSettings = async (patch: DeepPartial<UserSettings>) => {
    const previous = settings;
    const optimistic = mergeUserSettings(previous, patch);
    setSettings(optimistic);
    if (patch.appearance?.theme) setTheme(patch.appearance.theme);

    try {
      setIsSavingSettings(true);
      const res = await apiFetch("/api/users/me/settings", { method: "PATCH", body: JSON.stringify(patch) });
      if (!res.ok) throw new Error("Failed to save settings");
      const body = await res.json();
      const normalized = mergeUserSettings(DEFAULT_USER_SETTINGS, body?.settings || {});
      setSettings(normalized);
      setTheme(normalized.appearance.theme);
    } catch (error) {
      console.error("Failed to update settings", error);
      setSettings(previous);
      setTheme(previous.appearance.theme);
      toast.error("Failed to save settings");
    } finally {
      setIsSavingSettings(false);
    }
  };

  const accountKey = [...ACCOUNT_KEY, session?.id];
  const me = useQuery({ queryKey: accountKey, queryFn: fetchAccount, enabled: Boolean(session?.id), staleTime: 30_000 });
  const user = session && me.data ? { ...session, ...me.data, id: session.id } : session;

  /** Saves the details that changed; updateProfile says so when it cannot. */
  const saveProfile = async (changes: Partial<Profile>) => {
    await updateProfile(changes);
    queryClient.setQueryData<Partial<Profile>>(accountKey, (old) => ({ ...old, ...changes }));
    void queryClient.invalidateQueries({ queryKey: accountKey });
  };
  const disabled = settingsLoading || isSavingSettings;

  // "Hey ResQNow" belongs to this phone, so it is kept here rather than in the account's settings.
  const flipHey = async (next: boolean) => {
    if (!next) { setWakeWord(false); return; }
    if (!wakeAvailable) return;
    setHeyBusy(true);
    try {
      // Ask for the microphone now, while the customer is looking at why.
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      mic.getTracks().forEach((track) => track.stop());
      setMicRefused(false);
      setWakeWord(true);
    } catch {
      setMicRefused(true);
    } finally {
      setHeyBusy(false);
    }
  };
  // "Help Thozhan learn" is the account's own choice, kept on the server: on until the customer turns it off, but in the app off until they say yes.
  const learning = useLearning(true);
  const learn = learning.data;
  const learnSaved = learn?.saved === 1 ? "1 sentence saved" : `${learn?.saved ?? 0} sentences saved`;
  const [learnBusy, setLearnBusy] = useState(false);
  const changeLearning = async (change: () => Promise<LearningStatus>, done: string) => {
    setLearnBusy(true);
    try {
      queryClient.setQueryData([...LEARNING_KEY, session?.id], await change());
      toast.success(done);
    } catch {
      toast.error("That didn’t work. Please try again.");
    } finally {
      setLearnBusy(false);
    }
  };
  return { user, me, theme, settings, settingsLoading, disabled, updateSettings, saveProfile, wakeAvailable, heyOn, heyBusy, micRefused, flipHey, learning, learn, learnSaved, learnBusy, changeLearning };
}
