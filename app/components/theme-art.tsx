import type { ThemeId } from "../../lib/themes";

// Small landscape swatches use the same foreground and accent as the full theme.
function landscape(id: ThemeId) {
  switch (id) {
    case "ocean":
      return <>
        <circle cx="106" cy="25" r="13" fill="currentColor" />
        <path d="M0 41Q25 15 54 35T107 39T160 37V72H0Z" opacity=".5" />
        <path d="M0 36Q37 73 78 39Q105 16 140 38Q109 32 117 46Q126 59 160 42V72H0Z" />
        <path d="M18 52Q41 67 80 41Q98 26 120 32Q102 30 84 47Q50 73 18 52M78 59Q106 52 105 39Q117 52 154 51Q123 64 109 52Z" fill="currentColor" />
      </>;
    case "amethyst":
      return <>
        <circle cx="76" cy="27" r="19" fill="currentColor" opacity=".82" />
        <path d="M0 36 22 24 46 44 59 31 97 56 128 24 160 43V72H0Z" opacity=".5" />
        <path d="m0 53 19-15 12 9 18-31 17 29 12-5 13 10 18-28 11 12 8-4 32 22v20H0Z" />
        <path d="m17 63 32-47-13 37-8-1zm55 6 37-47-11 30-8-1zm16-10 40-29-26 26z" fill="currentColor" opacity=".73" />
      </>;
    case "forest":
      return <>
        <circle cx="66" cy="26" r="15" fill="currentColor" />
        <path d="M0 19 35 29 69 48 108 29 160 16V72H0Z" opacity=".5" />
        <path d="M0 36Q58 73 96 44T160 27V72H0Z" />
        {[[-4, 8], [17, 18], [36, 32], [90, 31], [111, 13], [133, 3], [151, 18]].map(([x, y]) => (
          <path key={x} transform={`translate(${x} ${y})`} d="M0 0 9 18 5 17 14 31 9 30 18 46H-18L-9 30-14 31-5 17-9 18Z" />
        ))}
        <path d="M58 48Q79 50 67 54T76 63L95 70H75Q49 61 62 55T58 48Z" fill="currentColor" opacity=".75" />
      </>;
    case "pearl":
      return <>
        <circle cx="78" cy="33" r="23" fill="currentColor" opacity=".85" />
        <path d="M55 36Q54 15 76 10Q65 23 72 31Z" fill="white" opacity=".28" />
        <ellipse cx="78" cy="33" rx="58" ry="9" transform="rotate(-17 78 33)" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <path d="M0 56Q24 43 45 57T94 58T160 52V72H0Z" opacity=".75" />
        <path d="M0 68Q38 49 75 63T160 50V72H0Z" />
      </>;
    case "midnight":
      return <>
        <path d="M69 10A17 17 0 1 0 85 32A17 17 0 0 1 69 10" fill="currentColor" />
        <path d="M0 38H18V29H31V43H45V32H59V47H80V36H94V44H110V25H125V33H160V72H0Z" opacity=".56" />
        <path d="M0 48H18V31H23V18H25V31H31V52H42V40H53V55H77V47H85V35H93V24H96V35H103V51H118V41H132V29H146V47H160V72H0Z" />
        <path d="M22 36v18m5-14v11m20-7v13m43-17v15m6-10v11m28-10v10m14-22v16" stroke="currentColor" strokeDasharray="3 3" strokeWidth="2" />
      </>;
    case "cinema":
      return <>
        <path d="M24 60 44 0H79ZM136 60 81 0H119ZM38 66 1 0H29ZM122 66 131 0H159Z" opacity=".3" fill="currentColor" />
        <path d="M0 52H24V40H46V31H57V24H70V17H90V24H103V31H114V40H136V52H160V72H0Z" />
        <path d="M77 21v9m6-9v9M65 26v4m30-4v4M40 51l4 4h72l4-4M65 59v11m6-11v11m18-11v11m6-11v11" stroke="currentColor" strokeWidth="2" />
        <path d="M33 36H127L122 48H38Z" fill="currentColor" />
        <path d="M41 42H120" stroke="var(--bg)" strokeWidth="3" strokeDasharray="3 4" />
      </>;
    case "daylight":
      return <>
        <circle cx="92" cy="26" r="16" fill="currentColor" />
        <path d="M0 35Q28 18 64 38T131 36T160 35V72H0Z" fill="currentColor" opacity=".35" />
        <path d="M0 60Q27 53 60 51T121 40T160 44V72H0Z" fill="currentColor" opacity=".75" />
        <path d="M0 44Q35 35 79 55T160 55V72H0Z" />
        <path d="M21 18h31m-11 5h22M110 32h26" stroke="var(--bg)" strokeWidth="3" strokeLinecap="round" />
      </>;
    case "yellow":
      return <>
        <circle cx="76" cy="35" r="22" fill="currentColor" />
        <path d="M0 44H160V72H0ZM47 40H112M51 34H104" stroke="var(--bg)" strokeWidth="2" />
        <path d="M0 52Q35 30 77 49T160 46V72H0Z" />
        <path d="M0 53Q35 32 70 49L27 47ZM48 66Q79 56 114 58L160 47Q134 62 116 62Z" fill="currentColor" opacity=".72" />
      </>;
    case "electric-yellow":
      return <>
        <path d="M-5 42 83 14 29 43-5 52ZM67 74 127 35 161 28 82 72Z" fill="currentColor" opacity=".3" />
        <path d="M0 61 67 31 40 47ZM101 31 160 5 130 22Z" fill="#00f4ff" />
        <path d="M89 6 47 42 76 37 59 66 116 23 85 29 105 6Z" fill="currentColor" />
      </>;
  }
}

export default function ThemeArt({ id }: { id: ThemeId }) {
  return (
    <svg className="theme-art" viewBox="0 0 160 72" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="var(--bg)">
      {landscape(id)}
    </svg>
  );
}
