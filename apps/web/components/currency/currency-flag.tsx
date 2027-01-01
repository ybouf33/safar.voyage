import type { Currency } from '@safar/shared'

/** The flag of the currency's home, drawn small: EUR the European Union,
 *  MAD Morocco, USD the United States, and so on for every currency offered. */
export function CurrencyFlag({ code }: { code: Currency }) {
  const common = {
    className: 'cur-flag',
    viewBox: '0 0 24 16',
    width: 22,
    height: 15,
    'aria-hidden': true as const,
    focusable: false as const,
  }
  switch (code) {
    case 'EUR':
      return (
        <svg {...common}>
          <rect width="24" height="16" fill="#039" />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2 - Math.PI / 2
            return <circle key={i} cx={12 + 4.6 * Math.cos(a)} cy={8 + 4.6 * Math.sin(a)} r="0.85" fill="#fc0" />
          })}
        </svg>
      )
    case 'MAD':
      return (
        <svg {...common}>
          <rect width="24" height="16" fill="#c1272d" />
          <path d="M12 4.2 13.1 7.6 16.7 7.6 13.8 9.7 14.9 13.1 12 11 9.1 13.1 10.2 9.7 7.3 7.6 10.9 7.6Z" fill="none" stroke="#006233" strokeWidth="0.9" strokeLinejoin="round" />
        </svg>
      )
    case 'USD':
      return (
        <svg {...common}>
          <rect width="24" height="16" fill="#fff" />
          {[0, 2, 4, 6, 8, 10, 12].map((y) => <rect key={y} y={y * 1.231} width="24" height="1.231" fill="#b22234" />)}
          <rect width="10.5" height="8.6" fill="#3c3b6e" />
          {[1.6, 4, 6.4].map((y) => [1.8, 4.2, 6.6, 9].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="0.55" fill="#fff" />))}
        </svg>
      )
    case 'GBP':
      return (
        <svg {...common}>
          <rect width="24" height="16" fill="#012169" />
          <path d="M0 0 24 16M24 0 0 16" stroke="#fff" strokeWidth="3.2" />
          <path d="M0 0 24 16M24 0 0 16" stroke="#c8102e" strokeWidth="1.1" />
          <path d="M12 0V16M0 8H24" stroke="#fff" strokeWidth="5.3" />
          <path d="M12 0V16M0 8H24" stroke="#c8102e" strokeWidth="3.2" />
        </svg>
      )
    case 'CHF':
      return (
        <svg {...common}>
          <rect width="24" height="16" fill="#da291c" />
          <path d="M10.2 3h3.6v3.2H17v3.6h-3.2V13h-3.6V9.8H7V6.2h3.2Z" fill="#fff" />
        </svg>
      )
    case 'CAD':
      return (
        <svg {...common}>
          <rect width="24" height="16" fill="#fff" />
          <rect width="6" height="16" fill="#d52b1e" />
          <rect x="18" width="6" height="16" fill="#d52b1e" />
          <path d="M12 3.4 13 5.6 14.8 4.8 14.2 6.8 15.8 7.2 14 8.6 14.6 10.4 12.7 9.6 12.7 12.4 11.3 12.4 11.3 9.6 9.4 10.4 10 8.6 8.2 7.2 9.8 6.8 9.2 4.8 11 5.6Z" fill="#d52b1e" />
        </svg>
      )
    case 'AED':
      return (
        <svg {...common}>
          <rect width="24" height="5.33" fill="#00732f" />
          <rect y="5.33" width="24" height="5.33" fill="#fff" />
          <rect y="10.66" width="24" height="5.34" fill="#000" />
          <path d="M0 0h7l-2.2 8L7 16H0Z" fill="#e00000" />
        </svg>
      )
    case 'SAR':
      return (
        <svg {...common}>
          <rect width="24" height="16" fill="#165d31" />
          <path d="M5 5.6h14M6.5 8h11" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M5 11.6h12.5l1.8-.8" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" fill="none" />
        </svg>
      )
  }
}
