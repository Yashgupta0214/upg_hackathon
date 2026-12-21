import type { AgentToolHost } from "./openrouter-tool-agent.js";
import type { SafetyWorkflowAgent } from "./workflow.js";

/** Bridges provider function calls to the domain service and its real repository adapter. */
export class WorkflowToolHost implements AgentToolHost {
  constructor(private readonly workflow: SafetyWorkflowAgent) {}

  async createVerificationTask(input: Parameters<AgentToolHost["createVerificationTask"]>[0]) {
    const created = await this.workflow.proposeVerificationTask({
      proposal: input.proposal,
      actorId: input.actorId,
      actionKey: input.actionKey,
    });
    return { id: created.id, status: "open" };
  }

  async createNoticeDraft(input: Parameters<AgentToolHost["createNoticeDraft"]>[0]) {
    const created = await this.workflow.createNoticeDraft({
      draft: input.draft,
      actorId: input.actorId,
      actionKey: input.actionKey,
    });
    return { id: created.id, status: created.status };
  }

  startAgentRun(input: Parameters<AgentToolHost["startAgentRun"]>[0]) {
    return this.workflow.startAgentRun(input);
  }

  finishAgentRun(input: Parameters<AgentToolHost["finishAgentRun"]>[0]) {
    return this.workflow.finishAgentRun(input);
  }
}
