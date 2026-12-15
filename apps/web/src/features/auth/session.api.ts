import axios from "axios";
import { AccessTokenResponseSchema } from "@stalk-talk/types";

const API = import.meta.env["VITE_API_URL"] ?? "http://localhost:5000";

const inflight: { refresh: Promise<string> | null } = { refresh: null };

const requestRefresh = () =>
  axios
    .post(`${API}/auth/refresh`, null, { withCredentials: true })
    .then((r) => AccessTokenResponseSchema.parse(r.data).accessToken);

export const refreshSession = (): Promise<string> => {
  inflight.refresh ??= requestRefresh().finally(() => {
    inflight.refresh = null;
  });
  return inflight.refresh;
};

export const endSession = (): Promise<void> =>
  axios.delete(`${API}/auth/logout`, { withCredentials: true }).then(() => undefined);
