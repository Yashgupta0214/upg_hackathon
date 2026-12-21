import { betterAuth } from "better-auth";
import { database } from "./db";

// All roles are stored separately in app_users and resolved server-side.
export const auth = betterAuth({
  database: database(),
  emailAndPassword: { enabled: true, minPasswordLength: 12 },
});
