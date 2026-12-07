"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/archive", label: "Archive" },
  { href: "/about", label: "About" },
  { href: "/submit", label: "Submit" },
];

export function Nav() {
  const pathname = usePathname();
  const [hidden, setHidden] = useState(false);
  const [path, setPath] = useState(pathname);
  if (path !== pathname) {
    setPath(pathname);
    setHidden(false);
  }

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 6) return;
      setHidden(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header
      onFocusCapture={() => setHidden(false)}
      className={`pointer-events-none fixed inset-x-0 top-0 z-50 bg-paper text-ink transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${hidden ? "-translate-y-full" : ""}`}
    >
      <nav
        aria-label="Main"
        className="pointer-events-auto flex h-[var(--nav-h)] items-center justify-between px-[var(--gutter)]"
      >
        <Link href="/" className="font-serif text-[2rem] font-light leading-none tracking-[-0.045em]" aria-label="ezo, home">
          ezo
        </Link>
        <ul className="flex items-center gap-6 sm:gap-10">
          {LINKS.map((l) => {
            const active = pathname.startsWith(l.href);
            return (
              <li key={l.href}>
                <Link href={l.href} className="label link-line" aria-current={active ? "page" : undefined}>
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
