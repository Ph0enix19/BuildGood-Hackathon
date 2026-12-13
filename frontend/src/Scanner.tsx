import { useEffect, useRef, useState } from "react";
import { AssetIcon, Page, go, icons } from "./ui";

function cameraError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      return "Camera access denied. Allow access in your browser settings or enter the digits below.";
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "No camera found on this device. Enter the digits below.";
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return "Camera is in use by another app. Close it and try again, or enter the digits below.";
    }
  }
  return "Could not start the camera. Try again or enter the digits below.";
}

export function Scan() {
  const video = useRef<HTMLVideoElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) return;
    const target = video.current;
    if (!target) return;
    const player: HTMLVideoElement = target;
    let active = true;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    function stop(message = "") {
      if (!active) return;
      setError(message);
      setReady(false);
      setEnabled(false);
    }
    function hide() {
      if (document.hidden) stop();
    }
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        return stop("Camera unavailable. Use HTTPS or enter the digits below.");
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
        });
        if (!active) return stream.getTracks().forEach(t => t.stop());
        const track = stream.getVideoTracks()[0];
        if (track) track.onended = () => stop("Camera disconnected. Try again.");
        player.srcObject = stream;
        const [{ decodeFrame }] = await Promise.all([import("./decode"), player.play()]);
        if (!active) return;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return stop("Cannot read the camera. Enter the digits below.");
        setReady(true);
        function read() {
          if (!active) return;
          try {
            const { videoWidth: w, videoHeight: h, clientWidth: cw, clientHeight: ch } = player;
            if (w > 0 && h > 0 && player.readyState >= 2) {
              // Decode the middle strip of the visible frame, excluding adjacent shelves.
              const visibleWidth = cw > 0 && ch > 0 ? Math.min(w, h * cw / ch) : w;
              const width = Math.max(1, visibleWidth);
              const height = Math.max(1, Math.min(h, Math.max(width * 0.52, 80)));
              canvas.width = Math.max(1, Math.round(Math.min(width, 1280)));
              canvas.height = Math.max(1, Math.round(canvas.width * height / width));
              ctx!.drawImage(player, (w - width) / 2, (h - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
              const digits = decodeFrame(ctx!.getImageData(0, 0, canvas.width, canvas.height));
              if (digits) {
                stop();
                go("/manual?scan=" + digits);
                return;
              }
            }
            timer = window.setTimeout(read, 180);
          } catch { stop("Camera interrupted. Try again or enter the digits."); }
        }
        read();
      } catch (e) {
        stop(cameraError(e));
      }
    }
    document.addEventListener("visibilitychange", hide);
    void start();
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", hide);
      clearTimeout(timer);
      stream?.getTracks().forEach(t => t.stop());
      player.srcObject = null;
    };
  }, [enabled]);

  return (
    <Page className="scan-page">
      <header className="scan-appbar">
        <AssetIcon src={icons.barcode} />
        <strong>Barakah Scan</strong>
        <AssetIcon src={icons.home} />
      </header>
      <section className="camera live-scanner">
        <div className="camera-copy" aria-live="polite">
          <div className="eyebrow">PACK LOOKUP</div>
          <h1>{enabled ? "Scan the barcode" : "Check a product"}</h1>
          <p>{error || (ready ? "Line up the bars inside the frame." : enabled ? "Starting camera…" : "Scan the individual pack or enter its digits.")}</p>
        </div>
        <div className="reticle">
          <video ref={video} muted playsInline hidden={!enabled} />
          <AssetIcon src={icons.reticle} />
        </div>
        <div className="scan-actions">
          <button className="start-scan" onClick={() => { setReady(false); setError(""); setEnabled(!enabled); }}>
            {enabled ? "Stop camera" : error ? "Try camera again" : "Start camera"}
          </button>
          <button onClick={() => go("/manual")}>
            <AssetIcon src={icons.keyboard} />
            Enter barcode or product name
          </button>
          <button onClick={() => go("/review")}>Reviewer sign-in</button>
        </div>
      </section>
    </Page>
  );
}
