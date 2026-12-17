"use client";
import { useEffect } from "react";

export function Modal({ onClose, children, wide }: { onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className={`panel fade-up max-h-[90vh] w-full overflow-y-auto p-5 ${wide ? "max-w-5xl" : "max-w-2xl"}`} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
