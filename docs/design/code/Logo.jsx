// Phew, Go! 로고
// <Logo variant="lockup | symbol | wordmark" tone="light | dark" size={24} />
// size는 타일 한 변(px)이고, 나머지 치수는 LOGO.ratio로 계산합니다.
// 색은 tokens.css의 --logo-* 변수를 씁니다. 경로 좌표는 고치지 않습니다.

export const LOGO = {
  label: 'Phew, Go!',
  path: 'M16.4 5.6A7 7 0 0 1 23.4 12.6C23.4 20.3 19.2 24.97 12.43 27.07L10.8 24.03C13.83 22.63 15.47 21.23 16.05 19.59A7 7 0 0 1 16.4 5.6Z',
  tileViewBox: '0 0 32 32',
  tileRadius: 8,
  commaViewBox: '9.4 5.6 14 21.47',
  ratio: { gap: 0.31, fontSize: 0.56, clearSpace: 0.25 },
  wordmark: {
    fontWeight: 'var(--fw-logo)',
    letterSpacing: '-0.015em',
    comma: { width: '0.17em', height: '0.261em', verticalAlign: '-0.09em', marginLeft: '0.03em', marginRight: '0.05em' },
  },
  tones: {
    light: { tile: 'var(--logo-tile)', tileComma: 'var(--logo-tile-comma)', text: 'var(--logo-text)', wordComma: 'var(--logo-word-comma)' },
    dark: { tile: 'var(--logo-dark-tile)', tileComma: 'var(--logo-dark-tile-comma)', text: 'var(--logo-dark-text)', wordComma: 'var(--logo-dark-word-comma)' },
  },
};

function LogoSymbol({ size, tone, label }) {
  const t = LOGO.tones[tone];
  const a11y = label ? { role: 'img', 'aria-label': LOGO.label } : { 'aria-hidden': true };
  return (
    <svg {...a11y} viewBox={LOGO.tileViewBox} width={size} height={size} focusable="false" style={{ display: 'block', flex: 'none' }}>
      <rect width="32" height="32" rx={LOGO.tileRadius} style={{ fill: t.tile }} />
      <path d={LOGO.path} style={{ fill: t.tileComma }} />
    </svg>
  );
}

function LogoWordmark({ fontSize, tone, label }) {
  const t = LOGO.tones[tone];
  const c = LOGO.wordmark.comma;
  const a11y = label ? { role: 'img', 'aria-label': LOGO.label } : { 'aria-hidden': true };
  return (
    <span
      {...a11y}
      style={{
        display: 'inline-block',
        fontFamily: 'var(--font-logo, var(--font-sans))',
        fontSize,
        fontWeight: LOGO.wordmark.fontWeight,
        letterSpacing: LOGO.wordmark.letterSpacing,
        lineHeight: 1,
        whiteSpace: 'nowrap',
        color: t.text,
      }}
    >
      <span aria-hidden="true">Phew</span>
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox={LOGO.commaViewBox}
        style={{ display: 'inline', overflow: 'visible', width: c.width, height: c.height, verticalAlign: c.verticalAlign, marginLeft: c.marginLeft, marginRight: c.marginRight }}
      >
        <path d={LOGO.path} style={{ fill: t.wordComma }} />
      </svg>
      <span aria-hidden="true">{' Go!'}</span>
    </span>
  );
}

export function Logo({ variant = 'lockup', tone = 'light', size = 24, clearSpace = false }) {
  const fontSize = Math.round(size * LOGO.ratio.fontSize);
  const gap = Math.round(size * LOGO.ratio.gap);
  const base = { display: 'inline-flex', alignItems: 'center', flex: 'none', lineHeight: 1 };
  if (clearSpace) base.padding = size * LOGO.ratio.clearSpace;

  if (variant === 'symbol') {
    return <span style={base}><LogoSymbol size={size} tone={tone} label /></span>;
  }
  if (variant === 'wordmark') {
    return <span style={base}><LogoWordmark fontSize={fontSize} tone={tone} label /></span>;
  }
  return (
    <span role="img" aria-label={LOGO.label} style={{ ...base, gap }}>
      <LogoSymbol size={size} tone={tone} />
      <LogoWordmark fontSize={fontSize} tone={tone} />
    </span>
  );
}

// 파비콘: 다크 모드에서는 타일 #a9c9f5, 쉼표 #0d141c
export function faviconHref() {
  const css = getComputedStyle(document.documentElement);
  const v = (n) => css.getPropertyValue(n).trim();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><style>rect{fill:${v('--logo-tile')}}path{fill:${v('--logo-tile-comma')}}@media (prefers-color-scheme:dark){rect{fill:${v('--favicon-dark-tile')}}path{fill:${v('--favicon-dark-comma')}}}</style><rect width="32" height="32" rx="${LOGO.tileRadius}"/><path d="${LOGO.path}"/></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

export default Logo;
