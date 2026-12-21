"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, ExternalLink, Trash2, Volume2, VolumeX } from "lucide-react";
import { apiData, formatDate } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Notification = {
  id: string;
  notice_id: string;
  status: string;
  created_at: string;
  title: string;
  body: string;
  expires_at?: string | null;
  source_summary?: unknown;
};

function sourceLink(summary: unknown): { url: string; label: string } | null {
  if (!Array.isArray(summary)) return null;
  for (const item of summary) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const url = typeof record.source_url === "string" ? record.source_url : typeof record.url === "string" ? record.url : "";
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return { url: parsed.toString(), label: typeof record.title === "string" ? record.title : "View source information" };
      }
    } catch { /* Ignore malformed source metadata. */ }
  }
  return null;
}

export type AqiAlertInput = {
  aqi: number;
  band: string;
  pm2_5?: number | null;
  areaLabel: string;
  locationKey: string;
};

const AQI_ALERT_THRESHOLD = 250;

export function NotificationInbox({ userId, aqiAlert }: { userId?: string; aqiAlert?: AqiAlertInput | null }) {
  const [items, setItems] = useState<Notification[]>([]);
  const [message, setMessage] = useState("");
  const [soundOn, setSoundOn] = useState(false);
  const [buzzerPlaying, setBuzzerPlaying] = useState(false);
  const [deviceAlertsOn, setDeviceAlertsOn] = useState(false);
  const [deviceMessage, setDeviceMessage] = useState("");
  const [readIds, setReadIds] = useState<string[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [livePopup, setLivePopup] = useState<Notification | null>(null);
  const previousIds = useRef<Set<string> | null>(null);
  const dismissedIdsRef = useRef<Set<string>>(new Set());
  const alertedIdsRef = useRef<Set<string>>(new Set());
  const buzzerAudio = useRef<HTMLAudioElement | null>(null);
  const soundEnabled = useRef(false);
  const deviceAlertsEnabled = useRef(false);
  const buzzerTimer = useRef<number | null>(null);

  const syncPushSubscription = useCallback(async (opts?: { silent?: boolean }): Promise<{ ok: boolean; reason?: string }> => {
    if (typeof window === "undefined" || !("Notification" in window) || window.Notification.permission !== "granted") {
      return { ok: false, reason: "Notification permission is not granted." };
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      return { ok: false, reason: "This browser does not support background Web Push." };
    }
    try {
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      const keyResp = await apiData<{ public_key: string; configured?: boolean }>("/api/v1/push/public-key");
      if (!keyResp?.public_key) {
        return { ok: false, reason: "Push keys are not configured on the server." };
      }
      if (keyResp.configured === false) {
        return { ok: false, reason: "Server push keys are incomplete (check VAPID private key and subject)." };
      }
      const base64 = keyResp.public_key.replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
      const appKey = Uint8Array.from(atob(padded), (ch) => ch.charCodeAt(0));
      const existing = await reg.pushManager.getSubscription();
      const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey }));
      const raw = sub.toJSON();
      await apiData("/api/v1/push/subscriptions", {
        method: "POST",
        body: JSON.stringify({
          endpoint: raw.endpoint,
          expirationTime: raw.expirationTime ?? null,
          keys: raw.keys,
        }),
      });
      return { ok: true };
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : "Could not register background push on this device.";
      if (!opts?.silent) setDeviceMessage(`Background push setup failed: ${reason}`);
      return { ok: false, reason };
    }
  }, []);

  const stopBuzzer = useCallback(() => {
    if (buzzerTimer.current !== null) window.clearTimeout(buzzerTimer.current);
    buzzerTimer.current = null;
    if (buzzerAudio.current) {
      buzzerAudio.current.pause();
      buzzerAudio.current.currentTime = 0;
      buzzerAudio.current.loop = false;
    }
    setBuzzerPlaying(false);
  }, []);

  const buzz = useCallback(async () => {
    if (buzzerTimer.current !== null) return true;
    try {
      const audio = buzzerAudio.current ?? new Audio("/safesos-alert-buzzer.mp3");
      buzzerAudio.current = audio;
      audio.preload = "auto";
      audio.setAttribute("playsinline", "");
      audio.volume = 1;
      audio.loop = true;
      audio.currentTime = 0;
      await audio.play();
      setBuzzerPlaying(true);
      buzzerTimer.current = window.setTimeout(stopBuzzer, 12_000);
      return true;
    } catch (cause) {
      // Fallback: loud Web Audio API emergency tone if MP3 playback fails.
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          for (let i = 0; i < 6; i++) {
            osc.frequency.setValueAtTime(i % 2 === 0 ? 880 : 660, ctx.currentTime + i * 0.45);
          }
          gain.gain.value = 0.25;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 2.7);
          window.setTimeout(() => { void ctx.close().catch(() => {}); }, 2800);
          return true;
        }
      } catch { /* Fall through to browser autoplay guidance message. */ }
      const errorName = cause instanceof Error ? cause.name : "";
      setDeviceMessage(errorName === "NotAllowedError"
        ? "The browser blocked the buzzer. Tap Enable device alerts once, then allow sound for this site."
        : errorName === "NotSupportedError"
          ? "This browser could not decode the buzzer audio. Try Chrome, Edge, or Firefox with this page refreshed."
          : "The buzzer audio could not be loaded. Check your connection and this site’s sound settings, then try again.");
      return false;
    }
  }, [stopBuzzer]);

  useEffect(() => () => stopBuzzer(), [stopBuzzer]);

  // Restore saved alert/buzzer preference across refreshes, preload MP3, and auto-enable OS notifications when already granted.
  useEffect(() => {
    try {
      const preloadAudio = buzzerAudio.current ?? new Audio("/safesos-alert-buzzer.mp3");
      buzzerAudio.current = preloadAudio;
      preloadAudio.preload = "auto";
      preloadAudio.load();
    } catch { /* Ignore audio preload errors. */ }
    try {
      const savedSound = window.localStorage.getItem("safesos-buzzer-enabled") === "1";
      if (savedSound) {
        soundEnabled.current = true;
        setSoundOn(true);
      }
      if ("Notification" in window && window.Notification.permission === "granted") {
        deviceAlertsEnabled.current = true;
        setDeviceAlertsOn(true);
        void syncPushSubscription({ silent: true });
      }
    } catch { /* Ignore storage errors. */ }

    const unlockAudio = () => {
      if (!soundEnabled.current) return;
      const audio = buzzerAudio.current ?? new Audio("/safesos-alert-buzzer.mp3");
      buzzerAudio.current = audio;
      audio.preload = "auto";
      audio.load();
    };
    window.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    return () => window.removeEventListener("pointerdown", unlockAudio);
  }, [syncPushSubscription]);

  const showDeviceNotification = useCallback(async (item: Notification) => {
    if (!("Notification" in window) || window.Notification.permission !== "granted") return;
    const source = sourceLink(item.source_summary);
    const targetUrl = source?.url ?? window.location.origin;
    const bodyText = source ? `${item.body.slice(0, 180)}\n${source.url}` : item.body.slice(0, 240);
    const options: NotificationOptions = {
      body: bodyText,
      icon: "/icon.svg",
      badge: "/icon.svg",
      tag: `safesos-${item.notice_id}`,
      requireInteraction: item.status !== "test",
      data: { url: targetUrl },
    };
    const showFallbackNotification = () => {
      const notification = new window.Notification(item.title, options);
      notification.onclick = () => {
        window.focus();
        if (/^https?:\/\//i.test(targetUrl)) window.open(targetUrl, "_blank", "noopener,noreferrer");
        notification.close();
      };
    };
    if ("serviceWorker" in navigator) {
      try {
        await navigator.serviceWorker.register("/sw.js");
        const registration = await navigator.serviceWorker.ready;
        const swOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean; silent?: boolean } = {
          ...options,
          renotify: true,
          silent: false,
          vibrate: [300, 150, 300, 150, 300],
        };
        await registration.showNotification(item.title, swOptions);
        return;
      } catch {
        /* Fall back to window.Notification when service worker notifications fail. */
      }
    }
    try {
      showFallbackNotification();
    } catch {
      setDeviceMessage("The browser allowed notifications, but could not show one. Check this site’s notification settings.");
    }
  }, []);

  useEffect(() => {
    const readKey = `safesos-alert-read:${userId ?? "public"}`;
    const dismissedKey = `safesos-alert-dismissed:${userId ?? "public"}`;
    const alertedKey = `safesos-alerted-ids:${userId ?? "public"}`;
    try {
      const savedRead = JSON.parse(window.localStorage.getItem(readKey) ?? "[]") as string[];
      const savedDismissed = JSON.parse(window.localStorage.getItem(dismissedKey) ?? "[]") as string[];
      const savedAlerted = JSON.parse(window.localStorage.getItem(alertedKey) ?? "[]") as string[];
      setReadIds(savedRead);
      setDismissedIds(savedDismissed);
      dismissedIdsRef.current = new Set(savedDismissed);
      alertedIdsRef.current = new Set(savedAlerted);
    } catch { /* Keep preferences in memory when storage is unavailable. */ }

    let active = true;
    let initialLoaded = false;

    const recordAlerted = (ids: string[]) => {
      for (const id of ids) alertedIdsRef.current.add(id);
      const trimmed = Array.from(alertedIdsRef.current).slice(-100);
      alertedIdsRef.current = new Set(trimmed);
      try { window.localStorage.setItem(alertedKey, JSON.stringify(trimmed)); } catch { /* Ignore storage errors. */ }
    };

    const handleIncomingItems = (incoming: Notification[], allowBuzz: boolean) => {
      if (!active || incoming.length === 0) return;
      const dedupedIncoming = new Map<string, Notification>();
      for (const item of incoming) {
        if (item && typeof item.notice_id === "string" && !dedupedIncoming.has(item.notice_id)) {
          dedupedIncoming.set(item.notice_id, item);
        }
      }
      if (dedupedIncoming.size === 0) return;

      const now = Date.now();
      const seen = previousIds.current ?? new Set<string>();
      const freshItems: Notification[] = [];
      for (const item of dedupedIncoming.values()) {
        if (!seen.has(item.notice_id)) {
          seen.add(item.notice_id);
          const ageMs = now - Date.parse(item.created_at);
          const isBrandNewOnLoad = !allowBuzz && Number.isFinite(ageMs) && ageMs >= -5_000 && ageMs <= 15_000 && !alertedIdsRef.current.has(item.notice_id);
          if ((allowBuzz || isBrandNewOnLoad) && !dismissedIdsRef.current.has(item.notice_id)) {
            freshItems.push(item);
          }
        }
      }
      previousIds.current = seen;

      if (freshItems.length > 0) {
        recordAlerted(freshItems.map((i) => i.notice_id));
        const newest = [...freshItems].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
        setLivePopup(newest);
        if (soundEnabled.current) void buzz();
        if (deviceAlertsEnabled.current || ("Notification" in window && window.Notification.permission === "granted")) {
          for (const item of freshItems) void showDeviceNotification(item);
        }
      }

      setItems((current) => {
        const byNotice = new Map<string, Notification>();
        for (const item of dedupedIncoming.values()) {
          byNotice.set(item.notice_id, item);
        }
        for (const item of current) {
          if (!byNotice.has(item.notice_id)) byNotice.set(item.notice_id, item);
        }
        return Array.from(byNotice.values()).sort(
          (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
        );
      });
    };

    let inFlight = false;
    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const [broadcastResult, personalResult] = await Promise.allSettled([
          apiData<Notification[]>("/api/v1/broadcasts"),
          userId ? apiData<Notification[]>("/api/v1/notifications") : Promise.resolve([] as Notification[]),
        ]);
        if (!active) return;
        const broadcasts = broadcastResult.status === "fulfilled" ? broadcastResult.value : [];
        const personal = personalResult.status === "fulfilled" ? personalResult.value : [];
        const allowBuzz = initialLoaded;
        initialLoaded = true;
        handleIncomingItems([...personal, ...broadcasts], allowBuzz);
        setMessage(broadcastResult.status === "rejected"
          ? "Live broadcasts could not refresh. Check your connection or try again shortly."
          : userId && personalResult.status === "rejected"
            ? "Account notifications could not refresh. Live broadcasts are still shown when available."
            : "");
      } catch {
        if (active) setMessage("Notifications could not be refreshed. Check your connection and try again.");
      } finally {
        inFlight = false;
      }
    };

    let stream: EventSource | null = null;
    let reconnectTimer: number | null = null;
    const connectStream = () => {
      if (!active || typeof EventSource === "undefined") return;
      try {
        stream?.close();
        stream = new EventSource("/api/v1/broadcasts/stream");
        stream.onmessage = (event) => {
          if (!active || typeof event.data !== "string" || !event.data) return;
          try {
            const item = JSON.parse(event.data) as Notification;
            if (item && typeof item === "object" && typeof item.notice_id === "string") {
              handleIncomingItems([item], true);
            }
          } catch { /* Ignore non-JSON keepalive or malformed stream frames. */ }
        };
        stream.onerror = () => {
          stream?.close();
          stream = null;
          if (!active || reconnectTimer !== null) return;
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            connectStream();
          }, 1_500);
        };
      } catch {
        /* Fallback polling keeps alerts live if EventSource fails to open. */
      }
    };
    connectStream();

    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 1_000);
    return () => {
      active = false;
      window.clearInterval(timer);
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      stream?.close();
    };
  }, [buzz, showDeviceNotification, userId]);

  // Automatic severe AQI > 250 alert (deduplicated per location + UTC hour).
  const aqiValue = aqiAlert?.aqi ?? null;
  const aqiBand = aqiAlert?.band ?? "";
  const aqiPm25 = aqiAlert?.pm2_5 ?? null;
  const aqiAreaLabel = aqiAlert?.areaLabel ?? "";
  const aqiLocationKey = aqiAlert?.locationKey ?? "";

  useEffect(() => {
    if (aqiValue == null || aqiValue <= AQI_ALERT_THRESHOLD || !aqiLocationKey) return;
    const nowDate = new Date();
    const hourBucket = nowDate.toISOString().slice(0, 13); // YYYY-MM-DDTHH
    const noticeId = `auto-aqi-${aqiLocationKey}-${hourBucket}`;
    const dismissedKey = `safesos-alert-dismissed:${userId ?? "public"}`;
    const alertedKey = `safesos-alerted-ids:${userId ?? "public"}`;

    let storedDismissed: string[] = [];
    let storedAlerted: string[] = [];
    try {
      storedDismissed = JSON.parse(window.localStorage.getItem(dismissedKey) ?? "[]") as string[];
      storedAlerted = JSON.parse(window.localStorage.getItem(alertedKey) ?? "[]") as string[];
    } catch { /* Ignore storage errors. */ }

    const isDismissed = dismissedIdsRef.current.has(noticeId) || storedDismissed.includes(noticeId);
    if (isDismissed) return;

    const pmPart = aqiPm25 != null ? ` · PM2.5 ${aqiPm25} µg/m³` : "";
    const syntheticItem: Notification = {
      id: noticeId,
      notice_id: noticeId,
      status: "severe_aqi",
      created_at: nowDate.toISOString(),
      title: `Severe AQI Alert (${aqiValue}) — ${aqiAreaLabel}`,
      body: `US AQI ${aqiValue} (${aqiBand})${pmPart} in ${aqiAreaLabel}. Stay indoors, keep windows closed, wear an N95 mask outdoors, and limit exertion. Call 112 for severe breathing emergencies.`,
      source_summary: [{ title: "Open-Meteo Air Quality", source_url: "https://open-meteo.com/en/docs/air-quality-api" }],
    };

    const isAlreadyAlerted = alertedIdsRef.current.has(noticeId) || storedAlerted.includes(noticeId);

    setItems((current) => {
      if (current.some((item) => item.notice_id === noticeId)) return current;
      return [syntheticItem, ...current];
    });

    if (isAlreadyAlerted) return;

    const mergedAlerted = Array.from(new Set([...storedAlerted, ...alertedIdsRef.current, noticeId])).slice(-100);
    alertedIdsRef.current = new Set(mergedAlerted);
    try { window.localStorage.setItem(alertedKey, JSON.stringify(mergedAlerted)); } catch { /* Ignore storage errors. */ }

    setLivePopup(syntheticItem);
    if (soundEnabled.current) void buzz();
    if (deviceAlertsEnabled.current || (typeof window !== "undefined" && "Notification" in window && window.Notification.permission === "granted")) {
      void showDeviceNotification(syntheticItem);
    }
  }, [aqiValue, aqiBand, aqiPm25, aqiAreaLabel, aqiLocationKey, buzz, showDeviceNotification, userId]);

  async function enableDeviceAlerts() {
    setDeviceMessage("");
    soundEnabled.current = true;
    setSoundOn(true);
    try { window.localStorage.setItem("safesos-buzzer-enabled", "1"); } catch { /* Ignore. */ }
    const audioTest = buzz();
    if (!("Notification" in window)) {
      const played = await audioTest;
      setDeviceAlertsOn(false);
      setDeviceMessage(played ? "The buzzer is on. This browser does not support system notifications; keep this page open for sound alerts." : "This browser does not support system notifications or audio alerts. Check the browser and device sound settings.");
      return;
    }
    let permission = window.Notification.permission;
    let permissionRequest: Promise<NotificationPermission> | null = null;
    try {
      if (permission === "default") permissionRequest = window.Notification.requestPermission();
    } catch {
      const played = await audioTest;
      setDeviceMessage(played ? "The buzzer is on, but the browser could not request system notification permission." : "The browser could not enable device alerts. Check this site’s notification and sound settings.");
      return;
    }
    try { if (permissionRequest) permission = await permissionRequest; }
    catch { permission = "denied"; }
    const played = await audioTest;
    if (permission !== "granted") {
      deviceAlertsEnabled.current = false;
      setDeviceAlertsOn(false);
      setDeviceMessage(permission === "denied" ? `${played ? "Buzzer is on. " : "Buzzer could not play. "}System notifications are blocked for this site. Allow them in browser or device settings.` : `${played ? "Buzzer is on." : "Turn up device media volume and check browser sound settings."} System notifications were not enabled.`);
      return;
    }
    deviceAlertsEnabled.current = true;
    setDeviceAlertsOn(true);
    const pushResult = await syncPushSubscription({ silent: true });
    setDeviceMessage(
      `${played ? "12-second buzzer started." : "Buzzer did not start; check device media volume and browser sound settings."} ${
        pushResult.ok
          ? "Background phone push alerts are enabled — you will be alerted even when the tab is closed."
          : `Phone notifications are enabled while Surakshit SOS is open. (${pushResult.reason ?? "Background push unavailable."})`
      }`,
    );
    await showDeviceNotification({ id: "test", notice_id: "safesos-test", status: "test", created_at: new Date().toISOString(), title: "Surakshit SOS device alerts enabled", body: "New verified reports and emergency buzzers will appear here." });
  }

  function toggleSound() {
    const next = !soundOn;
    if (!next) {
      soundEnabled.current = false;
      setSoundOn(false);
      try { window.localStorage.setItem("safesos-buzzer-enabled", "0"); } catch { /* Ignore. */ }
      stopBuzzer();
      setDeviceMessage("Buzzer alerts are off.");
      return;
    }
    void buzz().then((played) => {
      soundEnabled.current = played;
      setSoundOn(played);
      try { window.localStorage.setItem("safesos-buzzer-enabled", played ? "1" : "0"); } catch { /* Ignore. */ }
      if (played) setDeviceMessage("Buzzer test is playing for 12 seconds. New notices will sound while this page is open.");
    });
  }

  function markRead(id: string) {
    const next = [...new Set([...readIds, id])];
    setReadIds(next);
    try { window.localStorage.setItem(`safesos-alert-read:${userId ?? "public"}`, JSON.stringify(next)); } catch { /* Keep the current view responsive. */ }
  }

  function dismissAlert(noticeId: string) {
    const next = [...new Set([...dismissedIds, noticeId])];
    dismissedIdsRef.current = new Set(next);
    setDismissedIds(next);
    try { window.localStorage.setItem(`safesos-alert-dismissed:${userId ?? "public"}`, JSON.stringify(next)); } catch { /* Keep the current view responsive. */ }
  }

  function clearAllAlerts() {
    const next = [...new Set([...dismissedIds, ...items.map((item) => item.notice_id)])];
    dismissedIdsRef.current = new Set(next);
    setDismissedIds(next);
    try { window.localStorage.setItem(`safesos-alert-dismissed:${userId ?? "public"}`, JSON.stringify(next)); } catch { /* Keep the current view responsive. */ }
  }

  const visibleItems = items.filter((item) => !dismissedIds.includes(item.notice_id));
  const unread = visibleItems.filter((item) => !readIds.includes(item.id)).length;
  const popupSource = livePopup ? sourceLink(livePopup.source_summary) : null;

  return <>
    {livePopup ? (
      <div
        role="alert"
        aria-live="assertive"
        className="fixed inset-x-3 top-3 z-50 mx-auto max-w-lg rounded-lg border border-destructive bg-background p-4 shadow-2xl sm:left-auto sm:right-4 sm:top-4 sm:inset-x-auto sm:w-full"
      >
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 animate-pulse items-center justify-center rounded-lg bg-destructive text-white">
            <BellRing aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-destructive">Live Emergency Alert</p>
            <h3 className="mt-0.5 break-words text-base font-semibold leading-snug">{livePopup.title}</h3>
            <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{livePopup.body}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {popupSource ? (
                <a
                  href={popupSource.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-destructive px-3 text-xs font-semibold text-white hover:bg-destructive/90"
                >
                  Open details <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
              ) : null}
              {buzzerPlaying ? (
                <Button type="button" variant="outline" size="sm" className="min-h-9" onClick={stopBuzzer}>
                  Stop buzzer
                </Button>
              ) : null}
              <Button type="button" variant="ghost" size="sm" className="min-h-9" onClick={() => setLivePopup(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        </div>
      </div>
    ) : null}
    <section aria-label="Safety notifications" aria-live="polite" className="mx-auto w-full max-w-[1500px] px-4 pt-4 sm:px-7 2xl:px-10">
    <Card className="rounded-lg border-border shadow-none">
      <CardContent className="p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><BellRing aria-hidden="true" className="size-4" /></span>
            <div className="min-w-0"><h2 className="text-sm font-semibold sm:text-base">Live safety alerts</h2><p className="text-xs text-muted-foreground">{unread} unread · instant buzzer &amp; phone alerts</p></div>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <Button type="button" variant={deviceAlertsOn ? "secondary" : "default"} className="h-auto min-h-9 w-full whitespace-normal px-2.5 py-1.5 text-center text-xs leading-tight sm:w-auto sm:whitespace-nowrap sm:px-3.5 sm:text-sm sm:leading-normal" onClick={() => { void enableDeviceAlerts(); }} aria-pressed={deviceAlertsOn}>
              <BellRing aria-hidden="true" className="size-4 shrink-0" /><span>{deviceAlertsOn ? "Alerts on" : "Enable alerts"}</span>
            </Button>
            <Button type="button" variant="outline" className="h-auto min-h-9 w-full whitespace-normal px-2.5 py-1.5 text-center text-xs leading-tight sm:w-auto sm:whitespace-nowrap sm:px-3.5 sm:text-sm sm:leading-normal" onClick={toggleSound} aria-pressed={soundOn}>
              {soundOn ? <Volume2 aria-hidden="true" className="size-4 shrink-0" /> : <VolumeX aria-hidden="true" className="size-4 shrink-0" />}
              <span>{soundOn ? "Buzzer on" : "Test buzzer"}</span>
            </Button>
            {buzzerPlaying ? <Button type="button" variant="destructive" className="h-auto min-h-9 w-full whitespace-normal px-2.5 py-1.5 text-center text-xs leading-tight sm:w-auto sm:whitespace-nowrap sm:px-3.5 sm:text-sm sm:leading-normal" onClick={stopBuzzer}>Stop buzzer</Button> : null}
            {visibleItems.length > 0 ? <Button type="button" variant="ghost" className="h-auto min-h-9 w-full gap-1.5 whitespace-normal px-2.5 py-1.5 text-center text-xs leading-tight text-muted-foreground hover:text-destructive sm:w-auto sm:whitespace-nowrap sm:px-3 sm:text-sm sm:leading-normal" onClick={clearAllAlerts}><Trash2 aria-hidden="true" className="size-4 shrink-0" /><span>Clear all</span></Button> : null}
          </div>
        </div>
        {deviceMessage ? <p role="status" className="mt-2 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{deviceMessage}</p> : null}
        {message ? <p role="status" className="mt-2 break-words text-xs text-destructive [overflow-wrap:anywhere]">{message}</p> : null}
        {visibleItems.length ? <>
          <ul className="mt-3 divide-y divide-border border-t border-border">{(expanded ? visibleItems.slice(0, 6) : visibleItems.slice(0, 1)).map((item) => {
          const source = sourceLink(item.source_summary);
          return <li key={item.id} className="min-w-0 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="min-w-0 flex-1 break-words text-sm font-semibold [overflow-wrap:anywhere]">{item.title}</h3>
              <div className="flex max-w-full flex-wrap items-center gap-2">
                <Badge variant="outline" className="capitalize">{item.status.replaceAll("_", " ")}</Badge>
                <button
                  type="button"
                  onClick={() => dismissAlert(item.notice_id)}
                  aria-label={`Remove alert ${item.title}`}
                  className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border border-border px-2 text-xs font-medium text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
                >
                  <Trash2 aria-hidden="true" className="size-3.5 shrink-0" />
                  Remove
                </button>
              </div>
            </div>
            <p className={`mt-1.5 whitespace-pre-wrap break-words text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere] sm:text-sm ${expanded ? "" : "line-clamp-2"}`}>{item.body}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              <span>{formatDate(item.created_at)}</span>
              {item.expires_at ? <span>Expires {formatDate(item.expires_at)}</span> : null}
              {source ? <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex min-h-7 max-w-full items-center gap-1 break-words font-semibold text-primary underline underline-offset-4 [overflow-wrap:anywhere]"><span className="min-w-0 break-words [overflow-wrap:anywhere]">{source.label}</span><ExternalLink aria-hidden="true" className="size-3.5 shrink-0" /></a> : null}
              {!readIds.includes(item.id) ? <button type="button" onClick={() => markRead(item.id)} className="min-h-7 font-medium text-foreground underline underline-offset-4">Mark as read</button> : <span>Read</span>}
            </div>
          </li>;
        })}</ul>
        {visibleItems.length > 1 ? (
          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            className="mt-1 text-xs font-semibold text-primary hover:underline"
          >
            {expanded ? "Show less" : `Show all ${Math.min(visibleItems.length, 6)} alerts`}
          </button>
        ) : null}
        </> : null}
      </CardContent>
    </Card>
  </section>
  </>;
}
