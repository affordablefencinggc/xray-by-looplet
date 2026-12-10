import "./loopletMark.css";
import { useStudio } from "./store";

export function LoopletMark({
  size = 28,
  spinning = false,
  className = "",
}: {
  size?: number;
  spinning?: boolean;
  className?: string;
}) {
  const isDarkChrome = useStudio((state) => state.skin === "navy");
  const classes = ["looplet-mark", isDarkChrome && "looplet-mark--chrome", spinning && "looplet-mark--spinning", className]
    .filter(Boolean)
    .join(" ");

  return (
    <img
      className={classes}
      data-chrome={isDarkChrome ? "true" : undefined}
      src={isDarkChrome ? "/looplet-mark-chrome-128.png" : "/looplet-mark-128.png"}
      srcSet={
        isDarkChrome
          ? "/looplet-mark-chrome-64.png 1x, /looplet-mark-chrome-128.png 2x, /looplet-mark-chrome-192.png 3x"
          : "/looplet-mark-64.png 1x, /looplet-mark-128.png 2x, /looplet-mark-192.png 3x"
      }
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
