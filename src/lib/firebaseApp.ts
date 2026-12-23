import { getApp, getApps, initializeApp } from "firebase/app";

import { firebaseConfig, hasFirebaseAppConfig } from "@/lib/firebaseConfig";

export function createFirebaseApp() {
  if (!hasFirebaseAppConfig) return null;
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}
