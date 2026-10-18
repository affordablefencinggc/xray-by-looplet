import "./loopletMark.css";

export function LoopletMark({
  size = 28,
  spinning = false,
  className = "",
}: {
  size?: number;
  spinning?: boolean;
  className?: string;
}) {
  const classes = ["looplet-mark", spinning && "looplet-mark--spinning", className]
    .filter(Boolean)
    .join(" ");

  return (
    <img
      className={classes}
      src="/looplet-mark.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
