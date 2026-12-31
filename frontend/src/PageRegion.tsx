import { ReactNode, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Preserve the original element/layout on desktop. On short touch-landscape
// panels show explicit page controls only when the content exceeds the viewport.
export function PageRegion({ children, className, te, tag: Tag = "div" }: {
  children: ReactNode; className: string; te: boolean; tag?: "div" | "main";
}) {
  const region = useRef<HTMLElement | null>(null);
  const [pages, setPages] = useState({ page: 0, count: 1 });
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const node = region.current!;
    const media = matchMedia("(orientation: landscape) and (max-height: 600px) and (max-width: 1280px) and (any-pointer: coarse)");
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const keyboardOpen = !!window.visualViewport && window.visualViewport.height < window.innerHeight - 75;
        setKeyboard(keyboardOpen);
        const step = Math.max(1, node.clientHeight - 44);
        const max = Math.max(0, node.scrollHeight - node.clientHeight);
        const count = !media.matches || keyboardOpen || (node.parentElement?.clientHeight ?? node.clientHeight) < 80 || max <= 2 ? 1 : Math.ceil(max / step) + 1;
        const page = node.scrollTop >= max - 2 ? count - 1 : Math.min(count - 1, Math.round(node.scrollTop / step));
        setPages(old => old.count === count && old.page === page ? old : { page, count });
      });
    };
    const resize = new ResizeObserver(measure);
    const observe = () => {
      resize.disconnect();
      resize.observe(node);
      for (const child of node.children) resize.observe(child);
      measure();
    };
    const mutations = new MutationObserver(observe);
    observe();
    mutations.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
    node.addEventListener("scroll", measure, { passive: true });
    media.addEventListener("change", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      node.removeEventListener("scroll", measure);
      media.removeEventListener("change", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, []);
  const move = (page: number) => {
    const node = region.current!;
    node.scrollTop = Math.min(node.scrollHeight - node.clientHeight, Math.max(0, page * Math.max(1, node.clientHeight - 44)));
  };
  return (
    <div className={"page-region region-" + className.split(" ")[0] + (pages.count > 1 && !keyboard ? " is-paged" : "")}>
      <Tag className={className} ref={node => { region.current = node; }}>{children}</Tag>
      {pages.count > 1 && !keyboard && (
        <div className="page-nav" aria-label={te ? "పేజీలు" : "Pages"}>
          <button type="button" disabled={pages.page === 0} aria-label={te ? "మునుపటి పేజీ" : "Previous page"} onClick={() => move(pages.page - 1)}><ChevronLeft /></button>
          <span aria-live="polite">{pages.page + 1} / {pages.count}</span>
          <button type="button" disabled={pages.page >= pages.count - 1} aria-label={te ? "తదుపరి పేజీ" : "Next page"} onClick={() => move(pages.page + 1)}><ChevronRight /></button>
        </div>
      )}
    </div>
  );
}
