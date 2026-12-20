import { useId, type ReactNode } from "react";

type Illustration = "play" | "saved" | "finished" | "search" | "calendar" | "collections" | "offline";

function IllustrationArt({ kind }: { kind: Illustration }) {
  const id = useId();
  const paint = (name: string) => `url(#${id}-${name})`;
  const accent = paint("accent"), glass = paint("glass"), ink = "#0b1929";
  const stars = [[45, 68, 5], [216, 32, 8], [230, 96, 4], [67, 21, 3]];
  return (
    <svg className="state-art" viewBox="0 0 264 158" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id + "-accent"} x2=".55" y2="1">
          <stop stopColor="white" /><stop offset=".27" stopColor="currentColor" />
          <stop offset=".82" stopColor="currentColor" /><stop offset="1" stopColor="var(--state-edge)" />
        </linearGradient>
        <linearGradient id={id + "-glass"} x2=".65" y2="1">
          <stop stopColor="#6588a3" /><stop offset=".4" stopColor="#263e56" /><stop offset="1" stopColor={ink} />
        </linearGradient>
        <radialGradient id={id + "-halo"}>
          <stop stopColor="currentColor" stopOpacity=".28" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="132" cy="83" rx="126" ry="74" fill={paint("halo")} />
      <ellipse cx="132" cy="81" rx="114" ry="37" transform="rotate(-14 132 81)" stroke="currentColor" strokeOpacity=".24" />
      <ellipse cx="132" cy="143" rx="73" ry="8" fill={paint("halo")} />
      <g className="state-figure" strokeLinecap="round" strokeLinejoin="round">
        {kind === "calendar" ? (
          <g transform="rotate(-8 132 80)">
            <rect x="74" y="35" width="116" height="97" rx="17" fill={ink} />
            <rect x="74" y="30" width="116" height="97" rx="17" stroke="#9eb8c9" fill={glass} />
            <path d="M74 58V47a17 17 0 0 1 17-17h82a17 17 0 0 1 17 17v11Z" fill={accent} />
            <path d="M99 22v19m66-19v19" stroke={ink} strokeWidth="10" />
            <path d="M98 21v18m66-18v18" stroke="#d8ecf8" strokeWidth="5" />
            {[0,1,2,3,4,5,6,7].map(n => <rect key={n} x={89 + (n%4)*24} y={71 + (n>3?23:0)} width="14" height="13" rx="3" fill="#afc9e0" opacity=".55" />)}
            <circle cx="169" cy="103" r="27" fill={ink} stroke="currentColor" strokeWidth="2" />
            <path d="M169 86a17 17 0 1 0 17 20 17 17 0 0 1-17-20Z" fill={accent} />
            <path d="M179 88v10m-5-5h10" stroke="white" strokeWidth="2" />
          </g>
        ) : kind === "search" ? (
          <>
            <g transform="rotate(-13 118 80)">
              <rect x="54" y="43" width="137" height="75" rx="8" fill={glass} stroke="#80a2bf" />
              {[52,107].map(y => <path key={y} d={`M62 ${y}h122`} stroke="#a6c3d7" strokeWidth="5" strokeDasharray="8 6" />)}
              <rect x="64" y="62" width="115" height="36" rx="3" fill={ink} />
              <path d="m79 70 15 10-15 10Z" fill="#95b6c9" />
            </g>
            <path d="m170 95 32 32" stroke={ink} strokeWidth="21" />
            <path d="m174 98 27 27" stroke={accent} strokeWidth="15" />
            <circle cx="145" cy="67" r="42" fill={ink} stroke={accent} strokeWidth="8" />
            <circle cx="145" cy="67" r="35" fill={glass} />
            <path d="M118 64q3-20 23-24" stroke="white" strokeOpacity=".75" strokeWidth="4" />
            <path d="M146 49q2 16 18 18-16 2-18 18-2-16-18-18 16-2 18-18Z" fill={accent} />
          </>
        ) : (
          <>
            <g transform="rotate(12 140 76)">
              <rect x="80" y="34" width="121" height="82" rx="11" fill={glass} stroke="#9fbcd0" />
              <path d="M92 46h99m-99 58h99" stroke="#b0c8d7" strokeWidth="5" strokeDasharray="8 6" />
            </g>
            <g transform="rotate(-12 128 84)">
              <path d="M70 40h112q10 0 10 10v21a10 10 0 0 0 0 20v21q0 10-10 10H70q-10 0-10-10V91a10 10 0 0 0 0-20V50q0-10 10-10Z" fill={ink} transform="translate(0 5)" />
              <path d="M70 40h112q10 0 10 10v21a10 10 0 0 0 0 20v21q0 10-10 10H70q-10 0-10-10V91a10 10 0 0 0 0-20V50q0-10 10-10Z" fill={accent} />
              <path d="M157 43v76" stroke={ink} strokeWidth="2" strokeDasharray="3 6" opacity=".5" />
              <path d="M169 60v42m5-42v42m6-42v42" stroke={ink} strokeWidth="2" strokeDasharray="3 2 8" />
              <circle cx="110" cy="81" r="27" fill={ink} />
              {kind === "finished" ? <path d="m98 81 9 9 16-18" stroke="currentColor" strokeWidth="5" />
                : kind === "saved" ? <path d="M100 67h20v29l-10-7-10 7Z" fill="currentColor" />
                : kind === "collections" ? <path d="M95 72h11l5 5h14v15H95Z" fill="currentColor" />
                : kind === "offline" ? <path d="M110 68v15m0 10v1" stroke="currentColor" strokeWidth="5" />
                : <path d="m103 68 21 13-21 13Z" fill="currentColor" />}
            </g>
          </>
        )}
      </g>
      {stars.map(([x,y,r]) => <path className="state-star" key={x} transform={`translate(${x} ${y}) scale(${r})`}
        d="M0-1Q.1-.1 1 0 .1.1 0 1-.1.1-1 0-.1-.1 0-1" fill="currentColor" />)}
    </svg>
  );
}

export function SceneState({ kind, title, children, action, onAction, eyebrow }: {
  kind: Illustration;
  title: string;
  children: ReactNode;
  action?: string;
  onAction?: () => void;
  eyebrow?: string;
}) {
  const Heading = kind === "search" ? "h4" : "h2";
  return (
    <div className="state-frame" data-state={kind}>
      <div className="state-panel">
        <IllustrationArt kind={kind} />
        <div className="state-copy">
          {eyebrow && <small>{eyebrow}</small>}
          <Heading>{title}</Heading>
          <p>{children}</p>
          {action && onAction && <button type="button" className="scene-primary" onClick={onAction}>{action}</button>}
        </div>
      </div>
    </div>
  );
}

export function SceneLoading({ label }: { label: string }) {
  return (
    <span className="state-loading">
      <span className="state-wordmark" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
