"use client";

import { type ReactNode, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getApiError, getErrorMessage, readJsonSafely } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const navigationItems = [
  { href: "/", label: "Dashboard", icon: "▤" },
  { href: "/nilai", label: "Daftar Nilai", icon: "✎" },
  { href: "/rute", label: "Peta Rute", icon: "⌖" },
];

type AdminShellProps = {
  breadcrumbLabel: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  children: ReactNode;
};

export function AdminShell({
  breadcrumbLabel,
  primaryActionLabel,
  onPrimaryAction,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [logoutError, setLogoutError] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    setLogoutError("");
    setIsLoggingOut(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        const result = await readJsonSafely(response);
        throw new Error(getApiError(result, "Gagal keluar dari akun."));
      }
      router.replace("/login");
    } catch (error) {
      setLogoutError(getErrorMessage(error, "Gagal keluar dari akun."));
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 text-slate-800">
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
          <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-6">
            <span className="flex size-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              PA
            </span>
            <span className="font-semibold text-slate-900">Panel Admin</span>
          </div>
          <nav aria-label="Navigasi utama" className="space-y-1 px-3 py-5">
            {navigationItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                    isActive
                      ? "bg-blue-50 font-medium text-blue-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span aria-hidden="true" className="w-5 text-center">
                    {item.icon}
                  </span>
                  {item.label}
                </Link>
              );
            })}
            {primaryActionLabel && onPrimaryAction && (
              <Button
                type="button"
                onClick={onPrimaryAction}
                className="mt-3 w-full justify-start bg-blue-600 text-white hover:bg-blue-700"
              >
                <span aria-hidden="true" className="w-5 text-center">
                  ＋
                </span>
                {primaryActionLabel}
              </Button>
            )}
          </nav>
          <div className="mt-auto border-t border-slate-200 p-5">
            <p className="text-xs font-medium text-slate-500">
              Administrator
            </p>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-8">
            <div className="flex items-center gap-2 lg:hidden">
              <span className="flex size-8 items-center justify-center rounded-md bg-blue-600 text-xs font-bold text-white">
                PA
              </span>
              <span className="text-sm font-semibold text-slate-900">
                Panel Admin
              </span>
            </div>
            <div className="hidden text-sm text-slate-500 lg:block">
              Panel admin /{" "}
              <span className="text-slate-800">{breadcrumbLabel}</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-600">
              <span className="hidden sm:block">Administrator</span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="rounded-full"
                    aria-label="Menu akun administrator"
                  >
                    AD
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={handleLogout}
                    disabled={isLoggingOut}
                  >
                    {isLoggingOut ? "Keluar..." : "Keluar"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          {logoutError && (
            <p
              role="alert"
              className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 sm:px-8"
            >
              {logoutError}
            </p>
          )}

          <nav
            aria-label="Navigasi halaman"
            className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden"
          >
            {navigationItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`shrink-0 rounded-md px-3 py-2 text-xs font-medium transition ${
                    isActive
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {children}
        </div>
      </div>
    </main>
  );
}
