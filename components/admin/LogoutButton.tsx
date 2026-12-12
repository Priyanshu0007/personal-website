"use client";

import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";

export default function LogoutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/admin/login" })}
      className="btn btn-ghost btn-sm btn-danger"
    >
      <LogOut aria-hidden="true" className="h-4 w-4" />
      Logout
    </button>
  );
}
