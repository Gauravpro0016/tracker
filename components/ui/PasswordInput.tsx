"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";

interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  showLeftIcon?: boolean;
}

export default function PasswordInput({
  showLeftIcon = false,
  className = "",
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative group">
      {showLeftIcon && (
        <Lock className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors group-focus-within:text-neutral-300" />
      )}
      <input
        {...props}
        type={visible ? "text" : "password"}
        className={`${className} ${showLeftIcon ? "pl-10" : ""} pr-11 transition-colors`}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        title={visible ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 transition-all duration-200 active:scale-90"
      >
        <span className="relative w-4 h-4 flex items-center justify-center">
          <Eye
            className={`w-4 h-4 absolute transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
              visible
                ? "opacity-0 scale-50 -rotate-45"
                : "opacity-100 scale-100 rotate-0"
            }`}
          />
          <EyeOff
            className={`w-4 h-4 absolute transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
              visible
                ? "opacity-100 scale-100 rotate-0"
                : "opacity-0 scale-50 rotate-45"
            }`}
          />
        </span>
      </button>
    </div>
  );
}
