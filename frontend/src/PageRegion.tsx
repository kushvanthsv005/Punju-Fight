import { ReactNode } from "react";

// Keep existing responsive wrappers. Native overflow handles touch, mouse,
// trackpad and keyboard scrolling inside each bounded region. No pagination.
export function PageRegion({ children, className, te, tag: Tag = "div" }: {
  children: ReactNode; className: string; te: boolean; tag?: "div" | "main";
}) {
  const kind = className.split(" ")[0];
  const labels: Record<string, [string, string]> = {
    content: ["Game menu", "ఆట మెను"],
    homeActions: ["Home actions", "హోమ్ ఎంపికలు"],
    grid: ["Item catalog", "వస్తువుల జాబితా"],
    inspect: ["Selected item details", "ఎంచుకున్న వస్తువు వివరాలు"],
    sites: ["Arena list", "బరుల జాబితా"],
  };
  const label = (labels[kind] || ["Content", "వివరాలు"])[Number(te)];
  return (
    <div className={"page-region region-" + kind}>
      <Tag className={className} tabIndex={0} aria-label={label}
        role={Tag === "main" ? undefined : "region"}>
        {children}
      </Tag>
    </div>
  );
}
