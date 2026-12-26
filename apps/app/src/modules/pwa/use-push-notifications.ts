import {
  removePushSubscription,
  savePushSubscription,
  usePushPublicKey,
} from "@/hooks/api/notifications";
import { useEffect, useState } from "react";
import { writePushChoice } from "./push-ask-store";
import { getPushSupport, type PushSupport } from "./push-support";
import { getBrowserPushSubscription, subscribeBrowser } from "./service-worker";

/**
 * Push on this device: what the browser allows, whether it is on here, and
 * the switch. "off" means the server has no push key (push not set up).
 */
export function usePushNotifications() {
  const { publicKey, isLoading } = usePushPublicKey();
  const [support, setSupport] = useState<PushSupport>(() => getPushSupport());
  // Browser state, read from the PushManager, not server data.
  const [enabled, setEnabled] = useState(false);
  const [isPending, setPending] = useState(false);

  useEffect(() => {
    getBrowserPushSubscription()
      .then((subscription) => setEnabled(subscription !== null))
      .catch(() => setEnabled(false));
  }, []);

  const enable = async () => {
    if (!publicKey) return;
    setPending(true);
    try {
      writePushChoice("asked");
      if (!(await turnOnPush(publicKey))) {
        // The user said no in the browser's dialog (or closed it).
        setSupport(getPushSupport());
        return;
      }
      setEnabled(true);
    } finally {
      setPending(false);
    }
  };

  const disable = async () => {
    setPending(true);
    try {
      writePushChoice("off");
      await removeThisDeviceFromPush();
      setEnabled(false);
    } finally {
      setPending(false);
    }
  };

  return {
    status: isLoading ? "loading" : publicKey ? support : "off",
    enabled,
    isPending,
    enable,
    disable,
  } as const;
}

/**
 * Subscribes this browser and saves it for the signed-in user; false when the
 * user says no. Call from a click unless permission is already granted.
 */
export async function turnOnPush(publicKey: string): Promise<boolean> {
  const subscription = await subscribeBrowser(publicKey);
  if (!subscription) return false;
  await savePushSubscription(subscription);
  return true;
}

/** Stops push on this browser, here and on the server. Used on sign-out. */
export async function removeThisDeviceFromPush(): Promise<void> {
  const subscription = await getBrowserPushSubscription();
  if (!subscription) return;
  try {
    await removePushSubscription(subscription.endpoint);
  } finally {
    // Even when the server call fails, the next person here gets no pushes.
    await subscription.unsubscribe();
  }
}
