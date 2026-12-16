const gold = '#ffcf54'
const cream = '#fff1be'
const red = '#ee5540'
const house = <>
  <path fill={cream} d="M7 18h26v18H7z"/>
  <path fill={red} d="M2 19 20 3l18 16-4 4L20 11 6 23Z"/>
  <path fill="#92502a" d="M16 36V24h8v12"/>
</>
const hammer = <>
  <path fill="#c47a38" d="m23 13 5 5L10 38l-6-5Z"/>
  <path fill="#d9eff5" d="M12 9Q22 0 29 8l5 5 3-1 2 4-9 9-4-3 1-3-7-7Z"/>
</>
const pictures = {
  hammer,
  build: <>{house}<g transform="translate(13 11) scale(.71)">{hammer}</g></>,
  free: <>{house}<path stroke="#194939" strokeWidth="8" d="M20 28C3 8 3 48 20 28S37 48 20 28Z"/><path stroke={gold} strokeWidth="4" d="M20 28C3 8 3 48 20 28S37 48 20 28Z"/></>,
  wood: <>{[0,1,2].map(i => <g key={i} transform={`translate(${i===2?14:7+i*14} ${i===2?16:29})`}>
    <path fill="#ab5727" d="M-5-5 5-12Q16-14 14-3L5 5Z"/><circle fill="#ffc177" r="7"/><circle stroke="#ac5724" r="3"/>
  </g>)}</>,
  castle: <>
    <path stroke={cream} d="M19 18V2"/><path fill={red} d="M19 2h16l-5 4 5 4H19Z"/>
    <path fill="#ffda91" d="M3 36V12h4v4h4v-4h4v10h10V12h4v4h4v-4h4v24Z"/>
    <path fill="#673931" d="M16 36v-6a4 4 0 0 1 8 0v6"/>
  </>,
  troll: <>
    <path fill="#a2c049" d="M9 15 1 11q0 12 7 13 0 12 12 12t12-12q7-1 7-13l-8 4Q29 6 20 6T9 15Z"/>
    <path fill={cream} d="M8 13Q4 8 9 2l6 7Zm24 0q4-5-1-11l-6 7Z"/>
    <path fill="#40222a" d="m10 16 7 3q-6 5-7-3Zm20 0-7 3q6 5 7-3ZM12 29q8-7 16 0Z"/>
    <path fill="white" d="m12 30-1-7 5 6Zm16 0 1-7-5 6Z"/>
  </>,
  shield: <>
    <path fill={gold} d="M4 7 20 2l16 5q0 24-16 31Q4 31 4 7Z"/>
    <path fill="#ab521c" d="m20 9 3 7 8 1-6 5 2 8-7-5-7 5 2-8-6-5 8-1Z"/>
  </>,
  hourglass: <>
    <path fill="#bfebed" d="M9 5h22q0 10-9 15 9 6 9 15H9q0-9 9-15Q9 15 9 5Z"/>
    <path fill={gold} stroke="none" d="M13 11h14l-7 9ZM11 33l9-10 9 10Z"/>
    <path stroke={gold} strokeWidth="5" d="M8 4h24M8 36h24"/>
  </>,
  hand: <>
    <path fill={gold} d="M3 8 9 2v4h22V2l6 6-6 6v-4H9v4Z"/>
    <path fill="#ffda9d" d="M15 27V15a3 3 0 0 1 6 0v6q14-2 12 8l-3 9H16L6 27q1-5 9 0Z"/>
  </>,
  boat: <>
    <path fill={cream} d="M18 3v21H4Zm4 5 11 16H22Z"/>
    <path fill="#e28c48" d="M2 27h36l-7 9H9Z"/>
  </>,
}
export function GameIcon({ name }: { name: keyof typeof pictures }) {
  return <svg className="game-icon" viewBox="0 0 40 40" aria-hidden="true">{pictures[name]}</svg>
}
