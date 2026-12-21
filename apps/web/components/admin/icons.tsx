import type { ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

function Icon({ children, className = 'h-5 w-5', ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const IconBell = (props: IconProps) => (
  <Icon {...props}>
    <path d="M18 8a6 6 0 10-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
    <path d="M10.3 21a2 2 0 003.4 0" />
  </Icon>
)

export const IconGrid = (props: IconProps) => (
  <Icon {...props}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
  </Icon>
)

export const IconMoon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z" />
  </Icon>
)

export const IconSun = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5l1.5 1.5M17 17l1.5 1.5M18.5 5.5L17 7M7 17l-1.5 1.5" />
  </Icon>
)

export const IconX = (props: IconProps) => (
  <Icon {...props}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
)

export const IconArrowEnter = (props: IconProps) => (
  <Icon {...props}>
    <path d="M19 5v7a2 2 0 01-2 2H6" />
    <path d="M10 10l-4 4 4 4" />
  </Icon>
)

export const IconGlobe = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.3-3.5-8.5S9.6 5.9 12 3.5z" />
  </Icon>
)

export const IconSearch = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M20 20l-4.2-4.2" />
  </Icon>
)

export const IconChevronDown = (props: IconProps) => (
  <Icon {...props}>
    <path d="M6 9l6 6 6-6" />
  </Icon>
)

export const IconDots = (props: IconProps) => (
  <Icon {...props} strokeWidth={0} fill="currentColor" stroke="none">
    <circle cx="12" cy="5.5" r="1.4" />
    <circle cx="12" cy="12" r="1.4" />
    <circle cx="12" cy="18.5" r="1.4" />
  </Icon>
)

export const IconFile = (props: IconProps) => (
  <Icon {...props}>
    <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </Icon>
)

export const IconSend = (props: IconProps) => (
  <Icon {...props}>
    <path d="M21 3L10 14" />
    <path d="M21 3l-7 18-4-7-7-4z" />
  </Icon>
)

export const IconMessageCircle = (props: IconProps) => (
  <Icon {...props}>
    <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" />
  </Icon>
)

export const IconUsers = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3.5 20a5.5 5.5 0 0111 0" />
    <path d="M16 5.2a3.2 3.2 0 010 5.9M17.5 14.6a5.5 5.5 0 013 5.4" />
  </Icon>
)

export const IconLayers = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 3l9 4.8-9 4.8-9-4.8L12 3z" />
    <path d="M3 12.4l9 4.8 9-4.8M3 16.8l9 4.8 9-4.8" />
  </Icon>
)

export const IconUserPlus = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="10" cy="8" r="3.4" />
    <path d="M4 20a6 6 0 0112 0" />
    <path d="M19 8v6M16 11h6" />
  </Icon>
)

export const IconCoins = (props: IconProps) => (
  <Icon {...props} strokeWidth={0} fill="currentColor" stroke="none">
    <path d="M9.5 5.5c3.6 0 6.5 1.5 6.5 3.4S13.1 12.3 9.5 12.3 3 10.8 3 8.9s2.9-3.4 6.5-3.4zm0 1.7c-2.9 0-4.8 1-4.8 1.7s1.9 1.7 4.8 1.7 4.8-1 4.8-1.7-1.9-1.7-4.8-1.7z" />
    <path d="M3 12.6c.5 1.6 3.1 2.8 6.5 2.8 1 0 2-.1 2.8-.4v-1.8c-.9.3-1.8.5-2.8.5-2.9 0-4.8-1-4.8-1.7L3 12.6zm0 3.9c.5 1.6 3.1 2.8 6.5 2.8 1 0 2-.1 2.8-.4v-1.8c-.9.3-1.8.5-2.8.5-2.9 0-4.8-1-4.8-1.7L3 16.5z" />
    <path d="M14.5 8.5c3.6 0 6.5 1.5 6.5 3.4s-2.9 3.4-6.5 3.4c-1 0-1.9-.1-2.7-.3v-1.8c.8.3 1.7.4 2.7.4 2.9 0 4.8-1 4.8-1.7s-1.9-1.7-4.8-1.7v-1.7z" />
  </Icon>
)

export const IconWallet = (props: IconProps) => (
  <Icon {...props} strokeWidth={0} fill="currentColor" stroke="none">
    <path d="M5 6.5A2.5 2.5 0 017.5 4h9A2.5 2.5 0 0119 6.5V8H7.5A1.5 1.5 0 006 9.5v8A1.5 1.5 0 007.5 19h11A1.5 1.5 0 0020 17.5V9.8c0-.9-.7-1.6-1.6-1.6H7.5c-.4 0-.7-.3-.7-.7s.3-.7.7-.7h11v-1.6H7.5C6.1 5.2 5 6.2 5 7.5v10A2.5 2.5 0 007.5 20h11a2.5 2.5 0 002.5-2.5V16h-3.2a1.6 1.6 0 010-3.2H21V9.8c0-1.5-1.1-2.6-2.5-2.6H7.5c-.4 0-.7-.3-.7-.7zM17.6 14.4h1.2v1.2h-1.2a.6.6 0 010-1.2z" />
  </Icon>
)

export const IconCard = (props: IconProps) => (
  <Icon {...props} strokeWidth={0} fill="currentColor" stroke="none">
    <path d="M4 7.5A2.5 2.5 0 016.5 5h11A2.5 2.5 0 0120 7.5v9a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 16.5v-9zm2.5-1A1 1 0 005.5 7.5V9h13V7.5a1 1 0 00-1-1h-11zm11 4.5h-11v5.5a1 1 0 001 1h9a1 1 0 001-1V11zM8 14h4v1.4H8V14z" />
  </Icon>
)

export const IconCheck = (props: IconProps) => (
  <Icon {...props}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
)

export const IconLogout = (props: IconProps) => (
  <Icon {...props}>
    <path d="M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3" />
    <path d="M10 8l-4 4 4 4M6 12h10" />
  </Icon>
)

export const IconGear = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.6V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.6 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.6-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.6-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3H9a1.7 1.7 0 001-1.6V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.6 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V9a1.7 1.7 0 001.6 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" />
  </Icon>
)

export const IconSparkle = (props: IconProps) => (
  <Icon {...props} strokeWidth={0} fill="currentColor" stroke="none">
    <path d="M12 3l1.8 4.9L18.7 9.7l-4.9 1.8L12 16.4l-1.8-4.9L5.3 9.7l4.9-1.8L12 3zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" />
  </Icon>
)

export const IconImage = (props: IconProps) => (
  <Icon {...props}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <circle cx="8.5" cy="9.5" r="1.6" />
    <path d="M21 15.5l-4.6-4.2a1.5 1.5 0 00-2.1 0L6 19" />
  </Icon>
)

export const IconMapPin = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 10-13 0c0 5.4 6.5 11 6.5 11z" />
    <circle cx="12" cy="10" r="2.3" />
  </Icon>
)

export const IconMap = (props: IconProps) => (
  <Icon {...props}>
    <path d="M9 4L3.5 6.5v13L9 17l6 3 5.5-2.5v-13L15 7 9 4z" />
    <path d="M9 4v13M15 7v13" />
  </Icon>
)

export const IconTag = (props: IconProps) => (
  <Icon {...props}>
    <path d="M20.6 13.4l-7.2 7.2a1.8 1.8 0 01-2.5 0L3.5 13.2V4.5a1 1 0 011-1h8.7l7.4 7.4a1.8 1.8 0 010 2.5z" />
    <circle cx="8" cy="8" r="1.3" />
  </Icon>
)
