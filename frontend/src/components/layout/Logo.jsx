export default function Logo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <path d="M20 3l14 5v11c0 9-6 15-14 18C12 34 6 28 6 19V8z" fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M20 9l8.500 3v7c0 5.500-3.600 9.300-8.500 11.500C15.100 28.300 11.500 24.500 11.500 19v-7z" fill="#2563EB" />
      <circle cx="20" cy="18" r="3.600" fill="#fff" /><circle cx="20" cy="18" r="1.400" fill="#2563EB" />
    </svg>
  )
}
