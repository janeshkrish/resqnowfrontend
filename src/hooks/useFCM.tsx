import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "../lib/api";
import { requestForToken, showSystemNotification, subscribeToForegroundMessages } from "../lib/firebase";
import {
  announceClosedJobOffer,
  announcePushedJobOffer,
  classifyJobPush,
  offerRequestId,
} from "@/lib/jobOfferEvents";
import { PushNotifications, Token, PushNotificationSchema, ActionPerformed } from "@capacitor/push-notifications";
import { Capacitor } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import { navigateWithinApp } from "@/lib/appNavigation";
import { rememberPushToken } from "@/lib/pushDevice";

type UseFcmOptions = {
  isUserAuthenticated: boolean;
  isTechnicianAuthenticated: boolean;
};

const DEFAULT_NOTIFICATION_TITLE = "🚨 New Job Alert";

function toDistanceText(value: unknown) {
  const raw = String(value || "").trim();
  if (!raw) return "Nearby";
  return /km|m|away$/i.test(raw) ? raw : `${raw} away`;
}

function toAmountText(value: unknown) {
  const amount = Number(value);
  if (Number.isFinite(amount)) return amount.toFixed(0);
  return String(value || "0");
}

function resolveServiceEmoji(serviceType: string) {
  const value = String(serviceType || "").toLowerCase();
  if (value.includes("tow")) return "🛻";
  if (value.includes("flat") || value.includes("tyre") || value.includes("tire")) return "🛞";
  if (value.includes("battery") || value.includes("jump")) return "🔋";
  if (value.includes("fuel")) return "⛽";
  if (value.includes("lock")) return "🔐";
  return "🧰";
}

function buildForegroundMessage(payload: any) {
  const data = payload?.data || {};
  const title = payload?.notification?.title || payload?.title || DEFAULT_NOTIFICATION_TITLE;
  const bodyText = payload?.notification?.body || payload?.body || "";
  const jobId = String(data.jobId || data.requestId || "").trim();
  const deepLinkPath =
    String(data.deepLinkPath || "").trim() ||
    (jobId ? `/job/${encodeURIComponent(jobId)}` : "/technician/dashboard");

  const serviceType = String(data.serviceType || "Roadside Assistance");
  const customerName = String(data.customerName || "Customer");
  const locationDistance = toDistanceText(data.locationDistance || data.distance);
  const priceAmount = toAmountText(data.priceAmount || data.amount);
  const serviceEmoji = resolveServiceEmoji(serviceType);
  const body =
    bodyText ||
    `📍 ${serviceEmoji} ${serviceType} • ${locationDistance}\n👤 Customer: ${customerName}\n💰 ₹${priceAmount}`;

  return { title, body, deepLinkPath, jobId };
}

/**
 * Hands a job push that arrived with the app open to the offer card (lib/jobOfferEvents).
 * True when nothing else should show for it. In the Android app an offer no card claimed
 * (say the technician is on a customer page) opens the job link, as the alarm would; the
 * web app falls back to its toast and notification.
 */
function routeJobPush(data: unknown, isNativeApp: boolean) {
  const payload = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const kind = classifyJobPush(payload);
  if (kind === "closed") {
    announceClosedJobOffer(offerRequestId(payload));
    return true;
  }
  // A direct assignment reaches the dashboard as the socket's job:assigned.
  if (kind === "assigned") return isNativeApp;
  if (kind !== "offer") return false;
  if (announcePushedJobOffer(payload)) return true;
  if (!isNativeApp) return false;
  const requestId = offerRequestId(payload);
  navigateWithinApp(requestId ? `/job/${encodeURIComponent(requestId)}` : "/technician/dashboard", { replace: false });
  return true;
}

export const useFCM = ({ isUserAuthenticated, isTechnicianAuthenticated }: UseFcmOptions) => {
  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const shouldEnableFcm = useMemo(
    () => Boolean(isUserAuthenticated || isTechnicianAuthenticated),
    [isUserAuthenticated, isTechnicianAuthenticated]
  );

  useEffect(() => {
    if (!shouldEnableFcm || typeof window === "undefined") return;

    let cancelled = false;
    const listeners: Array<() => void> = [];

    const removeNativeListener = async (handle: PluginListenerHandle) => {
      try {
        await handle.remove();
      } catch {
        console.warn("[Native Push] listener cleanup failed");
      }
    };
    const ownNativeListener = (pending: Promise<PluginListenerHandle>) => {
      void pending.then((handle) => {
        if (cancelled) void removeNativeListener(handle);
        else listeners.push(() => { void removeNativeListener(handle); });
      }).catch(() => {
        console.warn("[Native Push] listener registration failed");
      });
    };

    // run registration async after the current render cycle so that
    // any pending navigation/cleanup from login page has a chance to run
    const startTimeout = setTimeout(() => {
      if (cancelled) return;

      const initNativePush = async () => {
        console.log("[Native Push] init start (shouldEnableFcm=", shouldEnableFcm, ")");
        try {
          // 1. Request permission first and register only on explicit grant.
          const permStatus = await PushNotifications.requestPermissions();
          console.log("[Native Push] permission result:", permStatus);

          if (permStatus.receive !== 'granted' || cancelled) {
            console.warn("[Native Push] permissions not granted, skipping registration");
            return;
          }

          // 2. Register natively with Firebase/APNs.
          // Android channel/sound setup is handled in native code via R.raw.emergency_alarm.
          try {
            await PushNotifications.register();
          } catch (e) {
            console.error("[Native Push] register() threw", e);
          }

          // 3. Registration Listeners (token and refresh)
          const onRegister = PushNotifications.addListener('registration', async (token: Token) => {
            if (cancelled) return;
            console.log("[Native Push] registration event received");
            if (!token.value) {
              console.warn("[Native Push] empty token received, ignoring");
              return;
            }
            setFcmToken(token.value);
            try {
              await apiFetch("/api/notifications/register-token", {
                method: "POST",
                technician: isTechnicianAuthenticated,
                body: JSON.stringify({ token: token.value }),
              });
              // Remembered so signing out can unregister this phone (checklist #15).
              rememberPushToken(token.value, isTechnicianAuthenticated ? "technician" : "user");
              console.log("[Native Push] token synced with backend");
            } catch (error) {
              console.error("[Native Push] failed to sync token", error);
            }
          });
          ownNativeListener(onRegister);

          const onRegError = PushNotifications.addListener('registrationError', (error: any) => {
            console.error('[Native Push] registrationError', error);
          });
          ownNativeListener(onRegError);

          // 4. Foreground notifications
          const onPush = PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
            if (cancelled) return;
            // Job alerts that land while the app is on screen come here instead of ringing the
            // full-screen alarm (MyFirebaseMessagingService), so they open the offer card.
            if (routeJobPush(notification?.data, true)) return;
            const message = buildForegroundMessage(notification);
            toast(message.title, {
              description: message.body.replace(/\n/g, " "),
              duration: 8000,
              action: {
                label: "View Request",
                onClick: () => {
                  try {
                    navigateWithinApp(message.deepLinkPath, { replace: true });
                  } catch (e) {
                    console.error("navigation exception from toast action", e);
                  }
                },
              },
            });
          });
          ownNativeListener(onPush);

          // 5. Background action
          const onAction = PushNotifications.addListener('pushNotificationActionPerformed', (notification: ActionPerformed) => {
            if (cancelled) return;
            const message = buildForegroundMessage(notification.notification);
            if (message.deepLinkPath) {
              try {
                navigateWithinApp(message.deepLinkPath, { replace: true });
              } catch (e) {
                console.error("navigation exception in action performed", e);
              }
            }
          });
          ownNativeListener(onAction);

          console.log("[Native Push] listeners attached", listeners.length);
        } catch (err) {
          console.error("[Native Push Init Error]:", err);
        }
      };

      const initWebFcm = async () => {
        console.log("[Web FCM] init");
        try {
          if (!("Notification" in window)) return;
          const permission =
            Notification.permission === "granted"
              ? "granted"
              : await Notification.requestPermission();
          console.log("[Web FCM] permission result", permission);
          if (permission !== "granted" || cancelled) return;
          const token = await requestForToken();
          if (!token || cancelled) return;
          setFcmToken(token);
          try {
            await apiFetch("/api/notifications/register-token", {
              method: "POST",
              technician: isTechnicianAuthenticated,
              body: JSON.stringify({ token }),
            });
            rememberPushToken(token, isTechnicianAuthenticated ? "technician" : "user");
            console.log("[Web FCM] token synced with backend");
          } catch (error) {
            console.error("[Web FCM] failed to sync token", error);
          }
        } catch (err) {
          console.warn("[Web FCM Init Error]:", err);
        }
      };

      if (Capacitor.isNativePlatform()) {
        void initNativePush();
      } else {
        void initWebFcm();
      }
    }, 50);

    return () => {
      cancelled = true;
      clearTimeout(startTimeout);
      listeners.forEach((fn) => fn());
      if (Capacitor.isNativePlatform()) {
        PushNotifications.removeAllListeners().catch(() => {});
      }
    };
  }, [shouldEnableFcm, isTechnicianAuthenticated]);

  useEffect(() => {
    // If we're native, native listeners handle the foreground messages and rendering.
    if (!shouldEnableFcm || typeof window === "undefined" || Capacitor.isNativePlatform()) return;

    let unsubscribe = () => { };

    const attachWebListener = async () => {
      try {
        unsubscribe = await subscribeToForegroundMessages((payload) => {
          // With the page on screen a job offer opens the offer card; the service worker
          // notifies only for a page in the background or closed.
          if (routeJobPush(payload?.data, false)) return;
          const message = buildForegroundMessage(payload);

          toast(message.title, {
            description: message.body.replace(/\n/g, " "),
          });

          void showSystemNotification(message.title, {
            body: message.body,
            icon: "/icons/icon-192x192.png",
            badge: "/icons/icon-192x192.png",
            requireInteraction: true,
            vibrate: [200, 100, 200],
            tag: message.jobId ? `job-${message.jobId}` : `job-${Date.now()}`,
            data: { deepLinkPath: message.deepLinkPath },
          });
        });
      } catch (err) {
        console.warn("Foreground web listener error: ", err);
      }
    };

    void attachWebListener();

    return () => {
      unsubscribe();
    };
  }, [shouldEnableFcm]);

  return { fcmToken };
};

