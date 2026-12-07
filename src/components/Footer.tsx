import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-40 border-t border-ink px-[var(--gutter)] pt-16 pb-10 text-center">
      <p className="font-serif text-2xl font-light italic md:text-3xl">Made by Nina, with love for Tbilisi.</p>

      <div className="mt-14 grid items-baseline gap-4 border-t border-ink pt-6 md:grid-cols-3">
        <p className="label md:text-left">© 2026 ezo. All rights reserved.</p>
        <p className="label">
          Map data ©{" "}
          <a className="link-line" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap
          </a>
        </p>
        <p className="label md:text-right">
          <Link href="/submit" className="link-line">
            Suggest a place
          </Link>
        </p>
      </div>
    </footer>
  );
}
