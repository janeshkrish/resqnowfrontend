import type { MessagePayload, Messaging } from "firebase/messaging";

import { navigateWithinApp } from "@/lib/appNavigation";
import { firebaseConfig, hasFirebaseConfig } from "@/lib/firebaseConfig";

// Firebase itself is loaded when messages are first asked for, not with every page.
const loadMessaging = () => import("firebase/messaging");

const FCM_SW_SCOPE = "/firebase-cloud-messaging-push-scope";
const FCM_SW_PATH = "/firebase-messaging-sw.js";

async function getMessagingInstance(): Promise<Messaging | null> {
  if (typeof window === "undefined" || !hasFirebaseConfig) return null;
  // Not loaded (no internet, for one): the same as a browser without messages.
  const loaded = await Promise.all([loadMessaging(), import("@/lib/firebaseApp")]).catch(() => null);
  if (!loaded) return null;
  const [{ getMessaging, isSupported }, { createFirebaseApp }] = loaded;
  if (!(await isSupported().catch(() => false))) return null;

  const app = createFirebaseApp();
  return app ? getMessaging(app) : null;
}

function buildMessagingServiceWorkerUrl() {
  const params = new URLSearchParams({
    apiKey: firebaseConfig.apiKey,
    authDomain: firebaseConfig.authDomain,
    projectId: firebaseConfig.projectId,
    storageBucket: firebaseConfig.storageBucket,
    messagingSenderId: firebaseConfig.messagingSenderId,
    appId: firebaseConfig.appId,
  });
  return `${FCM_SW_PATH}?${params.toString()}`;
}

export async function registerFcmServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !navigator || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register(buildMessagingServiceWorkerUrl(), {
      scope: FCM_SW_SCOPE,
      type: "module",
    });
  } catch (error) {
    console.error("[FCM] Failed to register messaging service worker:", error);
    return null;
  }
}

export async function requestForToken() {
  const messaging = await getMessagingInstance();
  if (!messaging) return null;

  const vapidKey = String(import.meta.env.VITE_FIREBASE_VAPID_KEY || "").trim();
  if (!vapidKey) {
    console.warn("[FCM] Missing VAPID key. Token generation skipped.");
    return null;
  }

  const serviceWorkerRegistration = await registerFcmServiceWorker();
  if (!serviceWorkerRegistration) return null;

  try {
    const { getToken } = await loadMessaging();
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration,
    });
    return token || null;
  } catch (error) {
    console.error("[FCM] Failed to get token:", error);
    return null;
  }
}

/**
 * Deletes this browser's push token so it stops receiving the signed-out account's
 * notifications (launch checklist #15). Never throws; false when there was nothing to delete.
 */
export async function deleteFcmToken(): Promise<boolean> {
  try {
    const messaging = await getMessagingInstance();
    if (!messaging) return false;
    const { deleteToken } = await loadMessaging();
    return await deleteToken(messaging);
  } catch {
    return false;
  }
}

/**
 * Shows a system notification through the messaging service worker, whose click handler
 * opens `data.deepLinkPath`. Android Chrome has no `new Notification()`, so that is only
 * the fallback.
 */
export async function showSystemNotification(
  title: string,
  options: NotificationOptions & { vibrate?: number[]; data?: { deepLinkPath?: string } }
) {
  if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return false;
  try {
    const registration = await navigator.serviceWorker?.getRegistration(FCM_SW_SCOPE);
    if (registration) {
      await registration.showNotification(title, options);
      return true;
    }
  } catch {
    // Fall through to the page notification.
  }
  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      const path = options.data?.deepLinkPath;
      if (path) navigateWithinApp(path, { replace: true });
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function subscribeToForegroundMessages(
  onPayload: (payload: MessagePayload) => void
) {
  const messaging = await getMessagingInstance();
  if (!messaging) return () => { };
  const { onMessage } = await loadMessaging();
  return onMessage(messaging, onPayload);
}
