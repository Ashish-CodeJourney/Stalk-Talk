import type { PresenceUser } from "@stalk-talk/types";

type Props = { typingUserIds: string[]; users: PresenceUser[] };

const describeTypists = (names: string[]) => {
  if (names.length === 1) return `${names[0]} is typing…`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
  return `${names.length} people are typing…`;
};

export const TypingIndicator = ({ typingUserIds, users }: Props) => {
  if (typingUserIds.length === 0) return null;
  const names = typingUserIds.map((id) => users.find((u) => u.id === id)?.username ?? "Someone");
  return (
    <p role="status" className="px-4 pb-1 text-xs italic text-muted-foreground">
      {describeTypists(names)}
    </p>
  );
};
