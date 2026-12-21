"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, ExternalLink, Volume2, VolumeX } from "lucide-react";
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

export function NotificationInbox({ userId }: { userId?: string }) {
  const [items, setItems] = useState<Notification[]>([]);
  const [message, setMessage] = useState("");
  const [soundOn, setSoundOn] = useState(false);
  const [buzzerPlaying, setBuzzerPlaying] = useState(false);
  const [deviceAlertsOn, setDeviceAlertsOn] = useState(false);
  const [deviceMessage, setDeviceMessage] = useState("");
  const [readIds, setReadIds] = useState<string[]>([]);
  const previousIds = useRef<Set<string> | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const soundEnabled = useRef(false);
  const deviceAlertsEnabled = useRef(false);
  const buzzerNodes = useRef<Array<{ oscillator: OscillatorNode; gain: GainNode }>>([]);
  const buzzerTimer = useRef<number | null>(null);

  const stopBuzzer = useCallback(() => {
    if (buzzerTimer.current !== null) window.clearTimeout(buzzerTimer.current);
    buzzerTimer.current = null;
    const now = audioContext.current?.currentTime ?? 0;
    for (const { oscillator, gain } of buzzerNodes.current) {
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.025);
        oscillator.stop(now + 0.12);
      } catch { /* The tone may already have ended. */ }
    }
    buzzerNodes.current = [];
    setBuzzerPlaying(false);
  }, []);

  const buzz = useCallback(async () => {
    const AudioContextConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return false;
    try {
      if (buzzerTimer.current !== null) return true;
      const context = audioContext.current?.state === "closed" ? new AudioContextConstructor() : audioContext.current ?? new AudioContextConstructor();
      audioContext.current = context;
      if (context.state === "suspended") await context.resume();
      if (context.state !== "running") return false;

      const start = context.currentTime;
      const duration = 12;
      const end = start + duration;
      const primary = context.createOscillator();
      const primaryGain = context.createGain();
      primary.type = "sawtooth";
      primary.frequency.setValueAtTime(720, start);
      for (let time = start; time < end; time += 0.6) {
        primary.frequency.linearRampToValueAtTime(1_080, Math.min(time + 0.3, end));
        primary.frequency.linearRampToValueAtTime(720, Math.min(time + 0.6, end));
      }
      primaryGain.gain.setValueAtTime(0.0001, start);
      primaryGain.gain.exponentialRampToValueAtTime(0.34, start + 0.06);
      primaryGain.gain.setValueAtTime(0.34, end - 0.12);
      primaryGain.gain.exponentialRampToValueAtTime(0.0001, end);
      primary.connect(primaryGain);
      primaryGain.connect(context.destination);

      const undertone = context.createOscillator();
      const undertoneGain = context.createGain();
      undertone.type = "square";
      undertone.frequency.setValueAtTime(360, start);
      for (let time = start; time < end; time += 0.6) {
        undertone.frequency.linearRampToValueAtTime(540, Math.min(time + 0.3, end));
        undertone.frequency.linearRampToValueAtTime(360, Math.min(time + 0.6, end));
      }
      undertoneGain.gain.setValueAtTime(0.0001, start);
      undertoneGain.gain.exponentialRampToValueAtTime(0.1, start + 0.06);
      undertoneGain.gain.setValueAtTime(0.1, end - 0.12);
      undertoneGain.gain.exponentialRampToValueAtTime(0.0001, end);
      undertone.connect(undertoneGain);
      undertoneGain.connect(context.destination);

      buzzerNodes.current = [{ oscillator: primary, gain: primaryGain }, { oscillator: undertone, gain: undertoneGain }];
      primary.start(start);
      undertone.start(start);
      primary.stop(end + 0.02);
      undertone.stop(end + 0.02);
      setBuzzerPlaying(true);
      buzzerTimer.current = window.setTimeout(stopBuzzer, duration * 1_000 + 100);
      return true;
    } catch {
      return false;
    }
  }, [stopBuzzer]);

  useEffect(() => () => stopBuzzer(), [stopBuzzer]);

  const showDeviceNotification = useCallback(async (item: Notification) => {
    if (!("Notification" in window) || window.Notification.permission !== "granted") return;
    const options: NotificationOptions = {
      body: item.body.slice(0, 240),
      icon: "/icon.svg",
      tag: `safesos-${item.notice_id}`,
      data: { url: window.location.origin },
    };
    try {
      if ("serviceWorker" in navigator) {
        let registration = await navigator.serviceWorker.getRegistration("/");
        if (!registration) registration = await navigator.serviceWorker.register("/sw.js");
        await registration.showNotification(item.title, options);
      } else {
        const notification = new window.Notification(item.title, options);
        notification.onclick = () => { window.focus(); notification.close(); };
      }
    } catch {
      setDeviceMessage("The browser allowed notifications, but could not show one. Check this site’s notification settings.");
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    const readKey = `safesos-alert-read:${userId}`;
    try {
      setReadIds(JSON.parse(window.localStorage.getItem(readKey) ?? "[]") as string[]);
    } catch { /* Keep preferences in memory when storage is unavailable. */ }

    let active = true;
    const refresh = async () => {
      try {
        const next = await apiData<Notification[]>("/api/v1/notifications");
        if (!active) return;
        const nextIds = new Set(next.map((item) => item.id));
        const arrived = previousIds.current !== null && next.some((item) => !previousIds.current?.has(item.id));
        const freshItems = previousIds.current === null ? [] : next.filter((item) => !previousIds.current?.has(item.id));
        if (arrived && soundEnabled.current) void buzz();
        if (deviceAlertsEnabled.current) {
          for (const item of freshItems) void showDeviceNotification(item);
        }
        previousIds.current = nextIds;
        setItems(next);
        setMessage("");
      } catch {
        if (active) setMessage("Notifications could not be refreshed. Check your connection and try again.");
      }
    };
    void refresh();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 20_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [buzz, showDeviceNotification, userId]);

  async function enableDeviceAlerts() {
    setDeviceMessage("");
    soundEnabled.current = true;
    setSoundOn(true);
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
      setDeviceMessage(`${played ? "12-second buzzer started." : "Buzzer did not start; check device media volume and browser sound settings."} System notifications are enabled for this session. The test notification confirms they can appear on this device.`);
    await showDeviceNotification({ id: "test", notice_id: "safesos-test", status: "test", created_at: new Date().toISOString(), title: "SafeSOS device alerts enabled", body: "New disaster notices can appear here while SafeSOS is open." });
  }

  function toggleSound() {
    if (!userId) return;
    const next = !soundOn;
    setSoundOn(next);
    soundEnabled.current = next;
    if (next) void buzz();
  }

  function markRead(id: string) {
    if (!userId) return;
    const next = [...new Set([...readIds, id])];
    setReadIds(next);
    try { window.localStorage.setItem(`safesos-alert-read:${userId}`, JSON.stringify(next)); } catch { /* Keep the current view responsive. */ }
  }

  const unread = items.filter((item) => !readIds.includes(item.id)).length;

  return <section aria-label="Safety notifications" aria-live="polite" className="mx-auto w-full max-w-[1500px] px-4 pt-4 sm:px-7 2xl:px-10">
    <Card className="rounded-2xl border-border shadow-none">
      <CardContent className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary"><BellRing aria-hidden="true" className="size-5" /></span>
            <div><h2 className="font-semibold">Safety notifications</h2><p className="text-xs text-muted-foreground">{userId ? `${unread} unread · refreshed every 20 seconds while this page is open` : "Sign in to receive notices sent to your account."}</p></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant={deviceAlertsOn ? "secondary" : "default"} className="min-h-11" onClick={() => { void enableDeviceAlerts(); }} aria-pressed={deviceAlertsOn}>
              <BellRing aria-hidden="true" className="size-4" />{deviceAlertsOn ? "Device alerts on" : "Enable device alerts"}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={toggleSound} aria-pressed={soundOn}>
              {soundOn ? <Volume2 aria-hidden="true" className="size-4" /> : <VolumeX aria-hidden="true" className="size-4" />}
              {soundOn ? "Buzzer on" : "Enable buzzer"}
            </Button>
            {buzzerPlaying ? <Button type="button" variant="destructive" className="min-h-11" onClick={stopBuzzer}>Stop buzzer</Button> : null}
          </div>
        </div>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">Each new notice triggers a continuous 12-second buzzer and device notification. Keep SafeSOS open; remote push delivery is not connected yet. You can stop the buzzer early.</p>
        {deviceMessage ? <p role="status" className="mt-2 text-sm text-muted-foreground">{deviceMessage}</p> : null}
        {message ? <p role="status" className="mt-3 text-sm text-destructive">{message}</p> : null}
        {items.length ? <ul className="mt-4 divide-y divide-border border-t border-border">{items.slice(0, 5).map((item) => {
          const source = sourceLink(item.source_summary);
          return <li key={item.id} className="py-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-semibold">{item.title}</h3>
              <Badge variant="outline" className="capitalize">{item.status.replaceAll("_", " ")}</Badge>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{item.body}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
              <span>Received {formatDate(item.created_at)}</span>
              {item.expires_at ? <span>Expires {formatDate(item.expires_at)}</span> : null}
              {source ? <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 font-semibold text-primary underline underline-offset-4">{source.label}<ExternalLink aria-hidden="true" className="size-3.5" /></a> : null}
              {!readIds.includes(item.id) ? <button type="button" onClick={() => markRead(item.id)} className="min-h-8 font-medium text-foreground underline underline-offset-4">Mark as read</button> : <span>Read</span>}
            </div>
          </li>;
        })}</ul> : <p className="mt-4 text-sm text-muted-foreground">{userId ? "No safety notifications have arrived yet." : "You can test device notifications here. Sign in to receive notices addressed to your account."}</p>}
      </CardContent>
    </Card>
  </section>;
}
