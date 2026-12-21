import { ChevronDown, Clock3, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";

// Only use explicit line headings. Keep the original text, spacing and source
// authoritative, even if an older record contains conflicting structured facts.
const headings = [
  {
    id: "hours",
    icon: Clock3,
    th: "เวลาเปิด–ปิด",
    en: "Hours",
    pattern:
      /^(เวลาเปิด\s*[-–—]\s*ปิด|เวลาทำการ|เวลาเปิดให้บริการ|opening hours|visiting hours)(?=\s*[:：]|\s*$|\s+\d)/i,
  },
  {
    id: "fees",
    icon: Ticket,
    th: "ค่าเข้าชม",
    en: "Admission",
    pattern:
      /^(ค่าเข้าชม(?:และค่าบริการ)?|ค่าธรรมเนียมเข้าชม|admission(?: fees?)?|entrance fees?)(?=\s*[:：]|\s*$|\s+\d)/i,
  },
];

export function visitSections(text: string) {
  const found = new Set<string>();
  return text.split("\n").map((part, index) => {
    const line = index ? "\n" + part : part;
    const clean = line.replace(/^[\s\u200b]+/, "");
    const heading = headings.find(
      (h) => !found.has(h.id) && h.pattern.test(clean)
    );
    if (heading) found.add(heading.id);
    return { line, heading };
  });
}

export function VisitShortcuts({
  sections,
  th,
  expand,
}: {
  sections: ReturnType<typeof visitSections>;
  th: boolean;
  expand: () => void;
}) {
  return (
    <>
      {sections.map(({ heading }) => {
        if (!heading) return null;
        const { id, icon: Icon } = heading;
        const target = "visit-" + id;
        return (
          <Button
            key={id}
            variant="outline"
            aria-controls={target}
            onClick={() => {
              expand();
              requestAnimationFrame(() => {
                const line = document.getElementById(target);
                line?.focus({ preventScroll: true });
                line?.scrollIntoView({
                  block: "start",
                  behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)"
                  ).matches
                    ? "instant"
                    : "smooth",
                });
              });
            }}
          >
            <Icon aria-hidden />
            {th ? heading.th : heading.en}
            <ChevronDown aria-hidden />
          </Button>
        );
      })}
    </>
  );
}
