import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";

const scriptUrl = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface Turnstile {
  render(container: HTMLElement, options: {
    sitekey: string;
    action: "contact";
    size: "compact";
    "response-field": false;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "timeout-callback": () => void;
    "error-callback": () => boolean;
  }): string;
  reset(id: string): void;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

export interface ContactVerification {
  takeToken(): string | null;
  reset(): void;
}

type Notice = "missing" | "unconfigured" | "unavailable" | "expired" | "failed" | "waiting" | "loading";
const notices: Record<Notice, string> = {
  missing: "Complete verification, then select Send message, or contact us by phone or email.",
  unconfigured: "Verification is unavailable. Please contact us by phone or email.",
  unavailable: "Verification is unavailable. Select Retry verification, then Send message, or contact us by phone or email.",
  expired: "Verification expired. Verify again, then select Send message, or contact us by phone or email.",
  failed: "Verification failed. Select Retry verification, then Send message, or contact us by phone or email.",
  waiting: "Loading verification…",
  loading: "Loading verification…",
};
const retryable = new Set<Notice>(["unavailable", "expired", "failed", "loading"]);
const noticeableWait = 1_000;

function loadTurnstile(ready: (api?: Turnstile) => void) {
  if (window.turnstile) {
    ready(window.turnstile);
    return;
  }

  const script = document.querySelector<HTMLScriptElement>(`script[src="${scriptUrl}"]`) ?? document.createElement("script");
  const listeners = new AbortController();
  const timer = window.setTimeout(() => finish(), 15_000);
  function detach() {
    window.clearTimeout(timer);
    listeners.abort();
  }
  function finish(api?: Turnstile) {
    detach();
    if (!api) script.remove();
    ready(api);
  }
  script.addEventListener("load", () => finish(window.turnstile), { signal: listeners.signal });
  script.addEventListener("error", () => finish(), { signal: listeners.signal });
  if (!script.isConnected) {
    script.src = scriptUrl;
    script.async = true;
    document.head.append(script);
  }
  return detach;
}

export default function ContactTurnstile({ ref }: { ref: Ref<ContactVerification> }) {
  const sitekey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
  const group = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const retry = useRef<HTMLButtonElement>(null);
  const widget = useRef<{ api: Turnstile; id: string } | null>(null);
  const token = useRef<string | null>(null);
  const submitting = useRef(false);
  // Focus-driven notices are read as the group's description; only background changes use the live region.
  const [notice, setNotice] = useState<{ kind: Notice; announce: boolean } | null>(sitekey ? null : { kind: "unconfigured", announce: false });
  const [attempt, setAttempt] = useState(0);
  const [focusRequest, setFocusRequest] = useState(0);
  const loading = notice?.kind === "loading";
  const pending = loading || notice?.kind === "waiting";

  useLayoutEffect(() => {
    if (focusRequest) group.current?.focus();
  }, [focusRequest]);

  useImperativeHandle(ref, () => ({
    takeToken() {
      const value = token.current;
      if (!widget.current || !value) {
        setNotice((previous) => previous ?? { kind: "missing", announce: false });
        setFocusRequest((n) => n + 1);
        return null;
      }
      submitting.current = true;
      token.current = null;
      return value;
    },
    reset() {
      submitting.current = false;
      const current = widget.current;
      if (!current) return;
      try {
        current.api.reset(current.id);
      } catch {
        token.current = null;
        setNotice({ kind: "unavailable", announce: true });
      }
    },
  }), []);

  useEffect(() => {
    const target = container.current;
    if (!sitekey || !target) return;
    let active = true;
    // Only a noticeable first wait is shown and announced; a retry already shows its own loading state.
    const wait = window.setTimeout(() => {
      setNotice((previous) => previous ?? { kind: "waiting", announce: true });
    }, noticeableWait);

    function update(value: string | null, kind: Notice | null) {
      if (!active || submitting.current) return;
      token.current = value;
      setNotice(kind && { kind, announce: true });
    }

    const detach = loadTurnstile((api) => {
      window.clearTimeout(wait);
      if (!active) return;
      if (!api || typeof api.reset !== "function" || typeof api.remove !== "function") {
        update(null, "unavailable");
        return;
      }
      try {
        const id = api.render(target, {
          sitekey, action: "contact", size: "compact", "response-field": false,
          callback: (value) => {
            if (typeof value === "string" && value.length <= 2048 && value.trim()) update(value, null);
            else update(null, "failed");
          },
          "expired-callback": () => update(null, "expired"),
          "timeout-callback": () => update(null, "expired"),
          "error-callback": () => {
            update(null, "failed");
            return true;
          },
        });
        if (typeof id === "string" && id) {
          widget.current = { api, id };
          // Retry is removed once the widget is ready; keep keyboard users at the widget, but never pull focus back.
          if (retry.current && retry.current === document.activeElement) setFocusRequest((n) => n + 1);
          setNotice((previous) => (previous?.kind === "loading" || previous?.kind === "waiting" ? null : previous));
        } else {
          update(null, "unavailable");
        }
      } catch {
        update(null, "unavailable");
      }
    });

    return () => {
      active = false;
      window.clearTimeout(wait);
      detach?.();
      token.current = null;
      const current = widget.current;
      widget.current = null;
      if (current) current.api.remove(current.id);
    };
  }, [sitekey, attempt]);

  return (
    <div ref={group} role="group" tabIndex={-1} aria-labelledby="verification-label" aria-describedby="verification-error" className="scroll-my-2">
      <p id="verification-label" className="text-sm font-medium">Verification *</p>
      <div ref={container} className="not-empty:mt-2" />
      <p id="verification-error" aria-hidden={notice?.announce || undefined}
        className={`text-sm not-empty:mt-2 ${pending ? "text-muted-foreground" : "text-destructive"}`}>
        {notice && notices[notice.kind]}
      </p>
      <p role="status" className="sr-only">{notice?.announce ? notices[notice.kind] : null}</p>
      {sitekey && notice && retryable.has(notice.kind) && (
        <button ref={retry} type="button" aria-disabled={loading} className="button-text mt-2 min-h-6 aria-disabled:cursor-wait" onClick={() => {
          if (loading) return;
          setNotice({ kind: "loading", announce: true });
          setAttempt((n) => n + 1);
        }}>Retry verification</button>
      )}
    </div>
  );
}
