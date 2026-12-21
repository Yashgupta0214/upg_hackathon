import { headers } from "next/headers";
import { actor } from "../../../lib/authorization";
import { AgentConsole } from "../../components/agent-console";

export default async function AgentPage() {
  try {
    const user = await actor(await headers());
    if (!user || !["coordinator", "admin", "authority"].includes(user.role)) {
      return <main><h1>Coordinator agent</h1><p>Sign in with coordinator, administrator, or authority access to run a workflow.</p></main>;
    }
    return <AgentConsole />;
  } catch {
    return <main><h1>Coordinator agent</h1><p>Coordinator tools are temporarily unavailable.</p></main>;
  }
}
