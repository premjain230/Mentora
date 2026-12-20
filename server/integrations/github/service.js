/**
 * GitHub Integration Service (OAuth 2.0 + Personal Access Token)
 *
 * Stores encrypted GitHub access tokens per user in Firestore
 * (`users/{uid}/integrations/github`) using AES-256-GCM and provides
 * authenticated GitHub REST API helpers for Jarvis to read, write,
 * branch, commit, and open PRs in the user's repositories.
 */

const crypto = require("crypto");
const { userRoot, serverTs, clipInline, toIso } = require("../../workspace/common");
const {
  encryptSecret,
  decryptSecret,
  signCookiePayload,
  verifyCookiePayload,
} = require("../google/crypto");

const GITHUB_API = "https://api.github.com";
const GITHUB_OAUTH_COOKIE = "la_github_oauth_state";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function cleanEnv(val) {
  return String(val || "").trim().replace(/^["']|["']$/g, "");
}

function isGitHubOAuthConfigured() {
  return Boolean(cleanEnv(process.env.GITHUB_CLIENT_ID) && cleanEnv(process.env.GITHUB_CLIENT_SECRET));
}

function resolveGitHubRedirectUri() {
  const explicit = cleanEnv(process.env.GITHUB_REDIRECT_URI);
  if (explicit) return explicit;
  const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
  return isProd
    ? "https://www.learningallied.world/api/integrations/github/callback"
    : "http://localhost:3000/api/integrations/github/callback";
}

function integrationDoc(uid) {
  return userRoot(uid).collection("integrations").doc("github");
}

async function githubFetchRaw(token, path, options = {}) {
  const url = path.startsWith("http") ? path : `${GITHUB_API}${path}`;
  const res = await fetch(url, {
    method: options.method || "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "LearningAllied-Jarvis",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }

  return { ok: res.ok, status: res.status, headers: res.headers, data };
}

async function connectWithToken(uid, rawToken) {
  const token = String(rawToken || "").trim();
  if (!token || token.length < 10) {
    throw Object.assign(new Error("Please provide a valid GitHub access token."), { statusCode: 400 });
  }

  const me = await githubFetchRaw(token, "/user");
  if (!me.ok || !me.data?.login) {
    throw Object.assign(
      new Error(me.data?.message || "GitHub rejected that token. Make sure it is valid and not expired."),
      { statusCode: 401 }
    );
  }

  const scopesHeader = me.headers.get("x-oauth-scopes") || "";
  const scopes = scopesHeader
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const encryptedToken = encryptSecret(token);

  await integrationDoc(uid).set(
    {
      provider: "github",
      authType: "pat",
      connected: true,
      status: "connected",
      username: clipInline(me.data.login, 80),
      name: clipInline(me.data.name || me.data.login, 120),
      avatarUrl: clipInline(me.data.avatar_url || "", 300),
      scopes,
      encryptedToken,
      updatedAt: serverTs(),
    },
    { merge: true }
  );

  return getGitHubStatus(uid);
}

function createGitHubAuthorizationUrl(uid) {
  const clientId = cleanEnv(process.env.GITHUB_CLIENT_ID);
  const clientSecret = cleanEnv(process.env.GITHUB_CLIENT_SECRET);
  if (!clientId || !clientSecret) {
    throw Object.assign(
      new Error("GitHub OAuth is not configured on this server. Connect using a Personal Access Token instead."),
      { statusCode: 503, code: "GITHUB_OAUTH_NOT_CONFIGURED" }
    );
  }

  const state = crypto.randomBytes(24).toString("base64url");
  const redirectUri = resolveGitHubRedirectUri();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: "repo read:user",
    state,
  });

  const cookieValue = signCookiePayload({
    uid,
    state,
    exp: Date.now() + OAUTH_STATE_TTL_MS,
  });

  return {
    authUrl: `https://github.com/login/oauth/authorize?${params.toString()}`,
    cookieValue,
    expiresInSec: Math.floor(OAUTH_STATE_TTL_MS / 1000),
  };
}

async function handleGitHubOAuthCallback({ code, state, oauthError, cookieValue }) {
  if (oauthError) {
    return { ok: false, status: "cancelled", errorCode: oauthError };
  }
  const payload = verifyCookiePayload(cookieValue);
  if (!payload || !payload.uid || !payload.state || payload.exp < Date.now()) {
    return { ok: false, status: "error", errorCode: "invalid_state" };
  }
  if (!state || state !== payload.state) {
    return { ok: false, status: "error", errorCode: "state_mismatch" };
  }
  if (!code) {
    return { ok: false, status: "error", errorCode: "missing_code" };
  }

  const clientId = cleanEnv(process.env.GITHUB_CLIENT_ID);
  const clientSecret = cleanEnv(process.env.GITHUB_CLIENT_SECRET);
  const redirectUri = resolveGitHubRedirectUri();

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData?.access_token) {
    return { ok: false, status: "error", errorCode: tokenData?.error || "token_exchange_failed" };
  }

  const accessToken = tokenData.access_token;
  const me = await githubFetchRaw(accessToken, "/user");
  if (!me.ok || !me.data?.login) {
    return { ok: false, status: "error", errorCode: "user_fetch_failed" };
  }

  const scopes = String(tokenData.scope || "")
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  await integrationDoc(payload.uid).set(
    {
      provider: "github",
      authType: "oauth",
      connected: true,
      status: "connected",
      username: clipInline(me.data.login, 80),
      name: clipInline(me.data.name || me.data.login, 120),
      avatarUrl: clipInline(me.data.avatar_url || "", 300),
      scopes,
      encryptedToken: encryptSecret(accessToken),
      updatedAt: serverTs(),
    },
    { merge: true }
  );

  return { ok: true, status: "connected" };
}

async function getGitHubStatus(uid) {
  const snap = await integrationDoc(uid).get();
  const oauthConfigured = isGitHubOAuthConfigured();
  if (!snap.exists) {
    return {
      connected: false,
      status: "not_connected",
      oauthConfigured,
      username: "",
      name: "",
      avatarUrl: "",
      scopes: [],
      updatedAt: null,
    };
  }
  const d = snap.data() || {};
  const connected = Boolean(d.connected && d.encryptedToken);
  return {
    connected,
    status: connected ? d.status || "connected" : "not_connected",
    oauthConfigured,
    username: d.username || "",
    name: d.name || "",
    avatarUrl: d.avatarUrl || "",
    scopes: Array.isArray(d.scopes) ? d.scopes : [],
    updatedAt: toIso(d.updatedAt),
  };
}

async function disconnectGitHub(uid) {
  await integrationDoc(uid).delete().catch(() => {});
  return { connected: false, status: "not_connected" };
}

async function getAuthorizedToken(uid) {
  const snap = await integrationDoc(uid).get();
  if (!snap.exists) {
    throw Object.assign(
      new Error("GitHub is not connected. Connect GitHub in Settings to let Jarvis read and code in your repositories."),
      { statusCode: 403, code: "GITHUB_NOT_CONNECTED" }
    );
  }
  const d = snap.data() || {};
  if (!d.connected || !d.encryptedToken) {
    throw Object.assign(
      new Error("GitHub connection is inactive. Reconnect GitHub in Settings."),
      { statusCode: 403, code: "GITHUB_NOT_CONNECTED" }
    );
  }
  return {
    token: decryptSecret(d.encryptedToken),
    username: d.username || "",
  };
}

function sanitizeSlug(val) {
  return String(val || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "");
}

function sanitizeRepoPath(pathVal) {
  return String(pathVal || "")
    .trim()
    .replace(/^\/+/, "")
    .replace(/\.\./g, "");
}

async function listRepositories(uid, { query = "", limit = 20 } = {}) {
  const { token } = await getAuthorizedToken(uid);
  const res = await githubFetchRaw(token, "/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator,organization_member");
  if (!res.ok) {
    throw Object.assign(new Error(res.data?.message || "Could not list GitHub repositories."), { statusCode: res.status });
  }
  const q = String(query || "").trim().toLowerCase();
  const filtered = (Array.isArray(res.data) ? res.data : [])
    .filter((r) => !q || String(r.full_name || "").toLowerCase().includes(q) || String(r.description || "").toLowerCase().includes(q))
    .slice(0, Math.min(30, Math.max(1, Number(limit) || 20)))
    .map((r) => ({
      name: r.name,
      fullName: r.full_name,
      owner: r.owner?.login || "",
      private: Boolean(r.private),
      defaultBranch: r.default_branch || "main",
      description: r.description || "",
      language: r.language || "",
      htmlUrl: r.html_url || "",
      updatedAt: r.updated_at || null,
    }));

  return {
    repositories: filtered,
    count: filtered.length,
  };
}

async function listRepoFiles(uid, { owner, repo, path = "", ref = "" }) {
  const { token, username } = await getAuthorizedToken(uid);
  const cleanOwner = sanitizeSlug(owner) || username;
  const cleanRepo = sanitizeSlug(repo);
  const cleanPath = sanitizeRepoPath(path);
  if (!cleanOwner || !cleanRepo) {
    throw Object.assign(new Error("owner and repo are required."), { statusCode: 400 });
  }
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";
  const endpoint = cleanPath
    ? `/repos/${cleanOwner}/${cleanRepo}/contents/${cleanPath.split("/").map(encodeURIComponent).join("/")}${query}`
    : `/repos/${cleanOwner}/${cleanRepo}/contents${query}`;

  const res = await githubFetchRaw(token, endpoint);
  if (!res.ok) {
    throw Object.assign(new Error(res.data?.message || "Could not list repository files."), { statusCode: res.status });
  }

  const items = Array.isArray(res.data) ? res.data : [res.data];
  return {
    owner: cleanOwner,
    repo: cleanRepo,
    path: cleanPath,
    entries: items.slice(0, 100).map((item) => ({
      name: item.name,
      path: item.path,
      type: item.type,
      size: item.size || 0,
      sha: item.sha || "",
    })),
  };
}

async function readRepoFile(uid, { owner, repo, path, ref = "" }) {
  const { token, username } = await getAuthorizedToken(uid);
  const cleanOwner = sanitizeSlug(owner) || username;
  const cleanRepo = sanitizeSlug(repo);
  const cleanPath = sanitizeRepoPath(path);
  if (!cleanOwner || !cleanRepo || !cleanPath) {
    throw Object.assign(new Error("owner, repo, and path are required."), { statusCode: 400 });
  }
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";
  const endpoint = `/repos/${cleanOwner}/${cleanRepo}/contents/${cleanPath.split("/").map(encodeURIComponent).join("/")}${query}`;
  const res = await githubFetchRaw(token, endpoint);
  if (!res.ok) {
    throw Object.assign(new Error(res.data?.message || "Could not read file from GitHub."), { statusCode: res.status });
  }
  if (Array.isArray(res.data)) {
    throw Object.assign(new Error("That path is a directory, not a file."), { statusCode: 400 });
  }

  const rawContent = res.data?.content
    ? Buffer.from(String(res.data.content).replace(/\n/g, ""), "base64").toString("utf8")
    : "";

  return {
    owner: cleanOwner,
    repo: cleanRepo,
    path: res.data.path,
    sha: res.data.sha,
    size: res.data.size,
    htmlUrl: res.data.html_url || "",
    content: rawContent.slice(0, 40000),
    truncated: rawContent.length > 40000,
  };
}

async function createBranch(uid, { owner, repo, branchName, fromBranch = "" }) {
  const { token, username } = await getAuthorizedToken(uid);
  const cleanOwner = sanitizeSlug(owner) || username;
  const cleanRepo = sanitizeSlug(repo);
  const cleanBranch = String(branchName || "").trim().replace(/^refs\/heads\//, "");
  if (!cleanOwner || !cleanRepo || !cleanBranch) {
    throw Object.assign(new Error("owner, repo, and branchName are required."), { statusCode: 400 });
  }

  let base = String(fromBranch || "").trim();
  if (!base) {
    const repoInfo = await githubFetchRaw(token, `/repos/${cleanOwner}/${cleanRepo}`);
    if (!repoInfo.ok) {
      throw Object.assign(new Error(repoInfo.data?.message || "Repository not found."), { statusCode: repoInfo.status });
    }
    base = repoInfo.data.default_branch || "main";
  }

  const refRes = await githubFetchRaw(token, `/repos/${cleanOwner}/${cleanRepo}/git/ref/heads/${encodeURIComponent(base)}`);
  if (!refRes.ok || !refRes.data?.object?.sha) {
    throw Object.assign(new Error(refRes.data?.message || `Could not find base branch '${base}'.`), { statusCode: refRes.status });
  }

  const createRes = await githubFetchRaw(token, `/repos/${cleanOwner}/${cleanRepo}/git/refs`, {
    method: "POST",
    body: {
      ref: `refs/heads/${cleanBranch}`,
      sha: refRes.data.object.sha,
    },
  });
  if (!createRes.ok) {
    throw Object.assign(new Error(createRes.data?.message || "Could not create branch."), { statusCode: createRes.status });
  }

  return {
    owner: cleanOwner,
    repo: cleanRepo,
    branch: cleanBranch,
    baseBranch: base,
    sha: refRes.data.object.sha,
    created: true,
  };
}

async function writeRepoFile(uid, { owner, repo, path, content, commitMessage, branch = "" }) {
  const { token, username } = await getAuthorizedToken(uid);
  const cleanOwner = sanitizeSlug(owner) || username;
  const cleanRepo = sanitizeSlug(repo);
  const cleanPath = sanitizeRepoPath(path);
  const msg = clipInline(commitMessage || `Update ${cleanPath} via Jarvis`, 200);
  if (!cleanOwner || !cleanRepo || !cleanPath || typeof content !== "string") {
    throw Object.assign(new Error("owner, repo, path, and content are required."), { statusCode: 400 });
  }

  let targetBranch = String(branch || "").trim();
  if (!targetBranch) {
    const repoInfo = await githubFetchRaw(token, `/repos/${cleanOwner}/${cleanRepo}`);
    if (repoInfo.ok && repoInfo.data?.default_branch) {
      targetBranch = repoInfo.data.default_branch;
    } else {
      targetBranch = "main";
    }
  }

  const endpoint = `/repos/${cleanOwner}/${cleanRepo}/contents/${cleanPath.split("/").map(encodeURIComponent).join("/")}`;
  const existing = await githubFetchRaw(token, `${endpoint}?ref=${encodeURIComponent(targetBranch)}`);
  const existingSha = existing.ok && existing.data?.sha ? existing.data.sha : undefined;

  const putRes = await githubFetchRaw(token, endpoint, {
    method: "PUT",
    body: {
      message: msg,
      content: Buffer.from(content, "utf8").toString("base64"),
      branch: targetBranch,
      ...(existingSha ? { sha: existingSha } : {}),
    },
  });

  if (!putRes.ok) {
    throw Object.assign(new Error(putRes.data?.message || "Failed to commit file to GitHub."), { statusCode: putRes.status });
  }

  return {
    owner: cleanOwner,
    repo: cleanRepo,
    path: cleanPath,
    branch: targetBranch,
    action: existingSha ? "updated" : "created",
    commitSha: putRes.data?.commit?.sha || "",
    htmlUrl: putRes.data?.content?.html_url || "",
    commitUrl: putRes.data?.commit?.html_url || "",
  };
}

async function createPullRequest(uid, { owner, repo, title, body = "", head, base = "" }) {
  const { token, username } = await getAuthorizedToken(uid);
  const cleanOwner = sanitizeSlug(owner) || username;
  const cleanRepo = sanitizeSlug(repo);
  if (!cleanOwner || !cleanRepo || !title || !head) {
    throw Object.assign(new Error("owner, repo, title, and head branch are required."), { statusCode: 400 });
  }

  let baseBranch = String(base || "").trim();
  if (!baseBranch) {
    const repoInfo = await githubFetchRaw(token, `/repos/${cleanOwner}/${cleanRepo}`);
    baseBranch = repoInfo.ok && repoInfo.data?.default_branch ? repoInfo.data.default_branch : "main";
  }

  const prRes = await githubFetchRaw(token, `/repos/${cleanOwner}/${cleanRepo}/pulls`, {
    method: "POST",
    body: {
      title: clipInline(title, 200),
      body: String(body || "").slice(0, 8000),
      head: String(head).trim(),
      base: baseBranch,
    },
  });

  if (!prRes.ok) {
    throw Object.assign(new Error(prRes.data?.message || "Failed to create Pull Request."), { statusCode: prRes.status });
  }

  return {
    owner: cleanOwner,
    repo: cleanRepo,
    number: prRes.data?.number,
    title: prRes.data?.title,
    htmlUrl: prRes.data?.html_url || "",
    state: prRes.data?.state || "open",
  };
}

module.exports = {
  GITHUB_OAUTH_COOKIE,
  resolveGitHubRedirectUri,
  connectWithToken,
  createGitHubAuthorizationUrl,
  handleGitHubOAuthCallback,
  getGitHubStatus,
  disconnectGitHub,
  listRepositories,
  listRepoFiles,
  readRepoFile,
  createBranch,
  writeRepoFile,
  createPullRequest,
};
