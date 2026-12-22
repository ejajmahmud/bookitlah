"use client";

import { useEffect, useRef, useState } from "react";

/** Camera scanner for QR tickets. Uses the browser's built-in barcode reader where it exists; typing the code always works. */
export function Scanner() {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    let stop = false;
    (async () => {
      const Detector = (window as any).BarcodeDetector;
      if (!Detector) {
        setMsg("This browser cannot scan with the camera. Type the booking code instead.");
        setOn(false);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const detector = new Detector({ formats: ["qr_code"] });
        while (!stop) {
          const codes = await detector.detect(video.current).catch(() => []);
          if (codes[0]?.rawValue) {
            const input = document.getElementById("scan-code") as HTMLInputElement | null;
            if (input) {
              input.value = codes[0].rawValue;
              input.form?.requestSubmit();
            }
            return;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        setMsg("Camera access was not allowed. Type the booking code instead.");
        setOn(false);
      }
    })();
    return () => {
      stop = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [on]);

  return (
    <div>
      {on ? <video ref={video} muted playsInline className="aspect-square w-full max-w-sm rounded-2xl bg-zinc-900 object-cover" /> : null}
      <button type="button" className="bk-btn-ghost mt-3" onClick={() => { setMsg(""); setOn(!on); }}>{on ? "Stop camera" : "Scan with camera"}</button>
      {msg ? <p className="mt-2 text-sm text-amber-700 dark:text-amber-400" role="status">{msg}</p> : null}
    </div>
  );
}
