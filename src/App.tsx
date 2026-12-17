import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertTriangle, Battery, BatteryCharging, Bell, BellOff, Check, CheckCircle2,
  ChevronRight, CircleHelp, Clock3, Home, Info, Lightbulb, LockKeyhole, Menu, Moon, Pause,
  Play, Plus, RotateCcw, Settings, ShieldCheck, Smartphone, Sun, TrendingDown, Wifi, X, Zap,
} from "lucide-react";
const UsageChart = lazy(() => import("./UsageChart"));

type Screen = "home" | "boost" | "usage" | "alerts" | "insights" | "settings";
type Theme = "dark" | "light" | "system";
type AlertItem = { id: number; title: string; message: string; time: Date; kind: "info" | "warning" | "critical" };
type BatteryReading = { level: number; charging: boolean; chargingTime: number; dischargingTime: number };
type BoostAction = { id: string; title: string; detail: string; icon: typeof Sun; done: boolean };
type SettingsState = {
  critical: number;
  low: number;
  boost: number;
  autoRecommend: boolean;
  brightness: boolean;
  background: boolean;
  connectivity: boolean;
  defaultLimit: number;
  warningPercent: number;
  lowAlerts: boolean;
  usageAlerts: boolean;
  sound: boolean;
};
type BatteryManagerLike = EventTarget & {
  level: number;
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
};
type NavigatorWithBattery = Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const INITIAL_SETTINGS: SettingsState = {
  critical: 15, low: 25, boost: 40, autoRecommend: true, brightness: true, background: true,
  connectivity: true, defaultLimit: 3, warningPercent: 80, lowAlerts: true, usageAlerts: true, sound: false,
};
const INITIAL_ACTIONS: Omit<BoostAction, "done">[] = [
  { id: "brightness", title: "Lower screen brightness", detail: "Open your display settings and choose a comfortable lower brightness.", icon: Sun },
  { id: "connectivity", title: "Review Wi-Fi & Bluetooth", detail: "Turn off connections you are not using in your device settings.", icon: Wifi },
  { id: "background", title: "Review background activity", detail: "Check battery settings for apps you do not need running in the background.", icon: Activity },
];
const NAV_ITEMS: { id: Screen; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "boost", label: "Smart Boost", icon: Zap },
  { id: "usage", label: "Usage limit", icon: Clock3 },
  { id: "insights", label: "Insights", icon: Activity },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id: "settings", label: "Settings", icon: Settings },
];

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return hours > 0
    ? `${hours}h ${String(minutes).padStart(2, "0")}m`
    : `${minutes}m ${String(secs).padStart(2, "0")}s`;
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`surface rounded-2xl border border-line bg-panel p-5 shadow-card sm:p-6 ${className}`}>{children}</section>;
}

function Button({
  children, onClick, variant = "primary", disabled = false, className = "", type = "button",
}: {
  children: React.ReactNode; onClick?: () => void; variant?: "primary" | "secondary" | "quiet" | "danger";
  disabled?: boolean; className?: string; type?: "button" | "submit";
}) {
  const styles = {
    primary: "bg-blue text-white hover:bg-blue/90",
    secondary: "border border-line bg-white/[.04] text-main hover:bg-white/[.08]",
    quiet: "text-muted hover:bg-white/[.06] hover:text-main",
    danger: "border border-danger/30 bg-danger/10 text-danger hover:bg-danger/20",
  };
  return <button type={type} onClick={onClick} disabled={disabled} className={`focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}>{children}</button>;
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} onClick={onChange} className={`focus-ring relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? "bg-blue" : "bg-white/15"}`}>
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${checked ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  );
}

function BatteryRing({ value, charging, demo }: { value: number; charging: boolean; demo?: boolean }) {
  const color = value < 20 ? "#E74C3C" : value <= 50 ? "#F39C12" : "#2ECC71";
  return (
    <div className="relative mx-auto flex h-48 w-48 items-center justify-center sm:h-56 sm:w-56" aria-label={`${value}% battery${demo ? ", manual demonstration" : ""}`}>
      <svg viewBox="0 0 220 220" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="110" cy="110" r="92" fill="none" stroke="currentColor" strokeOpacity=".1" strokeWidth="13" />
        <circle cx="110" cy="110" r="92" fill="none" stroke={color} strokeWidth="13" strokeLinecap="round" strokeDasharray={`${(value / 100) * 578} 578`} className="transition-all duration-700" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="flex items-center gap-1 text-5xl font-bold tracking-tight text-main">{value}<span className="mt-2 text-xl font-medium text-muted">%</span></div>
        <div className="mt-2 flex items-center gap-1.5 text-sm text-muted">{demo ? <CircleHelp size={16} /> : charging ? <BatteryCharging size={16} className="text-mint" /> : <Battery size={16} />} {demo ? "Manual value" : charging ? "Charging" : "On battery"}</div>
        {demo && <span className="mt-1 rounded-full bg-amber/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber">Demo reading</span>}
      </div>
    </div>
  );
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>{eyebrow && <p className="mb-2 text-xs font-bold uppercase tracking-[.18em] text-blue">{eyebrow}</p>}<h1 className="text-2xl font-bold tracking-tight text-main sm:text-3xl">{title}</h1>{description && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{description}</p>}</div>
      {action}
    </div>
  );
}

function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [showWelcome, setShowWelcome] = useState(true);
  const [step, setStep] = useState(0);
  const [battery, setBattery] = useState<BatteryReading | null>(null);
  const [batteryStatus, setBatteryStatus] = useState<"loading" | "available" | "unsupported" | "error">("loading");
  const [batteryError, setBatteryError] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [demoLevel, setDemoLevel] = useState(72);
  const [settings, setSettings] = useState(INITIAL_SETTINGS);
  const [theme, setTheme] = useState<Theme>("dark");
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [boostState, setBoostState] = useState<"idle" | "active" | "paused">("idle");
  const [boostActions, setBoostActions] = useState<BoostAction[]>([]);
  const [boostStartedAt, setBoostStartedAt] = useState<number | null>(null);
  const [boostSummary, setBoostSummary] = useState<{ duration: number; completed: number } | null>(null);
  const [usageLimit, setUsageLimit] = useState(INITIAL_SETTINGS.defaultLimit);
  const [customHours, setCustomHours] = useState("3");
  const [usageSeconds, setUsageSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerIntent, setTimerIntent] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [swStatus, setSwStatus] = useState<"checking" | "ready" | "unavailable">("checking");
  const [menuOpen, setMenuOpen] = useState(false);
  const [alertFilter, setAlertFilter] = useState<"all" | "warning">("all");
  const [systemLight, setSystemLight] = useState(false);
  const lastBatteryAlert = useRef("");
  const warnedUsage = useRef(false);
  const reachedUsage = useRef(false);
  const soundEnabled = useRef(settings.sound);

  useEffect(() => { soundEnabled.current = settings.sound; }, [settings.sound]);

  const addAlert = useCallback((title: string, message: string, kind: AlertItem["kind"] = "info", browserNotice = true) => {
    const item: AlertItem = { id: Date.now() + Math.random(), title, message, time: new Date(), kind };
    setAlerts((current) => [item, ...current]);
    if (soundEnabled.current && "AudioContext" in window) {
      try {
        const audio = new AudioContext();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.frequency.value = kind === "critical" ? 740 : 520;
        gain.gain.setValueAtTime(0.06, audio.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.16);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start();
        oscillator.stop(audio.currentTime + 0.16);
        oscillator.onended = () => { void audio.close(); };
      } catch { /* Audio may be unavailable or blocked by browser policy. */ }
    }
    if (browserNotice && "Notification" in window && Notification.permission === "granted") {
      try { new Notification(title, { body: message, icon: "/icons/icon.svg", tag: title }); } catch { /* Browser can reject notifications in unsupported contexts. */ }
    }
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) { setSwStatus("unavailable"); return; }
    navigator.serviceWorker.register("/sw.js")
      .then(() => setSwStatus("ready"))
      .catch(() => setSwStatus("unavailable"));
  }, []);

  useEffect(() => {
    const nav = navigator as NavigatorWithBattery;
    if (!nav.getBattery) { setBatteryStatus("unsupported"); return; }
    let manager: BatteryManagerLike | undefined;
    let stopped = false;
    const update = () => {
      if (!manager || stopped) return;
      setBattery({
        level: Math.round(manager.level * 100),
        charging: manager.charging,
        chargingTime: manager.chargingTime,
        dischargingTime: manager.dischargingTime,
      });
      setBatteryStatus("available");
    };
    nav.getBattery().then((result) => {
      if (stopped) return;
      manager = result;
      update();
      ["levelchange", "chargingchange", "chargingtimechange", "dischargingtimechange"].forEach((event) => manager?.addEventListener(event, update));
    }).catch((error: unknown) => {
      if (stopped) return;
      setBatteryStatus("error");
      setBatteryError(error instanceof Error ? error.message : "The battery status could not be read.");
    });
    return () => {
      stopped = true;
      if (manager) ["levelchange", "chargingchange", "chargingtimechange", "dischargingtimechange"].forEach((event) => manager?.removeEventListener(event, update));
    };
  }, []);

  useEffect(() => {
    if ("Notification" in window) setPermission(Notification.permission);
  }, []);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-color-scheme: light)");
    const update = () => setSystemLight(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const capturePrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", capturePrompt);
    return () => window.removeEventListener("beforeinstallprompt", capturePrompt);
  }, []);

  const activeLevel = demoMode ? demoLevel : battery?.level;
  const charging = demoMode ? false : battery?.charging ?? false;
  const isLight = theme === "light" || (theme === "system" && systemLight);
  const themeClass = `${isLight ? "light-theme" : ""} app-shell min-h-screen bg-ink text-copy transition-colors`;
  const updateSetting = <K extends keyof SettingsState>(key: K, value: SettingsState[K]) => setSettings((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    if (activeLevel === undefined || demoMode) return;
    const currentBand = activeLevel <= settings.critical ? "critical" : activeLevel <= settings.low ? "low" : "";
    if (!currentBand) { lastBatteryAlert.current = ""; return; }
    if (currentBand === lastBatteryAlert.current) return;
    lastBatteryAlert.current = currentBand;
    if (currentBand === "critical") addAlert("Critical battery", `Battery is at ${activeLevel}%, below your ${settings.critical}% critical threshold.`, "critical", true);
    else if (settings.lowAlerts) addAlert("Low battery", `Battery is at ${activeLevel}%, below your ${settings.low}% warning threshold.`, "warning", true);
  }, [activeLevel, demoMode, settings.critical, settings.low, settings.lowAlerts, addAlert]);

  useEffect(() => {
    const limitSeconds = usageLimit * 3600;
    if (settings.usageAlerts && !warnedUsage.current && usageSeconds >= limitSeconds * (settings.warningPercent / 100) && usageSeconds < limitSeconds) {
      warnedUsage.current = true;
      addAlert("Usage limit approaching", `You have used ${settings.warningPercent}% of your ChargeBoost session limit.`, "warning");
    }
    if (!reachedUsage.current && usageSeconds >= limitSeconds) {
      reachedUsage.current = true;
      setTimerRunning(false);
      setTimerIntent(false);
      if (settings.usageAlerts) addAlert("Usage limit reached", "Your ChargeBoost active-usage session has reached its limit.", "critical");
    }
  }, [usageSeconds, usageLimit, settings.warningPercent, settings.usageAlerts, addAlert]);

  useEffect(() => {
    if (!timerIntent) { setTimerRunning(false); return; }
    const handleVisibility = () => setTimerRunning(document.visibilityState === "visible");
    handleVisibility();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [timerIntent]);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => setUsageSeconds((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  useEffect(() => {
    if (screen !== "home" || !settings.autoRecommend || activeLevel === undefined || demoMode) return;
    if (activeLevel <= settings.boost && !alerts.some((alert) => alert.title === "Boost recommendation")) {
      addAlert("Boost recommendation", `Battery is at ${activeLevel}%. Review Smart Boost suggestions to conserve power.`, "info", false);
    }
  }, [screen, settings.autoRecommend, settings.boost, activeLevel, demoMode, alerts, addAlert]);

  const requestNotifications = async () => {
    if (!("Notification" in window)) { setPermission("unsupported"); return; }
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") addAlert("Notifications enabled", "ChargeBoost can now show alerts while this page is open.", "info", false);
    else if (result === "denied") addAlert("Notifications not enabled", "You can change notification permission in your browser settings.", "warning", false);
  };

  const activateBoost = () => {
    const list = INITIAL_ACTIONS.filter((action) => {
      if (action.id === "brightness") return settings.brightness;
      if (action.id === "connectivity") return settings.connectivity;
      return settings.background;
    }).map((action) => ({ ...action, done: false }));
    setBoostActions(list);
    setBoostState("active");
    setBoostStartedAt(Date.now());
    setBoostSummary(null);
    addAlert("Smart Boost started", "Your battery-saving checklist is ready. Recommendations require you to apply them in device settings.", "info");
  };
  const endBoost = () => {
    const elapsed = boostStartedAt ? Math.max(0, Math.floor((Date.now() - boostStartedAt) / 1000)) : 0;
    const completed = boostActions.filter((action) => action.done).length;
    setBoostSummary({ duration: elapsed, completed });
    setBoostState("idle");
    setBoostStartedAt(null);
    addAlert("Boost session complete", `${completed} of ${boostActions.length} recommendations marked complete.`, "info");
  };
  const toggleBoostAction = (id: string) => setBoostActions((actions) => actions.map((action) => action.id === id ? { ...action, done: !action.done } : action));

  const changeLimit = (hours: number) => {
    setUsageLimit(hours);
    warnedUsage.current = false;
    reachedUsage.current = false;
    updateSetting("defaultLimit", hours);
  };
  const startTimer = () => {
    if (usageSeconds >= usageLimit * 3600) {
      setUsageSeconds(0);
      warnedUsage.current = false;
      reachedUsage.current = false;
    }
    setTimerIntent(true);
    setTimerRunning(document.visibilityState === "visible");
  };
  const pauseTimer = () => { setTimerIntent(false); setTimerRunning(false); };
  const resetTimer = () => {
    pauseTimer();
    setUsageSeconds(0);
    warnedUsage.current = false;
    reachedUsage.current = false;
  };
  const useCustomLimit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = Number(customHours);
    if (Number.isFinite(value) && value >= 1 && value <= 12) changeLimit(value);
  };
  const installApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === "accepted") setInstallPrompt(null);
  };
  const filteredAlerts = alertFilter === "all" ? alerts : alerts.filter((alert) => alert.kind !== "info");
  const elapsedHours = usageSeconds / 3600;
  const remainingSeconds = Math.max(0, usageLimit * 3600 - usageSeconds);
  const usageProgress = Math.min(100, (usageSeconds / (usageLimit * 3600)) * 100);
  const completedActions = boostActions.filter((action) => action.done).length;
  const boostProgress = boostActions.length ? (completedActions / boostActions.length) * 100 : 0;
  const timeEstimate = useMemo(() => {
    if (!battery || charging || !Number.isFinite(battery.dischargingTime) || battery.dischargingTime <= 0 || battery.dischargingTime === Infinity) return null;
    return formatDuration(Math.round(battery.dischargingTime));
  }, [battery, charging]);
  const chartData = usageSeconds > 0 ? [{ session: "This session", hours: Number(elapsedHours.toFixed(2)) }] : [];

  const welcome = showWelcome && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-4 backdrop-blur-sm">
      <div className="surface w-full max-w-lg rounded-3xl border border-line bg-panel p-7 shadow-card sm:p-9" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue/15 text-blue"><Zap size={28} fill="currentColor" /></div>
        <p className="mb-2 text-xs font-bold uppercase tracking-[.18em] text-blue">A quick, honest introduction · {step + 1} of 5</p>
        <h2 id="welcome-title" className="text-2xl font-bold text-main">
          {["Battery clarity, without the guesswork", "What your browser can see", "A boost that guides, not controls", "A focused usage timer", "Private by design"][step]}
        </h2>
        <p className="mt-3 min-h-20 leading-7 text-muted">
          {[
            "ChargeBoost helps you understand available battery status and build thoughtful daily habits.",
            "On supported browsers, we read the live battery level and charging state. Battery health is not exposed by this app, and unsupported browsers are clearly labelled.",
            "Smart Boost gives you a checklist. Only you can change brightness, connectivity, or background activity in your device settings.",
            "The limit measures ChargeBoost's active session only. It is not total phone screen time and stops while this page is hidden.",
            "Your settings, alerts, and session details stay temporarily in this page's memory. Nothing is sent to a server, and a refresh clears them.",
          ][step]}
        </p>
        <div className="mt-8 flex items-center justify-between gap-3">
          <Button variant="quiet" onClick={() => setShowWelcome(false)}>Skip introduction</Button>
          <Button onClick={() => step === 4 ? setShowWelcome(false) : setStep((current) => current + 1)}>{step === 4 ? "Get started" : "Continue"}<ChevronRight size={16} /></Button>
        </div>
      </div>
    </div>
  );

  const renderHome = () => (
    <>
      <PageHeading eyebrow="Your device at a glance" title="Good to see you" description="A clear picture of your battery and the habits you control." action={<Button variant="secondary" onClick={() => setScreen("insights")}><Activity size={16} /> View insights</Button>} />
      {batteryStatus === "error" && <div role="status" className="mb-5 flex items-start gap-3 rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-main"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger" /><div><strong>Battery reading unavailable.</strong> {batteryError}</div></div>}
      <div className="grid gap-5 lg:grid-cols-[1.25fr_.75fr]">
        <Card className="flex flex-col items-center justify-center text-center">
          {activeLevel !== undefined ? (
            <>
              <div className="mb-5 flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-xs font-medium text-muted">{demoMode ? <CircleHelp size={14} /> : <Battery size={14} />}{demoMode ? "Manual demonstration" : "Live device reading"}</div>
              <BatteryRing value={activeLevel} charging={charging} demo={demoMode} />
              <p className="mt-4 text-sm font-medium text-main">{demoMode ? "Demonstration value only" : charging ? "Your device is charging" : "Battery is discharging"}</p>
              {timeEstimate && !demoMode && <p className="mt-1 text-xs text-muted">Estimated remaining: {timeEstimate} <span className="text-muted/70">(browser estimate)</span></p>}
              <p className="mt-2 text-xs text-muted">Battery health is not available through this browser.</p>
            </>
          ) : batteryStatus === "loading" ? (
            <div className="flex min-h-72 flex-col items-center justify-center"><div className="mb-5 h-12 w-12 animate-pulse rounded-full bg-blue/20" /><p className="font-semibold text-main">Checking battery support…</p><p className="mt-2 text-sm text-muted">This browser may not provide live device battery status.</p></div>
          ) : (
            <div className="max-w-sm py-10"><div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber/10 text-amber"><Battery size={26} /></div><h2 className="text-lg font-semibold text-main">Live battery monitoring unavailable in this browser</h2><p className="mt-2 text-sm leading-6 text-muted">ChargeBoost cannot read a real battery value here. You can try a clearly labelled manual demonstration instead.</p><Button className="mt-5" variant={demoMode ? "secondary" : "primary"} onClick={() => setDemoMode((current) => !current)}>{demoMode ? "Exit demo mode" : "Start manual demo"}</Button></div>
          )}
          {demoMode && <div className="mt-5 w-full max-w-xs text-left"><div className="mb-2 flex justify-between text-xs text-muted"><span>Manual demo level</span><span>{demoLevel}%</span></div><input aria-label="Manual demonstration battery level" type="range" min="1" max="100" value={demoLevel} onChange={(event) => setDemoLevel(Number(event.target.value))} className="w-full" /></div>}
          {batteryStatus === "available" && <p className="mt-4 text-[11px] text-muted">Browser battery access is limited and may be unavailable on some devices.</p>}
        </Card>
        <div className="flex flex-col gap-5">
          <Card>
            <div className="flex items-start justify-between"><div><p className="text-sm font-semibold text-main">Smart Boost</p><p className="mt-1 text-xs leading-5 text-muted">Get practical, device-guided saving tips.</p></div><div className="rounded-xl bg-blue/10 p-2.5 text-blue"><Zap size={19} /></div></div>
            <Button className="mt-5 w-full" onClick={() => { setScreen("boost"); if (boostState === "idle") activateBoost(); }}>{boostState === "active" ? "Continue boost" : "Activate Boost"}<ChevronRight size={16} /></Button>
          </Card>
          <Card>
            <div className="flex items-center justify-between"><div><p className="text-sm font-semibold text-main">Active use this session</p><p className="mt-1 text-xs text-muted">ChargeBoost session only</p></div><Clock3 size={19} className="text-blue" /></div>
            <div className="mt-5 flex items-end justify-between"><span className="text-3xl font-bold text-main">{formatDuration(usageSeconds)}</span><span className="text-xs text-muted">of {usageLimit}h</span></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-blue transition-all" style={{ width: `${usageProgress}%` }} /></div>
            <button onClick={() => setScreen("usage")} className="focus-ring mt-4 inline-flex items-center gap-1 text-sm font-medium text-blue">Manage usage limit <ChevronRight size={15} /></button>
          </Card>
          <Card className="!p-5">
            <h2 className="mb-4 text-sm font-semibold text-main">Quick settings</h2>
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><div className="rounded-lg bg-amber/10 p-2 text-amber"><Lightbulb size={17} /></div><span className="text-sm text-main">Brightness tips</span></div><Switch label="Brightness recommendations" checked={settings.brightness} onChange={() => updateSetting("brightness", !settings.brightness)} /></div>
              <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><div className="rounded-lg bg-blue/10 p-2 text-blue"><Wifi size={17} /></div><span className="text-sm text-main">Connectivity tips</span></div><Switch label="Connectivity recommendations" checked={settings.connectivity} onChange={() => updateSetting("connectivity", !settings.connectivity)} /></div>
            </div>
          </Card>
        </div>
      </div>
      {activeLevel !== undefined && activeLevel <= settings.boost && !demoMode && settings.autoRecommend && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber/25 bg-amber/10 p-4"><Lightbulb size={19} className="mt-0.5 shrink-0 text-amber" /><div className="flex-1"><p className="text-sm font-semibold text-main">A little more battery awareness</p><p className="mt-1 text-xs leading-5 text-muted">Your battery is at {activeLevel}%. Review optional Smart Boost recommendations.</p></div><Button variant="secondary" onClick={() => { setScreen("boost"); if (boostState === "idle") activateBoost(); }}>Review tips</Button></div>
      )}
    </>
  );

  const renderBoost = () => (
    <>
      <PageHeading eyebrow="Smart assistant" title="Smart Boost" description="Small, practical actions you can choose to make on your device. ChargeBoost never changes system settings for you." />
      <div className="grid gap-5 lg:grid-cols-[1fr_.72fr]">
        <Card>
          <div className="flex items-start gap-4"><div className="rounded-2xl bg-blue/10 p-3 text-blue"><Zap size={24} /></div><div><h2 className="text-lg font-semibold text-main">Your saving checklist</h2><p className="mt-1 text-sm text-muted">{boostState === "active" ? "Review each suggestion and mark the actions you complete." : boostState === "paused" ? "Your checklist is paused. Resume when you are ready." : "Start a guided session for recommendations tailored to your preferences."}</p></div></div>
          {boostState === "idle" ? (
            <div className="mt-7 rounded-xl border border-dashed border-line p-6 text-center"><p className="text-sm text-muted">No active boost session.</p><Button className="mt-4" onClick={activateBoost}><Play size={16} /> Activate Boost</Button></div>
          ) : (
            <>
              <div className="mt-6 flex flex-wrap gap-2"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${boostState === "active" ? "bg-mint/10 text-mint" : "bg-amber/10 text-amber"}`}>{boostState === "active" ? "Session active" : "Session paused"}</span><span className="rounded-full bg-white/[.05] px-3 py-1 text-xs text-muted">{completedActions} of {boostActions.length} complete</span></div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-mint transition-all" style={{ width: `${boostProgress}%` }} /></div>
              <div className="mt-5 space-y-3">
                {boostActions.length === 0 && <p className="rounded-xl bg-white/[.03] p-4 text-sm text-muted">All recommendations are switched off in Settings. You can enable suggestions there and start a new session.</p>}
                {boostActions.map((action) => {
                  const Icon = action.icon;
                  return <button key={action.id} disabled={boostState !== "active"} onClick={() => toggleBoostAction(action.id)} className={`focus-ring flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors ${action.done ? "border-mint/30 bg-mint/[.06]" : "border-line bg-white/[.02] hover:bg-white/[.04]"} disabled:cursor-default`}>
                    <span className={`mt-0.5 rounded-lg p-2 ${action.done ? "bg-mint/10 text-mint" : "bg-blue/10 text-blue"}`}>{action.done ? <Check size={17} /> : <Icon size={17} />}</span>
                    <span className="flex-1"><span className="block text-sm font-semibold text-main">{action.title}</span><span className="mt-1 block text-xs leading-5 text-muted">{action.detail}</span></span>
                    {action.done && <CheckCircle2 size={18} className="mt-1 text-mint" />}
                  </button>;
                })}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {boostState === "active" ? <Button variant="secondary" onClick={() => setBoostState("paused")}><Pause size={16} /> Pause Boost</Button> : <Button onClick={() => setBoostState("active")}><Play size={16} /> Resume Boost</Button>}
                <Button variant="quiet" onClick={endBoost}>End Boost</Button>
              </div>
            </>
          )}
        </Card>
        <div className="space-y-5">
          <Card>
            <div className="mb-4 flex items-center gap-3"><div className="rounded-xl bg-amber/10 p-2.5 text-amber"><Info size={19} /></div><h2 className="font-semibold text-main">What Boost can do</h2></div>
            <p className="text-sm leading-6 text-muted">ChargeBoost prepares recommendations and tracks which ones you mark complete. It cannot change brightness, turn off Wi-Fi or Bluetooth, close apps, or modify system settings.</p>
            <div className="mt-4 rounded-xl border border-line bg-white/[.03] p-4"><p className="text-xs font-semibold text-main">To apply a suggestion</p><p className="mt-1 text-xs leading-5 text-muted">Open your phone's Settings app, make the change yourself, then return here to mark it done.</p></div>
          </Card>
          {(boostSummary || boostState !== "idle") && <Card><h2 className="text-sm font-semibold text-main">Session summary</h2>{boostSummary ? <div className="mt-4 grid grid-cols-2 gap-3"><div className="soft-surface rounded-xl border border-line bg-white/[.03] p-3"><p className="text-xs text-muted">Actions checked</p><p className="mt-1 text-xl font-bold text-main">{boostSummary.completed}</p></div><div className="soft-surface rounded-xl border border-line bg-white/[.03] p-3"><p className="text-xs text-muted">Session duration</p><p className="mt-1 text-xl font-bold text-main">{formatDuration(boostSummary.duration)}</p></div></div> : <p className="mt-3 text-sm text-muted">{completedActions} of {boostActions.length} actions checked so far.</p>}</Card>}
        </div>
      </div>
    </>
  );

  const renderUsage = () => (
    <>
      <PageHeading eyebrow="Healthy habits" title="Daily usage limit" description="Set a goal for your time in ChargeBoost. This timer measures active use of this app only—not your phone's total screen time." />
      <div className="grid gap-5 lg:grid-cols-[1fr_.8fr]">
        <Card>
          <div className="flex items-center justify-between"><div><p className="text-sm font-semibold text-main">ChargeBoost timer session</p><p className="mt-1 text-xs text-muted">Timer pauses while this page is hidden.</p></div><div className="rounded-xl bg-blue/10 p-2.5 text-blue"><Clock3 size={20} /></div></div>
          <div className="my-8 text-center"><p className="text-5xl font-bold tracking-tight text-main sm:text-6xl">{formatDuration(usageSeconds)}</p><p className="mt-2 text-sm text-muted">elapsed of {usageLimit} hour{usageLimit === 1 ? "" : "s"}</p></div>
          <div className="mb-2 flex justify-between text-xs text-muted"><span>Session progress</span><span>{Math.floor(usageProgress)}%</span></div>
          <div className="h-3 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full transition-all ${usageProgress >= 100 ? "bg-danger" : usageProgress >= settings.warningPercent ? "bg-amber" : "bg-blue"}`} style={{ width: `${usageProgress}%` }} /></div>
          <div className="mt-3 flex justify-between text-xs text-muted"><span>0 min</span><span>{usageProgress >= 100 ? "Limit reached" : `${formatDuration(remainingSeconds)} remaining`}</span></div>
          {usageProgress >= settings.warningPercent && usageProgress < 100 && <div role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-amber/10 p-3 text-xs text-amber"><AlertTriangle size={16} />You have reached {settings.warningPercent}% of your chosen limit.</div>}
          <div className="mt-6 flex flex-wrap gap-2">{timerIntent ? <Button variant="secondary" onClick={pauseTimer}><Pause size={16} /> Pause timer</Button> : <Button onClick={startTimer} disabled={usageSeconds >= usageLimit * 3600}><Play size={16} /> Start tracking</Button>}<Button variant="quiet" onClick={resetTimer}><RotateCcw size={15} /> Reset</Button></div>
        </Card>
        <div className="space-y-5">
          <Card>
            <h2 className="text-sm font-semibold text-main">Choose a daily goal</h2><p className="mt-1 text-xs text-muted">Your selection stays in memory until you refresh or close the app.</p>
            <div className="mt-4 grid grid-cols-3 gap-2">{[1, 2, 3, 4, 5].map((hours) => <button key={hours} onClick={() => changeLimit(hours)} aria-pressed={usageLimit === hours} className={`focus-ring rounded-xl border px-3 py-3 text-sm font-semibold transition-colors ${usageLimit === hours ? "border-blue bg-blue/15 text-blue" : "border-line bg-white/[.03] text-muted hover:text-main"}`}>{hours} hour{hours === 1 ? "" : "s"}</button>)}</div>
            <form onSubmit={useCustomLimit} className="mt-4 flex items-end gap-2"><label className="flex-1 text-xs font-medium text-muted">Custom (1–12 hours)<input className="field mt-2 w-full rounded-xl border border-line bg-ink px-3 py-2.5 text-sm text-main" type="number" min="1" max="12" step=".25" value={customHours} onChange={(event) => setCustomHours(event.target.value)} /></label><Button variant="secondary" type="submit">Set custom</Button></form>
          </Card>
          <Card className="!p-5"><div className="flex gap-3"><div className="rounded-xl bg-blue/10 p-2.5 text-blue"><Info size={18} /></div><div><h2 className="text-sm font-semibold text-main">What this timer measures</h2><p className="mt-2 text-xs leading-5 text-muted">It counts only while ChargeBoost is open and visible. It pauses when you switch away or hide this page. It cannot track use of your device or other apps in the background.</p></div></div></Card>
        </div>
      </div>
    </>
  );

  const renderAlerts = () => (
    <>
      <PageHeading eyebrow="Stay informed" title="Notifications & alerts" description="Alerts are created on this device while ChargeBoost is open. No background push service is configured." action={permission === "granted" ? <span className="inline-flex items-center gap-2 rounded-xl bg-mint/10 px-3 py-2 text-xs font-semibold text-mint"><CheckCircle2 size={16} />Browser alerts enabled</span> : <Button onClick={requestNotifications}><Bell size={16} />Enable browser alerts</Button>} />
      {permission === "denied" && <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber/25 bg-amber/10 p-4 text-sm text-main"><BellOff size={18} className="mt-0.5 text-amber" /><p>Browser notifications are blocked. You can allow them in your browser's site settings. In-app alerts still appear here.</p></div>}
      {permission === "unsupported" && <div className="mb-5 flex items-start gap-3 rounded-xl border border-line bg-white/[.03] p-4 text-sm text-muted"><Info size={18} className="mt-0.5 text-blue" /><p>Browser notifications are unavailable here. ChargeBoost will continue to show in-app alerts while open.</p></div>}
      <Card>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2"><button onClick={() => setAlertFilter("all")} className={`focus-ring rounded-lg px-3 py-2 text-xs font-semibold ${alertFilter === "all" ? "bg-blue/15 text-blue" : "text-muted"}`}>All ({alerts.length})</button><button onClick={() => setAlertFilter("warning")} className={`focus-ring rounded-lg px-3 py-2 text-xs font-semibold ${alertFilter === "warning" ? "bg-blue/15 text-blue" : "text-muted"}`}>Warnings</button></div><Button variant="quiet" onClick={() => setAlerts([])} disabled={alerts.length === 0}><X size={15} />Clear all</Button></div>
        {filteredAlerts.length === 0 ? <div className="py-12 text-center"><div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[.04] text-muted"><Bell size={21} /></div><p className="font-semibold text-main">You're all caught up</p><p className="mt-1 text-sm text-muted">{alerts.length === 0 ? "Alerts from this session will appear here." : "No warnings or critical alerts right now."}</p></div> : <div className="space-y-3">{filteredAlerts.map((alert) => <div key={alert.id} className="flex items-start gap-3 rounded-xl border border-line bg-white/[.025] p-4"><div className={`mt-0.5 rounded-lg p-2 ${alert.kind === "critical" ? "bg-danger/10 text-danger" : alert.kind === "warning" ? "bg-amber/10 text-amber" : "bg-blue/10 text-blue"}`}>{alert.kind === "critical" ? <AlertTriangle size={17} /> : alert.kind === "warning" ? <AlertTriangle size={17} /> : <Info size={17} />}</div><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-main">{alert.title}</p><p className="mt-1 text-xs leading-5 text-muted">{alert.message}</p><p className="mt-2 text-[10px] text-muted">{alert.time.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p></div><button aria-label={`Dismiss ${alert.title}`} onClick={() => setAlerts((current) => current.filter((item) => item.id !== alert.id))} className="focus-ring rounded-lg p-1.5 text-muted hover:text-main"><X size={16} /></button></div>)}</div>}
      </Card>
      <p className="mt-4 text-xs leading-5 text-muted">Enabling browser alerts may show notifications while this page is open. There is no push server, so alerts are not delivered after the app is closed.</p>
    </>
  );

  const renderInsights = () => (
    <>
      <PageHeading eyebrow="Your session, not a guess" title="Battery insights" description="Insights use only information this browser makes available during the current session. No historical battery data is recorded." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="!p-5"><p className="text-xs text-muted">Current battery</p><p className="mt-2 text-2xl font-bold text-main">{activeLevel === undefined ? "Unavailable" : `${activeLevel}%`}</p><p className="mt-1 text-xs text-muted">{demoMode ? "Manual demo, not a device reading" : batteryStatus === "available" ? charging ? "Charging" : "Discharging" : "Not exposed by this browser"}</p></Card>
        <Card className="!p-5"><p className="text-xs text-muted">ChargeBoost active use</p><p className="mt-2 text-2xl font-bold text-main">{formatDuration(usageSeconds)}</p><p className="mt-1 text-xs text-muted">Current timer session only</p></Card>
        <Card className="!p-5"><p className="text-xs text-muted">Boost actions checked</p><p className="mt-2 text-2xl font-bold text-main">{completedActions}</p><p className="mt-1 text-xs text-muted">Current or most recent checklist</p></Card>
        <Card className="!p-5"><p className="text-xs text-muted">Battery health</p><p className="mt-2 text-2xl font-bold text-main">Unavailable</p><p className="mt-1 text-xs text-muted">Not provided by the web API</p></Card>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
        <Card><div className="mb-5 flex items-start justify-between"><div><h2 className="font-semibold text-main">Active usage</h2><p className="mt-1 text-xs text-muted">Measured ChargeBoost session only; no history is stored.</p></div><TrendingDown size={19} className="text-blue" /></div>
          {chartData.length ? <Suspense fallback={<div className="flex h-64 items-center justify-center text-sm text-muted">Loading chart…</div>}><UsageChart seconds={usageSeconds} /></Suspense> : <div className="flex h-56 flex-col items-center justify-center text-center"><div className="rounded-xl bg-white/[.04] p-3 text-muted"><Activity size={20} /></div><p className="mt-3 text-sm font-medium text-main">No active usage recorded yet</p><p className="mt-1 text-xs text-muted">Start the usage timer to see this session here.</p></div>}
        </Card>
        <Card><h2 className="font-semibold text-main">Simple ways to save</h2><div className="mt-4 space-y-4">{[
          ["Adjust brightness", "Choose a comfortable brightness level in your device settings.", Sun],
          ["Review connections", "Disable Wi-Fi or Bluetooth only when you do not need them.", Wifi],
          ["Check background activity", "Review battery usage in your operating system settings.", Activity],
        ].map(([title, detail, Icon]) => { const TipIcon = Icon as typeof Sun; return <div key={title as string} className="flex gap-3"><div className="h-fit rounded-lg bg-blue/10 p-2 text-blue"><TipIcon size={16} /></div><div><p className="text-sm font-medium text-main">{title as string}</p><p className="mt-1 text-xs leading-5 text-muted">{detail as string}</p></div></div>; })}</div></Card>
      </div>
      <div className="mt-5 rounded-xl border border-line bg-white/[.025] p-4 text-xs leading-5 text-muted"><Info size={15} className="mr-2 inline text-blue" />Battery readings and active usage are temporary and reset when this app is refreshed or closed. ChargeBoost does not infer battery health or invent past data.</div>
    </>
  );

  const renderSettings = () => (
    <>
      <PageHeading eyebrow="Make it yours" title="Settings" description="Adjust how ChargeBoost guides you. Changes take effect immediately and remain in memory for this session." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-mint/10 p-2.5 text-mint"><Battery size={19} /></div><div><h2 className="font-semibold text-main">Battery thresholds</h2><p className="text-xs text-muted">Alerts compare with real readings only.</p></div></div>
          {([["critical", "Critical battery alert", "Alert when the level drops to this value."], ["low", "Low battery warning", "Early warning threshold."], ["boost", "Boost recommendation", "Suggest Boost below this level."]] as const).map(([key, title, description]) => <div key={key} className="mb-5 last:mb-0"><div className="mb-2 flex justify-between gap-3"><div><label htmlFor={`range-${key}`} className="text-sm font-medium text-main">{title}</label><p className="mt-0.5 text-xs text-muted">{description}</p></div><span className="text-sm font-bold text-main">{settings[key]}%</span></div><input id={`range-${key}`} type="range" min={key === "critical" ? 5 : 10} max={key === "critical" ? 30 : 90} step="1" value={settings[key]} onChange={(event) => { const value = Number(event.target.value); if (key === "critical") setSettings((current) => ({ ...current, critical: value, low: Math.max(current.low, value + 1) })); else if (key === "low") setSettings((current) => ({ ...current, low: Math.max(current.critical + 1, value) })); else updateSetting("boost", value); }} className="w-full" /></div>)}
        </Card>
        <Card><div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-blue/10 p-2.5 text-blue"><Zap size={19} /></div><div><h2 className="font-semibold text-main">Boost recommendations</h2><p className="text-xs text-muted">Choose which suggestions appear.</p></div></div>
          {([
            ["autoRecommend", "Automatic recommendation", "Show a tip when battery is below your Boost threshold."],
            ["brightness", "Brightness saving", "Include a display brightness suggestion."],
            ["background", "Background activity", "Include an app activity review suggestion."],
            ["connectivity", "Connectivity saving", "Include a Wi-Fi and Bluetooth review suggestion."],
          ] as const).map(([key, title, detail]) => <div key={key} className="flex items-center justify-between gap-4 border-b border-line/70 py-3 last:border-0"><div><p className="text-sm font-medium text-main">{title}</p><p className="mt-1 text-xs text-muted">{detail}</p></div><Switch label={title} checked={settings[key]} onChange={() => updateSetting(key, !settings[key])} /></div>)}
        </Card>
        <Card><div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-amber/10 p-2.5 text-amber"><Clock3 size={19} /></div><div><h2 className="font-semibold text-main">Usage timer</h2><p className="text-xs text-muted">Applies to active ChargeBoost usage only.</p></div></div>
          <label className="text-sm font-medium text-main">Default daily limit <select className="field mt-2 block w-full rounded-xl border border-line bg-ink px-3 py-3 text-sm text-main" value={settings.defaultLimit} onChange={(event) => { const value = Number(event.target.value); updateSetting("defaultLimit", value); setUsageLimit(value); }}><option value="1">1 hour</option><option value="2">2 hours</option><option value="3">3 hours</option><option value="4">4 hours</option><option value="5">5 hours</option></select></label>
          <div className="mt-5"><div className="mb-2 flex justify-between"><label htmlFor="warning-range" className="text-sm font-medium text-main">Usage warning</label><span className="text-sm font-bold text-main">{settings.warningPercent}%</span></div><input id="warning-range" type="range" min="50" max="95" step="5" value={settings.warningPercent} onChange={(event) => { updateSetting("warningPercent", Number(event.target.value)); warnedUsage.current = false; }} className="w-full" /></div>
          <div className="mt-5 flex flex-wrap gap-2"><Button variant="secondary" onClick={startTimer}><Play size={15} />Start timer</Button><Button variant="quiet" onClick={pauseTimer}><Pause size={15} />Pause</Button><Button variant="quiet" onClick={resetTimer}><RotateCcw size={15} />Reset</Button></div>
        </Card>
        <Card><div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-blue/10 p-2.5 text-blue"><Bell size={19} /></div><div><h2 className="font-semibold text-main">Notifications</h2><p className="text-xs text-muted">Permission: <span className="capitalize text-main">{permission}</span></p></div></div>
          {([
            ["lowAlerts", "Low battery alerts", "Show an in-app alert for low battery."],
            ["usageAlerts", "Usage alerts", "Show 80% and limit-reached warnings."],
            ["sound", "Alert sound", "Use a short sound when supported by this browser."],
          ] as const).map(([key, title, detail]) => <div key={key} className="flex items-center justify-between gap-4 border-b border-line/70 py-3 last:border-0"><div><p className="text-sm font-medium text-main">{title}</p><p className="mt-1 text-xs text-muted">{detail}</p></div><Switch label={title} checked={settings[key]} onChange={() => updateSetting(key, !settings[key])} /></div>)}
          <Button className="mt-4 w-full" variant={permission === "granted" ? "secondary" : "primary"} onClick={requestNotifications} disabled={permission === "granted"}>{permission === "granted" ? <><CheckCircle2 size={16} />Notifications allowed</> : <><Bell size={16} />Enable browser notifications</>}</Button>
        </Card>
        <Card><div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-blue/10 p-2.5 text-blue"><Sun size={19} /></div><div><h2 className="font-semibold text-main">Appearance</h2><p className="text-xs text-muted">Choose the look that works for you.</p></div></div>
          <div className="grid grid-cols-3 gap-2">{(["dark", "light", "system"] as Theme[]).map((option) => <button key={option} onClick={() => setTheme(option)} aria-pressed={theme === option} className={`focus-ring rounded-xl border px-3 py-3 text-sm font-semibold capitalize ${theme === option ? "border-blue bg-blue/15 text-blue" : "border-line bg-white/[.03] text-muted hover:text-main"}`}>{option === "dark" ? <Moon size={16} className="mx-auto mb-1" /> : option === "light" ? <Sun size={16} className="mx-auto mb-1" /> : <Smartphone size={16} className="mx-auto mb-1" />}{option}</button>)}</div>
          <p className="mt-3 text-xs leading-5 text-muted">System theme follows your operating system preference.</p>
        </Card>
        <Card><div className="mb-4 flex items-center gap-3"><div className="rounded-xl bg-mint/10 p-2.5 text-mint"><ShieldCheck size={19} /></div><div><h2 className="font-semibold text-main">Privacy & installation</h2><p className="text-xs text-muted">Local, temporary, and transparent.</p></div></div>
          <ul className="space-y-2 text-xs leading-5 text-muted"><li>• No account, server, analytics, cookies, or database.</li><li>• Session data stays in memory and clears when you refresh or close.</li><li>• No battery data or usage data is transmitted.</li><li>• Battery health and other apps' usage are not accessible to this PWA.</li></ul>
          <div className="mt-4 rounded-xl border border-line bg-white/[.03] p-3 text-xs text-muted">Offline app shell: <span className={swStatus === "ready" ? "font-semibold text-mint" : "font-semibold text-amber"}>{swStatus === "checking" ? "Checking…" : swStatus === "ready" ? "Ready" : "Unavailable in this context"}</span></div>
          <div className="mt-3 flex flex-wrap gap-2">{installPrompt && <Button onClick={installApp}><Plus size={16} />Install ChargeBoost</Button>}<Button variant="secondary" onClick={() => addAlert("Add to Home Screen", "Open your browser menu and choose “Add to Home Screen” or “Install app” to use ChargeBoost like an app.", "info", false)}><Smartphone size={16} />Installation help</Button></div>
          {swStatus !== "ready" && <p className="mt-3 text-xs text-muted">For offline support and installation, open ChargeBoost from a secure HTTPS connection or localhost.</p>}
        </Card>
      </div>
    </>
  );

  const content = {
    home: renderHome,
    boost: renderBoost,
    usage: renderUsage,
    alerts: renderAlerts,
    insights: renderInsights,
    settings: renderSettings,
  }[screen]();

  return (
    <div className={themeClass}>
      {welcome}
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        <aside className="sidebar sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-ink px-5 py-7 lg:flex">
          <button onClick={() => setScreen("home")} aria-label="ChargeBoost home" className="focus-ring mb-10 flex items-center gap-3 rounded-lg text-left"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue text-white"><Zap size={22} fill="currentColor" /></div><span><span className="block text-lg font-bold text-main">ChargeBoost</span><span className="block text-[10px] uppercase tracking-[.15em] text-muted">Battery, balanced</span></span></button>
          <nav aria-label="Main navigation" className="space-y-1">{NAV_ITEMS.map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => setScreen(item.id)} className={`focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors ${screen === item.id ? "bg-blue/15 text-blue" : "text-muted hover:bg-white/[.04] hover:text-main"}`}><Icon size={18} /><span>{item.label}</span>{item.id === "alerts" && alerts.length > 0 && <span className="ml-auto rounded-full bg-danger/15 px-2 py-0.5 text-[10px] text-danger">{alerts.length}</span>}</button>; })}</nav>
          <div className="mt-auto rounded-2xl border border-line bg-white/[.025] p-4"><div className="mb-2 flex items-center gap-2 text-xs font-semibold text-main"><LockKeyhole size={15} className="text-mint" />Your privacy matters</div><p className="text-[11px] leading-5 text-muted">No accounts, tracking, or data sent to servers. Session information stays in memory.</p><button onClick={() => setScreen("settings")} className="focus-ring mt-3 text-xs font-semibold text-blue">Privacy details</button></div>
        </aside>
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 border-b border-line/80 bg-ink/90 px-4 py-3 backdrop-blur-xl sm:px-7 lg:px-10">
            <div className="flex items-center justify-between"><div className="flex items-center gap-3 lg:hidden"><button aria-label="Open navigation" onClick={() => setMenuOpen((open) => !open)} className="focus-ring rounded-lg p-2 text-muted"><Menu size={20} /></button><div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue text-white"><Zap size={17} fill="currentColor" /></div><span className="font-bold text-main">ChargeBoost</span></div><div className="hidden text-sm font-medium text-muted lg:block">{NAV_ITEMS.find((item) => item.id === screen)?.label}</div><div className="ml-auto flex items-center gap-2"><span className="hidden rounded-full border border-line px-3 py-1.5 text-[11px] text-muted sm:inline-flex sm:items-center sm:gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-mint" />Private session</span><button aria-label="Open alerts" onClick={() => setScreen("alerts")} className="focus-ring relative rounded-xl p-2.5 text-muted hover:bg-white/[.05] hover:text-main"><Bell size={19} />{alerts.length > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-danger" />}</button></div></div>
            {menuOpen && <nav aria-label="Mobile navigation" className="absolute left-0 right-0 top-full border-b border-line bg-panel p-3 shadow-card lg:hidden">{NAV_ITEMS.map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => { setScreen(item.id); setMenuOpen(false); }} className={`focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm ${screen === item.id ? "bg-blue/15 text-blue" : "text-muted"}`}><Icon size={17} />{item.label}</button>; })}</nav>}
          </header>
          <main className="px-4 pb-28 pt-7 sm:px-7 sm:pt-9 lg:px-10 lg:pb-10">{content}<footer className="mt-10 border-t border-line/70 pt-5 text-center text-[11px] leading-5 text-muted">ChargeBoost provides guidance, not device control. Battery features depend on browser support. Your session resets when you leave or refresh.</footer></main>
        </div>
      </div>
      <nav aria-label="Primary navigation" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink/95 px-2 pb-[max(env(safe-area-inset-bottom),.35rem)] pt-2 backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-xl grid-cols-5 gap-1">{[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[2], NAV_ITEMS[4], NAV_ITEMS[5]].map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => setScreen(item.id)} className={`focus-ring relative flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium ${screen === item.id ? "text-blue" : "text-muted"}`}><Icon size={19} />{item.label}{item.id === "alerts" && alerts.length > 0 && <span className="absolute right-3 top-0 h-2 w-2 rounded-full bg-danger" />}</button>; })}</div>
      </nav>
    </div>
  );
}

export default App;
