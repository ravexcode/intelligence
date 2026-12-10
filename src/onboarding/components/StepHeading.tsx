import { createContext, type ComponentChildren } from "preact";
import { useContext, useEffect, useRef } from "preact/hooks";

/**
 * Focus handling for step headings, one controller per onboarding view.
 * A step can swap its heading element while it loads (skeleton -> form) or
 * after a submit removes the focused button. When a heading unmounts and focus
 * has fallen to <body>, the next heading that mounts takes it, so keyboard and
 * screen reader users never lose their place.
 */
export interface StepFocus {
  pending: boolean;
}

export const StepFocusContext = createContext<StepFocus | null>(null);

function focusLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body;
}

/** Heading of the current step (h2, programmatically focusable). */
export function StepHeading({ children }: { children: ComponentChildren }) {
  const ctl = useContext(StepFocusContext);
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (ctl?.pending && ref.current) {
      ctl.pending = false;
      ref.current.focus();
    }
    return () => {
      if (ctl && focusLost()) ctl.pending = true;
    };
  }, [ctl]);
  return (
    <h2 ref={ref} id="onb-step-title" class="onb-step-title" tabIndex={-1}>
      {children}
    </h2>
  );
}

/** Focuses the current step heading, or the next one to mount. */
export function focusStepHeading(ctl: StepFocus): void {
  const el = document.getElementById("onb-step-title");
  if (el) {
    ctl.pending = false;
    el.focus();
  } else {
    ctl.pending = true;
  }
}
