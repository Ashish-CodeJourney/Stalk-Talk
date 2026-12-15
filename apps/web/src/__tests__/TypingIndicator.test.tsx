import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import type { PresenceUser } from "@stalk-talk/types";
import { TypingIndicator } from "../features/chat/TypingIndicator.js";

const users: PresenceUser[] = [
  { id: "user-2", username: "alice", avatarUrl: null },
  { id: "user-3", username: "bob", avatarUrl: null },
  { id: "user-4", username: "carol", avatarUrl: null },
];

describe("TypingIndicator", () => {
  it("renders nothing when no one is typing", () => {
    const { container } = render(<TypingIndicator typingUserIds={[]} users={users} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("names the one person who is typing", () => {
    render(<TypingIndicator typingUserIds={["user-2"]} users={users} />);
    expect(screen.getByText("alice is typing…")).toBeInTheDocument();
  });

  it("names both people when two are typing", () => {
    render(<TypingIndicator typingUserIds={["user-2", "user-3"]} users={users} />);
    expect(screen.getByText("alice and bob are typing…")).toBeInTheDocument();
  });

  it("gives a count when three or more are typing", () => {
    render(<TypingIndicator typingUserIds={["user-2", "user-3", "user-4"]} users={users} />);
    expect(screen.getByText("3 people are typing…")).toBeInTheDocument();
  });

  it("says someone is typing when the typist is not in the presence list", () => {
    render(<TypingIndicator typingUserIds={["user-9"]} users={users} />);
    expect(screen.getByText("Someone is typing…")).toBeInTheDocument();
  });

  it("announces typing politely to screen readers", () => {
    render(<TypingIndicator typingUserIds={["user-2"]} users={users} />);
    expect(screen.getByRole("status")).toHaveTextContent("alice is typing…");
  });
});
