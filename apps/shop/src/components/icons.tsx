import { c } from "@/lib/c";

type P = { size?: number; stroke?: string; fill?: string; w?: number };
const svg = (size: number, stroke: string, fill: string, w: number, body: React.ReactNode) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth={w}>
    {body}
  </svg>
);

export const LeafMark = ({ size = 28 }: { size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
    <path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z" fill={c.leaf} stroke={c.leaf7} strokeWidth="1.5" />
    <path d="M5 19L15 9" stroke={c.leaf7} strokeWidth="1.5" />
  </svg>
);
export const Search = ({ size = 17, stroke = c.white, w = 2.2 }: P) => svg(size, stroke, "none", w, <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>);
export const Heart = ({ size = 22, stroke = c.ink, fill = "none", w = 1.8 }: P) => svg(size, stroke, fill, w, <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />);
export const User = ({ size = 18, stroke = c.ink, fill = "none", w = 1.8 }: P) => svg(size, stroke, fill, w, <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>);
export const Bag = ({ size = 18, stroke = c.ink, fill = "none", w = 1.9 }: P) => svg(size, stroke, fill, w, <><path d="M5 8h14l-1.2 12H6.2z" /><path d="M9 8a3 3 0 0 1 6 0" /></>);
export const HomeI = ({ size = 22, stroke = c.grey6, fill = "none", w = 2 }: P) => svg(size, stroke, fill, w, <path d="M4 11l8-7 8 7v9H4z" />);
export const GridI = ({ size = 22, stroke = c.grey6, fill = "none", w = 2 }: P) => svg(size, stroke, fill, w, <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>);
export const Back = ({ size = 20, stroke = c.ink, w = 2 }: P) => svg(size, stroke, "none", w, <path d="M15 6l-6 6 6 6" />);
export const Arrow = ({ size = 18, stroke = c.ink, w = 2.2 }: P) => svg(size, stroke, "none", w, <path d="M5 12h14M13 6l6 6-6 6" />);
export const CalCheck = ({ size = 34, stroke = c.sand7, w = 1.8 }: P) => svg(size, stroke, "none", w, <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4" /></>);
export const PauseI = () => <svg aria-hidden="true" width={14} height={14} viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" /></svg>;
export const PlayI = () => <svg aria-hidden="true" width={14} height={14} viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg>;
export const LockI = ({ size = 16, stroke = c.leaf7, w = 2 }: P) => svg(size, stroke, "none", w, <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const ZoomI = ({ size = 14, stroke = c.ink, w = 2 }: P) => svg(size, stroke, "none", w, <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4-4M11 8v6M8 11h6" /></>);
export const FilterI = ({ size = 18, stroke = c.ink, w = 2 }: P) => svg(size, stroke, "none", w, <path d="M4 6h16M7 12h10M10 18h4" />);
export const SortI = ({ size = 18, stroke = c.ink, w = 2 }: P) => svg(size, stroke, "none", w, <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" />);
export const Bin = ({ size = 20, stroke = c.grey6, w = 2 }: P) => svg(size, stroke, "none", w, <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />);
export const Cash = ({ size = 26, stroke = c.white, w = 1.8 }: P) => svg(size, stroke, "none", w, <><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>);
export const Qr = ({ size = 26, stroke = c.ink, w = 1.8 }: P) => svg(size, stroke, "none", w, <><rect x="4" y="4" width="6" height="6" /><rect x="14" y="4" width="6" height="6" /><rect x="4" y="14" width="6" height="6" /><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2" /></>);
export const Exit = ({ size = 18, stroke = c.white, w = 2 }: P) => svg(size, stroke, "none", w, <path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" />);
export const Tick = ({ size = 54, stroke = c.ink, w = 2.6 }: P) => svg(size, stroke, "none", w, <path d="M5 13l4 4L19 7" />);
export const Alert = ({ size = 18, stroke = c.ink, w = 2 }: P) => svg(size, stroke, "none", w, <><path d="M12 4L2.8 20h18.4z" /><path d="M12 10v5M12 17.6v.4" /></>);
export const InfoI = ({ size = 22, stroke = c.grey6, fill = "none", w = 2 }: P) => svg(size, stroke, fill, w, <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>);
export const PhoneI = ({ size = 22, stroke = c.grey6, fill = "none", w = 2 }: P) => svg(size, stroke, fill, w, <path d="M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A17 17 0 0 1 3 6a3 3 0 0 1 3-3z" />);
export const ChatI = ({ size = 22, stroke = c.white, w = 2 }: P) => svg(size, stroke, "none", w, <><path d="M4 18.5l1.2-3.6A8 8 0 1 1 8.5 18z" /><path d="M9 10.5h6M9 13.5h4" /></>);
export const InstaI = ({ size = 20, stroke = c.ink, w = 1.9 }: P) => svg(size, stroke, "none", w, <><rect x="4" y="4" width="16" height="16" rx="5" /><circle cx="12" cy="12" r="3.6" /><path d="M16.8 7.2v.1" /></>);
export const YoutubeI = ({ size = 20, stroke = c.ink, w = 1.9 }: P) => svg(size, stroke, "none", w, <><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="M10 9.2v5.6l4.8-2.8z" /></>);
export const FacebookI = ({ size = 20, stroke = c.ink, w = 1.9 }: P) => svg(size, stroke, "none", w, <path d="M14 21v-8h3l.5-3.5H14V7.6c0-1 .4-1.6 1.7-1.6H18V3a20 20 0 0 0-2.7-.2C12.6 2.8 11 4.4 11 7.2v2.3H8V13h3v8z" />);
export const StarI = ({ size = 16, stroke = c.white, w = 1.9 }: P) => svg(size, stroke, "none", w, <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />);
export const MapI = ({ size = 18, stroke = c.ink, w = 2 }: P) => svg(size, stroke, "none", w, <><path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z" /><circle cx="12" cy="10" r="2.3" /></>);
