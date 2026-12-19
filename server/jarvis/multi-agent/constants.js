/**
 * JARVIS Multi-Agent Intelligence System — Core Constants & Schemas
 *
 * Central definitions for task states, message types, approval-gated actions,
 * resource budgets, and safety limits. Shared across planner, orchestrator,
 * workspace, comms, debate, and UI layers.
 */

const TASK_STATES = Object.freeze({
  PENDING: "PENDING",
  ASSIGNED: "ASSIGNED",
  RUNNING: "RUNNING",
  WAITING: "WAITING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
  NEEDS_REVIEW: "NEEDS_REVIEW",
});

const TERMINAL_STATES = new Set([
  TASK_STATES.COMPLETED,
  TASK_STATES.FAILED,
  TASK_STATES.CANCELLED,
]);

const MESSAGE_TYPES = Object.freeze({
  INFORMATION: "INFORMATION",
  QUESTION: "QUESTION",
  REQUEST: "REQUEST",
  RESULT: "RESULT",
  WARNING: "WARNING",
  DISAGREEMENT: "DISAGREEMENT",
  VERIFICATION: "VERIFICATION",
  REVISION: "REVISION",
});

const MESSAGE_STATUSES = Object.freeze({
  SENT: "SENT",
  DELIVERED: "DELIVERED",
  PROCESSED: "PROCESSED",
  REJECTED: "REJECTED",
  DEDUPLICATED: "DEDUPLICATED",
});

/**
 * Actions that agents may PREPARE but must NEVER execute without explicit
 * authenticated user approval.
 */
const APPROVAL_REQUIRED_ACTIONS = new Set([
  "send_email",
  "send_message",
  "send_friend_message",
  "publish_content",
  "spend_money",
  "delete_user_data",
  "modify_production",
  "deploy_code",
  "external_account_change",
  "create_calendar_event",
]);

/**
 * Resource & safety guardrails to prevent infinite loops, runaway API spend,
 * and uncontrolled agent spawning.
 */
const DEFAULT_LIMITS = Object.freeze({
  maxSubtasksPerTask: 10,
  maxParallelAgents: 4,
  maxConcurrentTasksPerUser: 3,
  maxTemporaryAgentsPerTask: 2,
  maxMessagesPerTask: 40,
  maxMessagesBetweenPair: 6,
  maxRevisionsPerSubtask: 2,
  maxRetriesPerSubtask: 2,
  maxDebateRounds: 2,
  maxExecutionTimeMs: 55_000, // Stays safely under Vercel maxDuration: 60s
  subtaskTimeoutMs: 22_000,
  defaultTokenBudget: 18_000,
  defaultCostBudgetUsd: 0.25,
  circuitBreakerThreshold: 3,
  circuitBreakerCooldownMs: 30_000,
});

const VALID_AGENT_IDS = new Set([
  "research",
  "web_intelligence",
  "analysis",
  "strategy",
  "coding",
  "writing",
  "data_intelligence",
  "critic",
]);

module.exports = {
  TASK_STATES,
  TERMINAL_STATES,
  MESSAGE_TYPES,
  MESSAGE_STATUSES,
  APPROVAL_REQUIRED_ACTIONS,
  DEFAULT_LIMITS,
  VALID_AGENT_IDS,
};
