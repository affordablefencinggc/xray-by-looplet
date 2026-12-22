import { useId } from "react";
import type { AssistantProvider } from "./provider";

export type ModelBrandFamily = "claude" | "chatgpt" | "gemini" | "minimax";

export function providerBrandFamily(provider: AssistantProvider | string): ModelBrandFamily {
  if (provider === "claude") return "claude";
  if (provider === "gemini" || provider === "gemini-oauth") return "gemini";
  if (provider === "minimax") return "minimax";
  return "chatgpt";
}

export function providerBrandFontClass(provider: AssistantProvider | string): string {
  return `model-brand-font-${providerBrandFamily(provider)}`;
}

/**
 * Authentic vector brand marks for each AI provider supported in X-Ray.
 */
export function ModelBrandIcon({
  provider,
  size = 16,
  className = "",
}: {
  provider: AssistantProvider | string;
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const family = providerBrandFamily(provider);

  if (family === "claude") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={`model-brand-icon is-claude${className ? ` ${className}` : ""}`}
        aria-hidden="true"
      >
        <g stroke="#D97757" strokeWidth="2.1" strokeLinecap="round">
          <line x1="12" y1="2.2" x2="12" y2="8.2" />
          <line x1="12" y1="15.8" x2="12" y2="21.8" />
          <line x1="2.2" y1="12" x2="8.2" y2="12" />
          <line x1="15.8" y1="12" x2="21.8" y2="12" />
          <line x1="5.1" y1="5.1" x2="9.3" y2="9.3" />
          <line x1="14.7" y1="14.7" x2="18.9" y2="18.9" />
          <line x1="18.9" y1="5.1" x2="14.7" y2="9.3" />
          <line x1="9.3" y1="14.7" x2="5.1" y2="18.9" />
        </g>
        <circle cx="12" cy="12" r="2.2" fill="#D97757" />
      </svg>
    );
  }

  if (family === "gemini") {
    const gradId = `gemini-grad-${uid}`;
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={`model-brand-icon is-gemini${className ? ` ${className}` : ""}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4285F4" />
            <stop offset="52%" stopColor="#9B72CB" />
            <stop offset="100%" stopColor="#D96570" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.8C12.8 7.5 16.5 11.2 22.2 12C16.5 12.8 12.8 16.5 12 22.2C11.2 16.5 7.5 12.8 1.8 12C7.5 11.2 11.2 7.5 12 1.8Z"
          fill={`url(#${gradId})`}
        />
      </svg>
    );
  }

  if (family === "minimax") {
    const gradId = `minimax-grad-${uid}`;
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={`model-brand-icon is-minimax${className ? ` ${className}` : ""}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="3" x2="22" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#EF4444" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="20" height="20" rx="6" fill={`url(#${gradId})`} />
        <rect x="6.2" y="9.2" width="2.1" height="6.2" rx="1.05" fill="#FFFFFF" />
        <rect x="9.6" y="6.4" width="2.1" height="11.2" rx="1.05" fill="#FFFFFF" />
        <rect x="13" y="8.2" width="2.1" height="7.8" rx="1.05" fill="#FFFFFF" />
        <rect x="16.4" y="6.8" width="2.1" height="10.4" rx="1.05" fill="#FFFFFF" />
      </svg>
    );
  }

  // ChatGPT (OpenAI knot)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={`model-brand-icon is-chatgpt${className ? ` ${className}` : ""}`}
      style={{ color: "#10A37F" }}
      aria-hidden="true"
    >
      <path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z" />
    </svg>
  );
}
