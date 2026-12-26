import { toNextJsHandler } from "better-auth/next-js";

import { getAuth } from "@/lib/auth";

const { GET, POST, PATCH, PUT, DELETE } = toNextJsHandler((request) =>
  getAuth().handler(request),
);

export { GET, POST, PATCH, PUT, DELETE };
