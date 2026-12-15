import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

const API_URL = import.meta.env["VITE_API_URL"] ?? "http://localhost:5000";

export const useSocket = (token: string | null): Socket | null => {
  const tokenRef = useRef(token);
  const [socket, setSocket] = useState<Socket | null>(null);
  const hasToken = token !== null;

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    if (!hasToken) return;
    const connection = io(API_URL, { auth: (cb) => cb({ token: tokenRef.current }) });
    setSocket(connection);
    return () => {
      connection.disconnect();
      setSocket(null);
    };
  }, [hasToken]);

  return socket;
};
