import { headers } from "next/headers";
import { actor } from "../../../lib/authorization";
import { sourceHealth } from "../../../lib/source-health";

export default async function SourceHealthPage() {
  const requestHeaders = await headers();
  try {
    const user = await actor(requestHeaders);
    if (!user || !["admin", "authority"].includes(user.role)) {
      return <main><h1>Source health</h1><p>Sign in as an administrator or authority to view source health.</p></main>;
    }
    const sources = await sourceHealth();
    return (
      <main>
        <h1>Source health</h1>
        {sources.length === 0 ? <p>No sources have been registered.</p> : (
          <table>
            <caption>Ingestion status and poll times in UTC</caption>
            <thead><tr><th scope="col">Source</th><th scope="col">Status</th><th scope="col">Last attempt</th><th scope="col">Last success</th><th scope="col">Error</th></tr></thead>
            <tbody>
              {sources.map((source) => (
                <tr key={source.id}>
                  <th scope="row">{source.name}</th>
                  <td>{source.enabled ? source.health_status : "disabled"}</td>
                  <td>{source.last_attempt_at?.toISOString() ?? "—"}</td>
                  <td>{source.last_success_at?.toISOString() ?? "—"}</td>
                  <td>{source.last_error ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
    );
  } catch {
    return <main><h1>Source health</h1><p>Source health is temporarily unavailable.</p></main>;
  }
}
