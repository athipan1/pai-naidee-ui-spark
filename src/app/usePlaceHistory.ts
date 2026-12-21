import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType, useNavigate } from "react-router-dom";

// BrowserRouter numbers entries from zero on a direct visit, even when
// history.length includes other sites. Keep scroll offsets in this tab only.
export function usePlaceHistory() {
  const { key, pathname } = useLocation();
  const navigate = useNavigate();
  const action = useNavigationType();
  const offsets = useRef(new Map<string, number>());
  const detail = pathname.startsWith("/attraction/");
  const fromDetail = useRef(false);
  useLayoutEffect(() => {
    const positions = offsets.current;
    const restoring = action === "POP" && fromDetail.current;
    fromDetail.current = detail;
    if (!detail && pathname !== "/" && pathname !== "/discover") return;
    const target = restoring ? positions.get(key) : undefined;
    let observer: ResizeObserver | undefined;
    let settled: number | undefined;
    let timer: number | undefined;
    const stop = () => {
      observer?.disconnect();
      window.clearTimeout(timer);
      window.clearTimeout(settled);
    };
    if (target !== undefined) {
      // Wait for the suspended list or the lazy map, but never fight a user scroll.
      const restore = () => {
        window.scrollTo({ top: target, behavior: "instant" });
        // Chrome can still anchor the list as the mobile grid finishes resizing.
        window.clearTimeout(settled);
        if (Math.abs(window.scrollY - target) < 2) {
          settled = window.setTimeout(stop, 350);
        }
      };
      observer = new ResizeObserver(restore);
      observer.observe(document.body);
      timer = window.setTimeout(stop, 3500);
      restore();
    } else if (detail && action !== "POP") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    const remember = () => positions.set(key, window.scrollY);
    const oldest = positions.keys().next().value;
    if (positions.size >= 40 && oldest !== undefined) positions.delete(oldest);
    remember();
    window.addEventListener("scroll", remember, { passive: true });
    for (const event of ["wheel", "touchstart", "keydown", "pointerdown"]) {
      window.addEventListener(event, stop, { once: true, passive: true });
    }
    return () => {
      stop();
      window.removeEventListener("scroll", remember);
      for (const event of ["wheel", "touchstart", "keydown", "pointerdown"]) {
        window.removeEventListener(event, stop);
      }
    };
  }, [action, detail, key, pathname]);

  return () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/discover", { replace: true });
  };
}
