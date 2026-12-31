import { useEffect, useRef, useState } from "react";
import { Smartphone, RotateCw } from "lucide-react";

export function LoadingScreen({ te }: { te: boolean }) {
  return (
    <section className="pf-startup" role="status" aria-live="polite">
      <div className="pf-startup-emblem" aria-hidden="true">
        <img src="/mark.svg" alt="" />
      </div>
      <p className="pf-startup-kicker">SANKRANTI · ARENA</p>
      <h1>
        PUNJU <span>FIGHT</span>
      </h1>
      <p className="pf-startup-title-te">పుంజు ఫైట్</p>
      <div className="pf-startup-track" aria-hidden="true">
        <i />
      </div>
      <p className="pf-startup-caption">
        {te ? "బరి సిద్ధమవుతోంది…" : "Preparing the arena…"}
      </p>
    </section>
  );
}

const portraitQuery =
  "(orientation: portrait) and (any-pointer: coarse) and (max-width: 1024px)";
type LandscapeLock = ScreenOrientation & {
  lock?: (orientation: "landscape") => Promise<void>;
};

export function LandscapePrompt({
  enabled,
  te,
}: {
  enabled: boolean;
  te: boolean;
}) {
  const [portrait, setPortrait] = useState(
    () => matchMedia(portraitQuery).matches,
  );
  const [dismissed, setDismissed] = useState(false);
  const [notice, setNotice] = useState(false);
  const [pending, setPending] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const t = (en: string, telugu: string) => (te ? telugu : en);
  const visible = enabled && portrait && !dismissed;

  useEffect(() => {
    const query = matchMedia(portraitQuery);
    const update = () => {
      setPortrait(query.matches);
      if (!query.matches) setNotice(false);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const node = modal.current;
    if (!visible || !node) return;
    if (!node.open) {
      if (typeof node.showModal === "function") node.showModal();
      else node.setAttribute("open", "");
    }
    return () => {
      if (node.open && typeof node.close === "function") node.close();
    };
  }, [visible]);

  const landscape = async () => {
    const orientation = window.screen.orientation as LandscapeLock | undefined;
    // Do not enter full screen on page load. This action is user-initiated.
    if (!orientation?.lock) {
      setNotice(true);
      return;
    }
    setPending(true);
    let enteredFullscreen = false;
    try {
      const installed =
        matchMedia("(display-mode: standalone)").matches ||
        matchMedia("(display-mode: fullscreen)").matches;
      if (
        !installed &&
        !document.fullscreenElement &&
        typeof document.documentElement.requestFullscreen === "function"
      ) {
        await document.documentElement.requestFullscreen();
        enteredFullscreen = true;
      }
      await orientation.lock("landscape");
    } catch {
      if (
        enteredFullscreen &&
        document.fullscreenElement &&
        typeof document.exitFullscreen === "function"
      ) {
        try {
          await document.exitFullscreen();
        } catch {
          /* manual rotation still works */
        }
      }
      setNotice(true);
    } finally {
      setPending(false);
    }
  };

  if (!visible) return null;
  return (
    <dialog
      ref={modal}
      className="pf-landscape"
      aria-labelledby="pf-landscape-title"
      onCancel={(event) => {
        event.preventDefault();
        setDismissed(true);
      }}
    >
      <div className="pf-rotate-illustration" aria-hidden="true">
        <Smartphone size={68} strokeWidth={1.7} />
        <RotateCw size={30} strokeWidth={2} />
      </div>
      <p className="pf-startup-kicker">PUNJU FIGHT</p>
      <h2 id="pf-landscape-title">
        {t("Play in landscape", "ల్యాండ్‌స్కేప్‌లో ఆడండి")}
      </h2>
      <p>
        {t(
          "Turn your phone sideways for a wider arena and easier controls.",
          "విశాలమైన బరి, సులభమైన కంట్రోల్స్ కోసం ఫోన్‌ను అడ్డంగా తిప్పండి.",
        )}
      </p>
      <button className="primary wide" onClick={landscape} disabled={pending}>
        {pending
          ? t("Switching…", "మారుతోంది…")
          : t("Enter landscape", "ల్యాండ్‌స్కేప్ ప్రారంభించు")}
      </button>
      {notice && (
        <p className="pf-rotate-notice" role="status">
          {t(
            "Your browser could not switch automatically. Enable auto-rotate and turn the phone sideways.",
            "బ్రౌజర్ స్వయంగా మార్చలేకపోయింది. ఆటో-రోటేట్ ఆన్ చేసి ఫోన్‌ను అడ్డంగా తిప్పండి.",
          )}
        </p>
      )}
      <button
        className="pf-portrait-continue"
        onClick={() => setDismissed(true)}
      >
        {t("Continue in portrait", "పోర్ట్రైట్‌లో కొనసాగించు")}
      </button>
    </dialog>
  );
}
