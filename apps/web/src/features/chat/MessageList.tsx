import { useLayoutEffect, useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { Message } from "@stalk-talk/types";
import { cn } from "@/lib/utils.js";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar.js";
import { ReactionBar } from "./ReactionBar.js";

type Props = {
  messages: Message[];
  currentUserId: string;
  onEdit?: (messageId: string, text: string) => void;
  onDelete?: (messageId: string) => void;
  onReact?: (messageId: string, emoji: string) => void;
};

const GROUP_WINDOW_MS = 5 * 60 * 1000;
const STICK_THRESHOLD_PX = 80;

const startsGroup = (prev: Message | undefined, msg: Message) =>
  !prev ||
  prev.userId !== msg.userId ||
  Date.parse(msg.createdAt) - Date.parse(prev.createdAt) > GROUP_WINDOW_MS;

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export const MessageList = ({ messages, currentUserId, onEdit, onDelete, onReact }: Props) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLUListElement>(null);
  const atBottomRef = useRef(true);
  const last = messages.at(-1);
  const lastId = last?.id;
  const lastIsOwn = last?.userId === currentUserId;

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !(atBottomRef.current || lastIsOwn)) return;
    list.scrollTop = list.scrollHeight;
  }, [lastId, lastIsOwn]);

  const trackScroll = (e: React.UIEvent<HTMLUListElement>) => {
    const { scrollHeight, scrollTop, clientHeight } = e.currentTarget;
    atBottomRef.current = scrollHeight - scrollTop - clientHeight <= STICK_THRESHOLD_PX;
  };

  if (messages.length === 0)
    return <p className="text-sm text-muted-foreground">No messages yet</p>;

  const startEdit = (msg: Message) => {
    setEditingId(msg.id);
    setDraft(msg.text);
  };

  const submitEdit = (e: React.FormEvent, messageId: string) => {
    e.preventDefault();
    onEdit?.(messageId, draft);
    setEditingId(null);
  };

  return (
    <ul
      ref={listRef}
      onScroll={trackScroll}
      className="flex flex-1 flex-col gap-2 overflow-y-auto p-4"
    >
      {messages.map((msg, index) => {
        const isOwn = msg.userId === currentUserId;
        const isDeleted = Boolean(msg.deletedAt);
        const isEditing = editingId === msg.id;
        const showAuthor = !isOwn && startsGroup(messages[index - 1], msg);

        return (
          <li
            key={msg.id}
            className={cn(
              "group flex max-w-[75%] gap-2",
              isOwn ? "own self-end" : "other self-start",
              showAuthor && index > 0 && "mt-2"
            )}
          >
            {!isOwn && (
              <span className="w-8 shrink-0">
                {showAuthor && (
                  <Avatar className="h-8 w-8">
                    {msg.user?.avatarUrl && (
                      <AvatarImage src={msg.user.avatarUrl} alt={msg.user.username} />
                    )}
                    <AvatarFallback className="text-xs">
                      {msg.user?.username[0]?.toUpperCase() ?? "?"}
                    </AvatarFallback>
                  </Avatar>
                )}
              </span>
            )}
            <div className={cn("flex min-w-0 flex-col gap-1", isOwn ? "items-end" : "items-start")}>
              {showAuthor && msg.user && (
                <span className="px-1 text-xs font-medium text-foreground">
                  {msg.user.username}
                </span>
              )}
              <div
                className={cn(
                  "flex items-start gap-2 rounded-lg px-3 py-2 text-sm",
                  isOwn
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground"
                )}
              >
                {isEditing ? (
                  <form onSubmit={(e) => submitEdit(e, msg.id)} className="flex gap-1">
                    <Input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      className="h-7 text-sm text-foreground"
                    />
                  </form>
                ) : isDeleted ? (
                  <span className="italic opacity-70">Message deleted</span>
                ) : (
                  <span>
                    {msg.text}
                    {msg.editedAt && <span className="ml-1 text-xs opacity-70">(edited)</span>}
                  </span>
                )}

                {isOwn && !isDeleted && !isEditing && (
                  <span className="ml-auto flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5"
                      onClick={() => startEdit(msg)}
                      aria-label="Edit message"
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5"
                      onClick={() => onDelete?.(msg.id)}
                      aria-label="Delete message"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </span>
                )}
              </div>

              <time
                dateTime={msg.createdAt}
                title={new Date(msg.createdAt).toLocaleString()}
                className="px-1 text-[11px] text-muted-foreground"
              >
                {formatTime(msg.createdAt)}
              </time>
              {!isDeleted && (
                <ReactionBar
                  reactions={msg.reactions ?? []}
                  currentUserId={currentUserId}
                  onToggle={(emoji) => onReact?.(msg.id, emoji)}
                />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
};
