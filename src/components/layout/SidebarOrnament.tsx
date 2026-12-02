/**
 * Ornamen dekoratif sulur dan spiral geometris generik buatan sendiri untuk bagian bawah Sidebar.
 * Ornamen geometris halus latar sidebar dengan opasitas ~10% (bukan simbol sakral/keagamaan),
 * dan tidak menyalin gambar dari mockup.
 */
export function SidebarOrnament() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 180"
      fill="none"
      className="pointer-events-none absolute inset-x-0 bottom-14 h-44 w-full select-none text-white opacity-10"
    >
      <path
        d="M-12 172C24 166 48 140 54 108C58 84 42 66 24 70C10 73 4 89 12 101C19 111 34 111 41 100"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M14 178C58 168 94 134 108 90C118 58 102 30 76 32C56 34 44 52 52 68C58 80 76 82 86 70"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M54 182C102 170 144 138 166 96C180 68 170 42 148 42C130 42 120 58 128 72C134 82 148 83 156 74"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M6 132C28 124 46 132 58 148M64 118C88 108 112 118 126 138M118 108C144 98 168 108 184 130"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <circle cx="28" cy="91" r="3" fill="currentColor" />
      <circle cx="72" cy="58" r="3" fill="currentColor" />
      <circle cx="144" cy="64" r="2.5" fill="currentColor" />
    </svg>
  );
}
