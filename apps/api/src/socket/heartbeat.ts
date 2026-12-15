type HeartbeatOptions = { beat: () => unknown; intervalMs: number };

export const startHeartbeat = ({ beat, intervalMs }: HeartbeatOptions) => {
  const timer = setInterval(beat, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
};
