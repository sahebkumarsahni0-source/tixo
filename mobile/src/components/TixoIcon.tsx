import React from "react";
import Svg, { Circle, Line, Path, Polygon, Polyline, Rect } from "react-native-svg";

export type TixoIconName =
  | "home"
  | "reels"
  | "message"
  | "search"
  | "profile"
  | "plus"
  | "heart"
  | "heart-filled"
  | "comment"
  | "repost"
  | "share"
  | "more"
  | "music"
  | "camera"
  | "gallery"
  | "filter"
  | "bookmark"
  | "bookmark-filled"
  | "menu"
  | "back"
  | "close"
  | "check"
  | "settings"
  | "lock"
  | "moon"
  | "sun"
  | "shield"
  | "logout"
  | "live"
  | "location"
  | "tag"
  | "send"
  | "play"
  | "bell"
  | "edit"
  | "volume-off"
  | "volume-on"
  | "trash"
  | "download"
  | "users"
  | "flip"
  | "flash"
  | "pause"
  | "check-double"
  | "crown"
  | "sparkles"
  | "bar-chart"
  | "headphones"
  | "pin"
  | "image"
  | "phone"
  | "smile"
  | "clock"
  | "slash"
  | "award"
  | "video"
  | "video-off"
  | "mic"
  | "mic-off"
  | "phone-off"
  | "mail"
  | "chevron-right"
  | "speaker"
  | "eye"
  | "grid";

interface Props {
  name: TixoIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export const TixoIcon: React.FC<Props> = ({
  name,
  size = 24,
  color = "#FFFFFF",
  strokeWidth = 2,
}) => {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
  };

  switch (name) {
    case "home":
      return (
        <Svg {...common}>
          <Path
            d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case "reels":
      return (
        <Svg {...common}>
          <Rect x="3" y="3" width="18" height="18" rx="5" stroke={color} strokeWidth={strokeWidth} />
          <Polygon points="10 8.5 16 12 10 15.5" fill={color} />
        </Svg>
      );
    case "message":
      return (
        <Svg {...common}>
          <Path
            d="M22 2L11 13"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M22 2L15 22l-4-9-9-4 20-7z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case "search":
      return (
        <Svg {...common}>
          <Circle cx="11" cy="11" r="7" stroke={color} strokeWidth={strokeWidth} />
          <Line x1="20" y1="20" x2="16.2" y2="16.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "profile":
      return (
        <Svg {...common}>
          <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth={strokeWidth} />
          <Path
            d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );
    case "plus":
      return (
        <Svg {...common}>
          <Line x1="12" y1="5" x2="12" y2="19" stroke={color} strokeWidth={strokeWidth + 0.3} strokeLinecap="round" />
          <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth={strokeWidth + 0.3} strokeLinecap="round" />
        </Svg>
      );
    case "heart":
      return (
        <Svg {...common}>
          <Path
            d="M12 21s-7.5-4.8-9.5-9.2C.9 8.2 3.2 4.5 6.8 4.5c2 0 3.7 1 5.2 2.7 1.5-1.7 3.2-2.7 5.2-2.7 3.6 0 5.9 3.7 4.3 7.3C19.5 16.2 12 21 12 21z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case "heart-filled":
      return (
        <Svg {...common}>
          <Path
            d="M12 21s-7.5-4.8-9.5-9.2C.9 8.2 3.2 4.5 6.8 4.5c2 0 3.7 1 5.2 2.7 1.5-1.7 3.2-2.7 5.2-2.7 3.6 0 5.9 3.7 4.3 7.3C19.5 16.2 12 21 12 21z"
            fill={color}
          />
        </Svg>
      );
    case "comment":
      return (
        <Svg {...common}>
          <Path
            d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-4.9A8.5 8.5 0 1 1 21 11.5z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case "repost":
      return (
        <Svg {...common}>
          <Polyline points="17 1 21 5 17 9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M3 11V9a4 4 0 0 1 4-4h14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Polyline points="7 23 3 19 7 15" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M21 13v2a4 4 0 0 1-4 4H3" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "share":
      return (
        <Svg {...common}>
          <Path
            d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Polyline points="16 6 12 2 8 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Line x1="12" y1="2" x2="12" y2="15" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "more":
      return (
        <Svg {...common}>
          <Circle cx="5" cy="12" r="1.8" fill={color} />
          <Circle cx="12" cy="12" r="1.8" fill={color} />
          <Circle cx="19" cy="12" r="1.8" fill={color} />
        </Svg>
      );
    case "eye":
      return (
        <Svg {...common}>
          <Path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );
    case "grid":
      return (
        <Svg {...common}>
          <Rect x="3" y="3" width="7" height="7" rx="1.5" stroke={color} strokeWidth={strokeWidth} />
          <Rect x="14" y="3" width="7" height="7" rx="1.5" stroke={color} strokeWidth={strokeWidth} />
          <Rect x="3" y="14" width="7" height="7" rx="1.5" stroke={color} strokeWidth={strokeWidth} />
          <Rect x="14" y="14" width="7" height="7" rx="1.5" stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );
    case "music":
      return (
        <Svg {...common}>
          <Path
            d="M9 18V5l12-2v13"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx="6" cy="18" r="3" stroke={color} strokeWidth={strokeWidth} />
          <Circle cx="18" cy="16" r="3" stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );
    case "camera":
      return (
        <Svg {...common}>
          <Path
            d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <Circle cx="12" cy="13" r="4" stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );
    case "gallery":
      return (
        <Svg {...common}>
          <Rect x="3" y="3" width="18" height="18" rx="3" stroke={color} strokeWidth={strokeWidth} />
          <Circle cx="8.5" cy="8.5" r="1.5" fill={color} />
          <Polyline points="21 15 16 10 5 21" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "filter":
      return (
        <Svg {...common}>
          <Circle cx="12" cy="9" r="5" stroke={color} strokeWidth={strokeWidth} />
          <Circle cx="9" cy="15" r="5" stroke={color} strokeWidth={strokeWidth} />
          <Circle cx="15" cy="15" r="5" stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );
    case "bookmark":
      return (
        <Svg {...common}>
          <Path
            d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case "bookmark-filled":
      return (
        <Svg {...common}>
          <Path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" fill={color} />
        </Svg>
      );
    case "menu":
      return (
        <Svg {...common}>
          <Line x1="3" y1="6" x2="21" y2="6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Line x1="3" y1="12" x2="21" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Line x1="3" y1="18" x2="21" y2="18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "back":
      return (
        <Svg {...common}>
          <Polyline points="15 18 9 12 15 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "close":
      return (
        <Svg {...common}>
          <Line x1="18" y1="6" x2="6" y2="18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Line x1="6" y1="6" x2="18" y2="18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "check":
      return (
        <Svg {...common}>
          <Polyline points="20 6 9 17 4 12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "settings":
      return (
        <Svg {...common}>
          <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={strokeWidth} />
          <Path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z"
            stroke={color}
            strokeWidth={strokeWidth - 0.3}
          />
        </Svg>
      );
    case "lock":
      return (
        <Svg {...common}>
          <Rect x="4" y="11" width="16" height="10" rx="2" stroke={color} strokeWidth={strokeWidth} />
          <Path d="M8 11V7a4 4 0 0 1 8 0v4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "moon":
      return (
        <Svg {...common}>
          <Path
            d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case "sun":
      return (
        <Svg {...common}>
          <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth={strokeWidth} />
          <Line x1="12" y1="2" x2="12" y2="4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Line x1="12" y1="20" x2="12" y2="22" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Line x1="4.93" y1="4.93" x2="6.34" y2="6.34" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Line x1="17.66" y1="17.66" x2="19.07" y2="19.07" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Line x1="2" y1="12" x2="4" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Line x1="20" y1="12" x2="22" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "shield":
      return (
        <Svg {...common}>
          <Path
            d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case "logout":
      return (
        <Svg {...common}>
          <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Polyline points="16 17 21 12 16 7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Line x1="21" y1="12" x2="9" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "live":
      return (
        <Svg {...common}>
          <Circle cx="12" cy="12" r="2.5" fill={color} />
          <Path d="M16.24 7.76a6 6 0 0 1 0 8.49" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Path d="M7.76 16.24a6 6 0 0 1 0-8.49" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Path d="M19.07 4.93a10 10 0 0 1 0 14.14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Path d="M4.93 19.07a10 10 0 0 1 0-14.14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "location":
      return (
        <Svg {...common}>
          <Path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" stroke={color} strokeWidth={strokeWidth} />
          <Circle cx="12" cy="10" r="3" stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );
    case "tag":
      return (
        <Svg {...common}>
          <Circle cx="12" cy="8" r="3.5" stroke={color} strokeWidth={strokeWidth} />
          <Path d="M5 20c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "send":
      return (
        <Svg {...common}>
          <Line x1="22" y1="2" x2="11" y2="13" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Polygon points="22 2 15 22 11 13 2 9 22 2" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
        </Svg>
      );
    case "play":
      return (
        <Svg {...common}>
          <Polygon points="6 4 20 12 6 20 6 4" fill={color} />
        </Svg>
      );
    case "bell":
      return (
        <Svg {...common}>
          <Path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <Path d="M13.73 21a2 2 0 0 1-3.46 0" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "edit":
      return (
        <Svg {...common}>
          <Path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
        </Svg>
      );
    case "flip":
      return (
        <Svg {...common}>
          <Polyline points="1 4 1 10 7 10" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Polyline points="23 20 23 14 17 14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "flash":
      return (
        <Svg {...common}>
          <Polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "pause":
      return (
        <Svg {...common}>
          <Rect x="6" y="4" width="4" height="16" rx="1" fill={color} />
          <Rect x="14" y="4" width="4" height="16" rx="1" fill={color} />
        </Svg>
      );
    case "check-double":
      return (
        <Svg {...common}>
          <Polyline points="18 6 7 17 2 12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Polyline points="22 10 13.5 18.5 11 16" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "download":
      return (
        <Svg {...common}>
          <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Polyline points="7 10 12 15 17 10" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Line x1="12" y1="15" x2="12" y2="3" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "users":
      return (
        <Svg {...common}>
          <Path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx="9" cy="7" r="4" stroke={color} strokeWidth={strokeWidth} />
          <Path d="M23 21v-2a4 4 0 0 0-3-3.87" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M16 3.13a4 4 0 0 1 0 7.75" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "trash":
      return (
        <Svg {...common}>
          <Polyline points="3 6 5 6 21 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "volume-off":
      return (
        <Svg {...common}>
          <Polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <Line x1="23" y1="9" x2="17" y2="15" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Line x1="17" y1="9" x2="23" y2="15" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "volume-on":
      return (
        <Svg {...common}>
          <Polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <Path d="M15.54 8.46a5 5 0 0 1 0 7.07" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Path d="M19.07 4.93a10 10 0 0 1 0 14.14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "crown":
      return (
        <Svg {...common}>
          <Path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
        </Svg>
      );
    case "sparkles":
      return (
        <Svg {...common}>
          <Path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <Path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z" stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
        </Svg>
      );
    case "bar-chart":
      return (
        <Svg {...common}>
          <Path d="M4 20h16M7 20v-7M12 20V5M17 20v-10" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "headphones":
      return (
        <Svg {...common}>
          <Path d="M4 14v-2a8 8 0 0 1 16 0v2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Rect x={3} y={13} width={4} height={7} rx={2} stroke={color} strokeWidth={strokeWidth} />
          <Rect x={17} y={13} width={4} height={7} rx={2} stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );
    case "pin":
      return (
        <Svg {...common}>
          <Path d="M15 4l5 5-3 3v4l-2 2-4-4-5 5-1-1 5-5-4-4 2-2h4l3-3z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
        </Svg>
      );
    case "image":
      return (
        <Svg {...common}>
          <Rect x={3} y={4} width={18} height={16} rx={2.5} stroke={color} strokeWidth={strokeWidth} />
          <Circle cx={8.5} cy={9.5} r={1.5} fill={color} />
          <Path d="M21 15l-5-5L5 20" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "phone":
      return (
        <Svg {...common}>
          <Path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
        </Svg>
      );
    case "smile":
      return (
        <Svg {...common}>
          <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
          <Circle cx={9} cy={10} r={1.2} fill={color} />
          <Circle cx={15} cy={10} r={1.2} fill={color} />
          <Path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "clock":
      return (
        <Svg {...common}>
          <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
          <Path d="M12 7v5l3.5 2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "slash":
      return (
        <Svg {...common}>
          <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
          <Path d="M5.6 5.6l12.8 12.8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "award":
      return (
        <Svg {...common}>
          <Circle cx={12} cy={9} r={6} stroke={color} strokeWidth={strokeWidth} />
          <Path d="M8.5 14l-1.5 7 5-2.5 5 2.5-1.5-7" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
        </Svg>
      );
    case "video":
      return (
        <Svg {...common}>
          <Rect x={2.5} y={6} width={13} height={12} rx={2.5} stroke={color} strokeWidth={strokeWidth} />
          <Path d="M15.5 10.5l6-3.5v10l-6-3.5v-3z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
        </Svg>
      );
    case "video-off":
      return (
        <Svg {...common}>
          <Rect x={2.5} y={6} width={13} height={12} rx={2.5} stroke={color} strokeWidth={strokeWidth} />
          <Path d="M15.5 10.5l6-3.5v10l-6-3.5" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <Line x1={3} y1={3} x2={21} y2={21} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "mic":
      return (
        <Svg {...common}>
          <Rect x={9} y={3} width={6} height={11} rx={3} stroke={color} strokeWidth={strokeWidth} />
          <Path d="M5 11a7 7 0 0 0 14 0M12 18v3M8.5 21h7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "mic-off":
      return (
        <Svg {...common}>
          <Rect x={9} y={3} width={6} height={11} rx={3} stroke={color} strokeWidth={strokeWidth} />
          <Path d="M5 11a7 7 0 0 0 14 0M12 18v3M8.5 21h7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
          <Line x1={3} y1={3} x2={21} y2={21} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "phone-off":
      return (
        <Svg {...common}>
          <Path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <Line x1={2} y1={2} x2={22} y2={22} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
    case "mail":
      return (
        <Svg {...common}>
          <Rect x={3} y={5} width={18} height={14} rx={2.5} stroke={color} strokeWidth={strokeWidth} />
          <Path d="M3 7l9 6 9-6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "chevron-right":
      return (
        <Svg {...common}>
          <Path d="M9 6l6 6-6 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "speaker":
      return (
        <Svg {...common}>
          <Polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill={color} />
          <Path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </Svg>
      );
  }
};
