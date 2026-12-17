/**
 * The house-style QR code — dotted, with rounded coloured corner squares — as
 * static art. It is a real code (it opens the Addey site), pre-computed so
 * pages that only show one don't load a QR library.
 */
const SIZE = 25;
const ROWS = [
  '0000000001011111100000000',
  '0000000010111011100000000',
  '0000000001001010100000000',
  '0000000001100010100000000',
  '0000000010010011000000000',
  '0000000001111001100000000',
  '0000000010101010100000000',
  '0000000001111111000000000',
  '1010101000100101000010010',
  '0110100110000000101000001',
  '0000001001110100011100111',
  '1111100110101111101000010',
  '0001001110001100111101011',
  '0001010001011000101001001',
  '1000111111111000111100111',
  '0101100010001111101010010',
  '1011111001010010111111000',
  '0000000011110001100011011',
  '0000000000000101101011011',
  '0000000000110000100011000',
  '0000000011101000111111011',
  '0000000000011100010111100',
  '0000000010111010100010001',
  '0000000001001111101011010',
  '0000000010110011100100011',
];

const DOTS = ROWS.flatMap((row, y) =>
  [...row].flatMap((cell, x) => (cell === '1' ? [{ x: x + 0.5, y: y + 0.5 }] : [])),
);
const CORNERS = [
  [0, 0],
  [SIZE - 7, 0],
  [0, SIZE - 7],
] as const;

export function StyledQr({
  corner = '#2ebcf4',
  className,
}: {
  /** Colour of the three corner squares. */
  corner?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox={`-1 -1 ${SIZE + 2} ${SIZE + 2}`}
      className={className}
      role="img"
      aria-label="QR code that opens the Addey website"
    >
      <rect x="-1" y="-1" width={SIZE + 2} height={SIZE + 2} fill="#fff" />
      <g fill="#0a0a0a">
        {DOTS.map((d) => (
          <circle key={`${d.x}-${d.y}`} cx={d.x} cy={d.y} r="0.46" />
        ))}
      </g>
      {CORNERS.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect
            x={x + 0.5}
            y={y + 0.5}
            width="6"
            height="6"
            rx="1.7"
            fill="none"
            stroke={corner}
            strokeWidth="1"
          />
          <rect x={x + 2} y={y + 2} width="3" height="3" rx="0.7" fill={corner} />
        </g>
      ))}
    </svg>
  );
}
