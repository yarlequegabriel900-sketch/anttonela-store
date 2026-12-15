"use client";

import { useEffect, useRef, type ReactNode } from "react";

export default function CollectionEntrance({ children, className }: {
  children: ReactNode;
  className: string;
}) {
  const stack = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!stack.current || !("IntersectionObserver" in window) ||
      matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animations = new Set<Animation>();
    const observer = new IntersectionObserver(entries => {
      entries.filter(entry => entry.isIntersecting).forEach(({ target }, index) => {
        observer.unobserve(target);
        if (target.matches(":focus-within") || typeof target.animate !== "function") return;
        const animation = target.animate(
          [{ opacity: 0, translate: "0 19px" }, { opacity: 1, translate: "0 0" }],
          { duration: 720, delay: index * 95, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" },
        );
        animations.add(animation);
        const revealOnFocus = () => animation.cancel();
        const clearAnimation = () => {
          animations.delete(animation);
          target.removeEventListener("focusin", revealOnFocus);
        };
        animation.onfinish = clearAnimation;
        animation.oncancel = clearAnimation;
        target.addEventListener("focusin", revealOnFocus, { once: true });
      });
    }, { threshold: 0.12 });
    Array.from(stack.current.children).forEach(card => observer.observe(card));
    return () => {
      observer.disconnect();
      animations.forEach(animation => animation.cancel());
    };
  }, []);

  return <div ref={stack} className={className}>{children}</div>;
}
